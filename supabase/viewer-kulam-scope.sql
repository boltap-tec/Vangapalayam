-- Viewer: whole village (no kulams set) or only selected kulams.
-- Run once in Supabase → SQL Editor (already included in schema.sql).
create or replace function can_see_kulam(k int) returns boolean
language sql stable as $$
  select my_role() in ('super','admin')
      or (my_role() = 'viewer' and (cardinality(my_kulams()) = 0 or k = any(my_kulams())))
      or (my_role() = 'collector' and k = any(my_kulams()))
$$;

drop policy if exists donations_read on donations;
create policy donations_read on donations for select to authenticated
  using (my_role() in ('super','admin') or (my_role() = 'viewer' and cardinality(my_kulams()) = 0) or phone = my_phone());
