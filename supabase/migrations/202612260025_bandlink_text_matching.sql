begin;
create or replace function public.bandlink_import_status(p_repertoire uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('total',j.total,'remaining',cardinality(j.pending),'filled',j.filled,
    'seen',m.user_id=any(j.seen_by),'withText',(
      select count(*) from public.band_songs s where s.repertoire_id=j.repertoire_id
        and s.band_id=j.band_id and s.lyrics ~ '[^[:space:]]'
    ))
  from public.band_import_jobs j join public.band_members m using(band_id)
  where j.repertoire_id=p_repertoire and m.user_id=auth.uid();
$$;

create function public.bandlink_words(value text)
returns text language sql immutable strict set search_path='' as $$
  select btrim(regexp_replace(translate(replace(lower(value),'đ','dj'),'čćšž','ccsz'),'[^[:alnum:]]+',' ','g'));
$$;

create or replace function public.bandlink_fill_import_jobs()
returns void language plpgsql security definer set search_path='' as $$
declare job public.band_import_jobs; changed int;
begin
  delete from public.band_import_sessions where created_at<now()-interval '6 hours';
  for job in select * from public.band_import_jobs where cardinality(pending)>0
    order by repertoire_id limit 5 for update skip locked
  loop
    with library as materialized (
      select t.id,t.title,t.artist,t.lyrics,t.arrangement,
        coalesce(nullif(t.catalog_title,''),t.title) as canonical,
        public.bandlink_words(coalesce(nullif(t.catalog_title,''),t.title)) as song,
        public.bandlink_words(t.title) as label,public.bandlink_words(t.source_title) as original,
        public.bandlink_words(t.artist) as performer,' '||public.bandlink_words(t.lyrics)||' ' as words
      from public.band_songs t where t.band_id=job.band_id
        and (t.lyrics ~ '[^[:space:]]' or t.arrangement is not null)
    ), targets as (
      select s.id,public.bandlink_words(s.artist) as performer,
        public.bandlink_words(s.catalog_title) as canonical,public.bandlink_words(s.title) as label,
        public.bandlink_words(s.source_title) as original
      from public.band_songs s where s.band_id=job.band_id and s.repertoire_id=job.repertoire_id
        and s.id=any(job.pending[1:40]) and (s.lyrics !~ '[^[:space:]]' or s.arrangement is null)
    ), candidates as (
      select distinct s.id,t.id as src_id,t.canonical,t.song,t.artist,t.performer,t.lyrics,t.arrangement
      from targets s join library t on t.id<>s.id
        and (s.performer='' or t.performer='' or s.performer=t.performer)
      cross join lateral unnest(array[s.canonical,s.label,s.original]) as q(term)
      where q.term<>'' and (q.term in (t.song,t.label,t.original)
        or (length(q.term)>=8 and strpos(t.words,' '||q.term||' ')>0))
    ), unique_matches as (
      select id from candidates group by id having count(distinct song)=1
        and count(distinct nullif(performer,''))<=1
        and count(distinct nullif(btrim(lyrics),''))<=1
    ), matches as (
      select distinct on (id) * from candidates join unique_matches using(id)
      order by id,(lyrics ~ '[^[:space:]]') desc,(arrangement is not null) desc,(artist<>'') desc,src_id
    )
    update public.band_songs s set arrangement=coalesce(s.arrangement,m.arrangement),
      lyrics=case when s.lyrics !~ '[^[:space:]]' then m.lyrics else s.lyrics end,
      artist=coalesce(nullif(s.artist,''),m.artist),
      catalog_title=coalesce(nullif(s.catalog_title,''),m.canonical)
    from matches m where s.id=m.id and s.band_id=job.band_id and s.repertoire_id=job.repertoire_id
      and ((s.arrangement is null and m.arrangement is not null) or (s.lyrics !~ '[^[:space:]]' and m.lyrics ~ '[^[:space:]]')
        or (s.artist='' and m.artist<>'') or (s.catalog_title='' and s.title<>m.canonical));
    get diagnostics changed=row_count;
    update public.band_import_jobs set pending=pending[41:],filled=filled+changed where repertoire_id=job.repertoire_id;
  end loop;
end $$;
commit;
