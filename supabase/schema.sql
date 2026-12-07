-- =====================================================================
--  Vangapalayam Temple Tax — Supabase schema
--  Run this whole file once in Supabase → SQL Editor → New query → Run
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Roles ----------------------------------------------------
-- super     : everything (delete/edit receipts, change tax, manage users)
-- admin     : collect for the whole village, view everything
-- collector : collect only for assigned kulams, view those kulams
-- viewer    : read-only; no kulams = whole village, kulams set = only those
-- member    : sees only their own profile and payments
do $$ begin
  create type app_role as enum ('super','admin','collector','viewer','member');
exception when duplicate_object then null; end $$;

-- ---------- Tables ---------------------------------------------------
create table if not exists kulams (
  id          serial primary key,
  name        text not null unique,
  code        text not null,                 -- prefix of ref numbers, e.g. AN (two groups may share one)
  sort_order  int  not null default 0
);

create table if not exists members (
  id          uuid primary key default gen_random_uuid(),
  ref_number  text not null unique,          -- AN001
  name        text not null,
  ref_name    text,                          -- family / house name
  kulam_id    int  not null references kulams(id),
  phone       text,                          -- 10-digit, no country code
  photo_path  text,                          -- path in storage bucket "photos"
  old_tax     numeric(12,2) not null default 0,
  new_tax     numeric(12,2) not null default 0,
  remarks     text,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists members_phone_idx on members(phone);
create index if not exists members_kulam_idx on members(kulam_id);

create table if not exists payments (
  id            uuid primary key default gen_random_uuid(),
  receipt_no    int  not null unique,
  member_id     uuid not null references members(id) on delete restrict,
  paid_on       date not null default current_date,
  amount        numeric(12,2) not null check (amount > 0),
  mode          text not null default 'Cash' check (mode in ('Cash','Account','UPI')),
  remarks       text,
  collected_by  uuid references auth.users(id),
  collector_label text,                      -- legacy email from AppSheet
  legacy_id     text,
  created_at    timestamptz not null default now()
);
create index if not exists payments_member_idx on payments(member_id);
create index if not exists payments_date_idx on payments(paid_on);

create table if not exists donations (
  id            uuid primary key default gen_random_uuid(),
  receipt_no    int  not null unique,
  name          text not null,
  phone         text,
  paid_on       date not null default current_date,
  amount        numeric(12,2) not null check (amount > 0),
  mode          text not null default 'Cash' check (mode in ('Cash','Account','UPI')),
  remarks       text,
  collected_by  uuid references auth.users(id),
  collector_label text,
  created_at    timestamptz not null default now()
);

create table if not exists profiles (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  phone        text not null unique,
  display_name text,
  role         app_role not null default 'member',
  kulam_ids    int[] not null default '{}',  -- used for role = collector
  photo_path   text,
  must_change_password boolean not null default true,
  created_at   timestamptz not null default now()
);

create table if not exists settings (
  key   text primary key,
  value text
);
insert into settings(key,value) values
  ('temple_name','வாங்கப்பாளையம் திருக்கோவில்'),
  ('bank_details', E'Account Number: 8372210000011741\nIFSC Code: DBSS0IN0372\nNAME: BAGAVATHI AMMAN VAZHIPAATTU MANDRUM\nUPI ID: BAGAVATHIAMMA@dbs')
on conflict (key) do nothing;

create table if not exists audit_log (
  id         bigserial primary key,
  table_name text not null,
  row_id     text,
  action     text not null,
  old_data   jsonb,
  new_data   jsonb,
  done_by    uuid,
  done_at    timestamptz not null default now()
);

-- ---------- Helper functions (security definer, used by RLS) ---------
create or replace function my_role() returns app_role
language sql stable security definer set search_path = public as $$
  select coalesce((select role from profiles where user_id = auth.uid()), 'member'::app_role)
$$;

create or replace function my_phone() returns text
language sql stable security definer set search_path = public as $$
  select phone from profiles where user_id = auth.uid()
$$;

create or replace function my_kulams() returns int[]
language sql stable security definer set search_path = public as $$
  select coalesce((select kulam_ids from profiles where user_id = auth.uid()), '{}')
$$;

create or replace function is_staff() returns boolean
language sql stable as $$ select my_role() in ('super','admin','viewer','collector') $$;

create or replace function can_see_kulam(k int) returns boolean
language sql stable as $$
  select my_role() in ('super','admin')
      -- viewer with no kulams = whole village; with kulams = only those
      or (my_role() = 'viewer' and (cardinality(my_kulams()) = 0 or k = any(my_kulams())))
      or (my_role() = 'collector' and k = any(my_kulams()))
$$;

create or replace function can_collect_kulam(k int) returns boolean
language sql stable as $$
  select my_role() in ('super','admin')
      or (my_role() = 'collector' and k = any(my_kulams()))
$$;

-- ---------- Live summary view (paid / pending never drift) ----------
create or replace view member_summary with (security_invoker = true) as
select m.*,
       k.name as kulam_name,
       k.code as kulam_code,
       coalesce(p.paid, 0)                                as paid_tax,
       m.old_tax + m.new_tax - coalesce(p.paid, 0)        as pending_tax,
       coalesce(p.cnt, 0)                                 as payment_count,
       p.last_paid_on
from members m
join kulams k on k.id = m.kulam_id
left join (
  select member_id, sum(amount) paid, count(*) cnt, max(paid_on) last_paid_on
  from payments group by member_id
) p on p.member_id = m.id;

create or replace view kulam_summary with (security_invoker = true) as
select k.id, k.name, k.code, k.sort_order,
       count(s.id)                         as members,
       coalesce(sum(s.old_tax),0)          as old_tax,
       coalesce(sum(s.new_tax),0)          as new_tax,
       coalesce(sum(s.paid_tax),0)         as paid_tax,
       coalesce(sum(s.pending_tax),0)      as pending_tax
from kulams k
left join member_summary s on s.kulam_id = k.id and s.active
group by k.id;

create or replace view payment_details with (security_invoker = true) as
select p.*, m.ref_number, m.name as member_name, m.ref_name, m.phone as member_phone,
       m.kulam_id, k.name as kulam_name,
       coalesce(pr.display_name, pr.phone, p.collector_label) as collector_name
from payments p
join members m on m.id = p.member_id
join kulams k on k.id = m.kulam_id
left join profiles pr on pr.user_id = p.collected_by;

-- Next suggested receipt number (receipt books are per kulam)
create or replace function next_receipt_no(k int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select max(p.receipt_no) + 1 from payments p join members m on m.id = p.member_id where m.kulam_id = k),
    (select coalesce(max(receipt_no),0) + 1 from payments))
$$;

create or replace function receipt_exists(n int) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from payments where receipt_no = n)
$$;

create or replace function next_donation_no() returns int
language sql stable security definer set search_path = public as $$
  select coalesce(max(receipt_no),0) + 1 from donations
$$;

-- ---------- Audit triggers ------------------------------------------
create or replace function audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log(table_name,row_id,action,old_data,new_data,done_by)
  values (TG_TABLE_NAME,
          coalesce((case when TG_OP='DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'id',
                   (case when TG_OP='DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'user_id'),
          TG_OP,
          case when TG_OP in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when TG_OP in ('INSERT','UPDATE') then to_jsonb(new) end,
          auth.uid());
  return coalesce(new, old);
end $$;

drop trigger if exists audit_payments on payments;
create trigger audit_payments after insert or update or delete on payments
  for each row execute function audit_trigger();
drop trigger if exists audit_members on members;
create trigger audit_members after insert or update or delete on members
  for each row execute function audit_trigger();
drop trigger if exists audit_donations on donations;
create trigger audit_donations after insert or update or delete on donations
  for each row execute function audit_trigger();
drop trigger if exists audit_profiles on profiles;
create trigger audit_profiles after update on profiles
  for each row execute function audit_trigger();

-- Collectors/admins may not change who/what a receipt belongs to after saving;
-- only super can update or delete (enforced by RLS below).

-- ---------- Row Level Security --------------------------------------
alter table kulams    enable row level security;
alter table members   enable row level security;
alter table payments  enable row level security;
alter table donations enable row level security;
alter table profiles  enable row level security;
alter table settings  enable row level security;
alter table audit_log enable row level security;

-- kulams: everyone signed in can read; super edits
drop policy if exists kulams_read on kulams;
create policy kulams_read on kulams for select to authenticated using (true);
drop policy if exists kulams_write on kulams;
create policy kulams_write on kulams for all to authenticated
  using (my_role() = 'super') with check (my_role() = 'super');

-- members
drop policy if exists members_read on members;
create policy members_read on members for select to authenticated
  using (can_see_kulam(kulam_id) or phone = my_phone());
drop policy if exists members_insert on members;
create policy members_insert on members for insert to authenticated
  with check (my_role() in ('super','admin'));
drop policy if exists members_update on members;
create policy members_update on members for update to authenticated
  using (my_role() in ('super','admin') or phone = my_phone())
  with check (my_role() in ('super','admin') or phone = my_phone());
drop policy if exists members_delete on members;
create policy members_delete on members for delete to authenticated
  using (my_role() = 'super');

-- Members editing their own row may only change their photo.
create or replace function guard_member_self_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- server-side scripts / SQL editor (no signed-in user) are trusted
  if auth.uid() is null then return new; end if;
  if my_role() not in ('super','admin') then
    if new.ref_number is distinct from old.ref_number or new.name is distinct from old.name
       or new.ref_name is distinct from old.ref_name or new.kulam_id is distinct from old.kulam_id
       or new.phone is distinct from old.phone or new.old_tax is distinct from old.old_tax
       or new.new_tax is distinct from old.new_tax or new.remarks is distinct from old.remarks
       or new.active is distinct from old.active then
      raise exception 'Only the photo can be changed';
    end if;
  end if;
  -- only super can change tax amounts
  if my_role() <> 'super' and (new.old_tax is distinct from old.old_tax or new.new_tax is distinct from old.new_tax) then
    raise exception 'Only super user can change tax';
  end if;
  return new;
end $$;
drop trigger if exists members_guard on members;
create trigger members_guard before update on members
  for each row execute function guard_member_self_update();

-- payments
drop policy if exists payments_read on payments;
create policy payments_read on payments for select to authenticated
  using (exists (select 1 from members m where m.id = member_id
                 and (can_see_kulam(m.kulam_id) or m.phone = my_phone())));
drop policy if exists payments_insert on payments;
create policy payments_insert on payments for insert to authenticated
  with check (collected_by = auth.uid()
              and exists (select 1 from members m where m.id = member_id and can_collect_kulam(m.kulam_id)));
drop policy if exists payments_update on payments;
create policy payments_update on payments for update to authenticated
  using (my_role() = 'super') with check (my_role() = 'super');
drop policy if exists payments_delete on payments;
create policy payments_delete on payments for delete to authenticated
  using (my_role() = 'super');

-- donations
drop policy if exists donations_read on donations;
create policy donations_read on donations for select to authenticated
  using (my_role() in ('super','admin') or (my_role() = 'viewer' and cardinality(my_kulams()) = 0) or phone = my_phone());
drop policy if exists donations_insert on donations;
create policy donations_insert on donations for insert to authenticated
  with check (my_role() in ('super','admin') and collected_by = auth.uid());
drop policy if exists donations_update on donations;
create policy donations_update on donations for update to authenticated
  using (my_role() = 'super') with check (my_role() = 'super');
drop policy if exists donations_delete on donations;
create policy donations_delete on donations for delete to authenticated
  using (my_role() = 'super');

-- profiles: you read yours; staff read all; super changes roles (via API route)
drop policy if exists profiles_read on profiles;
create policy profiles_read on profiles for select to authenticated
  using (user_id = auth.uid() or is_staff());
drop policy if exists profiles_update_self on profiles;
create policy profiles_update_self on profiles for update to authenticated
  using (user_id = auth.uid() or my_role() = 'super')
  with check (user_id = auth.uid() or my_role() = 'super');

create or replace function guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and my_role() <> 'super' then
    if new.role is distinct from old.role or new.kulam_ids is distinct from old.kulam_ids
       or new.phone is distinct from old.phone then
      raise exception 'Not allowed';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard on profiles;
create trigger profiles_guard before update on profiles
  for each row execute function guard_profile_update();

-- settings
drop policy if exists settings_read on settings;
create policy settings_read on settings for select to authenticated using (true);
drop policy if exists settings_write on settings;
create policy settings_write on settings for all to authenticated
  using (my_role() = 'super') with check (my_role() = 'super');

-- audit log: super only
drop policy if exists audit_read on audit_log;
create policy audit_read on audit_log for select to authenticated using (my_role() = 'super');

-- ---------- Storage bucket for profile photos -----------------------
insert into storage.buckets (id, name, public)
values ('photos', 'photos', true)
on conflict (id) do nothing;

drop policy if exists photos_read on storage.objects;
create policy photos_read on storage.objects for select
  using (bucket_id = 'photos');

-- Upload path convention: members/<member_id>/<file>  or  users/<user_id>/<file>
drop policy if exists photos_write on storage.objects;
create policy photos_write on storage.objects for insert to authenticated
  with check (
    bucket_id = 'photos' and (
      my_role() in ('super','admin')
      or (storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = auth.uid()::text
      or (storage.foldername(name))[1] = 'members' and exists (
           select 1 from members m where m.id::text = (storage.foldername(name))[2] and m.phone = my_phone())
    ));
drop policy if exists photos_update on storage.objects;
create policy photos_update on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (
      my_role() in ('super','admin')
      or (storage.foldername(name))[1] = 'users' and (storage.foldername(name))[2] = auth.uid()::text
      or (storage.foldername(name))[1] = 'members' and exists (
           select 1 from members m where m.id::text = (storage.foldername(name))[2] and m.phone = my_phone())));

-- ---------- Table permissions ---------------------------------------
-- Newer Supabase projects do not grant table access automatically.
-- Logged-in users get access (RLS above still decides which rows);
-- logged-out visitors (anon) get nothing.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
revoke all on all tables in schema public from anon;

-- ---------- Village directory (no tax) ------------------------------
-- Every logged-in person can see everyone's name, family name, kulam,
-- photo and phone — but NOT tax or receipts (those stay behind RLS).
-- This view runs with its owner's rights on purpose, exposing only
-- these columns.
create or replace view member_directory as
select m.id, m.ref_number, m.name, m.ref_name, m.kulam_id,
       k.name as kulam_name, k.sort_order as kulam_sort,
       m.phone, m.photo_path
from members m
join kulams k on k.id = m.kulam_id
where m.active;
revoke all on member_directory from anon, public;
grant select on member_directory to authenticated;

-- ---------- Notices / announcements ---------------------------------
create table if not exists announcements (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  body        text,
  emoji       text default '📢',
  kind        text not null default 'info' check (kind in ('info','festival','urgent','thanks')),
  event_date  date,                        -- festivals: ticker shows a countdown
  show_ticker boolean not null default true,  -- scroll in the running ticker
  show_popup  boolean not null default false, -- pop-up card once per person
  is_public   boolean not null default false, -- also shown before login
  starts_on   date not null default current_date,
  ends_on     date,
  active      boolean not null default true,
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now()
);
alter table announcements enable row level security;

drop policy if exists ann_public_read on announcements;
create policy ann_public_read on announcements for select to anon
  using (active and is_public and starts_on <= current_date and (ends_on is null or ends_on >= current_date));
drop policy if exists ann_member_read on announcements;
create policy ann_member_read on announcements for select to authenticated
  using ((active and starts_on <= current_date and (ends_on is null or ends_on >= current_date))
         or my_role() in ('super','admin'));
drop policy if exists ann_write on announcements;
create policy ann_write on announcements for all to authenticated
  using (my_role() in ('super','admin')) with check (my_role() in ('super','admin'));

drop trigger if exists audit_announcements on announcements;
create trigger audit_announcements after insert or update or delete on announcements
  for each row execute function audit_trigger();

grant select on announcements to anon;
grant select, insert, update, delete on announcements to authenticated;
grant all on announcements to service_role;

-- Village-wide progress for the ticker: totals only, no personal data.
create or replace function village_progress()
returns table(total_tax numeric, paid numeric, pct int, today numeric, families_paid int, families int)
language sql stable security definer set search_path = public as $$
  select sum(old_tax + new_tax), sum(paid_tax),
         case when sum(old_tax + new_tax) > 0 then round(100 * sum(paid_tax) / sum(old_tax + new_tax))::int else 0 end,
         (select coalesce(sum(amount),0) from payments where paid_on = current_date),
         count(*) filter (where pending_tax <= 0 and old_tax + new_tax > 0)::int,
         count(*)::int
  from member_summary where active
$$;
revoke all on function village_progress() from anon, public;
grant execute on function village_progress() to authenticated;

-- A welcome notice so the ticker is not empty on day one
insert into announcements (title, body, emoji, kind, is_public, show_ticker)
select 'வாங்கப்பாளையம் திருக்கோவில் செயலிக்கு வரவேற்கிறோம்!',
       'உங்கள் கைபேசி எண் மற்றும் கடவுச்சொல் 1234 கொண்டு உள்நுழையவும்.', '🙏', 'info', true, true
where not exists (select 1 from announcements);

-- ---------- Old tax kept separate from new (current) tax ------------
-- Old (arrears) tax is collected in its OWN receipt book: table old_payments
-- with its own receipt-number series. payments = current (new) tax only.
alter table payments drop constraint if exists payments_old_amount_check;
alter table payments drop column if exists old_amount cascade;

create table if not exists old_payments (
  id            uuid primary key default gen_random_uuid(),
  receipt_no    int  not null unique,
  member_id     uuid not null references members(id) on delete restrict,
  paid_on       date not null default current_date,
  amount        numeric(12,2) not null check (amount > 0),
  mode          text not null default 'Cash' check (mode in ('Cash','Account','UPI')),
  remarks       text,
  collected_by  uuid references auth.users(id),
  collector_label text,
  created_at    timestamptz not null default now()
);
create index if not exists old_payments_member_idx on old_payments(member_id);
alter table old_payments enable row level security;

drop trigger if exists audit_old_payments on old_payments;
create trigger audit_old_payments after insert or update or delete on old_payments
  for each row execute function audit_trigger();

drop policy if exists old_payments_read on old_payments;
create policy old_payments_read on old_payments for select to authenticated
  using (exists (select 1 from members m where m.id = member_id
                 and (can_see_kulam(m.kulam_id) or m.phone = my_phone())));
drop policy if exists old_payments_insert on old_payments;
create policy old_payments_insert on old_payments for insert to authenticated
  with check (collected_by = auth.uid()
              and exists (select 1 from members m where m.id = member_id and can_collect_kulam(m.kulam_id)));
drop policy if exists old_payments_update on old_payments;
create policy old_payments_update on old_payments for update to authenticated
  using (my_role() = 'super') with check (my_role() = 'super');
drop policy if exists old_payments_delete on old_payments;
create policy old_payments_delete on old_payments for delete to authenticated
  using (my_role() = 'super');

grant select, insert, update, delete on old_payments to authenticated;
grant all on old_payments to service_role;

create or replace function next_old_receipt_no() returns int
language sql stable security definer set search_path = public as $$
  select coalesce(max(receipt_no),0) + 1 from old_payments
$$;
create or replace function old_receipt_exists(n int) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from old_payments where receipt_no = n)
$$;
grant execute on function next_old_receipt_no(), old_receipt_exists(int) to authenticated;

drop view if exists kulam_summary;
drop view if exists member_summary cascade;
create view member_summary with (security_invoker = true) as
select m.*,
       k.name as kulam_name,
       k.code as kulam_code,
       coalesce(p.paid, 0) + coalesce(o.paid, 0)          as paid_tax,
       m.old_tax + m.new_tax - coalesce(p.paid, 0) - coalesce(o.paid, 0) as pending_tax,
       coalesce(p.cnt, 0)                                 as payment_count,
       p.last_paid_on,
       coalesce(o.paid, 0)                                as old_paid,
       coalesce(p.paid, 0)                                as new_paid,
       m.old_tax - coalesce(o.paid, 0)                    as old_pending,
       m.new_tax - coalesce(p.paid, 0)                    as new_pending,
       coalesce(o.cnt, 0)                                 as old_payment_count,
       o.last_paid_on                                     as old_last_paid_on
from members m
join kulams k on k.id = m.kulam_id
left join (
  select member_id, sum(amount) paid, count(*) cnt, max(paid_on) last_paid_on
  from payments group by member_id
) p on p.member_id = m.id
left join (
  select member_id, sum(amount) paid, count(*) cnt, max(paid_on) last_paid_on
  from old_payments group by member_id
) o on o.member_id = m.id;

create view kulam_summary with (security_invoker = true) as
select k.id, k.name, k.code, k.sort_order,
       count(s.id)                         as members,
       coalesce(sum(s.old_tax),0)          as old_tax,
       coalesce(sum(s.new_tax),0)          as new_tax,
       coalesce(sum(s.paid_tax),0)         as paid_tax,
       coalesce(sum(s.pending_tax),0)      as pending_tax,
       coalesce(sum(s.old_paid),0)         as old_paid,
       coalesce(sum(s.new_paid),0)         as new_paid,
       coalesce(sum(s.old_pending),0)      as old_pending,
       coalesce(sum(s.new_pending),0)      as new_pending
from kulams k
left join member_summary s on s.kulam_id = k.id and s.active
group by k.id;

drop view if exists payment_details;
create view payment_details with (security_invoker = true) as
select p.*, m.ref_number, m.name as member_name, m.ref_name, m.phone as member_phone,
       m.kulam_id, k.name as kulam_name,
       coalesce(pr.display_name, pr.phone, p.collector_label) as collector_name
from payments p
join members m on m.id = p.member_id
join kulams k on k.id = m.kulam_id
left join profiles pr on pr.user_id = p.collected_by;

drop view if exists old_payment_details;
create view old_payment_details with (security_invoker = true) as
select p.*, m.ref_number, m.name as member_name, m.ref_name, m.phone as member_phone,
       m.kulam_id, k.name as kulam_name,
       coalesce(pr.display_name, pr.phone, p.collector_label) as collector_name
from old_payments p
join members m on m.id = p.member_id
join kulams k on k.id = m.kulam_id
left join profiles pr on pr.user_id = p.collected_by;
grant select on payment_details, old_payment_details, member_summary, kulam_summary to authenticated;

-- Ticker progress is based on new (current) tax only
drop function if exists village_progress();
create function village_progress()
returns table(total_tax numeric, paid numeric, pct int, today numeric, families_paid int, families int, old_pending numeric)
language sql stable security definer set search_path = public as $$
  select sum(new_tax), sum(new_paid),
         case when sum(new_tax) > 0 then round(100 * sum(new_paid) / sum(new_tax))::int else 0 end,
         (select coalesce(sum(amount),0) from payments where paid_on = current_date),
         count(*) filter (where new_pending <= 0 and new_tax > 0)::int,
         count(*)::int,
         sum(greatest(old_pending, 0))
  from member_summary where active
$$;
revoke all on function village_progress() from anon, public;
grant execute on function village_progress() to authenticated;

-- ---------- Permanent change history --------------------------------
-- Every edit and delete (receipts, old-tax receipts, members/tax, logins,
-- donations, notices) stays in audit_log forever. Nobody - not even the
-- super admin - can edit or remove these rows.
create or replace function audit_log_readonly() returns trigger
language plpgsql as $$
begin
  raise exception 'Change history is permanent and cannot be edited or deleted';
end $$;
drop trigger if exists audit_log_lock on audit_log;
create trigger audit_log_lock before update or delete on audit_log
  for each row execute function audit_log_readonly();
drop trigger if exists audit_log_lock_truncate on audit_log;
create trigger audit_log_lock_truncate before truncate on audit_log
  for each statement execute function audit_log_readonly();
revoke insert, update, delete, truncate on audit_log from anon, authenticated;

-- logins/profiles: record additions and removals too
drop trigger if exists audit_profiles on profiles;
create trigger audit_profiles after insert or update or delete on profiles
  for each row execute function audit_trigger();

-- super and admin can read the history
drop policy if exists audit_read on audit_log;
create policy audit_read on audit_log for select to authenticated
  using (my_role() in ('super','admin'));

create or replace view audit_details with (security_invoker = true) as
select a.*, coalesce(p.display_name, p.phone) as done_by_name
from audit_log a
left join profiles p on p.user_id = a.done_by;
grant select on audit_details to authenticated;

-- Super admin can bring back a deleted receipt / member / donation
create or replace function restore_deleted(audit_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare a audit_log;
begin
  if my_role() is distinct from 'super' then
    raise exception 'Only the super admin can restore';
  end if;
  select * into a from audit_log where id = audit_id and action = 'DELETE';
  if not found then raise exception 'Nothing to restore'; end if;
  if a.table_name = 'payments' then
    insert into payments select * from jsonb_populate_record(null::payments, a.old_data);
  elsif a.table_name = 'old_payments' then
    insert into old_payments select * from jsonb_populate_record(null::old_payments, a.old_data);
  elsif a.table_name = 'donations' then
    insert into donations select * from jsonb_populate_record(null::donations, a.old_data);
  elsif a.table_name = 'members' then
    insert into members select * from jsonb_populate_record(null::members, a.old_data);
  else
    raise exception 'This record cannot be restored';
  end if;
end $$;
revoke all on function restore_deleted(bigint) from anon, public;
grant execute on function restore_deleted(bigint) to authenticated;

-- ---------- Follow-up grants ----------------------------------------
grant select on member_summary, kulam_summary, payment_details, old_payment_details,
  member_directory, audit_details to service_role;
grant execute on function village_progress() to service_role;
revoke all on function next_old_receipt_no(), old_receipt_exists(int) from anon, public;
grant execute on function next_old_receipt_no(), old_receipt_exists(int) to authenticated, service_role;

-- ---------- Notices and change history: super admin only -----------
drop policy if exists ann_member_read on announcements;
create policy ann_member_read on announcements for select to authenticated
  using ((active and (starts_on is null or starts_on <= current_date)
          and (ends_on is null or ends_on >= current_date))
         or my_role() = 'super');
drop policy if exists ann_write on announcements;
create policy ann_write on announcements for all to authenticated
  using (my_role() = 'super') with check (my_role() = 'super');
drop policy if exists audit_read on audit_log;
create policy audit_read on audit_log for select to authenticated
  using (my_role() = 'super');
