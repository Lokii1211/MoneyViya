-- Count distinct accounts per registration path and India date.
-- No invitation sender, password, email, ledger amounts or phone numbers in output.
with cohorts as (
  select right(phone,10) as uid, coalesce(signup_source,'unattributed') as source,
    (created_at + interval '330 minutes')::date as day_zero
  from public.users
  where deleted_at is null and right(phone,10) !~ '^0'
), events as (
  select right(phone,10) uid,(created_at + interval '330 minutes')::date as day
    from public.transactions where type='expense' and amount>0
  union
  select right(phone,10),day from viya_private.daily_checks
), habits as (
  select c.uid,c.source,c.day_zero,
    count(e.day) filter(where e.day<=c.day_zero+6) as week_days,
    bool_or(e.day=c.day_zero) as day_zero_check,
    bool_or(e.day=c.day_zero+1) as day_one_check,
    bool_or(e.day=c.day_zero+7) as day_seven_check
  from cohorts c left join events e on e.uid=c.uid and e.day between c.day_zero and c.day_zero+7
  group by c.uid,c.source,c.day_zero
), summary as (
  select h.*,(now() at time zone 'Asia/Kolkata')::date-h.day_zero as age_days,
    p.plus_choice,p.consent_at is not null as opted_in
  from habits h left join viya_private.product_interest p on right(p.phone,10)=h.uid
)
select day_zero as signup_ist,source,count(*) signups,
  count(*) filter(where day_zero_check) as started,
  count(*) filter(where age_days>=2) as d1_eligible,
  count(*) filter(where age_days>=2 and day_one_check) as returned_d1,
  count(*) filter(where age_days>=7) as full_week,
  count(*) filter(where age_days>=7 and week_days>=3) as tracked_three,
  count(*) filter(where age_days>=8) as d7_eligible,
  count(*) filter(where age_days>=8 and day_seven_check) as returned_d7,
  count(*) filter(where plus_choice is not null) as survey_responses,
  count(*) filter(where plus_choice='plus_149') as interested_in_plus,
  count(*) filter(where opted_in) as tester_accounts
from summary group by day_zero,source order by day_zero desc,source;
