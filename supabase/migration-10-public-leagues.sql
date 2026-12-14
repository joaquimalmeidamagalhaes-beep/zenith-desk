-- Zenith Desk · migration 10: public leagues with weekly matchmaking, rank that belongs to the person
-- Run once in Supabase > SQL Editor, after migrations 2 to 9. Safe to run again. Nothing to edit.
--
-- How it works
--  * Private leagues (friends, invite code, seasons of 1 to 8 weeks) stay exactly as they were.
--  * Public league: you opt in once ("Join the public league") and stay in until you leave.
--    Every Monday at 9:30 AM ET everyone in the queue is placed into a group of up to 30 players
--    of the same division (Bronze ... Zenith). A group lasts one week (Mon-Fri), with its own
--    standings, chat, podium and trade posts. Groups with fewer than 10 people get the 4 bots.
--  * When the week ends: the top 20% of a group move up a division (they need 3+ trades and a profit),
--    the bottom 20% move down (groups of 5+). Someone with no trades that week is paused and can
--    rejoin with one click. Joining mid-week means you start next Monday. Leaving costs nothing.
--  * Your rank (RP, last 8 finished weeks) is yours and follows you to any league. The placement bonus is
--    now relative to the size of the league or group: top 10% +40, top 25% +25, top half +15 (best one counts).
--  * Matchmaking runs on its own: pg_cron calls it at the open when the extension is available, and the app
--    also triggers it the first time anyone opens the League tab after Monday 9:30 AM ET (whichever comes first).

-- ===== 1. Tables =====
alter table public.leagues add column if not exists week date;          -- null = private league; Monday of the group's week
alter table public.leagues add column if not exists division int;       -- public groups: 0 Bronze ... 6 Zenith
alter table public.leagues add column if not exists closed boolean not null default false; -- public group results processed
alter table public.leagues alter column owner drop not null;            -- public groups have no owner (no one can kick, set bots or seasons)
create index if not exists leagues_week on public.leagues(week) where week is not null;

create table if not exists public.public_queue(
  user_id uuid primary key references auth.users(id) on delete cascade,
  division int not null default 0 check (division between 0 and 6),
  active boolean not null default true,
  joined_at timestamptz not null default now(),
  paused_reason text
);
alter table public.public_queue enable row level security;
drop policy if exists "queue own" on public.public_queue;
create policy "queue own" on public.public_queue for select to authenticated using (user_id = auth.uid());
revoke all on public.public_queue from anon, authenticated;
grant select on public.public_queue to authenticated;

create table if not exists public.public_results(
  user_id uuid not null references auth.users(id) on delete cascade,
  week date not null,
  league_id uuid not null references public.leagues(id) on delete cascade,
  rnk int not null, cnt int not null, pl numeric not null, trades int not null,
  div_before int not null, div_after int not null,
  primary key (user_id, week)
);
alter table public.public_results enable row level security;
drop policy if exists "results own" on public.public_results;
create policy "results own" on public.public_results for select to authenticated using (user_id = auth.uid());
revoke all on public.public_results from anon, authenticated;
grant select on public.public_results to authenticated;

-- ===== 2. Who you can see =====
-- friends = people in your private leagues (watchlists, trades, item trades, "All friends" ranking)
create or replace function public.my_friends() returns setof uuid
language sql stable security definer set search_path = public as $$
  select auth.uid()
  union
  select m2.user_id from league_members m1 join leagues l on l.id = m1.league_id and l.week is null
    join league_members m2 on m2.league_id = m1.league_id
  where m1.user_id = auth.uid()
$$;
-- peers = friends + people in your public group this week or last week (their profile card, rank and level)
create or replace function public.my_peers() returns setof uuid
language sql stable security definer set search_path = public as $$
  select x from public.my_friends() x
  union
  select m2.user_id from league_members m1 join leagues l on l.id = m1.league_id and l.week >= public.cur_week() - 7
    join league_members m2 on m2.league_id = m1.league_id
  where m1.user_id = auth.uid()
$$;

-- public groups can't be joined with a code
create or replace function public.join_league(p_code text) returns public.leagues
language plpgsql security definer set search_path = public as $$
declare l leagues;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select * into l from leagues where code = upper(trim(p_code)) and week is null;
  if l.id is null then raise exception 'No league with that code'; end if;
  insert into league_members(league_id, user_id) values (l.id, auth.uid()) on conflict do nothing;
  return l;
end $$;

-- ===== 3. League views only count a public group's own week =====
create or replace function public.rankings(p_league uuid default null, p_season date default null)
returns table(user_id uuid, username text, avatar jsonb, is_bot boolean, pl numeric, ret_pct numeric, trades bigint, wins bigint, seasons bigint)
language sql stable security definer set search_path = public as $$
  with lw as (select (select week from leagues where id = p_league) as w),
  who as (
    select m.user_id from league_members m where p_league is not null and m.league_id = p_league and public.is_member(p_league)
    union
    select x from public.my_friends() x where p_league is null
  ),
  bw as (
    select lb.bot_id from league_bots lb where p_league is not null and lb.league_id = p_league and public.is_member(p_league)
    union
    select lb.bot_id from league_bots lb join league_members m on m.league_id = lb.league_id join leagues l on l.id = lb.league_id and l.week is null
     where p_league is null and m.user_id = auth.uid()
  ),
  people as (
    select w.user_id as id, p.username, p.avatar, false as is_bot,
      coalesce(sum(t.pl),0) as pl, count(t.id) as trades, count(t.id) filter (where t.pl > 0) as wins, count(distinct t.season) as seasons
    from who w join profiles p on p.id = w.user_id
    left join comp_trades t on t.user_id = w.user_id and (p_season is null or t.season = p_season)
      and ((select w from lw) is null or t.season = (select w from lw))
    group by w.user_id, p.username, p.avatar
  ),
  robots as (
    select b.id, b.username, b.avatar, true as is_bot,
      coalesce(sum(t.pl),0) as pl, count(t.id) as trades, count(t.id) filter (where t.pl > 0) as wins, count(distinct t.season) as seasons
    from bw join bots b on b.id = bw.bot_id
    left join bot_trades t on t.bot_id = b.id and (p_season is null or t.season = p_season)
      and ((select w from lw) is null or t.season = (select w from lw))
    group by b.id, b.username, b.avatar
  )
  select a.id, a.username, a.avatar, a.is_bot, a.pl, round(a.pl / (10000 * greatest(a.seasons,1)) * 100, 2), a.trades, a.wins, a.seasons
  from (select * from people union all select * from robots) a
  order by 6 desc, a.pl desc, a.trades asc
$$;

create or replace function public.rankings_range(p_league uuid, p_from date, p_to date)
returns table(user_id uuid, username text, avatar jsonb, is_bot boolean, pl numeric, ret_pct numeric, trades bigint, wins bigint, seasons bigint)
language sql stable security definer set search_path = public as $$
  with lw as (select (select week from leagues where id = p_league) as w),
  people as (
    select m.user_id as id, p.username, p.avatar, false as is_bot,
      coalesce(sum(t.pl),0) as pl, count(t.id) as trades, count(t.id) filter (where t.pl > 0) as wins, count(distinct t.season) as weeks
    from league_members m join profiles p on p.id = m.user_id
    left join comp_trades t on t.user_id = m.user_id and t.season between p_from and p_to
      and ((select w from lw) is null or t.season = (select w from lw))
    where m.league_id = p_league and public.is_member(p_league)
    group by m.user_id, p.username, p.avatar),
  robots as (
    select b.id, b.username, b.avatar, true,
      coalesce(sum(t.pl),0), count(t.id), count(t.id) filter (where t.pl > 0), count(distinct t.season)
    from league_bots lb join bots b on b.id = lb.bot_id
    left join bot_trades t on t.bot_id = b.id and t.season between p_from and p_to
      and ((select w from lw) is null or t.season = (select w from lw))
    where lb.league_id = p_league and public.is_member(p_league)
    group by b.id, b.username, b.avatar)
  select a.id, a.username, a.avatar, a.is_bot, a.pl, round(a.pl / 10000 * 100, 2), a.trades, a.wins, a.weeks
  from (select * from people union all select * from robots) a
  order by a.pl desc, a.trades desc
$$;

-- a public group has a single one-week "season"
create or replace function public.league_seasons(p_league uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare L record; today date := (now() at time zone 'America/New_York')::date; cur_week date; n int; out jsonb := '[]'::jsonb; k int; s0 date; s1 date; pod jsonb;
begin
  if not public.is_member(p_league) then raise exception 'Not a member'; end if;
  select * into L from leagues where id = p_league;
  cur_week := date_trunc('week', (now() at time zone 'America/New_York') + interval '2 days')::date;
  n := case when L.week is not null then 0 else greatest(floor((cur_week - L.season_anchor) / (7.0 * L.season_weeks))::int, 0) end;
  for k in 0..n loop
    s0 := coalesce(L.week, L.season_anchor + k * 7 * L.season_weeks); s1 := case when L.week is not null then L.week else s0 + 7 * (L.season_weeks - 1) end;
    select coalesce(jsonb_agg(x order by x.pl desc), '[]'::jsonb) into pod from (
      select * from (
        select c.user_id as id, p.username, p.avatar, false as is_bot, sum(c.pl) as pl, count(*) as trades
          from comp_trades c join league_members m on m.user_id = c.user_id and m.league_id = p_league join profiles p on p.id = c.user_id
         where c.season between s0 and s1 group by c.user_id, p.username, p.avatar
        union all
        select t.bot_id, b.username, b.avatar, true, sum(t.pl), count(*)
          from bot_trades t join league_bots lb on lb.bot_id = t.bot_id and lb.league_id = p_league join bots b on b.id = t.bot_id
         where t.season between s0 and s1 group by t.bot_id, b.username, b.avatar) y
      order by y.pl desc limit 3) x;
    out := out || jsonb_build_object('n', k + 1, 'start', s0, 'end', s1, 'finished', s1 + 5 <= today, 'podium', pod);
  end loop;
  return jsonb_build_object('weeks', case when L.week is not null then 1 else L.season_weeks end, 'anchor', coalesce(L.week, L.season_anchor),
    'public', L.week is not null, 'seasons', out);
end $$;

create or replace function public.league_feed(p_league uuid)
returns table(user_id uuid, username text, avatar jsonb, is_bot boolean, sym text, dir text, qty int, pl numeric, close_ts timestamptz)
language sql stable security definer set search_path = public as $$
  with lw as (select (select week from leagues where id = p_league) as w)
  select * from (
    select c.user_id, p.username, p.avatar, false, c.sym, c.dir, c.qty, c.pl, c.close_ts
      from comp_trades c join league_members m on m.user_id = c.user_id and m.league_id = p_league join profiles p on p.id = c.user_id
     where public.is_member(p_league) and ((select w from lw) is null or c.season = (select w from lw))
    union all
    select t.bot_id, b.username, b.avatar, true, t.sym, t.dir, t.qty, t.pl, t.close_ts
      from bot_trades t join league_bots lb on lb.bot_id = t.bot_id and lb.league_id = p_league join bots b on b.id = t.bot_id
     where public.is_member(p_league) and ((select w from lw) is null or t.season = (select w from lw))) f
  order by close_ts desc limit 40
$$;

create or replace function public.league_feed2(p_league uuid)
returns table(user_id uuid, username text, avatar jsonb, is_bot boolean, sym text, dir text, qty int, entry numeric, exit numeric, pl numeric, open_ts timestamptz, close_ts timestamptz)
language sql stable security definer set search_path = public as $$
  with lw as (select (select week from leagues where id = p_league) as w)
  select * from (
    select c.user_id, p.username, p.avatar, false, c.sym, c.dir, c.qty, c.entry, c.exit, c.pl, c.open_ts, c.close_ts
      from comp_trades c join league_members m on m.user_id = c.user_id and m.league_id = p_league join profiles p on p.id = c.user_id
     where public.is_member(p_league) and c.close_ts > now() - interval '21 days' and ((select w from lw) is null or c.season = (select w from lw))
    union all
    select t.bot_id, b.username, b.avatar, true, t.sym, t.dir, t.qty, t.entry, t.exit, t.pl, t.open_ts, t.close_ts
      from bot_trades t join league_bots lb on lb.bot_id = t.bot_id and lb.league_id = p_league join bots b on b.id = t.bot_id
     where public.is_member(p_league) and t.close_ts > now() - interval '21 days' and ((select w from lw) is null or t.season = (select w from lw))) f
  order by close_ts desc limit 60
$$;

create or replace function public.league_awards(p_league uuid, p_week date) returns jsonb
language sql stable security definer set search_path = public as $$
  with lw as (select (select week from leagues where id = p_league) as w),
  t as (
    select c.user_id as id, p.username, p.avatar, false as is_bot, c.pl, c.sym
      from comp_trades c join league_members m on m.user_id = c.user_id and m.league_id = p_league join profiles p on p.id = c.user_id
     where c.season = p_week and public.is_member(p_league) and ((select w from lw) is null or c.season = (select w from lw))
    union all
    select t.bot_id, b.username, b.avatar, true, t.pl, t.sym
      from bot_trades t join league_bots lb on lb.bot_id = t.bot_id and lb.league_id = p_league join bots b on b.id = t.bot_id
     where t.season = p_week and public.is_member(p_league) and ((select w from lw) is null or t.season = (select w from lw))),
  per as (select id, username, avatar, is_bot, sum(pl) as pl, count(*) as n, count(*) filter (where pl > 0)::numeric / count(*) as wr from t group by 1,2,3,4)
  select jsonb_build_object(
    'champion', (select to_jsonb(x) from (select id, username, avatar, is_bot, pl from per where pl > 0 order by pl desc limit 1) x),
    'best_trade', (select to_jsonb(x) from (select id, username, avatar, is_bot, pl, sym from t where pl > 0 order by pl desc limit 1) x),
    'most_active', (select to_jsonb(x) from (select id, username, avatar, is_bot, n from per order by n desc, pl desc limit 1) x),
    'sharpshooter', (select to_jsonb(x) from (select id, username, avatar, is_bot, round(wr * 100) as wr, n from per where n >= 3 order by wr desc, n desc limit 1) x))
$$;

-- notifications: private leagues + this week's public group
create or replace function public.my_leagues_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare LG record; out jsonb := '[]'::jsonb; wk date := public.cur_week(); s0 date; s1 date; rk jsonb; srk jsonb;
begin
  for LG in select l.* from leagues l join league_members m on m.league_id = l.id and m.user_id = auth.uid()
             where l.week is null or l.week = wk loop
    if LG.week is not null then s0 := LG.week; s1 := LG.week;
    else
      s0 := LG.season_anchor + (greatest(floor((wk - LG.season_anchor) / (7.0 * LG.season_weeks))::int, 0)) * 7 * LG.season_weeks;
      s1 := s0 + 7 * (LG.season_weeks - 1);
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('id', r.user_id, 'u', r.username, 'pl', r.pl, 'bot', r.is_bot) order by r.pl desc, r.trades desc), '[]'::jsonb)
      into rk from public.rankings_range(LG.id, wk, wk) r;
    select coalesce(jsonb_agg(r.user_id order by r.pl desc, r.trades desc), '[]'::jsonb) into srk from public.rankings_range(LG.id, s0, s1) r;
    out := out || jsonb_build_object('id', LG.id, 'name', LG.name, 'week', wk, 'season_start', s0, 'season_end', s1 + 4,
      'week_rank', rk, 'season_rank', srk, 'public', LG.week is not null,
      'members', case when LG.week is not null then '[]'::jsonb else
        (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'u', p.username)), '[]'::jsonb) from league_members m join profiles p on p.id = m.user_id where m.league_id = LG.id) end);
  end loop;
  return out;
end $$;

-- profile card: weeks won only count a public group's own week; "leagues" counts private leagues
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
  peers as (select m.league_id, m.user_id, l.week from league_members m join leagues l on l.id = m.league_id
             where m.league_id in (select league_id from league_members where league_members.user_id = p_user)),
  lw as (
    select pr.league_id, c.season, c.user_id, sum(c.pl) as pl from comp_trades c join peers pr on pr.user_id = c.user_id
    where c.season + 5 <= today and (pr.week is null or c.season = pr.week) group by pr.league_id, c.season, c.user_id),
  rk as (select lw.*, rank() over (partition by league_id, season order by lw.pl desc) as r, count(*) over (partition by league_id, season) as cnt from lw)
  select p.id, p.username, p.avatar, p.bio, p.fav_symbol, p.created_at,
    (select count(*) from mine), (select count(*) from mine where mine.pl > 0), (select coalesce(sum(mine.pl),0) from mine),
    (select max(mine.pl) from mine), (select mine.sym from mine order by mine.pl desc limit 1), (select min(mine.pl) from mine),
    (select count(*) from wk), (select count(*) from wk where wk.pl > 0),
    (select count(distinct (rk.season)) from rk where rk.user_id = p_user and rk.r = 1 and rk.cnt >= 2 and rk.pl > 0),
    (select count(*) from league_members lm join leagues l on l.id = lm.league_id and l.week is null where lm.user_id = p_user),
    (select coalesce(jsonb_agg(jsonb_build_object('season', wk.season, 'pl', wk.pl, 'n', wk.n) order by wk.season desc), '[]'::jsonb) from (select * from wk order by season desc limit 26) wk)
  from profiles p where p.id = p_user;
end $$;

-- ===== 4. Rank: yours, in every league; placement bonus relative to the league or group size =====
-- placement (best of the week, needs 3+ trades and 2+ traders with trades in that league or group):
--   top 10% +40 · top 25% +25 · top half +15   (1st of 2 is top 10%; 2nd of 3 is top half)
create or replace function public.rank_parts(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare wk date := public.cur_week(); r jsonb;
begin
  with weeks as (select (wk - 7 * g)::date as season from generate_series(1, 8) g),
  t as (
    select season, pl from comp_trades where user_id = p_user and season >= wk - 56 and season < wk
    union all
    select season, pl from bot_trades where bot_id = p_user and season >= wk - 56 and season < wk),
  mine as (select season, sum(pl) as pl, count(*) as n, count(*) filter (where pl > 0) as w from t group by season),
  lg as (select league_id from league_members where user_id = p_user
         union select league_id from league_bots where bot_id = p_user),
  ent as (select m.league_id, m.user_id as id from league_members m where m.league_id in (select league_id from lg)
          union select lb.league_id, lb.bot_id from league_bots lb where lb.league_id in (select league_id from lg)),
  allt as (select user_id as id, season, pl from comp_trades where season >= wk - 56 and season < wk
           union all select bot_id, season, pl from bot_trades where season >= wk - 56 and season < wk),
  wpl as (select e.league_id, a.season, e.id, sum(a.pl) as pl
            from ent e join leagues l on l.id = e.league_id join allt a on a.id = e.id
           where l.week is null or a.season = l.week group by 1, 2, 3),
  rk as (select wpl.*, rank() over (partition by league_id, season order by pl desc) as rnk,
                count(*) over (partition by league_id, season) as cnt from wpl),
  mr as (select season, rnk, cnt,
                case when rnk <= ceil(cnt * 0.10) then 40 when rnk <= ceil(cnt * 0.25) then 25 when rnk <= ceil(cnt * 0.5) then 15 else 0 end as bonus
           from rk where id = p_user and cnt >= 2),
  place as (select distinct on (season) season, rnk as best, cnt as of, bonus from mr order by season, bonus desc, rnk::numeric / cnt),
  pts as (
    select w.season, coalesce(m.n, 0) as n, coalesce(m.pl, 0) as pl, coalesce(m.w, 0) as wins, p.best, p.of,
      case when coalesce(m.n, 0) = 0 then 0 else
        greatest(-60, least(100, round(m.pl / 5)::int))
        + case when m.n >= 3 and m.w * 2 >= m.n then 10 else 0 end
        + case when m.n >= 3 then coalesce(p.bonus, 0) else 0 end
      end as pts
    from weeks w left join mine m on m.season = w.season left join place p on p.season = w.season)
  select jsonb_build_object(
    'rp', greatest(0, coalesce(sum(pts), 0))::int,
    'qualified', count(*) filter (where n >= 3),
    'weeks', coalesce(jsonb_agg(jsonb_build_object('week', season, 'pts', pts, 'pl', round(pl, 2), 'n', n, 'place', best, 'of', of) order by season desc), '[]'::jsonb))
  into r from pts;
  return r || jsonb_build_object('tier', case when (r->>'qualified')::int < 2 then -1 else public.rank_tier((r->>'rp')::int) end);
end $$;
revoke all on function public.rank_parts(uuid) from anon, authenticated, public;

-- ===== 5. XP: as in migration 8, plus +100 XP per promotion in the public league =====
-- A public group's week counts for "week won" (+300 XP). Season podium XP stays for private leagues only.
create or replace function public.xp_parts(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare today date := (now() at time zone 'America/New_York')::date; r jsonb;
begin
  with t as (
    select (close_ts at time zone 'America/New_York')::date as d, pl, season from comp_trades where user_id = p_user
    union all
    select (close_ts at time zone 'America/New_York')::date, pl, season from bot_trades where bot_id = p_user),
  dd as (select d, least(count(*), 10) as n, least(count(*) filter (where pl > 0), 10) as w from t group by d),
  wk as (select season, sum(pl) as pl from t where season + 5 <= today group by season),
  peers as (select m.league_id, m.user_id, l.week from league_members m join leagues l on l.id = m.league_id
            where m.league_id in (select league_id from league_members where user_id = p_user)),
  lw as (select pr.league_id, c.season, c.user_id, sum(c.pl) as pl from comp_trades c join peers pr on pr.user_id = c.user_id
         where c.season + 5 <= today and (pr.week is null or c.season = pr.week) group by pr.league_id, c.season, c.user_id),
  rk as (select lw.*, rank() over (partition by league_id, season order by lw.pl desc) as rnk,
                count(*) over (partition by league_id, season) as cnt from lw),
  ls as (select pr.league_id, l.season_anchor + (floor((c.season - l.season_anchor) / (7.0 * l.season_weeks))::int) * 7 * l.season_weeks as s0,
                l.season_weeks, c.user_id, sum(c.pl) as pl
           from comp_trades c join peers pr on pr.user_id = c.user_id join leagues l on l.id = pr.league_id
          where c.season >= l.season_anchor and l.week is null group by 1, 2, 3, 4),
  sr as (select ls.*, rank() over (partition by league_id, s0 order by ls.pl desc) as rnk, count(*) over (partition by league_id, s0) as cnt
           from ls where s0 + 7 * (season_weeks - 1) + 5 <= today)
  select jsonb_build_object(
    'trades', coalesce((select sum(n) from dd), 0) * 10,
    'wins',   coalesce((select sum(w) from dd), 0) * 5,
    'days',   (select count(*) from dd) * 20,
    'green',  (select count(*) from wk where wk.pl > 0) * 100,
    'won',    (select count(distinct season) from rk where rk.user_id = p_user and rnk = 1 and cnt >= 2 and rk.pl > 0) * 300,
    'season', coalesce((select sum(case when rnk = 1 and sr.pl > 0 then 1000 when rnk = 2 then 500 when rnk = 3 then 250 else 0 end)
                        from sr where sr.user_id = p_user and cnt >= 2), 0),
    'chal',   coalesce((select sum(xp) from challenge_claims where user_id = p_user), 0),
    'rank',   coalesce((select peak from user_ranks where user_id = p_user), 0) * 150,
    'promo',  (select count(*) from public_results where user_id = p_user and div_after > div_before) * 100,
    'titles', (select count(*) from sr where sr.user_id = p_user and cnt >= 2 and rnk = 1 and sr.pl > 0))
  into r;
  return r || jsonb_build_object('xp', (r->>'trades')::int + (r->>'wins')::int + (r->>'days')::int + (r->>'green')::int
    + (r->>'won')::int + (r->>'season')::int + (r->>'chal')::int + (r->>'rank')::int + (r->>'promo')::int);
end $$;
revoke all on function public.xp_parts(uuid) from anon, authenticated, public;

-- ===== 6. Matchmaking =====
create or replace function public.division_name(p int) returns text language sql immutable as $$
  select (array['Bronze','Silver','Gold','Platinum','Diamond','Master','Zenith'])[greatest(0, least(6, coalesce(p, 0))) + 1]
$$;
-- Monday 9:30 AM New York time of a week
create or replace function public.public_open(p_week date) returns timestamptz language sql stable as $$
  select (p_week::timestamp + time '09:30') at time zone 'America/New_York'
$$;

-- settle finished groups: rank each member, move divisions, pause people with no trades
create or replace function public.public_settle(p_before date) returns void
language plpgsql security definer set search_path = public as $$
declare G record; X record; up int; dn int; nd int; d0 int;
begin
  for G in select * from leagues where week is not null and week < p_before and not closed order by week loop
    for X in
      with mem as (
        select m.user_id, coalesce(sum(c.pl), 0) as pl, count(c.id) as n
          from league_members m left join comp_trades c on c.user_id = m.user_id and c.season = G.week
         where m.league_id = G.id group by m.user_id),
      r as (select mem.*, row_number() over (order by (n > 0) desc, pl desc, n desc) as rnk, count(*) over () as cnt from mem)
      select r.*, q.division as qd from r left join public_queue q on q.user_id = r.user_id
    loop
      up := ceil(X.cnt * 0.2); dn := case when X.cnt >= 5 then floor(X.cnt * 0.2) else 0 end;
      d0 := coalesce(X.qd, G.division);  -- your own division (a small group can mix divisions)
      if X.rnk <= up and X.n >= 3 and X.pl > 0 then nd := least(6, d0 + 1);
      elsif X.rnk > X.cnt - dn then nd := greatest(0, d0 - 1);
      else nd := d0; end if;
      insert into public_results(user_id, week, league_id, rnk, cnt, pl, trades, div_before, div_after)
        values (X.user_id, G.week, G.id, X.rnk, X.cnt, X.pl, X.n, d0, nd) on conflict do nothing;
      update public_queue set division = nd,
        active = case when X.n = 0 and joined_at < public.public_open(G.week) then false else active end,
        paused_reason = case when X.n = 0 and joined_at < public.public_open(G.week) then 'no trades in the week of ' || G.week else paused_reason end
       where user_id = X.user_id;
    end loop;
    update leagues set closed = true where id = G.id;
  end loop;
end $$;

-- form the groups of a week (does nothing before Monday 9:30 AM ET, or if the week already has groups)
create or replace function public.public_form(p_week date default null) returns int
language plpgsql security definer set search_path = public as $$
declare W date := coalesce(p_week, public.cur_week()); ids uuid[]; buf uuid[] := '{}'; bdiv int[] := '{}'; d int; n int; k int; i int; g int;
  made int := 0; lid uuid; last_lid uuid; gnum int[] := array[0,0,0,0,0,0,0]; dv int; c text; MIN_G constant int := 5; MAX_G constant int := 30;
begin
  if now() < public.public_open(W) then return 0; end if;
  perform pg_advisory_xact_lock(hashtext('zenith_public_form'));
  if exists (select 1 from leagues where week = W) then return 0; end if;
  perform public.public_settle(W);
  for d in 0..6 loop
    select coalesce(array_agg(user_id order by md5(user_id::text || W::text)), '{}') into ids
      from public_queue where active and division = d and joined_at < now();
    buf := buf || ids; bdiv := bdiv || array_fill(d, array[coalesce(array_length(ids, 1), 0)]);
    n := coalesce(array_length(buf, 1), 0);
    if n >= MIN_G or (d = 6 and n > 0) then
      if n < MIN_G and last_lid is not null and (select count(*) from league_members where league_id = last_lid) + n <= MAX_G + 10 then
        insert into league_members(league_id, user_id) select last_lid, u from unnest(buf) u on conflict do nothing;
      else
        k := ceil(n / MAX_G::numeric);
        for g in 0..k - 1 loop
          dv := bdiv[1 + (g * n / k + ((g + 1) * n / k - 1)) / 2];  -- division of the group's middle player
          gnum[dv + 1] := gnum[dv + 1] + 1;
          loop c := 'P' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 5)); exit when not exists (select 1 from leagues where code = c); end loop;
          insert into leagues(name, code, owner, week, division, season_weeks, season_anchor)
            values (public.division_name(dv) || ' League · Group ' || gnum[dv + 1], c, null, W, dv, 1, W) returning id into lid;
          insert into league_members(league_id, user_id)
            select lid, buf[i0] from generate_series(1 + g * n / k, (g + 1) * n / k) i0 on conflict do nothing;
          last_lid := lid; made := made + 1;
        end loop;
      end if;
      buf := '{}'; bdiv := '{}';
    end if;
  end loop;
  -- few people: bots keep it lively
  insert into league_bots(league_id, bot_id)
    select l.id, b.id from leagues l cross join bots b
     where l.week = W and (select count(*) from league_members m where m.league_id = l.id) < 10 on conflict do nothing;
  return made;
end $$;
revoke all on function public.public_settle(date), public.public_form(date) from anon, authenticated, public;

-- your public league status (also forms this week's groups the first time it's needed)
create or replace function public.public_status() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); W date := public.cur_week(); Q record; G record; RES record; nxt timestamptz;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if now() >= public.public_open(W) and not exists (select 1 from leagues where week = W) then perform public.public_form(W); end if;
  select * into Q from public_queue where user_id = me;
  select l.* into G from leagues l join league_members m on m.league_id = l.id and m.user_id = me
   where l.week is not null and l.week >= W - 7 order by l.week desc limit 1;
  select r.*, l.name into RES from public_results r join leagues l on l.id = r.league_id where r.user_id = me order by r.week desc limit 1;
  nxt := case when now() < public.public_open(W) then public.public_open(W) else public.public_open(W + 7) end;
  return jsonb_build_object(
    'queued', Q.user_id is not null and Q.active, 'paused', Q.user_id is not null and not Q.active, 'paused_reason', Q.paused_reason,
    'division', coalesce(Q.division, greatest(0, (public.rank_parts(me)->>'tier')::int)), 'joined_at', Q.joined_at,
    'week', W, 'next_open', nxt, 'live', now() >= public.public_open(W),
    'group', case when G.id is null then null else jsonb_build_object('id', G.id, 'name', G.name, 'week', G.week, 'division', G.division,
      'current', G.week = W, 'size', (select count(*) from league_members where league_id = G.id),
      'bots', (select count(*) from league_bots where league_id = G.id)) end,
    'last', case when RES.week is null then null else jsonb_build_object('week', RES.week, 'name', RES.name, 'rnk', RES.rnk, 'cnt', RES.cnt,
      'pl', round(RES.pl, 2), 'trades', RES.trades, 'from', RES.div_before, 'to', RES.div_after) end);
end $$;

-- opt in (you are placed at the next Monday 9:30 AM ET)
create or replace function public.public_join() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t int;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from profiles where id = me) then raise exception 'Pick a username first'; end if;
  t := greatest(0, (public.rank_parts(me)->>'tier')::int);
  insert into public_queue(user_id, division, active, joined_at) values (me, t, true, now())
    on conflict (user_id) do update set active = true, paused_reason = null,
      joined_at = case when public_queue.active then public_queue.joined_at else now() end;
  return public.public_status();
end $$;

-- opt out: leaves this week's group (your trades and rank stay yours)
create or replace function public.public_leave() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first'; end if;
  update public_queue set active = false, paused_reason = 'left' where user_id = me;
  delete from league_members m using leagues l where l.id = m.league_id and m.user_id = me and l.week = public.cur_week();
  return public.public_status();
end $$;

grant execute on function public.my_friends(), public.my_peers(), public.join_league(text), public.rankings(uuid, date),
  public.rankings_range(uuid, date, date), public.league_seasons(uuid), public.league_feed(uuid), public.league_feed2(uuid),
  public.league_awards(uuid, date), public.my_leagues_status(), public.profile_card(uuid), public.division_name(int),
  public.public_open(date), public.public_status(), public.public_join(), public.public_leave() to authenticated;

-- ===== 6b. Watchlists, closed trades and item trades stay between friends (private leagues) =====
create or replace function public.friend_view(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare P record; wl jsonb := null; tr jsonb := null; st record;
begin
  if p_user = auth.uid() or not exists (select 1 from public.my_friends() x where x = p_user) then raise exception 'Only friends from your private leagues'; end if;
  select * into P from profiles where id = p_user;
  if P.share_watchlist then
    select data->'watchlist' into wl from user_state
     where user_id = p_user and jsonb_typeof(data->'watchlist') = 'array' order by (mode = 'sim') desc, updated_at desc limit 1;
    select coalesce(jsonb_agg(w), '[]'::jsonb) into wl from (select w from jsonb_array_elements_text(coalesce(wl, '[]'::jsonb)) w
      where w ~ '^[A-Z0-9.]{1,10}$' limit 60) z;
  end if;
  if P.share_trades then
    select coalesce(jsonb_agg(x order by x.close_ts desc), '[]'::jsonb) into tr from (
      select * from (
        select 'league' as mode, sym, dir, qty, entry, exit, round(pl, 2) as pl, open_ts, close_ts, null::text as style
          from comp_trades where user_id = p_user
        union all
        select s.mode, t->>'sym', t->>'dir', (t->>'maxQty')::numeric,
               round((t->>'inVal')::numeric / nullif((t->>'inQty')::numeric, 0), 2),
               round((t->>'outVal')::numeric / nullif((t->>'outQty')::numeric, 0), 2),
               round((t->>'pl')::numeric - coalesce((t->>'fees')::numeric, 0), 2),
               to_timestamp((t->>'openTs')::numeric / 1000), to_timestamp((t->>'closeTs')::numeric / 1000), t->>'estilo'
          from user_state s, jsonb_array_elements(case when jsonb_typeof(s.data->'trades') = 'array' then s.data->'trades' else '[]'::jsonb end) t
         where s.user_id = p_user and s.mode in ('sim', 'alpaca') and jsonb_typeof(t->'closeTs') = 'number'
           and (t->>'sym') ~ '^[A-Z0-9.]{1,10}$' and t->>'dir' in ('long', 'short')) a
      order by close_ts desc limit 60) x;
  end if;
  return jsonb_build_object('user_id', p_user, 'username', P.username, 'avatar', P.avatar,
    'share_watchlist', P.share_watchlist, 'share_trades', P.share_trades, 'watchlist', wl, 'trades', tr);
end $$;

create or replace function public.trade_items(p_user uuid) returns table(item_id text, source text, got_at timestamptz)
language sql stable security definer set search_path = public as $$
  select u.item_id, u.source, u.created_at from user_items u
   where u.user_id = p_user and p_user in (select public.my_friends()) and public.is_tradable(p_user, u.item_id)
   order by u.item_id
$$;

create or replace function public.trade_offer(p_to uuid, p_give text[], p_want text[], p_note text default '') returns bigint
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); i text; nid bigint;
begin
  if me is null then raise exception 'Sign in first'; end if;
  p_give := coalesce(p_give, '{}'); p_want := coalesce(p_want, '{}');
  if p_to = me then raise exception 'Pick a friend'; end if;
  if p_to not in (select public.my_friends()) then raise exception 'You can only trade with friends from your private leagues'; end if;
  if cardinality(p_give) + cardinality(p_want) = 0 then raise exception 'Pick at least one item'; end if;
  if cardinality(p_give) > 4 or cardinality(p_want) > 4 then raise exception 'Up to 4 items on each side'; end if;
  foreach i in array p_give loop
    if not public.is_tradable(me, i) then raise exception 'You can''t trade %', i; end if;
    if exists (select 1 from user_items where user_id = p_to and item_id = i) then raise exception 'They already own %', i; end if;
  end loop;
  foreach i in array p_want loop
    if not public.is_tradable(p_to, i) then raise exception 'They can''t trade %', i; end if;
    if exists (select 1 from user_items where user_id = me and item_id = i) then raise exception 'You already own %', i; end if;
  end loop;
  if (select count(*) from item_trades where from_user = me and status = 'pending') >= 10 then
    raise exception 'You have 10 open offers. Cancel one first.';
  end if;
  insert into item_trades(from_user, to_user, give, want, note)
    values (me, p_to, coalesce((select array_agg(distinct x) from unnest(p_give) x), '{}'), coalesce((select array_agg(distinct x) from unnest(p_want) x), '{}'),
            left(coalesce(p_note, ''), 120))
    returning id into nid;
  return nid;
end $$;

create or replace function public.trade_friends() returns table(id uuid, username text, avatar jsonb)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.avatar from profiles p
   where p.id in (select public.my_friends()) and p.id <> auth.uid()
   order by lower(p.username)
$$;


-- ===== 7. Optional: run matchmaking at the open with pg_cron =====
-- Works when the pg_cron extension can be turned on (Supabase: Database > Extensions > pg_cron).
-- Two runs cover both EST and EDT; the one before 9:30 AM ET does nothing. Without pg_cron the app does it.
do $cron$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then raise notice 'pg_cron not available (%). The app will form the groups instead.', sqlerrm;
  end;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname in ('zenith-public-form-a', 'zenith-public-form-b');
    perform cron.schedule('zenith-public-form-a', '31 13 * * 1', 'select public.public_form()');
    perform cron.schedule('zenith-public-form-b', '31 14 * * 1', 'select public.public_form()');
  end if;
exception when others then raise notice 'Could not schedule matchmaking (%). The app will form the groups instead.', sqlerrm;
end $cron$;
