begin;

create table public.band_member_profiles (
  band_id uuid not null,
  user_id uuid not null,
  musical_role text not null default '' check (char_length(musical_role) <= 60),
  avatar text check (char_length(avatar) <= 1400000 and avatar ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$'),
  primary key (band_id, user_id),
  foreign key (band_id, user_id) references public.band_members(band_id, user_id) on delete cascade
);
alter table public.band_member_profiles enable row level security;
revoke all on public.band_member_profiles from anon, authenticated;
grant select, insert, update on public.band_member_profiles to authenticated;
create policy bandlink_profile_own on public.band_member_profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create table public.band_signal_presets (
  band_id uuid not null references public.bands(id) on delete cascade,
  slot text not null check (slot in ('Pauza','Pojačaj','Utišaj','Završavamo set')),
  title text not null check (char_length(btrim(title)) between 1 and 40),
  icon text not null check (icon in ('cafe-outline','volume-high-outline','volume-low-outline','flag-outline',
    'bell','microphone','hand','music-stop')),
  primary key (band_id, slot)
);
alter table public.band_signal_presets enable row level security;
revoke all on public.band_signal_presets from anon, authenticated;
grant select, insert, update on public.band_signal_presets to authenticated;
create policy bandlink_presets_member on public.band_signal_presets for all to authenticated
  using (exists (select 1 from public.band_members m where m.band_id = band_signal_presets.band_id and m.user_id = (select auth.uid())))
  with check (exists (select 1 from public.band_members m where m.band_id = band_signal_presets.band_id and m.user_id = (select auth.uid())));
alter publication supabase_realtime add table public.band_signal_presets;

alter table public.band_signals drop constraint band_signals_title_check;
alter table public.band_signals add constraint band_signals_title_check check (char_length(btrim(title)) between 1 and 40);
alter table public.band_signals add column icon text check (icon in ('cafe-outline','volume-high-outline','volume-low-outline','flag-outline',
  'bell','microphone','hand','music-stop'));

create or replace function public.bandlink_send_signal(p_performance uuid, p_title text)
returns void language plpgsql security definer set search_path = '' as $$
declare target_band uuid; sender text; effective_title text; effective_icon text;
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
  select title, icon into effective_title, effective_icon from public.band_signal_presets
    where band_id = target_band and slot = p_title;
  insert into public.band_signals(band_id, performance_id, title, sender_name, icon)
    values (target_band, p_performance, coalesce(effective_title,p_title), sender, effective_icon);
end;
$$;

create or replace function public.bandlink_activity(p_band uuid)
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
      'id', s.id, 'title', s.title, 'by', s.sender_name, 'icon', s.icon) order by s.created_at desc, s.id desc)
      from (select * from public.band_signals where performance_id = current_show.id order by created_at desc, id desc limit 50) s), '[]'::jsonb),
    'songs', coalesce((select jsonb_agg(jsonb_build_object(
      'id', s.id, 'title', s.title, 'artist', s.artist, 'rhythm', s.rhythm, 'key', s.key, 'lyrics', s.lyrics)
      order by s.title, s.id) from public.band_songs s where s.band_id = p_band), '[]'::jsonb)
  );
end;
$$;

commit;
