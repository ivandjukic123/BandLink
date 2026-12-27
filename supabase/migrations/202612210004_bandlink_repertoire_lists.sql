begin;
create table public.band_repertoires (
  id uuid primary key default gen_random_uuid(),
  band_id uuid not null references public.bands(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  is_main boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, band_id)
);
create unique index band_repertoire_name on public.band_repertoires(band_id, lower(name));
create unique index band_repertoire_main on public.band_repertoires(band_id) where is_main;
alter table public.band_repertoires enable row level security;
revoke all on public.band_repertoires from public, anon, authenticated;
grant select on public.band_repertoires to authenticated;
create policy repertoire_read_members on public.band_repertoires for select to authenticated using (
  exists(select 1 from public.band_members m where m.band_id=band_repertoires.band_id and m.user_id=(select auth.uid())));

alter table public.band_songs add column repertoire_id uuid;
insert into public.band_repertoires(band_id,name,is_main)
  select distinct band_id,'Glavni repertoar',true from public.band_songs;
update public.band_songs s set repertoire_id=r.id from public.band_repertoires r where r.band_id=s.band_id;
alter table public.band_songs alter column repertoire_id set not null,
  add foreign key (repertoire_id,band_id) references public.band_repertoires(id,band_id) on delete cascade;
create index songs_by_repertoire on public.band_songs(repertoire_id);

-- Old clients that save into a band rather than a repertoire continue using the main repertoire.
create function public.bandlink_assign_repertoire()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.repertoire_id is null then
    perform 1 from public.bands where id=new.band_id for update;
    select id into new.repertoire_id from public.band_repertoires where band_id=new.band_id
      order by is_main desc, created_at, id limit 1;
    if new.repertoire_id is null then
      insert into public.band_repertoires(band_id,name,is_main) values(new.band_id,'Glavni repertoar',true)
      returning id into new.repertoire_id;
    end if;
  end if;
  return new;
end;
$$;
create trigger assign_repertoire_before_song before insert on public.band_songs
for each row execute function public.bandlink_assign_repertoire();
revoke execute on function public.bandlink_assign_repertoire() from public, anon, authenticated;

create function public.bandlink_create_repertoire(p_band uuid,p_name text)
returns uuid language plpgsql security definer set search_path='' as $$
declare new_id uuid; clean text:=btrim(regexp_replace(coalesce(p_name,''),'[[:space:]]+',' ','g'));
begin
  if not exists(select 1 from public.band_members where band_id=p_band and user_id=auth.uid()) then
    raise sqlstate '42501' using message='Access denied';
  end if;
  if char_length(clean) not between 1 and 100 then raise sqlstate 'PT400' using message='Invalid repertoire name'; end if;
  perform 1 from public.bands where id=p_band for update;
  insert into public.band_repertoires(band_id,name,is_main)
  values(p_band,clean,not exists(select 1 from public.band_repertoires where band_id=p_band))
  returning id into new_id;
  return new_id;
exception when unique_violation then raise sqlstate 'PT409' using message='Repertoire name already exists';
end;
$$;

create function public.bandlink_set_main_repertoire(p_repertoire uuid)
returns void language plpgsql security definer set search_path='' as $$
declare band uuid;
begin
  select r.band_id into band from public.band_repertoires r join public.band_members m on m.band_id=r.band_id
    where r.id=p_repertoire and m.user_id=auth.uid();
  if not found then raise sqlstate '42501' using message='Access denied'; end if;
  perform 1 from public.bands where id=band for update;
  update public.band_repertoires set is_main=false where band_id=band and is_main and id<>p_repertoire;
  update public.band_repertoires set is_main=true where id=p_repertoire and not is_main;
end;
$$;

create function public.bandlink_save_repertoire_song(p_repertoire uuid,p_song uuid,p_title text,p_artist text,p_rhythm text,p_key text,p_lyrics text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare band uuid; result jsonb;
begin
  select r.band_id into band from public.band_repertoires r join public.band_members m on m.band_id=r.band_id
    where r.id=p_repertoire and m.user_id=auth.uid();
  if not found then raise sqlstate '42501' using message='Access denied'; end if;
  if p_song is not null and not exists(select 1 from public.band_songs where id=p_song and repertoire_id=p_repertoire) then
    raise sqlstate 'PT404' using message='Song not found in repertoire';
  end if;
  result:=public.bandlink_save_song(band,p_song,p_title,p_artist,p_rhythm,p_key,p_lyrics);
  if p_song is null then
    update public.band_songs set repertoire_id=p_repertoire where id=(result->>'id')::uuid and repertoire_id<>p_repertoire;
  end if;
  return result || jsonb_build_object('repertoireId',p_repertoire);
end;
$$;

create function public.bandlink_import_repertoire(p_band uuid,p_name text,p_songs jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare list_id uuid; item jsonb; signature jsonb; seen jsonb[]:=array[]::jsonb[]; inserted integer:=0; skipped integer:=0;
begin
  if jsonb_typeof(p_songs) is distinct from 'array' then raise sqlstate 'PT400' using message='Invalid import list'; end if;
  if jsonb_array_length(p_songs) not between 1 and 40 then raise sqlstate 'PT400' using message='Select 1–40 songs'; end if;
  list_id:=public.bandlink_create_repertoire(p_band,p_name);
  for item in select value from jsonb_array_elements(p_songs) loop
    if exists(select 1 from unnest(array['title','artist','rhythm','key','lyrics']) as field(name)
      where jsonb_typeof(item->field.name) is distinct from 'string') then raise sqlstate 'PT400' using message='Invalid song fields'; end if;
    signature:=jsonb_build_array(lower(btrim(regexp_replace(item->>'title','[[:space:]]+',' ','g'))),
      lower(btrim(regexp_replace(item->>'artist','[[:space:]]+',' ','g'))));
    if signature=any(seen) then skipped:=skipped+1;
    else
      perform public.bandlink_save_repertoire_song(list_id,null,item->>'title',item->>'artist',item->>'rhythm',item->>'key',item->>'lyrics');
      seen:=array_append(seen,signature);
      inserted:=inserted+1;
    end if;
  end loop;
  return jsonb_build_object('id',list_id,'inserted',inserted,'skipped',skipped);
end;
$$;

create function public.bandlink_repertoire_state(p_band uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
  if not exists(select 1 from public.band_members where band_id=p_band and user_id=auth.uid()) then
    raise sqlstate '42501' using message='Access denied';
  end if;
  return jsonb_build_object(
    'repertoires',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'isMain',is_main) order by is_main desc,name,id)
      from public.band_repertoires where band_id=p_band),'[]'::jsonb),
    'songs',coalesce((select jsonb_agg(jsonb_build_object('id',id,'repertoireId',repertoire_id,'title',title,'artist',artist,'rhythm',rhythm,'key',key,'lyrics',lyrics)
      order by title,id) from public.band_songs where band_id=p_band),'[]'::jsonb)
  );
end;
$$;

revoke execute on function public.bandlink_create_repertoire(uuid,text),public.bandlink_set_main_repertoire(uuid),
  public.bandlink_save_repertoire_song(uuid,uuid,text,text,text,text,text),public.bandlink_import_repertoire(uuid,text,jsonb),
  public.bandlink_repertoire_state(uuid) from public, anon, authenticated;
grant execute on function public.bandlink_create_repertoire(uuid,text),public.bandlink_set_main_repertoire(uuid),
  public.bandlink_save_repertoire_song(uuid,uuid,text,text,text,text,text),public.bandlink_import_repertoire(uuid,text,jsonb),
  public.bandlink_repertoire_state(uuid) to authenticated;
alter publication supabase_realtime add table public.band_repertoires;
commit;
