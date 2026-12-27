create or replace function public.bandlink_import_repertoire(p_band uuid,p_name text,p_songs jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare list_id uuid; item jsonb; signature jsonb; seen jsonb[]:=array[]::jsonb[]; inserted integer:=0; skipped integer:=0;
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
      perform public.bandlink_save_repertoire_song(list_id,null,item->>'title',item->>'artist',item->>'rhythm',item->>'key',item->>'lyrics');
      seen:=array_append(seen,signature);
      inserted:=inserted+1;
    end if;
  end loop;
  return jsonb_build_object('id',list_id,'inserted',inserted,'skipped',skipped);
end;
$$;


