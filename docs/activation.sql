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
