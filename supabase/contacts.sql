-- Important contacts: a shared village phone book.
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
--
-- Everyone signed in can view, search and add contacts.
-- The person who added a contact can edit or delete it; admin/super can edit
-- or delete any contact and pin important ones to the top.
-- Every add / edit / delete is kept in the change history (audit_log), and the
-- super admin can restore a deleted contact from there.

create table if not exists contacts (
  id            bigint generated always as identity primary key,
  name          text not null check (length(trim(name)) > 0),
  category      text not null default 'other',
  work          text,
  phone         text not null check (phone ~ '^[0-9]{3,15}$'),
  area          text,
  pinned        boolean not null default false,
  reports       int not null default 0,
  added_by      uuid default auth.uid(),
  added_by_name text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index if not exists contacts_phone_unique on contacts (phone);

-- "Wrong number" reports: one per person per contact.
create table if not exists contact_reports (
  contact_id bigint not null references contacts(id) on delete cascade,
  user_id    uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (contact_id, user_id)
);

alter table contacts enable row level security;
alter table contact_reports enable row level security;

drop policy if exists contacts_read on contacts;
create policy contacts_read on contacts for select to authenticated using (true);
drop policy if exists contacts_add on contacts;
create policy contacts_add on contacts for insert to authenticated with check (added_by = auth.uid());
drop policy if exists contacts_edit on contacts;
create policy contacts_edit on contacts for update to authenticated
  using (added_by = auth.uid() or my_role() in ('super', 'admin'));
drop policy if exists contacts_remove on contacts;
create policy contacts_remove on contacts for delete to authenticated
  using (added_by = auth.uid() or my_role() in ('super', 'admin'));

-- Each person can see which contacts they themselves reported.
drop policy if exists contact_reports_own on contact_reports;
create policy contact_reports_own on contact_reports for select to authenticated using (user_id = auth.uid());

grant select, insert, update, delete on contacts to authenticated;
grant select on contact_reports to authenticated;
revoke insert, update, delete on contact_reports from anon, authenticated;

-- Fill in who added it; only admin/super may pin or clear reports.
create or replace function contacts_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare boss boolean := my_role() in ('super', 'admin');
begin
  -- Restoring from the change history keeps the original details.
  if coalesce(current_setting('app.restoring', true), '') = '1' then return new; end if;
  if TG_OP = 'INSERT' then
    new.added_by := auth.uid();
    new.added_by_name := (select coalesce(display_name, phone) from profiles where user_id = auth.uid());
    new.reports := 0;
    if not boss then new.pinned := false; end if;
  else
    new.added_by := old.added_by;
    new.added_by_name := old.added_by_name;
    new.created_at := old.created_at;
    if not boss then new.pinned := old.pinned; end if;
    if coalesce(current_setting('app.reporting', true), '') <> '1' then
      -- A corrected number starts fresh; otherwise only admin/super may clear reports.
      if new.phone is distinct from old.phone or (boss and new.reports = 0) then
        new.reports := 0;
        delete from contact_reports where contact_id = old.id;
      else
        new.reports := old.reports;
      end if;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists contacts_guard on contacts;
create trigger contacts_guard before insert or update on contacts
  for each row execute function contacts_guard();

drop trigger if exists audit_contacts on contacts;
create trigger audit_contacts after insert or update or delete on contacts
  for each row execute function audit_trigger();

-- Report a wrong number (once per person). Returns the new report count.
create or replace function report_contact(cid bigint) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into contact_reports (contact_id, user_id) values (cid, auth.uid())
    on conflict do nothing;
  select count(*) into n from contact_reports where contact_id = cid;
  perform set_config('app.reporting', '1', true);
  update contacts set reports = n where id = cid;
  perform set_config('app.reporting', '', true);
  return n;
end $$;
revoke all on function report_contact(bigint) from public, anon;
grant execute on function report_contact(bigint) to authenticated;

-- Let the super admin restore a deleted contact from the change history.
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
  elsif a.table_name = 'contacts' then
    perform set_config('app.restoring', '1', true);
    insert into contacts overriding system value
      select * from jsonb_populate_record(null::contacts, a.old_data);
    perform set_config('app.restoring', '', true);
  else
    raise exception 'This record cannot be restored';
  end if;
end $$;
revoke all on function restore_deleted(bigint) from anon, public;
grant execute on function restore_deleted(bigint) to authenticated;
