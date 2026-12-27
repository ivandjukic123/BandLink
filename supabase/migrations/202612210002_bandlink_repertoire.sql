begin;

create function public.bandlink_save_song(
  p_band uuid, p_song uuid, p_title text, p_artist text, p_rhythm text, p_key text, p_lyrics text
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  cleaned_title text := btrim(regexp_replace(coalesce(p_title, ''), '[[:space:]]+', ' ', 'g'));
  cleaned_artist text := btrim(regexp_replace(coalesce(p_artist, ''), '[[:space:]]+', ' ', 'g'));
  cleaned_rhythm text := coalesce(nullif(btrim(regexp_replace(coalesce(p_rhythm, ''), '[[:space:]]+', ' ', 'g')), ''), 'Nerazvrstano');
  cleaned_key text := btrim(regexp_replace(coalesce(p_key, ''), '[[:space:]]+', ' ', 'g'));
  lyrics_text text := coalesce(p_lyrics, '');
  saved public.band_songs;
begin
  if not exists (select 1 from public.band_members where band_id = p_band and user_id = auth.uid()) then
    raise sqlstate '42501' using message = 'Access denied';
  end if;

  if char_length(cleaned_title) not between 1 and 120 or char_length(cleaned_artist) > 120
    or char_length(cleaned_rhythm) > 60 or char_length(cleaned_key) > 24 or char_length(lyrics_text) > 20000 then
    raise sqlstate 'PT400' using message = 'Invalid song fields';
  end if;

  if p_song is null then
    insert into public.band_songs(band_id, title, artist, rhythm, key, lyrics)
      values (p_band, cleaned_title, cleaned_artist, cleaned_rhythm, cleaned_key, lyrics_text) returning * into saved;
  else
    update public.band_songs set title = cleaned_title, artist = cleaned_artist, rhythm = cleaned_rhythm,
      key = cleaned_key, lyrics = lyrics_text where id = p_song and band_id = p_band returning * into saved;
    if not found then
      raise sqlstate 'PT404' using message = 'Song not found in band';
    end if;
  end if;

  return jsonb_build_object('id', saved.id, 'title', saved.title, 'artist', saved.artist,
    'rhythm', saved.rhythm, 'key', saved.key, 'lyrics', saved.lyrics);
end;
$$;

revoke execute on function public.bandlink_save_song(uuid,uuid,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.bandlink_save_song(uuid,uuid,text,text,text,text,text) to authenticated;

alter publication supabase_realtime add table public.band_songs;

commit;
