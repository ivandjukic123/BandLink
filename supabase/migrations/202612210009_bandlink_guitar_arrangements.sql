begin;
alter table public.band_songs add column if not exists arrangement jsonb;
create or replace function public.bandlink_import_repertoire(p_band uuid,p_name text,p_songs jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare list_id uuid; item jsonb; signature jsonb; seen jsonb[]:=array[]::jsonb[]; inserted integer:=0; skipped integer:=0; saved jsonb; chart jsonb;
begin
  if jsonb_typeof(p_songs) is distinct from 'array' then raise sqlstate 'PT400' using message='Invalid import list'; end if;
  if jsonb_array_length(p_songs)  = 0 then raise sqlstate 'PT400' using message='Select at least one song'; end if;
  list_id:=public.bandlink_create_repertoire(p_band,p_name);
  for item in select value from jsonb_array_elements(p_songs) loop
    if exists(select 1 from unnest(array['title','artist','rhythm','key','lyrics']) as field(name)
      where jsonb_typeof(item->field.name) is distinct from 'string') then raise sqlstate 'PT400' using message='Invalid song fields'; end if;
    signature:=jsonb_build_array(lower(btrim(regexp_replace(item->>'title','[[:space:]]+',' ','g'))),
      lower(btrim(regexp_replace(item->>'artist','[[:space:]]+',' ','g'))));
    if signature=any(seen) then skipped:=skipped+1;
    else
      saved:=public.bandlink_save_repertoire_song(list_id,null,item->>'title',item->>'artist',item->>'rhythm',item->>'key',item->>'lyrics');
      chart:=item->'arrangement';
      if chart is not null and chart<>'null'::jsonb then
        if jsonb_typeof(chart) is distinct from 'object'
          or coalesce(char_length(chart->>'text'),0) not between 1 and 20000
          or coalesce(chart->>'source','') !~ '^https://www[.]pesmarica[.]rs/akordi/[0-9]+/'
          or coalesce(char_length(chart->>'originalKey'),0)>24
          or octet_length(chart::text)>100000 then raise sqlstate 'PT400' using message='Invalid arrangement'; end if;
        update public.band_songs set arrangement=chart where id=(saved->>'id')::uuid and repertoire_id=list_id;
      end if;
      seen:=array_append(seen,signature);
      inserted:=inserted+1;
    end if;
  end loop;
  return jsonb_build_object('id',list_id,'inserted',inserted,'skipped',skipped);
end;
$$;


create or replace function public.bandlink_repertoire_state(p_band uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
  if not exists(select 1 from public.band_members where band_id=p_band and user_id=auth.uid()) then
    raise sqlstate '42501' using message='Access denied';
  end if;
  return jsonb_build_object(
    'repertoires',coalesce((select jsonb_agg(jsonb_build_object('id',id,'name',name,'isMain',is_main) order by is_main desc,name,id)
      from public.band_repertoires where band_id=p_band),'[]'::jsonb),
    'songs',coalesce((select jsonb_agg(jsonb_build_object('id',id,'repertoireId',repertoire_id,'title',title,'artist',artist,'rhythm',rhythm,'key',key,'lyrics',lyrics,'arrangement',arrangement)
      order by title,id) from public.band_songs where band_id=p_band),'[]'::jsonb)
  );
end;
$$;

commit;
