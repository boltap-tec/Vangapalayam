-- Login history: also record when an already signed-in person opens the app.
-- (People who stay signed in never see the login page, so before this they
-- never appeared in the login history.)
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.

alter table login_log add column if not exists kind text not null default 'login';

create or replace function log_login(p_device text default null, p_kind text default 'login') returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  insert into login_log (user_id, phone, display_name, role, device, kind)
  select auth.uid(), p.phone, p.display_name, p.role, left(p_device, 120),
         case when p_kind = 'open' then 'open' else 'login' end
  from profiles p where p.user_id = auth.uid();
end $$;
-- the old one-argument version is replaced by the one above
drop function if exists log_login(text);
revoke all on function log_login(text, text) from public, anon;
grant execute on function log_login(text, text) to authenticated;
