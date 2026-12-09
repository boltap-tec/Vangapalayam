  -- Login history: who signed in, when, and from what device.
  -- Run once in Supabase → SQL Editor → New query → paste → Run.
  -- Safe to run again.
  --
  -- Like the change history (audit_log), rows are permanent: nobody can edit
  -- or delete them. Only the Super admin can read them.
  
  create table if not exists login_log (
    id           bigint generated always as identity primary key,
    user_id      uuid not null,
    phone        text,
    display_name text,
    role         app_role,
    device       text,
    logged_in_at timestamptz not null default now()
  );
  create index if not exists login_log_time on login_log (logged_in_at desc);
  
  alter table login_log enable row level security;
  
  drop policy if exists login_log_read on login_log;
  create policy login_log_read on login_log for select to authenticated
    using (my_role() = 'super');
  
  -- Nobody writes directly; the app calls log_login() right after a sign-in,
  -- which records the caller's own details (so no one can log someone else).
  revoke insert, update, delete, truncate on login_log from anon, authenticated;
-- Read access for signed-in users; the policy above still limits it to super.
grant select on login_log to authenticated;
  
  create or replace function log_login(p_device text default null) returns void
  language plpgsql security definer set search_path = public as $$
  begin
    if auth.uid() is null then return; end if;
    insert into login_log (user_id, phone, display_name, role, device)
    select auth.uid(), p.phone, p.display_name, p.role, left(p_device, 120)
    from profiles p where p.user_id = auth.uid();
  end $$;
  revoke all on function log_login(text) from public, anon;
  grant execute on function log_login(text) to authenticated;
  
  -- Permanent: block edits and deletes (reuses the change-history guard).
  drop trigger if exists login_log_lock on login_log;
  create trigger login_log_lock before update or delete on login_log
    for each row execute function audit_log_readonly();
  drop trigger if exists login_log_lock_truncate on login_log;
  create trigger login_log_lock_truncate before truncate on login_log
    for each statement execute function audit_log_readonly();
