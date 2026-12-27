begin;
create table public.band_import_sessions (
  id uuid primary key, band_id uuid references public.bands on delete cascade,
  user_id uuid references auth.users on delete cascade, fingerprint text not null,
  page_offset int not null default 0, attempts int not null default 1,
  created_at timestamptz not null default now()
);
alter table public.band_import_sessions enable row level security;
revoke all on public.band_import_sessions from public,anon,authenticated;

create function public.bandlink_import_page(p_band uuid,p_id uuid,p_hash text,p_offset int)
returns void language plpgsql security definer set search_path='' as $$
declare job public.band_import_sessions;
begin
  if not exists(select 1 from public.band_members where band_id=p_band and user_id=auth.uid())
    then raise sqlstate '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id::text,0));
  select * into job from public.band_import_sessions where id=p_id;
  if not found then
    if p_offset is distinct from 0 then raise sqlstate 'PT409'; end if;
    perform public.bandlink_begin_import(p_band);
    insert into public.band_import_sessions(id,band_id,user_id,fingerprint) values(p_id,p_band,auth.uid(),p_hash);
  else
    if job.band_id<>p_band or job.user_id<>auth.uid() or job.fingerprint is distinct from p_hash
      or job.created_at<now()-interval '6 hours' or p_offset is null
      or p_offset not in (job.page_offset,job.page_offset+40)
      then raise sqlstate 'PT409'; end if;
    if p_offset=job.page_offset and job.attempts>=5 then raise sqlstate 'PT429'; end if;
    update public.band_import_sessions set attempts=case when p_offset=page_offset then attempts+1 else 1 end,
      page_offset=p_offset where id=p_id;
  end if;
end $$;

create table public.band_import_jobs (
  repertoire_id uuid primary key references public.band_repertoires on delete cascade,
  band_id uuid not null references public.bands on delete cascade,
  pending uuid[] not null, total int not null, filled int not null default 0
);
alter table public.band_import_jobs enable row level security;
revoke all on public.band_import_jobs from public,anon,authenticated;

create function public.bandlink_confirm_import(p_band uuid,p_name text,p_songs jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb; list_id uuid;
begin
  result:=public.bandlink_import_repertoire(p_band,p_name,p_songs);
  list_id:=(result->>'id')::uuid;
  insert into public.band_import_jobs(repertoire_id,band_id,pending,total)
    select list_id,p_band,array_agg(id order by id),count(*) from public.band_songs
    where repertoire_id=list_id and band_id=p_band;
  return result;
end $$;

create function public.bandlink_import_status(p_repertoire uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('total',j.total,'remaining',cardinality(j.pending),'filled',j.filled)
  from public.band_import_jobs j join public.band_members m using(band_id)
  where j.repertoire_id=p_repertoire and m.user_id=auth.uid();
$$;

create function public.bandlink_fill_import_jobs()
returns void language plpgsql security definer set search_path='' as $$
declare job public.band_import_jobs; changed int;
begin
  delete from public.band_import_sessions where created_at<now()-interval '6 hours';
  for job in select * from public.band_import_jobs where cardinality(pending)>0
    order by repertoire_id limit 5 for update skip locked
  loop
    with matches as (
      select s.id,src.lyrics,src.arrangement
      from public.band_songs s
      join lateral (
        select t.lyrics,t.arrangement from public.band_songs t
        where t.band_id=s.band_id and t.repertoire_id<>s.repertoire_id
          and lower(btrim(t.title))=lower(btrim(s.title))
          and lower(btrim(t.artist))=lower(btrim(s.artist)) and btrim(s.artist)<>''
          and ((s.arrangement is null and t.arrangement is not null)
            or (btrim(s.lyrics)='' and btrim(t.lyrics)<>''))
        order by (t.arrangement is not null) desc,(btrim(t.lyrics)<>'') desc,t.id limit 1
      ) src on true
      where s.band_id=job.band_id and s.repertoire_id=job.repertoire_id and s.id=any(job.pending[1:40])
    )
    update public.band_songs s set arrangement=coalesce(s.arrangement,m.arrangement),
      lyrics=case when btrim(s.lyrics)='' then m.lyrics else s.lyrics end
    from matches m where s.id=m.id and s.band_id=job.band_id and s.repertoire_id=job.repertoire_id
      and ((s.arrangement is null and m.arrangement is not null) or (btrim(s.lyrics)='' and btrim(m.lyrics)<>''));
    get diagnostics changed=row_count;
    update public.band_import_jobs set pending=pending[41:],filled=filled+changed where repertoire_id=job.repertoire_id;
  end loop;
end $$;

revoke all on function public.bandlink_import_page(uuid,uuid,text,int),public.bandlink_confirm_import(uuid,text,jsonb),
  public.bandlink_import_status(uuid),public.bandlink_fill_import_jobs() from public,anon,authenticated;
grant execute on function public.bandlink_import_page(uuid,uuid,text,int),public.bandlink_confirm_import(uuid,text,jsonb),
  public.bandlink_import_status(uuid) to authenticated;
select cron.schedule('bandlink-fill-imports','10 seconds','select public.bandlink_fill_import_jobs()');
commit;
