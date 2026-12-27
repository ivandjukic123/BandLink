begin;

create table public.band_import_quota (
  band_id uuid primary key references public.bands(id) on delete cascade,
  window_started_at timestamptz not null,
  attempts smallint not null check (attempts between 1 and 3)
);
alter table public.band_import_quota enable row level security;
revoke all on public.band_import_quota from public, anon, authenticated;

create function public.bandlink_begin_import(p_band uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare used smallint; request_time timestamptz := clock_timestamp();
begin
  if not exists (select 1 from public.band_members where band_id = p_band and user_id = auth.uid()) then
    raise sqlstate '42501' using message = 'Access denied';
  end if;
  insert into public.band_import_quota as q (band_id, window_started_at, attempts)
  values (p_band, request_time, 1)
  on conflict (band_id) do update
    set attempts = case when q.window_started_at + interval '10 minutes' <= request_time then 1 else q.attempts + 1 end,
        window_started_at = case when q.window_started_at + interval '10 minutes' <= request_time then request_time else q.window_started_at end
    where q.window_started_at + interval '10 minutes' <= request_time or q.attempts < 3
    returning attempts into used;
  if used is null then
    raise sqlstate 'PT429' using message = 'Import limit reached';
  end if;
end;
$$;

create function public.bandlink_import_songs(p_band uuid, p_songs jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  item jsonb;
  song_title text;
  song_artist text;
  inserted integer := 0;
  skipped integer := 0;
begin
  if not exists (select 1 from public.band_members where band_id = p_band and user_id = auth.uid()) then
    raise sqlstate '42501' using message = 'Access denied';
  end if;
  if jsonb_typeof(p_songs) is distinct from 'array' then
    raise sqlstate 'PT400' using message = 'Invalid import list';
  end if;
  if jsonb_array_length(p_songs) not between 1 and 40 then
    raise sqlstate 'PT400' using message = 'Select 1–40 songs';
  end if;

  perform 1 from public.bands where id = p_band for update;
  for item in select value from jsonb_array_elements(p_songs) loop
    if exists (
      select 1 from unnest(array['title','artist','rhythm','key','lyrics']) as field(name)
      where jsonb_typeof(item -> field.name) is distinct from 'string'
    ) then
      raise sqlstate 'PT400' using message = 'Invalid song fields';
    end if;
    song_title := btrim(regexp_replace(item ->> 'title', '[[:space:]]+', ' ', 'g'));
    song_artist := btrim(regexp_replace(item ->> 'artist', '[[:space:]]+', ' ', 'g'));
    if char_length(song_title) not between 1 and 120 or char_length(song_artist) > 120
      or char_length(item ->> 'rhythm') > 60 or char_length(item ->> 'key') > 24
      or char_length(item ->> 'lyrics') > 20000 then
      raise sqlstate 'PT400' using message = 'Invalid song fields';
    end if;

    if exists (
      select 1 from public.band_songs s where s.band_id = p_band
        and lower(btrim(regexp_replace(s.title, '[[:space:]]+', ' ', 'g'))) = lower(song_title)
        and lower(btrim(regexp_replace(s.artist, '[[:space:]]+', ' ', 'g'))) = lower(song_artist)
    ) then
      skipped := skipped + 1;
    else
      perform public.bandlink_save_song(p_band, null, song_title, song_artist, item ->> 'rhythm', item ->> 'key', item ->> 'lyrics');
      inserted := inserted + 1;
    end if;
  end loop;
  return jsonb_build_object('inserted', inserted, 'skipped', skipped);
end;
$$;

revoke execute on function public.bandlink_begin_import(uuid), public.bandlink_import_songs(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.bandlink_begin_import(uuid), public.bandlink_import_songs(uuid,jsonb) to authenticated;
commit;
