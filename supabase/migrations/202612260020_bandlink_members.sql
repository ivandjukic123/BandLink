begin;

create function public.bandlink_members(p_band uuid)
returns table(user_id uuid, display_name text, musical_role text, avatar text, role text)
language sql stable security definer set search_path = ''
as $$
  select m.user_id, m.display_name,
    coalesce(p.musical_role, case when m.role = 'owner' then 'Pjevač' else '' end),
    p.avatar, m.role
  from public.band_members m
  left join public.band_member_profiles p using (band_id, user_id)
  where m.band_id = p_band
    and exists (select 1 from public.band_members own
      where own.band_id = p_band and own.user_id = (select auth.uid()))
  order by m.user_id = (select auth.uid()) desc, lower(m.display_name), m.user_id;
$$;

create function public.bandlink_remove_member(p_band uuid, p_user uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.band_members
    where band_id = p_band and user_id = auth.uid() and role = 'owner'
    for update;
  if not found or p_user is null or p_user = auth.uid() then
    raise sqlstate '42501' using message = 'Access denied';
  end if;
  delete from public.band_members
    where band_id = p_band and user_id = p_user and role = 'member';
  return found;
end;
$$;

revoke all on function public.bandlink_members(uuid), public.bandlink_remove_member(uuid,uuid)
  from public, anon, authenticated;
grant execute on function public.bandlink_members(uuid), public.bandlink_remove_member(uuid,uuid)
  to authenticated;

commit;
