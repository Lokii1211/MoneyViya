-- Reserve one live invitation per pair and type, even for simultaneous reciprocal requests.
create unique index if not exists viya_live_connection_pair
on public.family_connections
(least(owner_phone,member_phone), greatest(owner_phone,member_phone),
 (case when connection_type='family' or lower(relation)<>'friend' then 'family' else 'friend' end))
where status in ('pending','accepted');
