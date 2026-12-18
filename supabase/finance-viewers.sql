-- Money totals only for permitted people.
-- The super admin picks who may see village-wide totals on /settings
-- ("Who can see money totals"); that list is stored in settings.finance_viewers.
-- Everyone else now gets no money figures from these functions at all —
-- only the % and family counts.
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.

-- Is the signed-in person allowed to see money totals?
create or replace function can_see_finance() returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  v jsonb;
begin
  if my_role() = 'super' then
    return true;
  end if;
  begin
    select value::jsonb into v from settings where key = 'finance_viewers';
  exception when others then
    return false;
  end;
  return coalesce(jsonb_typeof(v) = 'array' and v ? auth.uid()::text, false);
end $$;
revoke all on function can_see_finance() from anon, public;
grant execute on function can_see_finance() to authenticated;

insert into settings (key, value) values ('finance_viewers', '[]')
on conflict (key) do nothing;

-- Home-page temple fund card. The % is worked out here (using the card's
-- target / old-tax / donation choices) so it can be shown without the amounts.
create or replace function kumba_fund() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  ok boolean := can_see_finance();
  cfg jsonb;
  s record;
  don numeric;
  donors int;
  today numeric;
  collected numeric;
  target numeric;
begin
  begin
    select value::jsonb into cfg from settings where key = 'kumbabishekam';
  exception when others then
    cfg := '{}';
  end;
  cfg := coalesce(cfg, '{}');

  select coalesce(sum(new_tax), 0) as new_tax, coalesce(sum(new_paid), 0) as new_paid,
         coalesce(sum(old_tax), 0) as old_tax, coalesce(sum(old_paid), 0) as old_paid,
         count(*) filter (where new_tax > 0) as families,
         count(*) filter (where new_tax > 0 and new_pending <= 0) as families_paid,
         count(*) filter (where new_tax > 0 and new_pending > 0 and new_paid > 0) as families_partly,
         count(*) filter (where new_tax > 0 and new_pending > 0 and new_paid <= 0) as families_unpaid
    into s
    from member_summary where active;
  select coalesce(sum(amount), 0), count(*) into don, donors from donations;
  today := (select coalesce(sum(amount), 0) from payments where paid_on = current_date)
         + (select coalesce(sum(amount), 0) from old_payments where paid_on = current_date)
         + (select coalesce(sum(amount), 0) from donations where paid_on = current_date);

  collected := s.new_paid
             + case when coalesce((cfg->>'oldTax')::boolean, true) then s.old_paid else 0 end
             + case when coalesce((cfg->>'donations')::boolean, true) then don else 0 end;
  target := coalesce(nullif((cfg->>'target')::numeric, 0),
                     s.new_tax + case when coalesce((cfg->>'oldTax')::boolean, true) then s.old_tax else 0 end);

  return json_build_object(
    'hidden',          not ok,
    'pct',             case when target > 0 then round(100 * collected / target) else 0 end,
    'families',        s.families,
    'families_paid',   s.families_paid,
    'families_partly', s.families_partly,
    'families_unpaid', s.families_unpaid,
    'new_tax',   case when ok then s.new_tax end,
    'new_paid',  case when ok then s.new_paid end,
    'old_tax',   case when ok then s.old_tax end,
    'old_paid',  case when ok then s.old_paid end,
    'donations', case when ok then don end,
    'donors',    case when ok then donors end,
    'today',     case when ok then today end
  );
end $$;
revoke all on function kumba_fund() from anon, public;
grant execute on function kumba_fund() to authenticated;

-- Staff home screen: today / week / by payment mode — nothing unless permitted.
create or replace function dashboard_totals()
returns json
language sql
stable
security invoker
set search_path = public
as $$
  with p as (
    select amount, mode, paid_on from payments where can_see_finance()
  ),
  today as (select (now() at time zone 'Asia/Kolkata')::date as d)
  select json_build_object(
    'hidden', not can_see_finance(),
    'today', coalesce((select sum(amount) from p, today where paid_on = today.d), 0),
    'week',  coalesce((select sum(amount) from p, today where paid_on between today.d - 6 and today.d), 0),
    'modes', json_build_object(
      'Cash',    coalesce((select sum(amount) from p where mode = 'Cash'), 0),
      'Account', coalesce((select sum(amount) from p where mode = 'Account'), 0),
      'UPI',     coalesce((select sum(amount) from p where mode = 'UPI'), 0)
    )
  );
$$;
grant execute on function dashboard_totals() to authenticated;

-- Older village-progress function: money columns only for permitted people.
drop function if exists village_progress();
create function village_progress()
returns table(total_tax numeric, paid numeric, pct int, today numeric, families_paid int, families int, old_pending numeric)
language sql stable security definer set search_path = public as $$
  select case when can_see_finance() then sum(new_tax) end,
         case when can_see_finance() then sum(new_paid) end,
         case when sum(new_tax) > 0 then round(100 * sum(new_paid) / sum(new_tax))::int else 0 end,
         case when can_see_finance() then (select coalesce(sum(amount),0) from payments where paid_on = current_date) end,
         count(*) filter (where new_pending <= 0 and new_tax > 0)::int,
         count(*)::int,
         case when can_see_finance() then sum(greatest(old_pending, 0)) end
  from member_summary where active
$$;
revoke all on function village_progress() from anon, public;
grant execute on function village_progress() to authenticated;
