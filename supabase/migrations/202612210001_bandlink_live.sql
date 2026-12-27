begin;

create table public.bands (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  name text not null check (char_length(btrim(name)) between 1 and 120)
);

create table public.band_members (
  band_id uuid not null references public.bands(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  role text not null default 'member' check (role in ('owner', 'member')),
  primary key (band_id, user_id)
);
create index band_members_user on public.band_members(user_id, band_id);

create table public.performances (
  id uuid primary key default gen_random_uuid(),
  band_id uuid not null references public.bands(id) on delete cascade,
  venue text not null check (char_length(btrim(venue)) between 1 and 120),
  started_at timestamptz not null default now(),
  ended_at timestamptz check (ended_at >= started_at),
  unique (id, band_id)
);
create unique index one_active_performance on public.performances(band_id) where ended_at is null;

create table public.band_songs (
  id uuid primary key default gen_random_uuid(),
  band_id uuid not null references public.bands(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  artist text not null default '',
  rhythm text not null default 'Nerazvrstano',
  key text not null default '',
  lyrics text not null default ''
);
create index band_songs_band on public.band_songs(band_id);

create table public.song_requests (
  id uuid primary key default gen_random_uuid(),
  band_id uuid not null,
  performance_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  source text not null default 'Online' check (source in ('Online', 'Uživo')),
  status text not null default 'new' check (status in ('new', 'accepted', 'played', 'rejected')),
  created_at timestamptz not null default now(),
  foreign key (performance_id, band_id) references public.performances(id, band_id) on delete cascade
);
create index song_requests_performance on public.song_requests(performance_id, created_at desc);

create table public.band_signals (
  id uuid primary key default gen_random_uuid(),
  band_id uuid not null,
  performance_id uuid not null,
  title text not null check (title in ('Pauza', 'Pojačaj', 'Utišaj', 'Završavamo set')),
  sender_name text not null,
  created_at timestamptz not null default now(),
  foreign key (performance_id, band_id) references public.performances(id, band_id) on delete cascade
);
create index band_signals_performance on public.band_signals(performance_id, created_at desc);

alter table public.bands enable row level security;
alter table public.band_members enable row level security;
alter table public.performances enable row level security;
alter table public.band_songs enable row level security;
alter table public.song_requests enable row level security;
alter table public.band_signals enable row level security;

revoke all on public.bands, public.band_members, public.performances, public.band_songs,
  public.song_requests, public.band_signals from public, anon, authenticated;
grant select on public.bands, public.band_members, public.performances, public.band_songs,
  public.song_requests, public.band_signals to authenticated;

create policy membership_read_self on public.band_members for select to authenticated using (user_id = (select auth.uid()));
create policy band_read_members on public.bands for select to authenticated using (
  exists (select 1 from public.band_members m where m.band_id = bands.id and m.user_id = (select auth.uid())));
create policy performance_read_members on public.performances for select to authenticated using (
  exists (select 1 from public.band_members m where m.band_id = performances.band_id and m.user_id = (select auth.uid())));
create policy songs_read_members on public.band_songs for select to authenticated using (
  exists (select 1 from public.band_members m where m.band_id = band_songs.band_id and m.user_id = (select auth.uid())));
create policy requests_read_members on public.song_requests for select to authenticated using (
  exists (select 1 from public.band_members m where m.band_id = song_requests.band_id and m.user_id = (select auth.uid())));
create policy signals_read_members on public.band_signals for select to authenticated using (
  exists (select 1 from public.band_members m where m.band_id = band_signals.band_id and m.user_id = (select auth.uid())));

create function public.bandlink_start_show(p_band uuid, p_venue text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  show_id uuid;
  clean_venue text := btrim(coalesce(p_venue, ''));
begin
  if not exists (select 1 from public.band_members where band_id = p_band and user_id = auth.uid() and role = 'owner') then
    raise sqlstate '42501' using message = 'Access denied';
  end if;
  if char_length(clean_venue) not between 1 and 120 then
    raise sqlstate 'PT400' using message = 'Venue required (1–120 characters)';
  end if;

  perform 1 from public.bands where id = p_band for update;
  if exists (select 1 from public.performances where band_id = p_band and ended_at is null) then
    raise sqlstate 'PT409' using message = 'A show is already active';
  end if;

  insert into public.performances(band_id, venue) values (p_band, clean_venue) returning id into show_id;
  return show_id;
end;
$$;

create function public.bandlink_end_show(p_performance uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare target_band uuid;
begin
  select p.band_id into target_band from public.performances p join public.band_members m on m.band_id = p.band_id
    where p.id = p_performance and m.user_id = auth.uid() and m.role = 'owner';
  if not found then
    raise sqlstate '42501' using message = 'Access denied';
  end if;

  perform 1 from public.bands where id = target_band for update;
  update public.performances set ended_at = clock_timestamp() where id = p_performance and ended_at is null;
  if not found then
    raise sqlstate 'PT409' using message = 'This show has ended';
  end if;
end;
$$;

create function public.bandlink_guest_info(p_slug text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', b.name, 'active', p.id is not null, 'performanceId', p.id)
    from public.bands b left join public.performances p on p.band_id = b.id and p.ended_at is null
    where b.slug = p_slug;
$$;

create function public.bandlink_submit_request(p_slug text, p_title text, p_performance uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target_band uuid;
  show_id uuid;
  request_id uuid;
  clean_title text := btrim(regexp_replace(coalesce(p_title, ''), '[[:space:]]+', ' ', 'g'));
begin
  if char_length(clean_title) not between 1 and 120 then
    raise sqlstate 'PT400' using message = 'Song title required (1–120 characters)';
  end if;
  select id into target_band from public.bands where slug = p_slug for update;
  if not found then
    raise sqlstate 'PT404' using message = 'Band not found';
  end if;

  select id into show_id from public.performances where band_id = target_band and ended_at is null;
  if show_id is null or show_id is distinct from p_performance then
    raise sqlstate 'PT409' using message = 'The show is no longer active';
  end if;
  if (select count(*) from public.song_requests
      where performance_id = show_id and created_at > clock_timestamp() - interval '1 minute') >= 30 then
    raise sqlstate 'PT429' using message = 'Request limit reached';
  end if;

  insert into public.song_requests(band_id, performance_id, title, created_at)
    values (target_band, show_id, clean_title, clock_timestamp()) returning id into request_id;
  return request_id;
end;
$$;

create function public.bandlink_update_request(p_request uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare show_id uuid;
begin
  select r.performance_id into show_id from public.song_requests r join public.band_members m on m.band_id = r.band_id
    where r.id = p_request and m.user_id = auth.uid();
  if not found then
    raise sqlstate '42501' using message = 'Access denied';
  end if;

  perform 1 from public.performances where id = show_id and ended_at is null for update;
  if not found then
    raise sqlstate 'PT409' using message = 'This show has ended';
  end if;

  update public.song_requests set status = p_status where id = p_request and (
    (status = 'new' and p_status in ('accepted', 'rejected')) or
    (status = 'accepted' and p_status in ('played', 'rejected')));
  if not found then
    raise sqlstate 'PT409' using message = 'Request state has changed';
  end if;
end;
$$;

create function public.bandlink_send_signal(p_performance uuid, p_title text)
returns void language plpgsql security definer set search_path = '' as $$
declare target_band uuid; sender text;
begin
  if p_title is null or p_title not in ('Pauza', 'Pojačaj', 'Utišaj', 'Završavamo set') then
    raise sqlstate 'PT400' using message = 'Unknown signal';
  end if;
  select p.band_id, m.display_name into target_band, sender
    from public.performances p join public.band_members m on m.band_id = p.band_id
    where p.id = p_performance and m.user_id = auth.uid();
  if not found then
    raise sqlstate '42501' using message = 'Access denied';
  end if;

  perform 1 from public.performances where id = p_performance and ended_at is null for update;
  if not found then
    raise sqlstate 'PT409' using message = 'This show has ended';
  end if;
  insert into public.band_signals(band_id, performance_id, title, sender_name)
    values (target_band, p_performance, p_title, sender);
end;
$$;

create function public.bandlink_activity(p_band uuid)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare current_show public.performances;
begin
  if not exists (select 1 from public.band_members where band_id = p_band and user_id = auth.uid()) then
    raise sqlstate '42501' using message = 'Access denied';
  end if;
  select * into current_show from public.performances where band_id = p_band and ended_at is null;

  return jsonb_build_object(
    'performance', case when current_show.id is not null then jsonb_build_object(
      'id', current_show.id, 'venue', current_show.venue, 'startedAt', current_show.started_at) end,
    'orders', coalesce((select jsonb_agg(jsonb_build_object(
      'id', r.id, 'title', r.title, 'source', r.source, 'status', r.status,
      'time', to_char(r.created_at at time zone 'Europe/Podgorica', 'HH24:MI'))
      order by r.created_at desc, r.id desc) from public.song_requests r where r.performance_id = current_show.id), '[]'::jsonb),
    'signals', coalesce((select jsonb_agg(jsonb_build_object(
      'id', s.id, 'title', s.title, 'by', s.sender_name) order by s.created_at desc, s.id desc)
      from (select * from public.band_signals where performance_id = current_show.id order by created_at desc, id desc limit 50) s), '[]'::jsonb),
    'songs', coalesce((select jsonb_agg(jsonb_build_object(
      'id', s.id, 'title', s.title, 'artist', s.artist, 'rhythm', s.rhythm, 'key', s.key, 'lyrics', s.lyrics)
      order by s.title, s.id) from public.band_songs s where s.band_id = p_band), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.bandlink_guest_info(text), public.bandlink_submit_request(text,text,uuid),
  public.bandlink_start_show(uuid,text), public.bandlink_end_show(uuid), public.bandlink_update_request(uuid,text),
  public.bandlink_send_signal(uuid,text), public.bandlink_activity(uuid) from public, anon, authenticated;
grant execute on function public.bandlink_guest_info(text), public.bandlink_submit_request(text,text,uuid) to anon, authenticated;
grant execute on function public.bandlink_start_show(uuid,text), public.bandlink_end_show(uuid),
  public.bandlink_update_request(uuid,text), public.bandlink_send_signal(uuid,text), public.bandlink_activity(uuid) to authenticated;

alter publication supabase_realtime add table public.performances, public.song_requests, public.band_signals;

commit;
