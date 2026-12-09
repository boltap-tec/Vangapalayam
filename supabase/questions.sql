-- Village questions board (ஊர் கேள்விகள்).
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
--
-- Everyone signed in can ask, read and reply. Real names only.
-- • Writers can fix their own post within 15 minutes; after that it is locked.
-- • Admin/super set status, mark official answers, hide posts, and (super) mute.
-- • 3 reports hide a post automatically until an admin looks at it.
-- • "Ask committee privately" questions are seen only by the writer and admin/super.
-- • Every change is kept in the change history (audit_log).

-- ---------- Tables ----------------------------------------------------
create table if not exists questions (
  id            bigint generated always as identity primary key,
  author        uuid not null default auth.uid(),
  author_name   text,
  author_kulam  text,
  topic         text not null default 'general',
  title         text not null check (length(trim(title)) between 3 and 200),
  body          text check (length(body) <= 4000),
  photo_path    text,
  private       boolean not null default false,
  status        text not null default 'open' check (status in ('open', 'answered', 'closed')),
  hidden        boolean not null default false,
  hidden_reason text,
  reports       int not null default 0,
  metoo         int not null default 0,
  reply_count   int not null default 0,
  last_activity timestamptz not null default now(),
  created_at    timestamptz not null default now(),
  edited_at     timestamptz
);
create index if not exists questions_activity on questions (last_activity desc);

create table if not exists replies (
  id            bigint generated always as identity primary key,
  question_id   bigint not null references questions(id) on delete cascade,
  author        uuid not null default auth.uid(),
  author_name   text,
  author_kulam  text,
  is_committee  boolean not null default false,
  body          text not null check (length(trim(body)) between 1 and 3000),
  official      boolean not null default false,
  hidden        boolean not null default false,
  hidden_reason text,
  reports       int not null default 0,
  created_at    timestamptz not null default now(),
  edited_at     timestamptz
);
create index if not exists replies_question on replies (question_id, created_at);

create table if not exists question_metoo (
  question_id bigint not null references questions(id) on delete cascade,
  user_id     uuid not null default auth.uid(),
  primary key (question_id, user_id)
);

create table if not exists post_reports (
  kind       text not null check (kind in ('question', 'reply')),
  post_id    bigint not null,
  user_id    uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (kind, post_id, user_id)
);

create table if not exists board_mutes (
  user_id    uuid primary key,
  until      timestamptz not null,
  reason     text,
  muted_by   uuid default auth.uid(),
  created_at timestamptz not null default now()
);

-- ---------- Helpers ---------------------------------------------------
create or replace function board_boss() returns boolean
language sql stable security definer set search_path = public as $$
  select my_role() in ('super', 'admin')
$$;

create or replace function board_muted() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from board_mutes where user_id = auth.uid() and until > now())
$$;

-- The kulam of the signed-in person (via their member record), for display.
create or replace function my_kulam_name() returns text
language sql stable security definer set search_path = public as $$
  select k.name from members m join kulams k on k.id = m.kulam_id
  where m.phone = my_phone() order by m.id limit 1
$$;

create or replace function question_visible(q questions) returns boolean
language sql stable security definer set search_path = public as $$
  select board_boss() or q.author = auth.uid() or (not q.private and not q.hidden)
$$;

-- ---------- Row rules -------------------------------------------------
alter table questions enable row level security;
alter table replies enable row level security;
alter table question_metoo enable row level security;
alter table post_reports enable row level security;
alter table board_mutes enable row level security;

drop policy if exists q_read on questions;
create policy q_read on questions for select to authenticated using (question_visible(questions));
drop policy if exists q_add on questions;
create policy q_add on questions for insert to authenticated
  with check (author = auth.uid() and not board_muted());
drop policy if exists q_edit on questions;
create policy q_edit on questions for update to authenticated
  using (board_boss() or (author = auth.uid() and created_at > now() - interval '15 minutes'));
drop policy if exists q_remove on questions;
create policy q_remove on questions for delete to authenticated
  using (my_role() = 'super' or (author = auth.uid() and created_at > now() - interval '15 minutes'));

drop policy if exists r_read on replies;
create policy r_read on replies for select to authenticated using (
  exists (select 1 from questions q where q.id = question_id and question_visible(q))
  and (not hidden or author = auth.uid() or board_boss()));
drop policy if exists r_add on replies;
create policy r_add on replies for insert to authenticated with check (
  author = auth.uid() and not board_muted()
  and exists (select 1 from questions q where q.id = question_id and q.status <> 'closed' and question_visible(q)));
drop policy if exists r_edit on replies;
create policy r_edit on replies for update to authenticated
  using (board_boss() or (author = auth.uid() and created_at > now() - interval '15 minutes'));
drop policy if exists r_remove on replies;
create policy r_remove on replies for delete to authenticated
  using (my_role() = 'super' or (author = auth.uid() and created_at > now() - interval '15 minutes'));

drop policy if exists metoo_own on question_metoo;
create policy metoo_own on question_metoo for select to authenticated using (user_id = auth.uid());
drop policy if exists reports_own on post_reports;
create policy reports_own on post_reports for select to authenticated using (user_id = auth.uid() or board_boss());
drop policy if exists mutes_read on board_mutes;
create policy mutes_read on board_mutes for select to authenticated using (user_id = auth.uid() or board_boss());

grant select, insert, update, delete on questions, replies to authenticated;
grant select on question_metoo, post_reports, board_mutes to authenticated;
revoke insert, update, delete on question_metoo, post_reports, board_mutes from anon, authenticated;

-- ---------- Guards: who may change which fields ----------------------
create or replace function questions_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare boss boolean := board_boss();
begin
  if coalesce(current_setting('app.board', true), '') = '1' then return new; end if;
  if TG_OP = 'INSERT' then
    new.author := auth.uid();
    new.author_name := (select coalesce(display_name, phone) from profiles where user_id = auth.uid());
    new.author_kulam := my_kulam_name();
    new.status := 'open'; new.hidden := false; new.hidden_reason := null;
    new.reports := 0; new.metoo := 0; new.reply_count := 0;
    new.last_activity := now(); new.created_at := now(); new.edited_at := null;
    return new;
  end if;
  new.author := old.author; new.author_name := old.author_name; new.author_kulam := old.author_kulam;
  new.created_at := old.created_at; new.metoo := old.metoo; new.reply_count := old.reply_count;
  new.last_activity := old.last_activity;
  if not boss then
    new.status := case when old.status = 'open' and new.status = 'answered' then 'answered' else old.status end;
    new.hidden := old.hidden; new.hidden_reason := old.hidden_reason; new.reports := old.reports;
  elsif new.hidden = false and old.hidden = true then
    -- An admin un-hid the post: start the report count afresh.
    new.reports := 0; new.hidden_reason := null;
    delete from post_reports where kind = 'question' and post_id = old.id;
  end if;
  if (new.title, new.body, new.topic, new.photo_path, new.private) is distinct from
     (old.title, old.body, old.topic, old.photo_path, old.private) then
    new.edited_at := now();
  end if;
  return new;
end $$;
drop trigger if exists questions_guard on questions;
create trigger questions_guard before insert or update on questions
  for each row execute function questions_guard();

create or replace function replies_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare boss boolean := board_boss();
begin
  if coalesce(current_setting('app.board', true), '') = '1' then return new; end if;
  if TG_OP = 'INSERT' then
    new.author := auth.uid();
    new.author_name := (select coalesce(display_name, phone) from profiles where user_id = auth.uid());
    new.author_kulam := my_kulam_name();
    new.is_committee := boss;
    new.official := false; new.hidden := false; new.hidden_reason := null; new.reports := 0;
    new.created_at := now(); new.edited_at := null;
    return new;
  end if;
  new.question_id := old.question_id; new.author := old.author; new.author_name := old.author_name;
  new.author_kulam := old.author_kulam; new.is_committee := old.is_committee; new.created_at := old.created_at;
  if not boss then
    new.official := old.official; new.hidden := old.hidden; new.hidden_reason := old.hidden_reason; new.reports := old.reports;
  elsif new.hidden = false and old.hidden = true then
    new.reports := 0; new.hidden_reason := null;
    delete from post_reports where kind = 'reply' and post_id = old.id;
  end if;
  if new.body is distinct from old.body then new.edited_at := now(); end if;
  return new;
end $$;
drop trigger if exists replies_guard on replies;
create trigger replies_guard before insert or update on replies
  for each row execute function replies_guard();

-- Keep reply counts and "last activity"; an official answer marks the question answered.
create or replace function replies_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare qid bigint := coalesce(new.question_id, old.question_id);
begin
  perform set_config('app.board', '1', true);
  update questions set
    reply_count = (select count(*) from replies where question_id = qid and not hidden),
    last_activity = case when TG_OP = 'INSERT' then now() else last_activity end,
    status = case when TG_OP <> 'DELETE' and new.official and status = 'open' then 'answered' else status end
  where id = qid;
  perform set_config('app.board', '', true);
  return null;
end $$;
drop trigger if exists replies_after on replies;
create trigger replies_after after insert or update or delete on replies
  for each row execute function replies_after();

drop trigger if exists audit_questions on questions;
create trigger audit_questions after insert or update or delete on questions
  for each row execute function audit_trigger();
drop trigger if exists audit_replies on replies;
create trigger audit_replies after insert or update or delete on replies
  for each row execute function audit_trigger();

-- ---------- Actions ---------------------------------------------------
-- 🙋 Me too (press again to undo). Returns the new count.
create or replace function toggle_metoo(qid bigint) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from questions q where q.id = qid and question_visible(q)) then
    raise exception 'Not found';
  end if;
  if exists (select 1 from question_metoo where question_id = qid and user_id = auth.uid()) then
    delete from question_metoo where question_id = qid and user_id = auth.uid();
  else
    insert into question_metoo (question_id, user_id) values (qid, auth.uid());
  end if;
  select count(*) into n from question_metoo where question_id = qid;
  perform set_config('app.board', '1', true);
  update questions set metoo = n where id = qid;
  perform set_config('app.board', '', true);
  return n;
end $$;

-- 🚩 Report a question or reply (once per person). 3 reports hide it.
create or replace function report_post(p_kind text, p_id bigint) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into post_reports (kind, post_id, user_id) values (p_kind, p_id, auth.uid())
    on conflict do nothing;
  select count(*) into n from post_reports where kind = p_kind and post_id = p_id;
  perform set_config('app.board', '1', true);
  if p_kind = 'question' then
    update questions set reports = n,
      hidden = hidden or n >= 3,
      hidden_reason = case when n >= 3 and not hidden then 'reported' else hidden_reason end
    where id = p_id;
  else
    update replies set reports = n,
      hidden = hidden or n >= 3,
      hidden_reason = case when n >= 3 and not hidden then 'reported' else hidden_reason end
    where id = p_id;
  end if;
  perform set_config('app.board', '', true);
  return n;
end $$;

-- 🔇 Super admin: stop someone posting for some days (0 = un-mute).
create or replace function mute_user(p_user uuid, p_days int, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if my_role() is distinct from 'super' then raise exception 'Only the super admin can mute'; end if;
  if p_days <= 0 then
    delete from board_mutes where user_id = p_user;
  else
    insert into board_mutes (user_id, until, reason, muted_by)
    values (p_user, now() + make_interval(days => p_days), p_reason, auth.uid())
    on conflict (user_id) do update set until = excluded.until, reason = excluded.reason, muted_by = excluded.muted_by;
  end if;
end $$;

revoke all on function toggle_metoo(bigint), report_post(text, bigint), mute_user(uuid, int, text) from public, anon;
grant execute on function toggle_metoo(bigint), report_post(text, bigint), mute_user(uuid, int, text),
  board_boss(), board_muted(), my_kulam_name(), question_visible(questions) to authenticated;

-- ---------- Photos: one per question, in the public "photos" bucket -----
drop policy if exists photos_questions_write on storage.objects;
create policy photos_questions_write on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = 'questions'
              and (storage.foldername(name))[2] = auth.uid()::text);
