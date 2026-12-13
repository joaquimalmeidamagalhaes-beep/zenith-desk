-- Zenith Desk: login, cloud sync and friend leagues.
-- Paste everything in Supabase > SQL Editor > New query, then click Run. Safe to run again.

-- 1) Profiles (public username)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (username ~ '^[A-Za-z0-9_.]{3,20}$'),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated using (true);
drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles for insert to authenticated with check (id = auth.uid());
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- 2) Cloud copy of each user's app state (one row per user per mode). Only the owner can read it.
create table if not exists public.user_state (
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, mode)
);
alter table public.user_state enable row level security;
drop policy if exists "state own" on public.user_state;
create policy "state own" on public.user_state for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 3) Leagues and members
create table if not exists public.leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 40),
  code text unique not null,
  owner uuid not null references auth.users(id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now()
);
create table if not exists public.league_members (
  league_id uuid not null references public.leagues(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (league_id, user_id)
);
alter table public.leagues enable row level security;
alter table public.league_members enable row level security;

create or replace function public.is_member(l uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from league_members where league_id = l and user_id = auth.uid()) $$;

drop policy if exists "leagues read" on public.leagues;
create policy "leagues read" on public.leagues for select to authenticated using (public.is_member(id) or owner = auth.uid());
drop policy if exists "members read" on public.league_members;
create policy "members read" on public.league_members for select to authenticated using (public.is_member(league_id));
drop policy if exists "members leave" on public.league_members;
create policy "members leave" on public.league_members for delete to authenticated using (user_id = auth.uid());

create or replace function public.create_league(p_name text) returns public.leagues
language plpgsql security definer set search_path = public as $$
declare l leagues; c text;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  loop
    c := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists(select 1 from leagues where code=c);
  end loop;
  insert into leagues(name, code, owner) values (trim(p_name), c, auth.uid()) returning * into l;
  insert into league_members(league_id, user_id) values (l.id, auth.uid());
  return l;
end $$;

create or replace function public.join_league(p_code text) returns public.leagues
language plpgsql security definer set search_path = public as $$
declare l leagues;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into l from leagues where code = upper(trim(p_code));
  if l.id is null then raise exception 'No league with that code'; end if;
  insert into league_members(league_id, user_id) values (l.id, auth.uid()) on conflict do nothing;
  return l;
end $$;

-- 4) Competition trades (closed day trades in League mode). Season = Monday of the trading week (NY date).
create table if not exists public.comp_trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  client_id text not null,
  season date not null,
  sym text not null,
  dir text not null check (dir in ('long','short')),
  qty integer not null check (qty > 0),
  entry numeric not null,
  exit numeric not null,
  pl numeric not null,
  open_ts timestamptz not null,
  close_ts timestamptz not null,
  created_at timestamptz not null default now(),
  unique (user_id, client_id)
);
alter table public.comp_trades enable row level security;
drop policy if exists "trades insert own" on public.comp_trades;
create policy "trades insert own" on public.comp_trades for insert to authenticated
  with check (user_id = auth.uid() and close_ts <= now() + interval '2 minutes' and created_at >= now() - interval '1 minute');
drop policy if exists "trades read own" on public.comp_trades;
create policy "trades read own" on public.comp_trades for select to authenticated using (user_id = auth.uid());

-- 5) Leaderboard: one row per member, starting cash $10,000, ranked by % return
create or replace function public.leaderboard(p_league uuid, p_season date)
returns table(user_id uuid, username text, pl numeric, ret_pct numeric, trades bigint, wins bigint, best numeric, worst numeric)
language sql stable security definer set search_path = public as $$
  select m.user_id, p.username,
    coalesce(sum(t.pl),0) as pl,
    round(coalesce(sum(t.pl),0) / 10000 * 100, 2) as ret_pct,
    count(t.id) as trades,
    count(t.id) filter (where t.pl > 0) as wins,
    max(t.pl) as best, min(t.pl) as worst
  from league_members m
  join profiles p on p.id = m.user_id
  left join comp_trades t on t.user_id = m.user_id and t.season = p_season
  where m.league_id = p_league and public.is_member(p_league)
  group by m.user_id, p.username
  order by pl desc, trades asc
$$;

grant execute on function public.create_league(text), public.join_league(text), public.leaderboard(uuid, date), public.is_member(uuid) to authenticated;

-- 6) API access. Needed when "Grant API access to new tables automatically" was off at project creation.
-- Row level security above still decides which rows each user can see or change.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.user_state, public.leagues, public.league_members, public.comp_trades to authenticated;
grant execute on all functions in schema public to authenticated;
