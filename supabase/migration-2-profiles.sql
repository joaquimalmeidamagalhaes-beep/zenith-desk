-- Zenith Desk migration 2: customizable profiles, avatars, stats, rankings and bots.
-- Run once in Supabase > SQL Editor (after setup.sql). Safe to run again.

alter table public.profiles add column if not exists avatar jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists bio text not null default '';
alter table public.profiles add column if not exists fav_symbol text not null default '';
alter table public.profiles drop constraint if exists profiles_bio_len;
alter table public.profiles add constraint profiles_bio_len check (char_length(bio) <= 160 and char_length(fav_symbol) <= 10 and pg_column_size(avatar) < 4000);

-- users that share at least one league with me (and me)
create or replace function public.my_peers() returns setof uuid
language sql stable security definer set search_path = public as $$
  select auth.uid()
  union
  select m2.user_id from league_members m1 join league_members m2 on m2.league_id = m1.league_id
  where m1.user_id = auth.uid()
$$;

-- Bots: simple, transparent strategies. Their trades are computed from public IEX prices by the app of any
-- league member who is online after the close, with fixed ids so every computation gives the same rows.
create table if not exists public.bots (
  id uuid primary key, username text unique not null, avatar jsonb not null default '{}'::jsonb,
  strategy text not null, about text not null default ''
);
alter table public.bots enable row level security;
drop policy if exists "bots read" on public.bots;
create policy "bots read" on public.bots for select to authenticated using (true);
insert into public.bots(id, username, avatar, strategy, about) values
 ('b0000000-0000-4000-8000-000000000001','IndexIvan','{"bg":4,"skin":2,"hair":1,"hc":5,"eyes":0,"mouth":2,"fh":0,"acc":1,"outfit":2,"oc":5}','index','Buys SPY at the open and sells at 3:55 PM. The benchmark: beat Ivan and you beat the market that day.'),
 ('b0000000-0000-4000-8000-000000000002','MomentumMia','{"bg":0,"skin":1,"hair":2,"hc":4,"eyes":2,"mouth":1,"fh":0,"acc":2,"outfit":0,"oc":2}','momentum','At 10:00 AM buys the strongest stock of the list since the open. Stop 1% below entry, sells at 3:55 PM.'),
 ('b0000000-0000-4000-8000-000000000003','ReversionRex','{"bg":2,"skin":4,"hair":3,"hc":0,"eyes":4,"mouth":4,"fh":1,"acc":0,"outfit":3,"oc":4}','reversion','At 10:00 AM buys the weakest stock of the list since the open, betting on a bounce. Target +1%, stop -1.5%, else sells at 3:55 PM.'),
 ('b0000000-0000-4000-8000-000000000004','BreakoutBea','{"bg":5,"skin":0,"hair":4,"hc":3,"eyes":1,"mouth":0,"fh":0,"acc":4,"outfit":1,"oc":1}','breakout','Opening-range breakout on QQQ: buys if price breaks the 9:30–10:00 high. Stop at the range low, sells at 3:55 PM.')
on conflict (id) do update set username=excluded.username, avatar=excluded.avatar, strategy=excluded.strategy, about=excluded.about;

create table if not exists public.league_bots (
  league_id uuid not null references public.leagues(id) on delete cascade,
  bot_id uuid not null references public.bots(id) on delete cascade,
  primary key (league_id, bot_id)
);
alter table public.league_bots enable row level security;
drop policy if exists "league bots read" on public.league_bots;
create policy "league bots read" on public.league_bots for select to authenticated using (public.is_member(league_id));

create or replace function public.set_league_bot(p_league uuid, p_bot uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from leagues where id = p_league and owner = auth.uid()) then raise exception 'Only the league creator can add or remove bots'; end if;
  if p_on then insert into league_bots values (p_league, p_bot) on conflict do nothing;
  else delete from league_bots where league_id = p_league and bot_id = p_bot; end if;
end $$;

create table if not exists public.bot_trades (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references public.bots(id) on delete cascade,
  client_id text unique not null,
  season date not null, sym text not null, dir text not null check (dir in ('long','short')),
  qty integer not null check (qty > 0 and qty < 100000),
  entry numeric not null check (entry > 0), exit numeric not null check (exit > 0), pl numeric not null,
  open_ts timestamptz not null, close_ts timestamptz not null,
  created_at timestamptz not null default now(),
  check (abs(pl - (exit - entry) * qty * (case when dir = 'long' then 1 else -1 end)) < 0.05),
  check (close_ts < now() and entry * qty <= 20000)
);
alter table public.bot_trades enable row level security;
drop policy if exists "bot trades read" on public.bot_trades;
create policy "bot trades read" on public.bot_trades for select to authenticated using (true);
drop policy if exists "bot trades insert" on public.bot_trades;
create policy "bot trades insert" on public.bot_trades for insert to authenticated with check (exists (select 1 from league_members where user_id = auth.uid()));

-- Rankings. p_league null = all my friends (everyone who shares a league with me, plus bots in my leagues).
-- p_season null = all time. ret_pct: weekly return for one season; for all time, the average weekly return over the weeks traded.
drop function if exists public.rankings(uuid, date);
create or replace function public.rankings(p_league uuid default null, p_season date default null)
returns table(user_id uuid, username text, avatar jsonb, is_bot boolean, pl numeric, ret_pct numeric, trades bigint, wins bigint, seasons bigint)
language sql stable security definer set search_path = public as $$
  with who as (
    select m.user_id from league_members m where p_league is not null and m.league_id = p_league and public.is_member(p_league)
    union
    select x from public.my_peers() x where p_league is null
  ),
  bw as (
    select lb.bot_id from league_bots lb where p_league is not null and lb.league_id = p_league and public.is_member(p_league)
    union
    select lb.bot_id from league_bots lb join league_members m on m.league_id = lb.league_id where p_league is null and m.user_id = auth.uid()
  ),
  people as (
    select w.user_id as id, p.username, p.avatar, false as is_bot,
      coalesce(sum(t.pl),0) as pl, count(t.id) as trades, count(t.id) filter (where t.pl > 0) as wins, count(distinct t.season) as seasons
    from who w join profiles p on p.id = w.user_id
    left join comp_trades t on t.user_id = w.user_id and (p_season is null or t.season = p_season)
    group by w.user_id, p.username, p.avatar
  ),
  robots as (
    select b.id, b.username, b.avatar, true as is_bot,
      coalesce(sum(t.pl),0) as pl, count(t.id) as trades, count(t.id) filter (where t.pl > 0) as wins, count(distinct t.season) as seasons
    from bw join bots b on b.id = bw.bot_id
    left join bot_trades t on t.bot_id = b.id and (p_season is null or t.season = p_season)
    group by b.id, b.username, b.avatar
  )
  select a.id, a.username, a.avatar, a.is_bot, a.pl, round(a.pl / (10000 * greatest(a.seasons,1)) * 100, 2), a.trades, a.wins, a.seasons
  from (select * from people union all select * from robots) a
  order by 6 desc, a.pl desc, a.trades asc
$$;

-- A bot's card (anyone signed in can see bots)
create or replace function public.bot_card(p_bot uuid)
returns table(user_id uuid, username text, avatar jsonb, strategy text, about text, trades bigint, wins bigint, pl numeric, best_pl numeric, best_sym text, worst_pl numeric, seasons bigint, green_weeks bigint, weeks jsonb)
language sql stable security definer set search_path = public as $$
  with mine as (select * from bot_trades where bot_id = p_bot), wk as (select season, sum(pl) pl, count(*) n from mine group by season)
  select b.id, b.username, b.avatar, b.strategy, b.about,
    (select count(*) from mine), (select count(*) from mine where pl > 0), (select coalesce(sum(pl),0) from mine),
    (select max(pl) from mine), (select sym from mine order by pl desc limit 1), (select min(pl) from mine),
    (select count(*) from wk), (select count(*) from wk where pl > 0),
    (select coalesce(jsonb_agg(jsonb_build_object('season', season, 'pl', pl, 'n', n) order by season desc), '[]'::jsonb) from (select * from wk order by season desc limit 26) x)
  from bots b where b.id = p_bot
$$;

-- One profile with all-time stats. Visible to me and to people who share a league with me.
create or replace function public.profile_card(p_user uuid)
returns table(user_id uuid, username text, avatar jsonb, bio text, fav_symbol text, joined timestamptz,
  trades bigint, wins bigint, pl numeric, best_pl numeric, best_sym text, worst_pl numeric, seasons bigint, green_weeks bigint, season_wins bigint, leagues bigint, weeks jsonb)
language plpgsql stable security definer set search_path = public as $$
declare today date := (now() at time zone 'America/New_York')::date;
begin
  if not exists (select 1 from public.my_peers() x where x = p_user) then raise exception 'Not visible'; end if;
  return query
  with mine as (select * from comp_trades c where c.user_id = p_user),
  wk as (select season, sum(mine.pl) as pl, count(*) as n from mine group by season),
  peers as (select m.league_id, m.user_id from league_members m where m.league_id in (select league_id from league_members where league_members.user_id = p_user)),
  lw as (
    select pr.league_id, c.season, c.user_id, sum(c.pl) as pl from comp_trades c join peers pr on pr.user_id = c.user_id
    where c.season + 5 <= today group by pr.league_id, c.season, c.user_id),
  rk as (select lw.*, rank() over (partition by league_id, season order by lw.pl desc) as r, count(*) over (partition by league_id, season) as cnt from lw)
  select p.id, p.username, p.avatar, p.bio, p.fav_symbol, p.created_at,
    (select count(*) from mine), (select count(*) from mine where mine.pl > 0), (select coalesce(sum(mine.pl),0) from mine),
    (select max(mine.pl) from mine), (select mine.sym from mine order by mine.pl desc limit 1), (select min(mine.pl) from mine),
    (select count(*) from wk), (select count(*) from wk where wk.pl > 0),
    (select count(distinct (rk.season)) from rk where rk.user_id = p_user and rk.r = 1 and rk.cnt >= 2 and rk.pl > 0),
    (select count(*) from league_members lm where lm.user_id = p_user),
    (select coalesce(jsonb_agg(jsonb_build_object('season', wk.season, 'pl', wk.pl, 'n', wk.n) order by wk.season desc), '[]'::jsonb) from (select * from wk order by season desc limit 26) wk)
  from profiles p where p.id = p_user;
end $$;

grant execute on function public.my_peers(), public.rankings(uuid, date), public.profile_card(uuid), public.bot_card(uuid), public.set_league_bot(uuid, uuid, boolean) to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select on public.bots, public.league_bots to authenticated;
grant select, insert on public.bot_trades to authenticated;
