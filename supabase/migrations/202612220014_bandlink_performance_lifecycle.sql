begin;

alter table public.band_signal_presets drop constraint band_signal_presets_icon_check,
  add constraint band_signal_presets_icon_check check (icon in ('cafe-outline','volume-high-outline','volume-low-outline','flag-outline',
    'bell','microphone','hand','music-stop','lightning','clock-outline'));
alter table public.band_signals drop constraint band_signals_icon_check,
  add constraint band_signals_icon_check check (icon in ('cafe-outline','volume-high-outline','volume-low-outline','flag-outline',
    'bell','microphone','hand','music-stop','lightning','clock-outline'));

-- Keep the original expiry as the close time even if the scheduler runs later.
create function public.bandlink_close_expired_shows()
returns void language sql security definer set search_path = '' as $$
  update public.performances set ended_at = started_at + interval '4 hours'
  where ended_at is null and started_at <= now() - interval '4 hours';
$$;
revoke all on function public.bandlink_close_expired_shows() from public, anon, authenticated;

create function public.bandlink_add_manual_request(p_band uuid, p_title text, p_performance uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_request uuid;
  clean_title text := btrim(regexp_replace(coalesce(p_title, ''), '[[:space:]]+', ' ', 'g'));
begin
  if not exists(select 1 from public.band_members where band_id = p_band and user_id = auth.uid() and role = 'owner') then
    raise sqlstate '42501' using message = 'Access denied';
  end if;
  if char_length(clean_title) not between 1 and 120 then
    raise sqlstate 'PT400' using message = 'Song title required';
  end if;
  perform 1 from public.performances where id = p_performance and band_id = p_band
    and ended_at is null and started_at > clock_timestamp() - interval '4 hours' for update;
  if not found then raise sqlstate 'PT409' using message = 'This show has ended'; end if;
  insert into public.song_requests(band_id, performance_id, title, source, created_at)
    values(p_band, p_performance, clean_title, 'Uživo', clock_timestamp()) returning id into new_request;
  return new_request;
end;
$$;
revoke all on function public.bandlink_add_manual_request(uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.bandlink_add_manual_request(uuid,text,uuid) to authenticated;

-- Apply the same deadline to every read and write, including already open clients.
do $migration$
declare
  signature text;
  definition text;
  rewritten text;
begin
  foreach signature in array array[
    'bandlink_guest_info(text)', 'bandlink_submit_request(text,text,uuid)',
    'bandlink_update_request(uuid,text)', 'bandlink_send_signal(uuid,text)',
    'bandlink_activity(uuid)'
  ] loop
    definition := pg_get_functiondef(('public.' || signature)::regprocedure);
    rewritten := replace(definition, 'ended_at is null',
      case when signature = 'bandlink_guest_info(text)' then 'ended_at is null and p.started_at > now() - interval ''4 hours'''
      else 'ended_at is null and started_at > now() - interval ''4 hours''' end);
    if rewritten = definition then raise exception 'No active-performance condition in %', signature; end if;
    execute rewritten;
  end loop;
  definition := pg_get_functiondef('public.bandlink_start_show(uuid,text)'::regprocedure);
  rewritten := regexp_replace(definition, 'if exists[[:space:]]*[(]select 1 from public[.]performances',
    'update public.performances set ended_at = started_at + interval ''4 hours'' where band_id = p_band and ended_at is null and started_at <= now() - interval ''4 hours'';' || chr(10) ||
    '  if exists (select 1 from public.performances');
  if rewritten = definition then raise exception 'No active-performance check in start'; end if;
  execute rewritten;
end;
$migration$;

commit;

