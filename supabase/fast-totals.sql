-- Fast totals for the staff home screen and Reports.
-- Adds up payments inside the database, so the app no longer downloads every
-- payment just to show a few totals.
-- Run once in Supabase → SQL Editor → New query → paste → Run. Safe to run again.
--
-- Both functions are "security invoker": they run with the signed-in person's own
-- access, so the payments row security still applies (a collector or a kulam-scoped
-- viewer only gets totals for the kulams they can see).

-- Home screen: today, last 7 days, and all-time totals by payment mode.
create or replace function dashboard_totals()
returns json
language sql
stable
security invoker
set search_path = public
as $$
  with p as (
    select amount, mode, paid_on from payments
  ),
  today as (select (now() at time zone 'Asia/Kolkata')::date as d)
  select json_build_object(
    'today', coalesce((select sum(amount) from p, today where paid_on = today.d), 0),
    'week',  coalesce((select sum(amount) from p, today where paid_on between today.d - 6 and today.d), 0),
    'modes', json_build_object(
      'Cash',    coalesce((select sum(amount) from p where mode = 'Cash'), 0),
      'Account', coalesce((select sum(amount) from p where mode = 'Account'), 0),
      'UPI',     coalesce((select sum(amount) from p where mode = 'UPI'), 0)
    )
  );
$$;

-- Reports: collection between two dates (either may be null), optionally for one kulam.
create or replace function report_totals(p_from date default null, p_to date default null, p_kulam int default null)
returns json
language sql
stable
security invoker
set search_path = public
as $$
  with ps as (
    select p.amount, p.mode, p.paid_on, p.member_id,
           coalesce(pr.display_name, pr.phone, p.collector_label) as collector
    from payments p
    join members m on m.id = p.member_id
    left join profiles pr on pr.user_id = p.collected_by
    where (p_from is null or p.paid_on >= p_from)
      and (p_to is null or p.paid_on <= p_to)
      and (p_kulam is null or m.kulam_id = p_kulam)
  )
  select json_build_object(
    'total',    coalesce((select sum(amount) from ps), 0),
    'receipts', (select count(*) from ps),
    'payers',   (select count(distinct member_id) from ps),
    'first',    (select min(paid_on) from ps),
    'modes', json_build_object(
      'Cash',    coalesce((select sum(amount) from ps where mode = 'Cash'), 0),
      'Account', coalesce((select sum(amount) from ps where mode = 'Account'), 0),
      'UPI',     coalesce((select sum(amount) from ps where mode = 'UPI'), 0)
    ),
    'monthly', coalesce((
      select json_agg(json_build_object('month', month, 'mode', mode, 'amount', amount) order by month)
      from (select to_char(paid_on, 'YYYY-MM') as month, mode, sum(amount) as amount from ps group by 1, 2) x
    ), '[]'::json),
    'collectors', coalesce((
      select json_agg(json_build_object('name', collector, 'amount', amount, 'count', n) order by amount desc)
      from (select collector, sum(amount) as amount, count(*) as n from ps group by collector) c
    ), '[]'::json)
  );
$$;

grant execute on function dashboard_totals() to authenticated;
grant execute on function report_totals(date, date, int) to authenticated;
