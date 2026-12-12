-- Births and deaths in the village (பிறப்பு / இறப்பு) with theettu (தீட்டு) days.
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
--
-- • Everyone signed in can see them (a notice for the whole village).
-- • super / admin can add for anyone; a collector can add for families in their own kulams.
-- • The person who added it, or super / admin, can edit or delete it.
-- • Adding one also puts a notice in the running ticker (removed again if the entry is deleted).
-- • Theettu days are set by the super admin in settings key 'theettu'
--   (defaults: death 16 days, birth 10 days, for the family only).
-- • Every add / edit / delete is kept in the change history (audit_log).

create table if not exists life_events (
  id              bigint generated always as identity primary key,
  kind            text not null check (kind in ('death', 'birth')),
  person_name     text not null check (length(trim(person_name)) > 0),
  -- the family (member / house) this belongs to; optional
  member_id       uuid references members(id) on delete set null,
  -- true when the person who died is the member himself / herself
  is_member       boolean not null default false,
  kulam_id        int references kulams(id),
  -- copied from the member when saved, so everyone can read them
  family_label    text,
  kulam_name      text,
  event_date      date not null,
  event_time      time,                      -- birth time (for the star) / time of death (for the thithi)
  gender          text check (gender in ('male', 'female')),
  age             int check (age between 0 and 130),
  relation        text,                      -- e.g. "son of", "wife of"
  notes           text check (length(notes) <= 1000),
  theettu_days    int check (theettu_days between 0 and 60),  -- null = use the default
  show_notice     boolean not null default true,
  announcement_id uuid references announcements(id) on delete set null,
  added_by        uuid default auth.uid(),
  added_by_name   text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists life_events_date_idx on life_events (event_date desc);
create index if not exists life_events_member_idx on life_events (member_id);

alter table life_events enable row level security;

create or replace function can_add_life_event(k int) returns boolean
language sql stable as $$
  select my_role() in ('super', 'admin') or (k is not null and can_collect_kulam(k))
$$;

drop policy if exists life_read on life_events;
create policy life_read on life_events for select to authenticated using (true);
drop policy if exists life_add on life_events;
create policy life_add on life_events for insert to authenticated
  with check (can_add_life_event(kulam_id));
drop policy if exists life_edit on life_events;
create policy life_edit on life_events for update to authenticated
  using (added_by = auth.uid() or my_role() in ('super', 'admin'))
  with check (can_add_life_event(kulam_id));
drop policy if exists life_remove on life_events;
create policy life_remove on life_events for delete to authenticated
  using (added_by = auth.uid() or my_role() in ('super', 'admin'));

grant select, insert, update, delete on life_events to authenticated;

-- Fill in family / kulam / who added it, and keep the ticker notice in step.
create or replace function life_events_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m members;
  msg text;
  days int;
  cfg jsonb;
begin
  if new.member_id is not null then
    select * into m from members where id = new.member_id;
    new.kulam_id := m.kulam_id;
    new.family_label := m.name || coalesce(' (' || nullif(m.ref_name, '') || ')', '') || ' · ' || m.ref_number;
  else
    new.is_member := false;
    new.family_label := null;
  end if;
  new.kulam_name := (select name from kulams where id = new.kulam_id);
  if TG_OP = 'INSERT' then
    new.added_by := auth.uid();
    new.added_by_name := (select coalesce(display_name, phone) from profiles where user_id = auth.uid());
  else
    new.added_by := old.added_by;
    new.added_by_name := old.added_by_name;
    new.created_at := old.created_at;
    new.announcement_id := old.announcement_id;
  end if;
  new.updated_at := now();

  -- ticker notice
  begin cfg := (select value::jsonb from settings where key = 'theettu'); exception when others then cfg := null; end;
  days := coalesce(new.theettu_days, (cfg ->> new.kind)::int, case when new.kind = 'death' then 16 else 10 end);
  if new.kind = 'death' then
    msg := 'ஆழ்ந்த இரங்கல் — ' || new.person_name || coalesce(' (' || new.age || ' வயது)', '')
             || coalesce(', ' || new.kulam_name || ' குலம்', '') || ' அவர்கள் ' || to_char(new.event_date, 'DD/MM/YYYY') || ' அன்று இறைவனடி சேர்ந்தார்.';
  else
    msg := 'நல்வரவு — ' || coalesce(nullif(new.family_label, '') || ' குடும்பத்தில் ', '') || 'புதிய '
             || case new.gender when 'male' then 'ஆண் ' when 'female' then 'பெண் ' else '' end || 'குழந்தை பிறந்துள்ளது. வாழ்த்துகள்!';
  end if;
  if new.show_notice then
    if new.announcement_id is null then
      insert into announcements (title, emoji, kind, show_ticker, starts_on, ends_on, created_by)
        values (msg, case when new.kind = 'death' then '⚱️' else '👶' end, 'info', true,
                least(new.event_date, current_date), new.event_date + greatest(days, 3), auth.uid())
        returning id into new.announcement_id;
    else
      update announcements set title = msg, ends_on = new.event_date + greatest(days, 3) where id = new.announcement_id;
    end if;
  elsif new.announcement_id is not null then
    delete from announcements where id = new.announcement_id;
    new.announcement_id := null;
  end if;
  return new;
end $$;
drop trigger if exists life_events_guard on life_events;
create trigger life_events_guard before insert or update on life_events
  for each row execute function life_events_guard();

create or replace function life_events_cleanup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.announcement_id is not null then delete from announcements where id = old.announcement_id; end if;
  return old;
end $$;
drop trigger if exists life_events_cleanup on life_events;
create trigger life_events_cleanup after delete on life_events
  for each row execute function life_events_cleanup();

drop trigger if exists audit_life_events on life_events;
create trigger audit_life_events after insert or update or delete on life_events
  for each row execute function audit_trigger();

-- Default theettu days (the super admin can change them in the app).
insert into settings (key, value) values ('theettu', '{"death":16,"birth":10,"scope":"family"}')
  on conflict (key) do nothing;
