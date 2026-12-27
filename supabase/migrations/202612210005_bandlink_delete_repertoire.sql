begin;

create function public.bandlink_delete_repertoire(p_repertoire uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
  band uuid;
  removed_main boolean;
begin
  select r.band_id into band from public.band_repertoires r
    join public.band_members m on m.band_id=r.band_id
    where r.id=p_repertoire and m.user_id=auth.uid() and m.role='owner';
  if not found then raise sqlstate '42501' using message='Access denied'; end if;

  perform 1 from public.bands where id=band for update;
  delete from public.band_repertoires where id=p_repertoire returning is_main into removed_main;
  if removed_main then
    update public.band_repertoires set is_main=true where id=(
      select id from public.band_repertoires where band_id=band order by created_at,id limit 1
    );
  end if;
end;
$$;

-- A concurrent removal may happen while a caller waits for the band's lock.
create or replace function public.bandlink_set_main_repertoire(p_repertoire uuid)
returns void language plpgsql security definer set search_path='' as $$
declare band uuid;
begin
  select r.band_id into band from public.band_repertoires r join public.band_members m on m.band_id=r.band_id
    where r.id=p_repertoire and m.user_id=auth.uid();
  if not found then raise sqlstate '42501' using message='Access denied'; end if;
  perform 1 from public.bands where id=band for update;
  if not exists(select 1 from public.band_repertoires where id=p_repertoire) then
    raise sqlstate 'PT404' using message='Repertoire not found';
  end if;
  update public.band_repertoires set is_main=false where band_id=band and is_main and id<>p_repertoire;
  update public.band_repertoires set is_main=true where id=p_repertoire and not is_main;
end;
$$;

revoke execute on function public.bandlink_delete_repertoire(uuid) from public, anon, authenticated;
grant execute on function public.bandlink_delete_repertoire(uuid) to authenticated;
commit;
