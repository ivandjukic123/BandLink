begin;

do $migration$
declare
  original text;
  updated text;
begin
  original := pg_get_functiondef('public.bandlink_activity(uuid)'::regprocedure);
  updated := regexp_replace(original,
    $old$'by',[[:space:]]*s[.]sender_name,[[:space:]]*'icon',[[:space:]]*s[.]icon$old$,
    $new$'by', s.sender_name, 'icon', s.icon, 'time', to_char(s.created_at at time zone 'Europe/Podgorica', 'HH24:MI')$new$);
  if updated = original then raise exception 'Signal payload was not updated'; end if;
  execute updated;

  original := pg_get_functiondef('public.bandlink_add_manual_request(uuid,text,uuid)'::regprocedure);
  updated := regexp_replace(original, $old$[[:space:]]+and[[:space:]]+role[[:space:]]*=[[:space:]]*'owner'$old$, '', 'i');
  if updated = original then raise exception 'Manual order membership check was not updated'; end if;
  execute updated;
end;
$migration$;

commit;
