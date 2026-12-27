begin;
alter table public.band_songs
  add column source_order integer,
  add column section text not null default '' check (char_length(section)<=60),
  add column source_title text not null default '' check (char_length(source_title)<=120);

create or replace function public.bandlink_repertoire_state(p_band uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
  if not exists(select 1 from public.band_members where band_id=p_band and user_id=auth.uid()) then
    raise sqlstate '42501';
  end if;
  return jsonb_build_object(
    'repertoires',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'isMain',is_main) order by is_main desc,name,id)
      from public.band_repertoires where band_id=p_band),'[]'::jsonb),
    'songs',coalesce((select jsonb_agg(jsonb_build_object('id',id,'repertoireId',repertoire_id,'title',title,'artist',artist,
      'rhythm',rhythm,'key',key,'lyrics',lyrics,'arrangement',arrangement,'sourceOrder',source_order,'section',section,'sourceTitle',source_title)
      order by source_order nulls last,title,id) from public.band_songs where band_id=p_band),'[]'::jsonb)
  );
end $$;

create or replace function public.bandlink_confirm_import(p_band uuid,p_name text,p_songs jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare list_id uuid; item jsonb; saved jsonb; position int:=0;
begin
  if jsonb_typeof(p_songs) is distinct from 'array' or jsonb_array_length(p_songs)=0 then raise sqlstate 'PT400'; end if;
  list_id:=public.bandlink_create_repertoire(p_band,p_name);
  for item in select value from jsonb_array_elements(p_songs) loop
    position:=position+1;
    saved:=public.bandlink_save_repertoire_song(list_id,null,item->>'title',item->>'artist',item->>'rhythm',item->>'key',item->>'lyrics');
    update public.band_songs set source_order=position,section=coalesce(item->>'section',''),source_title=coalesce(item->>'sourceTitle','')
      where id=(saved->>'id')::uuid and repertoire_id=list_id;
  end loop;
  insert into public.band_import_jobs(repertoire_id,band_id,pending,total)
    select list_id,p_band,array_agg(id order by source_order),count(*) from public.band_songs where repertoire_id=list_id;
  return jsonb_build_object('id',list_id,'inserted',position,'skipped',0);
end $$;

create function public.bandlink_song_label(value text)
returns text language sql immutable strict set search_path='' as $$
  select regexp_replace(translate(lower(value),'čćšžđ','ccszd'),'[^[:alnum:]]','','g');
$$;

create function public.bandlink_sync_import(p_repertoire uuid,p_songs jsonb)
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
    source_title=coalesce(c.d->>'sourceTitle',''),title=c.d->>'title',
    artist=coalesce(nullif(s.artist,''),c.d->>'artist',''),
    rhythm=coalesce(nullif(c.d->>'rhythm','Nepoznat ritam'),s.rhythm),
    key=coalesce(nullif(s.key,''),c.d->>'key',''),
    lyrics=coalesce(nullif(s.lyrics,''),c.d->>'lyrics','')
  from candidates c where s.id=c.id and c.options=1 and c.matches=1;
  get diagnostics changed=row_count;
  if changed>0 then
    insert into public.band_import_jobs(repertoire_id,band_id,pending,total)
      select p_repertoire,band,array_agg(id order by source_order),count(*) from public.band_songs where repertoire_id=p_repertoire
      on conflict(repertoire_id) do update set pending=excluded.pending,total=excluded.total,filled=0;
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
      select s.id,t.artist,t.title,t.lyrics,t.arrangement,t.id as src_id,
        public.bandlink_song_label(t.artist) as performer,public.bandlink_song_label(t.title) as song
      from public.band_songs s join public.band_songs t on t.band_id=s.band_id and t.repertoire_id<>s.repertoire_id
      where s.band_id=job.band_id and s.repertoire_id=job.repertoire_id and s.id=any(job.pending[1:40])
        and (s.artist='' or public.bandlink_song_label(s.artist)=public.bandlink_song_label(t.artist))
        and (public.bandlink_song_label(t.title)=public.bandlink_song_label(s.title)
          or (length(s.title)>=15 and strpos(lower(t.lyrics),lower(s.title))>0))
    ), unambiguous as (
      select id from candidates group by id having count(distinct song)=1 and count(distinct performer)=1
    ), matches as (
      select distinct on (id) * from candidates join unambiguous using(id)
      order by id,(btrim(lyrics)<>'') desc,(arrangement is not null) desc,src_id
    )
    update public.band_songs s set arrangement=coalesce(s.arrangement,m.arrangement),
      lyrics=coalesce(nullif(s.lyrics,''),m.lyrics),artist=coalesce(nullif(s.artist,''),m.artist),
      source_title=case when s.title<>m.title and s.source_title='' then s.title else s.source_title end,
      title=m.title
    from matches m where s.id=m.id and s.band_id=job.band_id and s.repertoire_id=job.repertoire_id
      and ((s.arrangement is null and m.arrangement is not null) or (s.lyrics='' and m.lyrics<>'')
        or (s.artist='' and m.artist<>'') or s.title<>m.title);
    get diagnostics changed=row_count;
    update public.band_import_jobs set pending=pending[41:],filled=filled+changed where repertoire_id=job.repertoire_id;
  end loop;
end $$;
commit;
