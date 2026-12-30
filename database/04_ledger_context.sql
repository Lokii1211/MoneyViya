-- Match the web ledger. Transaction timestamps are UTC without a zone.
create or replace function public.get_user_chat_context(p_phone text, p_query text default '')
returns jsonb language plpgsql stable security invoker set search_path=''
as $$
declare
  ids text[];
  ist timestamp := current_timestamp at time zone 'Asia/Kolkata';
  midnight timestamp := date_trunc('day',ist)-interval '5 hours 30 minutes';
  month_start timestamp := date_trunc('month',ist)-interval '5 hours 30 minutes';
  month_end timestamp := date_trunc('month',ist)+interval '1 month'-interval '5 hours 30 minutes';
  info jsonb;
  sums jsonb;
begin
  if not viya_private.backend_request() or p_phone is null or p_phone !~ '^(91)?[0-9]{10}$' then
    return null;
  end if;
  ids := array[right(p_phone,10),'91'||right(p_phone,10)];
  select jsonb_build_object('name',name,'monthly_income',coalesce(monthly_income,0),
    'daily_budget',coalesce(daily_budget,1000),'preferred_language',language,'currency',currency)
  into strict info from public.users where phone=any(ids) and deleted_at is null;
  select jsonb_build_object(
    'month_expenses',coalesce(sum(amount::numeric) filter(where type='expense'),0),
    'month_income',coalesce(sum(amount::numeric) filter(where type='income'),0),
    'today_expenses',coalesce(sum(amount::numeric) filter(where type='expense'
      and created_at>=midnight and created_at<midnight+interval '1 day'),0))
  into sums from public.transactions where phone=any(ids) and amount>0
    and created_at>=month_start and created_at<month_end;
  return sums || jsonb_build_object(
    'user',info,
    'recent_transactions', (select jsonb_agg(t) from
      (select id,type,amount,category,description,(created_at+interval '5 hours 30 minutes')::date as date
       from public.transactions where phone=any(ids) order by created_at desc,id desc limit 5) t),
    'goals',(select jsonb_agg(g) from
      (select name as title,current_amount,target_amount,deadline from public.goals
       where phone=any(ids) and status='active' order by created_at desc limit 3) g),
    'habits',(select jsonb_agg(h) from
      (select name,current_streak from public.habits where phone=any(ids) order by created_at desc limit 4) h),
    'bills',(select jsonb_agg(b) from
      (select name,amount,due_date from public.bills_and_dues
       where phone=any(ids) and status='pending' order by due_date limit 3) b),
    'lending',(select jsonb_agg(l) from
      (select person_name,amount,type from public.lending
       where user_phone=any(ids) and status='pending' order by due_date limit 3) l));
exception when no_data_found or too_many_rows then return null;
end $$;
revoke all on function public.get_user_chat_context(text,text) from public,authenticated;
grant execute on function public.get_user_chat_context(text,text) to anon;
notify pgrst,'reload schema';
