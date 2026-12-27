begin;
alter table public.band_import_jobs add column seen_by uuid[] not null default '{}';

create or replace function public.bandlink_import_status(p_repertoire uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('total',j.total,'remaining',cardinality(j.pending),'filled',j.filled,
    'seen',m.user_id=any(j.seen_by))
  from public.band_import_jobs j join public.band_members m using(band_id)
  where j.repertoire_id=p_repertoire and m.user_id=auth.uid();
$$;

create function public.bandlink_mark_import_read(p_repertoire uuid)
returns void language sql security definer set search_path='' as $$
  update public.band_import_jobs j set seen_by=array_append(j.seen_by,auth.uid())
  where j.repertoire_id=p_repertoire and cardinality(j.pending)=0 and not auth.uid()=any(j.seen_by)
    and exists(select 1 from public.band_members m where m.band_id=j.band_id and m.user_id=auth.uid());
$$;
revoke all on function public.bandlink_mark_import_read(uuid) from public,anon;
grant execute on function public.bandlink_mark_import_read(uuid) to authenticated;

create or replace function public.bandlink_sync_import(p_repertoire uuid,p_songs jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare band uuid; changed int;
begin
  select r.band_id into band from public.band_repertoires r join public.band_members m using(band_id)
    where r.id=p_repertoire and m.user_id=auth.uid() for update of r;
  if not found then raise sqlstate '42501'; end if;
  if jsonb_typeof(p_songs) is distinct from 'array' or jsonb_array_length(p_songs)=0 then raise sqlstate 'PT400'; end if;
  with candidates as (
    select s.id,d,n,count(*) over(partition by s.id) as options,count(*) over(partition by n) as matches
    from public.band_songs s cross join jsonb_array_elements(p_songs) with ordinality as items(d,n)
    where s.repertoire_id=p_repertoire and s.band_id=band
      and public.bandlink_song_label(s.title) in (public.bandlink_song_label(d->>'title'),nullif(public.bandlink_song_label(d->>'sourceTitle'),''))
      and (s.artist='' or coalesce(d->>'artist','')='' or public.bandlink_song_label(s.artist)=public.bandlink_song_label(d->>'artist'))
  )
  update public.band_songs s set source_order=c.n,section=coalesce(c.d->>'section',''),
    source_title=coalesce(c.d->>'sourceTitle',''),catalog_title=coalesce(nullif(s.catalog_title,''),c.d->>'catalogTitle',''),
    artist=coalesce(nullif(s.artist,''),c.d->>'artist',''),
    rhythm=coalesce(nullif(c.d->>'rhythm','Nepoznat ritam'),s.rhythm),
    key=coalesce(nullif(s.key,''),c.d->>'key',''),
    lyrics=coalesce(nullif(s.lyrics,''),c.d->>'lyrics','')
  from candidates c where s.id=c.id and c.options=1 and c.matches=1;
  get diagnostics changed=row_count;
  if changed>0 then
    insert into public.band_import_jobs(repertoire_id,band_id,pending,total)
      select p_repertoire,band,array_agg(id order by source_order),count(*) from public.band_songs where repertoire_id=p_repertoire
      on conflict(repertoire_id) do update set pending=excluded.pending,total=excluded.total,filled=0,seen_by='{}';
  end if;
  return jsonb_build_object('id',p_repertoire,'inserted',changed,'skipped',jsonb_array_length(p_songs)-changed);
end $$;
revoke all on function public.bandlink_sync_import(uuid,jsonb) from public,anon;
grant execute on function public.bandlink_sync_import(uuid,jsonb) to authenticated;

create or replace function public.bandlink_fill_import_jobs()
returns void language plpgsql security definer set search_path='' as $$
declare job public.band_import_jobs; changed int;
begin
  delete from public.band_import_sessions where created_at<now()-interval '6 hours';
  for job in select * from public.band_import_jobs where cardinality(pending)>0
    order by repertoire_id limit 5 for update skip locked
  loop
    with candidates as (
      select s.id,t.artist,coalesce(nullif(t.catalog_title,''),t.title) as title,t.lyrics,t.arrangement,t.id as src_id,
        public.bandlink_song_label(t.artist) as performer,public.bandlink_song_label(coalesce(nullif(t.catalog_title,''),t.title)) as song
      from public.band_songs s join public.band_songs t on t.band_id=s.band_id and t.repertoire_id<>s.repertoire_id
      where s.band_id=job.band_id and s.repertoire_id=job.repertoire_id and s.id=any(job.pending[1:40])
        and (s.artist='' or t.artist='' or public.bandlink_song_label(s.artist)=public.bandlink_song_label(t.artist))
        and (public.bandlink_song_label(coalesce(nullif(t.catalog_title,''),t.title))=
             public.bandlink_song_label(coalesce(nullif(s.catalog_title,''),s.title))
          or public.bandlink_song_label(t.title)=public.bandlink_song_label(s.title)
          or (length(s.title)>=10 and strpos(public.bandlink_song_label(t.lyrics),public.bandlink_song_label(s.title))>0))
    ), unambiguous as (
      select id from candidates group by id having count(distinct song)=1 and count(distinct nullif(performer,''))<=1
    ), matches as (
      select distinct on (id) * from candidates join unambiguous using(id)
      order by id,(btrim(lyrics)<>'') desc,(arrangement is not null) desc,(artist<>'') desc,src_id
    )
    update public.band_songs s set arrangement=coalesce(s.arrangement,m.arrangement),
      lyrics=coalesce(nullif(s.lyrics,''),m.lyrics),artist=coalesce(nullif(s.artist,''),m.artist),
      catalog_title=coalesce(nullif(s.catalog_title,''),m.title)
    from matches m where s.id=m.id and s.band_id=job.band_id and s.repertoire_id=job.repertoire_id
      and ((s.arrangement is null and m.arrangement is not null) or (s.lyrics='' and m.lyrics<>'')
        or (s.artist='' and m.artist<>'') or (s.catalog_title='' and s.title<>m.title));
    get diagnostics changed=row_count;
    update public.band_import_jobs set pending=pending[41:],filled=filled+changed where repertoire_id=job.repertoire_id;
  end loop;
end $$;
commit;
