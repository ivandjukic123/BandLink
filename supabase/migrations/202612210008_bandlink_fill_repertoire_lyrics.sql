create or replace function public.bandlink_fill_repertoire_lyrics(p_repertoire uuid, p_lyrics jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare changed integer;
begin
  if not exists (
    select 1 from public.band_repertoires r join public.band_members m on m.band_id=r.band_id
      where r.id=p_repertoire and m.user_id=auth.uid()
  ) then raise sqlstate '42501' using message='Access denied'; end if;
  if jsonb_typeof(p_lyrics) is distinct from 'array' then
    raise sqlstate 'PT400' using message='Expected list of lyrics';
  end if;
  update public.band_songs s set lyrics=d.lyrics
  from jsonb_to_recordset(p_lyrics) as d(id uuid, title text, artist text, lyrics text)
  where s.id=d.id and s.repertoire_id=p_repertoire and s.title=d.title and s.artist=d.artist
    and s.lyrics !~ '[^[:space:]]' and d.lyrics ~ '[^[:space:]]' and char_length(d.lyrics)<=20000;
  get diagnostics changed = row_count;
  return changed;
end;
$$;
revoke execute on function public.bandlink_fill_repertoire_lyrics(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.bandlink_fill_repertoire_lyrics(uuid,jsonb) to authenticated;
