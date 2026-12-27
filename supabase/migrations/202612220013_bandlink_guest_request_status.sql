begin;
create table public.bandlink_guest_receipts (
  receipt uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.song_requests(id) on delete cascade
);
alter table public.bandlink_guest_receipts enable row level security;
revoke all on public.bandlink_guest_receipts from public, anon, authenticated;

create function public.bandlink_submit_tracked_request(p_slug text, p_title text, p_performance uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  new_request uuid;
  new_receipt uuid;
begin
  new_request := public.bandlink_submit_request(p_slug, p_title, p_performance);
  insert into public.bandlink_guest_receipts(request_id) values (new_request)
    returning receipt into new_receipt;
  return new_receipt;
end;
$$;

create function public.bandlink_guest_request_status(p_receipt uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case r.status when 'played' then 'accepted' else r.status end
  from public.bandlink_guest_receipts t join public.song_requests r on r.id = t.request_id
  where t.receipt = p_receipt and r.created_at > now() - interval '24 hours';
$$;

revoke execute on function public.bandlink_submit_tracked_request(text,text,uuid),
  public.bandlink_guest_request_status(uuid) from public, anon, authenticated;
grant execute on function public.bandlink_submit_tracked_request(text,text,uuid),
  public.bandlink_guest_request_status(uuid) to anon, authenticated;
commit;
