begin;
do $migration$
declare
  signature regprocedure;
  definition text;
  rewritten text;
begin
  foreach signature in array array[
    'public.bandlink_start_show(uuid,text)'::regprocedure,
    'public.bandlink_end_show(uuid)'::regprocedure
  ] loop
    definition := pg_get_functiondef(signature);
    rewritten := regexp_replace(definition, '[[:space:]]+and[[:space:]]+(m[.])?role[[:space:]]*=[[:space:]]*''owner''', '');
    if rewritten = definition then raise exception 'No owner condition in %', signature; end if;
    execute rewritten;
  end loop;
end;
$migration$;
commit;
