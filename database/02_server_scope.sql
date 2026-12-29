-- Preparation. Install the SHA-256 fingerprint from the release environment
-- in viya_private.server_access before enabling the restrictive policies.
create schema if not exists viya_private;
revoke all on schema viya_private from public, anon, authenticated;
create table if not exists viya_private.server_access (
  slot text primary key, fingerprint text not null check (length(fingerprint) = 64)
);
revoke all on viya_private.server_access from public, anon, authenticated;
create or replace function viya_private.backend_request() returns boolean
language sql security definer stable set search_path = ''
as $$
  select exists(
    select 1 from viya_private.server_access a where a.slot='production'
      and a.fingerprint = pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(
        nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-viya-server','UTF8')), 'hex')
  )
$$;
revoke all on function viya_private.backend_request() from public;
grant usage on schema viya_private to anon, authenticated;
grant execute on function viya_private.backend_request() to anon, authenticated;

create or replace function public.viya_backend_ready() returns boolean
language sql stable security invoker set search_path = ''
as $$ select viya_private.backend_request() $$;
revoke all on function public.viya_backend_ready() from public;
grant execute on function public.viya_backend_ready() to anon;

create or replace function public.viya_delete_my_account(account_phone text)
returns boolean language plpgsql security invoker set search_path=''
as $$
declare
  item record;
  ids text[];
  affected integer;
begin
  if not viya_private.backend_request() or account_phone is null or account_phone !~ '^[0-9]{10}$' then
    raise exception 'Account verification required';
  end if;
  ids := array[account_phone,'91'||account_phone];
  perform 1 from public.users where phone=any(ids) for update;
  if not found then return false; end if;
  -- Shared organizations need ownership transfer first.
  if exists(select 1 from public.organizations where owner_phone=any(ids)) then
    raise exception 'Transfer organization ownership first';
  end if;
  delete from public.family_connections where owner_phone=any(ids) or member_phone=any(ids);
  delete from public.couples where phone1=any(ids) or phone2=any(ids);
  update public.users set partner_phone=null where partner_phone=any(ids);
  for item in
    select table_name, column_name from information_schema.columns
      where table_schema='public' and column_name in ('phone','user_phone')
        and table_name=any(array['habit_checkins','medicine_checkins','user_challenges',
           'aa_consents','agent_logs','api_keys','audit_logs','bank_accounts','bills_and_dues',
           'calendar_events','chat_history','credit_scores','emails','expenses','financial_goals',
           'fintech_budgets','fintech_holdings','fintech_insights','fintech_transactions','goals',
           'habit_logs','habits','health_logs','holdings','insights','insurance_policies',
           'international_holdings','investment_accounts','investments','journal','kg_edges',
           'lending','meal_logs','meals','medicine_logs','medicines','mfa_backup_codes',
           'notifications','org_members','portfolio_transactions','recurring_patterns','reminders',
           'reviews','sessions','sleep_logs','sms_messages','splits','subscriptions',
           'transaction_rules','transactions','user_reminders','user_xp','viya_memory'])
      order by case when table_name in ('habit_checkins','habit_logs','medicine_checkins','transactions',
                   'fintech_transactions','portfolio_transactions') then 0
               when table_name in ('bank_accounts','investment_accounts') then 2 else 1 end
  loop
    execute format('delete from public.%I where %I = any($1)',item.table_name,item.column_name) using ids;
  end loop;
  delete from public.users where phone=any(ids);
  get diagnostics affected=row_count;
  if affected <> 1 then raise exception 'Account identity needs review'; end if;
  return true;
end $$;
revoke all on function public.viya_delete_my_account(text) from public;
grant execute on function public.viya_delete_my_account(text) to anon;
notify pgrst, 'reload schema';
