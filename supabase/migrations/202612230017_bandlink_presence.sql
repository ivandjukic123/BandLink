begin;

create policy bandlink_presence_read on realtime.messages for select to authenticated
using (
  extension = 'presence' and exists (
    select 1 from public.band_members m
    where m.user_id = (select auth.uid())
      and (select realtime.topic()) = 'band-presence:' || m.band_id::text
  )
);

create policy bandlink_presence_write on realtime.messages for insert to authenticated
with check (
  extension = 'presence' and exists (
    select 1 from public.band_members m
    where m.user_id = (select auth.uid())
      and (select realtime.topic()) = 'band-presence:' || m.band_id::text
  )
);

create function public.bandlink_present_profiles(p_band uuid, p_users uuid[])
returns table(user_id uuid, display_name text, avatar text)
language sql stable security definer set search_path = ''
as $$
  select m.user_id, m.display_name, p.avatar
  from public.band_members m
  left join public.band_member_profiles p using (band_id, user_id)
  where m.band_id = p_band
    and m.user_id = any(p_users)
    and exists (
      select 1 from public.band_members own
      where own.band_id = p_band and own.user_id = (select auth.uid())
    );
$$;
revoke all on function public.bandlink_present_profiles(uuid, uuid[]) from public, anon;
grant execute on function public.bandlink_present_profiles(uuid, uuid[]) to authenticated;

commit;
