-- Operator-only aggregate. Cohort rates are estimates for retained accounts.
with cohort as (
 select right(phone,10) as account, created_at as joined
 from public.users where deleted_at is null and phone !~ '^0'
), events as (
 select right(phone,10) as account, created_at as logged
 from public.transactions where amount>0 and type='expense'
), activity as (
 select c.account, c.joined,
   bool_or(e.logged>=c.joined and e.logged<c.joined+interval '24 hours') activated,
   bool_or(e.logged>=c.joined+interval '7 days' and e.logged<c.joined+interval '14 days') returned,
   bool_or(e.logged>=(now() at time zone 'UTC')-interval '30 days') active_30d
 from cohort c left join events e using(account) group by c.account,c.joined
)
select count(*) as accounts,count(*) filter(where activated) as logged_24h,
 count(*) filter(where joined<=(now() at time zone 'UTC')-interval '14 days' and activated) as mature_activated,
 count(*) filter(where joined<=(now() at time zone 'UTC')-interval '14 days' and activated and returned) as week_two,
 count(*) filter(where active_30d) as active_30d from activity;

-- One current response per account. Tester email count is distinct, unverified and opt-in only.
select count(distinct lower(beta_email)) filter(where consent_at is not null) as interested_in_android,
 count(*) filter(where plus_choice='plus_149') as consider_149,
 count(*) filter(where plus_choice='lower_price') as lower_price,
 count(*) filter(where plus_choice='free') as prefer_free
from viya_private.product_interest where right(phone,10) !~ '^0';

-- Distinct days checked during the first seven India calendar days, including zero-spend days.
with cohort as (
 select right(phone,10) as account,(created_at+interval '5 hours 30 minutes')::date as joined
 from public.users where deleted_at is null and right(phone,10) !~ '^0'
), days as (
 select right(phone,10) as account,(created_at+interval '5 hours 30 minutes')::date as day
 from public.transactions where amount>0 and type='expense'
 union
 select right(phone,10),day from viya_private.daily_checks
), totals as (
 select c.account,count(d.day) as tracked from cohort c left join days d
 on d.account=c.account and d.day>=c.joined and d.day<c.joined+7
 where c.joined <= (now() at time zone 'Asia/Kolkata')::date-7 group by c.account
)
select count(*) as mature_accounts,count(*) filter(where tracked>=3) as tracked_three_days from totals;
