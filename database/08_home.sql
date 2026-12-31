-- The goal amounts already fit two decimals. Refuse any lossy conversion.
set local lock_timeout = '3s';
do $$ begin
 if exists(select 1 from public.goals where current_amount::text::numeric <> round(current_amount::text::numeric,2) or target_amount::text::numeric <> round(target_amount::text::numeric,2)) then
   raise exception 'Check goal precision before migration';
 end if;
end $$;
alter table public.goals
 alter column current_amount type numeric(14,2) using current_amount::text::numeric,
 alter column target_amount type numeric(14,2) using target_amount::text::numeric;
-- Single read for the signed-in home screen. All viewer data stays under RLS.
create index if not exists viya_txn_recent on public.transactions(phone,created_at desc,id desc);
create index if not exists viya_habit_day on public.habit_checkins(phone,checked_date,habit_id);
create or replace function public.viya_home(p_phone text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
 ids text[]:=array[p_phone,'91'||p_phone];
 today date:=(statement_timestamp() at time zone 'Asia/Kolkata')::date;
 starts timestamp:=least(date_trunc('month',today::timestamp), (today-6)::timestamp)-interval '5 hours 30 minutes';
 ends timestamp:=(today+1)::timestamp-interval '5 hours 30 minutes';
 profile jsonb;
begin
 if not viya_private.backend_request() or p_phone is null or p_phone !~ '^[0-9]{10}$' then
   raise exception 'Server access required';
 end if;
 select jsonb_build_object('name',name,'daily_budget',daily_budget) into strict profile
   from public.users where phone=any(ids) and deleted_at is null;
 return profile || jsonb_build_object(
   'routine',public.viya_routine(p_phone,'read',null),
   'daily',array(select jsonb_build_object('date',day,'type',type,'paise',sum(round(amount*100)))
     from (select (created_at+interval '5 hours 30 minutes')::date as day,type,amount
       from public.transactions where phone=any(ids) and created_at>=starts and created_at<ends
       and type in ('expense','income') and amount>0) x group by day,type),
   'recent_transactions',array(select jsonb_build_object('id',id,'type',type,'amount',amount,'category',category,'description',left(description,120))
     from public.transactions where phone=any(ids) order by created_at desc,id desc limit 12),
   'habits',array(select jsonb_build_object('current_streak',current_streak,
     'done',exists(select 1 from public.habit_checkins c where c.phone=any(ids) and c.habit_id=h.id and c.checked_date=today))
     from public.habits h where h.phone=any(ids)),
   'goals',array(select jsonb_build_object('id',id,'name',name,'icon',icon,'target_amount',target_amount,
     'current_amount',current_amount,'deadline',deadline) from public.goals
     where phone=any(ids) and status='active' order by deadline nulls last,id),
   'bills',array(select jsonb_build_object('name',name,'bill_type',bill_type,'amount',amount,'status',status,'due_date',due_date)
     from public.bills_and_dues where phone=any(ids) and status is distinct from 'paid' order by due_date),
   'reminders',array(select jsonb_build_object('title',title,'freq',freq,'weekday',weekday,'month_date',month_date,
     'fire_date',fire_date,'enabled',enabled,'time',time) from public.user_reminders where phone=any(ids) and enabled order by time));
end $$;
revoke all on function public.viya_home(text) from public,authenticated;
grant execute on function public.viya_home(text) to anon;
notify pgrst,'reload schema';
