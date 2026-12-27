begin;

create function public.bandlink_rename_repertoire(p_repertoire uuid, p_name text)
returns void language plpgsql security definer set search_path='' as $$
declare clean text:=btrim(regexp_replace(coalesce(p_name,''),'[[:space:]]+',' ','g'));
begin
  if char_length(clean) not between 1 and 100 then
    raise sqlstate 'PT400' using message='Invalid repertoire name';
  end if;
  update public.band_repertoires r set name=clean where r.id=p_repertoire
    and exists(select 1 from public.band_members m where m.band_id=r.band_id and m.user_id=auth.uid());
  if not found then raise sqlstate '42501' using message='Access denied'; end if;
exception when unique_violation then
  raise sqlstate 'PT409' using message='Repertoire name already exists';
end;
$$;

create function public.bandlink_delete_repertoire_song(p_repertoire uuid, p_song uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not exists (
    select 1 from public.band_repertoires r join public.band_members m on m.band_id=r.band_id
    where r.id=p_repertoire and m.user_id=auth.uid()
  ) then raise sqlstate '42501' using message='Access denied'; end if;
  delete from public.band_songs where repertoire_id=p_repertoire and id=p_song;
end;
$$;

create or replace function public.bandlink_begin_import(p_band uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
  used smallint;
  request_time timestamptz:=clock_timestamp();
  cutoff timestamptz:=request_time - interval '1 minute';
begin
  if not exists (select 1 from public.band_members where band_id=p_band and user_id=auth.uid()) then
    raise sqlstate '42501' using message='Access denied';
  end if;
  insert into public.band_import_quota as q (band_id,window_started_at,attempts)
  values (p_band,request_time,1)
  on conflict (band_id) do update
    set attempts=case when q.window_started_at<=cutoff then 1 else q.attempts+1 end,
        window_started_at=case when q.window_started_at<=cutoff then request_time else q.window_started_at end
    where q.window_started_at<=cutoff or q.attempts<3
    returning attempts into used;
  if used is null then raise sqlstate 'PT429' using message='Import limit reached'; end if;
end;
$$;

revoke execute on function public.bandlink_rename_repertoire(uuid,text), public.bandlink_delete_repertoire_song(uuid,uuid)
  from public, anon, authenticated;
grant execute on function public.bandlink_rename_repertoire(uuid,text), public.bandlink_delete_repertoire_song(uuid,uuid) to authenticated;
commit;
