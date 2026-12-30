-- Optional daily check-ins and consented product feedback, separate from the ledger.
create table viya_private.daily_checks (
  phone text references public.users(phone) on delete cascade,
  day date not null,
  primary key (phone,day)
);
create table viya_private.product_interest (
  phone text primary key references public.users(phone) on delete cascade,
  plus_choice text check(plus_choice in ('plus_149','lower_price','free')),
  beta_email text check(length(beta_email) between 5 and 254),
  consent_at timestamptz,
  check ((beta_email is null)=(consent_at is null))
);
revoke all on viya_private.daily_checks,viya_private.product_interest from public,anon,authenticated;
alter table viya_private.daily_checks enable row level security;
alter table viya_private.product_interest enable row level security;

create or replace function viya_private.routine(p_phone text,p_action text,p_value text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  owner_id text;
  today date := (statement_timestamp() at time zone 'Asia/Kolkata')::date;
  starts timestamp := today::timestamp - interval '5 hours 30 minutes';
  days jsonb;
  interest jsonb;
begin
  if not viya_private.backend_request() or p_phone is null or p_phone !~ '^[0-9]{10}$' then
    raise exception 'Server access required';
  end if;
  select phone into strict owner_id from public.users
    where phone in (p_phone,'91'||p_phone) and deleted_at is null;
  if p_action in ('no_spend','undo') then
    if p_value is distinct from today::text then raise exception 'Please refresh your day'; end if;
    if p_action='undo' then
      delete from viya_private.daily_checks where phone=owner_id and day=today;
    elsif not exists(select 1 from public.transactions where phone in (p_phone,'91'||p_phone)
      and type='expense' and amount>0 and created_at>=starts and created_at<starts+interval '1 day') then
      insert into viya_private.daily_checks(phone,day) values(owner_id,today) on conflict do nothing;
    end if;
  elsif p_action='plan' and p_value in ('plus_149','lower_price','free') then
    insert into viya_private.product_interest(phone,plus_choice) values(owner_id,p_value)
      on conflict(phone) do update set plus_choice=excluded.plus_choice;
  elsif p_action='join' and p_value ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then
    insert into viya_private.product_interest(phone,beta_email,consent_at)
      values(owner_id,lower(p_value),statement_timestamp())
      on conflict(phone) do update set beta_email=excluded.beta_email,consent_at=excluded.consent_at;
  elsif p_action='leave' then
    update viya_private.product_interest set beta_email=null, consent_at=null where phone=owner_id;
  elsif p_action is distinct from 'read' then raise exception 'Invalid action';
  end if;
  select jsonb_agg(day order by day) into days from viya_private.daily_checks c
    where c.phone=owner_id and c.day between today-6 and today
    and not exists(select 1 from public.transactions t where t.phone in (p_phone,'91'||p_phone)
      and t.type='expense' and t.amount>0 and t.created_at>=c.day::timestamp-interval '5 hours 30 minutes'
      and t.created_at<(c.day+1)::timestamp-interval '5 hours 30 minutes');
  select jsonb_build_object('choice',plus_choice,'joined',beta_email is not null) into interest
    from viya_private.product_interest where phone=owner_id;
  return jsonb_build_object('today',today,'noSpend',coalesce(days,'[]'::jsonb))
    || coalesce(interest,'{"joined":false,"choice":null}'::jsonb);
end $$;
revoke all on function viya_private.routine(text,text,text) from public,authenticated;
grant execute on function viya_private.routine(text,text,text) to anon;
create or replace function public.viya_routine(p_phone text,p_action text,p_value text default null)
returns jsonb language sql security invoker set search_path='' as $$
  select viya_private.routine(p_phone,p_action,p_value)
$$;
revoke all on function public.viya_routine(text,text,text) from public,authenticated;
grant execute on function public.viya_routine(text,text,text) to anon;
notify pgrst,'reload schema';
