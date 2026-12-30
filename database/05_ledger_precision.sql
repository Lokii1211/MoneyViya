-- Avoid rounding paise to a binary float. Abort if a historical balance would change.
set local lock_timeout = '2s';
do $$
begin
  if exists(select 1 from public.transactions where amount::text::numeric<>round(amount::text::numeric,2))
    then raise exception 'Review fractional paise before converting'; end if;
end $$;
alter table public.transactions alter column amount type numeric(16,2) using amount::text::numeric;
notify pgrst,'reload schema';
