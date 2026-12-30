-- Rotate the session marker whenever the password changes.
set local lock_timeout = '2s';
alter table public.users add column if not exists session_epoch uuid not null default gen_random_uuid();
create or replace function viya_private.refresh_epoch() returns trigger language plpgsql set search_path='' as $$
begin
  if new.password_hash is distinct from old.password_hash or new.deleted_at is distinct from old.deleted_at then
    new.session_epoch := gen_random_uuid();
  end if;
  return new;
end $$;
create or replace trigger viya_refresh_epoch before update of password_hash,deleted_at on public.users
for each row execute function viya_private.refresh_epoch();
notify pgrst,'reload schema';
