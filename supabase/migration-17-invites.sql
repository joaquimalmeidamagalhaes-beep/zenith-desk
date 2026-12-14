-- Zenith Desk · migration 17: invite links with a reward for both people
-- Run once in the Supabase SQL Editor, after migration 14 (15 and 16 can come before or after).
-- A link looks like  https://<site>/?join=ABC123&by=<inviter user id>
-- Opening it joins the private league; if the new person's account is less than 7 days old and was
-- never invited before, both get +150 XP (XP is also Zenith Coins). An inviter is rewarded for at most 20 people.

create table if not exists public.invites(
  invitee uuid primary key references auth.users(id) on delete cascade,
  inviter uuid not null references auth.users(id) on delete cascade,
  league_id uuid references public.leagues(id) on delete set null,
  xp int not null default 150,
  created_at timestamptz not null default now()
);
create index if not exists invites_inviter on public.invites(inviter);
alter table public.invites enable row level security;   -- no policies: only the functions below touch it

create or replace function public.join_by_invite(p_code text, p_by uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); l leagues; ok boolean := false; born timestamptz; n int;
begin
  if me is null then raise exception 'Not signed in'; end if;
  l := public.join_league(p_code);
  if p_by is not null and p_by <> me
     and exists (select 1 from league_members where league_id = l.id and user_id = p_by)
     and not exists (select 1 from invites where invitee = me) then
    select created_at into born from auth.users where id = me;
    select count(*) into n from invites where inviter = p_by;
    if born > now() - interval '7 days' and n < 20 then
      insert into invites(invitee, inviter, league_id) values (me, p_by, l.id) on conflict do nothing;
      ok := found;
    end if;
  end if;
  return jsonb_build_object('league', jsonb_build_object('id', l.id, 'name', l.name, 'code', l.code),
                            'reward', ok, 'xp', case when ok then 150 else 0 end);
end $$;
revoke all on function public.join_by_invite(text, uuid) from anon, public;
grant execute on function public.join_by_invite(text, uuid) to authenticated;

-- how many friends I brought (for the League page)
create or replace function public.my_invites() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('count', count(*), 'xp', coalesce(sum(xp), 0)) from invites where inviter = auth.uid()
$$;
grant execute on function public.my_invites() to authenticated;

-- XP: as in migration 12, plus 'invite' (both sides of each rewarded invite)
create or replace function public.xp_parts(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb := public.xp_parts_core(p_user); dx int; qx int; ix int;
begin
  select coalesce(sum(xp), 0) into dx from daily_claims where user_id = p_user;
  select coalesce(sum(xp), 0) into qx from quest_claims where user_id = p_user;
  select coalesce(sum(xp), 0) into ix from invites where invitee = p_user or inviter = p_user;
  return r || jsonb_build_object('daily', dx, 'quest', qx, 'invite', ix, 'xp', coalesce((r->>'xp')::int, 0) + dx + qx + ix);
end $$;
revoke all on function public.xp_parts(uuid) from anon, authenticated, public;
