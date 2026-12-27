begin;

create table public.band_member_invites (
  code uuid primary key default gen_random_uuid(),
  band_id uuid not null references public.bands(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  expires_at timestamptz not null default now() + interval '24 hours',
  used_at timestamptz
);
alter table public.band_member_invites enable row level security;
revoke all on public.band_member_invites from public, anon, authenticated;

create function public.bandlink_invite_member(p_band uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  invite uuid;
begin
  if not exists (select 1 from public.band_members where band_id = p_band and user_id = auth.uid() and role = 'owner') then
    raise sqlstate '42501' using message = 'Access denied';
  end if;
  insert into public.band_member_invites (band_id, created_by) values (p_band, auth.uid()) returning code into invite;
  return invite::text;
end;
$$;

create function public.bandlink_setup_member(p_band_name text, p_invite text, p_name text, p_position text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  member_id uuid := auth.uid();
  target uuid;
  band_name text := btrim(coalesce(p_band_name, ''));
  person text := btrim(coalesce(p_name, ''));
  position_name text := btrim(coalesce(p_position, ''));
  invite text := lower(btrim(coalesce(p_invite, '')));
  band_slug text;
begin
  if member_id is null then raise sqlstate '42501' using message = 'Access denied'; end if;
  if char_length(person) not between 1 and 80 or char_length(position_name) not between 1 and 60
    or char_length(band_name) > 120 or (band_name = '') = (invite = '') then
    raise sqlstate 'PT400' using message = 'Invalid profile';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(member_id::text, 0));
  if exists (select 1 from public.band_members where user_id = member_id) then
    raise sqlstate 'PT409' using message = 'Already a member';
  end if;
  if invite = '' then
    band_slug := trim(both '-' from left(regexp_replace(translate(lower(band_name), 'čćšžđ', 'ccszd'), '[^a-z0-9]+', '-', 'g'), 56));
    target := gen_random_uuid();
    insert into public.bands(id, name, slug)
      values(target, band_name, coalesce(nullif(band_slug, ''), 'bend') || '-' || left(target::text, 8));
    insert into public.band_repertoires(band_id, name, is_main) values(target, 'Glavni repertoar', true);
  else
    if invite !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise sqlstate 'PT404' using message = 'Invalid invitation';
    end if;
    update public.band_member_invites set used_at = now()
      where code = invite::uuid and used_at is null and expires_at > now()
      returning band_id into target;
    if target is null then raise sqlstate 'PT404' using message = 'Invalid invitation'; end if;
  end if;
  insert into public.band_members(band_id, user_id, display_name, role)
    values(target, member_id, person, case when invite = '' then 'owner' else 'member' end);
  insert into public.band_member_profiles(band_id, user_id, musical_role)
    values(target, member_id, position_name);
  return target;
end;
$$;

revoke all on function public.bandlink_invite_member(uuid), public.bandlink_setup_member(text,text,text,text)
  from public, anon, authenticated;
grant execute on function public.bandlink_invite_member(uuid), public.bandlink_setup_member(text,text,text,text)
  to authenticated;

commit;
