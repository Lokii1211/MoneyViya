-- Apply only after the production readiness check passes.
do $$
declare t record;
begin
  if not exists (select 1 from viya_private.server_access where slot='production') then
    raise exception 'Configure the server fingerprint first';
  end if;
  for t in select tablename from pg_tables where schemaname='public' loop
    if not exists (select 1 from pg_policies where schemaname='public' and tablename=t.tablename and policyname='viya_server_required') then
      execute format('alter table public.%I enable row level security', t.tablename);
      execute format('create policy viya_server_required on public.%I as restrictive for all to anon, authenticated using ((select viya_private.backend_request())) with check ((select viya_private.backend_request()))',t.tablename);
    end if;
  end loop;
end $$;
-- The context reader must observe caller policies as well.
alter function public.get_user_chat_context(text,text) security invoker;
notify pgrst, 'reload schema';
