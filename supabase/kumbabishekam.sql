-- Kumbabishekam countdown & fund progress (home page card).
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.

-- Village-wide totals only (no names), so every signed-in person can see
-- how the fund is growing.
create or replace function kumba_fund() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'new_tax',       coalesce(sum(new_tax), 0),
    'new_paid',      coalesce(sum(new_paid), 0),
    'old_tax',       coalesce(sum(old_tax), 0),
    'old_paid',      coalesce(sum(old_paid), 0),
    'families',      count(*) filter (where new_tax > 0),
    'families_paid', count(*) filter (where new_tax > 0 and new_pending <= 0),
    'families_partly', count(*) filter (where new_tax > 0 and new_pending > 0 and new_paid > 0),
    'families_unpaid', count(*) filter (where new_tax > 0 and new_pending > 0 and new_paid <= 0),
    'donations',     (select coalesce(sum(amount), 0) from donations),
    'donors',        (select count(*) from donations),
    'today',         (select coalesce(sum(amount), 0) from payments where paid_on = current_date)
                   + (select coalesce(sum(amount), 0) from old_payments where paid_on = current_date)
                   + (select coalesce(sum(amount), 0) from donations where paid_on = current_date)
  )
  from member_summary where active
$$;
revoke all on function kumba_fund() from anon, public;
grant execute on function kumba_fund() to authenticated;

-- Card settings (the super admin can change these from the card's ✏️ button).
insert into settings (key, value) values
  ('kumbabishekam', '{"enabled":true,"date":"2027-03-18","time":"06:00","target":null,"donations":true,"oldTax":true,"showAmounts":true}')
on conflict (key) do nothing;
