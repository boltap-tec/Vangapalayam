-- Optional: removes the old births & deaths register (no longer used by the app).
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
-- Any notices it had put in the ticker are removed too.
do $$ begin
  if to_regclass('public.life_events') is not null then
    delete from announcements where id in (select announcement_id from life_events where announcement_id is not null);
  end if;
end $$;
drop table if exists life_events cascade;
drop function if exists life_events_guard() cascade;
drop function if exists life_events_cleanup() cascade;
drop function if exists can_add_life_event(int) cascade;
delete from settings where key = 'theettu';
