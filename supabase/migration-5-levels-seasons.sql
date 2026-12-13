-- Zenith Desk · migration 5: levels (XP) and League seasons
-- Run once in Supabase > SQL Editor, after migrations 2 to 4. Safe to run again.

-- ===== Seasons =====
-- The $10,000 account still resets every week. A season groups weeks (4 by default, the league owner picks
-- 1, 2, 4 or 8): the season ranking adds up the weeks, and when it ends the standings start over
-- and the winner goes into the league's hall of champions.
alter table public.leagues add column if not exists season_weeks int not null default 4;
alter table public.leagues drop constraint if exists leagues_season_weeks_ok;
alter table public.leagues add constraint leagues_season_weeks_ok check (season_weeks in (1,2,4,8));
-- first Monday of season 1 (a league made on a weekend starts the next Monday)
alter table public.leagues add column if not exists season_anchor date;
update public.leagues set season_anchor = date_trunc('week', (created_at at time zone 'America/New_York') + interval '2 days')::date where season_anchor is null;
alter table public.leagues alter column season_anchor set default date_trunc('week', (now() at time zone 'America/New_York') + interval '2 days')::date;
alter table public.leagues alter column season_anchor set not null;

-- all seasons of a league up to now: number, first Monday, last Monday, finished?, champion and podium
create or replace function public.league_seasons(p_league uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare L record; today date := (now() at time zone 'America/New_York')::date; cur_week date; n int; out jsonb := '[]'::jsonb; k int; s0 date; s1 date; pod jsonb;
begin
  if not public.is_member(p_league) then raise exception 'Not a member'; end if;
  select * into L from leagues where id = p_league;
  cur_week := date_trunc('week', (now() at time zone 'America/New_York') + interval '2 days')::date;
  n := greatest(floor((cur_week - L.season_anchor) / (7.0 * L.season_weeks))::int, 0);
  for k in 0..n loop
    s0 := L.season_anchor + k * 7 * L.season_weeks; s1 := s0 + 7 * (L.season_weeks - 1);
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
  return jsonb_build_object('weeks', L.season_weeks, 'anchor', L.season_anchor, 'seasons', out);
end $$;

-- ranking for any range of weeks (a season, or one week)
create or replace function public.rankings_range(p_league uuid, p_from date, p_to date)
returns table(user_id uuid, username text, avatar jsonb, is_bot boolean, pl numeric, ret_pct numeric, trades bigint, wins bigint, seasons bigint)
language sql stable security definer set search_path = public as $$
  with people as (
    select m.user_id as id, p.username, p.avatar, false as is_bot,
      coalesce(sum(t.pl),0) as pl, count(t.id) as trades, count(t.id) filter (where t.pl > 0) as wins, count(distinct t.season) as weeks
    from league_members m join profiles p on p.id = m.user_id
    left join comp_trades t on t.user_id = m.user_id and t.season between p_from and p_to
    where m.league_id = p_league and public.is_member(p_league)
    group by m.user_id, p.username, p.avatar),
  robots as (
    select b.id, b.username, b.avatar, true,
      coalesce(sum(t.pl),0), count(t.id), count(t.id) filter (where t.pl > 0), count(distinct t.season)
    from league_bots lb join bots b on b.id = lb.bot_id
    left join bot_trades t on t.bot_id = b.id and t.season between p_from and p_to
    where lb.league_id = p_league and public.is_member(p_league)
    group by b.id, b.username, b.avatar)
  select a.id, a.username, a.avatar, a.is_bot, a.pl, round(a.pl / 10000 * 100, 2), a.trades, a.wins, a.weeks
  from (select * from people union all select * from robots) a
  order by a.pl desc, a.trades desc
$$;

-- latest closed trades in a league (members and its bots)
create or replace function public.league_feed(p_league uuid)
returns table(user_id uuid, username text, avatar jsonb, is_bot boolean, sym text, dir text, qty int, pl numeric, close_ts timestamptz)
language sql stable security definer set search_path = public as $$
  select * from (
    select c.user_id, p.username, p.avatar, false, c.sym, c.dir, c.qty, c.pl, c.close_ts
      from comp_trades c join league_members m on m.user_id = c.user_id and m.league_id = p_league join profiles p on p.id = c.user_id
     where public.is_member(p_league)
    union all
    select t.bot_id, b.username, b.avatar, true, t.sym, t.dir, t.qty, t.pl, t.close_ts
      from bot_trades t join league_bots lb on lb.bot_id = t.bot_id and lb.league_id = p_league join bots b on b.id = t.bot_id
     where public.is_member(p_league)) f
  order by close_ts desc limit 40
$$;

-- weekly awards for one week
create or replace function public.league_awards(p_league uuid, p_week date) returns jsonb
language sql stable security definer set search_path = public as $$
  with t as (
    select c.user_id as id, p.username, p.avatar, false as is_bot, c.pl, c.sym
      from comp_trades c join league_members m on m.user_id = c.user_id and m.league_id = p_league join profiles p on p.id = c.user_id
     where c.season = p_week and public.is_member(p_league)
    union all
    select t.bot_id, b.username, b.avatar, true, t.pl, t.sym
      from bot_trades t join league_bots lb on lb.bot_id = t.bot_id and lb.league_id = p_league join bots b on b.id = t.bot_id
     where t.season = p_week and public.is_member(p_league)),
  per as (select id, username, avatar, is_bot, sum(pl) as pl, count(*) as n, count(*) filter (where pl > 0)::numeric / count(*) as wr from t group by 1,2,3,4)
  select jsonb_build_object(
    'champion', (select to_jsonb(x) from (select id, username, avatar, is_bot, pl from per where pl > 0 order by pl desc limit 1) x),
    'best_trade', (select to_jsonb(x) from (select id, username, avatar, is_bot, pl, sym from t where pl > 0 order by pl desc limit 1) x),
    'most_active', (select to_jsonb(x) from (select id, username, avatar, is_bot, n from per order by n desc, pl desc limit 1) x),
    'sharpshooter', (select to_jsonb(x) from (select id, username, avatar, is_bot, round(wr * 100) as wr, n from per where n >= 3 order by wr desc, n desc limit 1) x))
$$;

-- owner changes the season length: a new season starts with the current week
create or replace function public.set_league_season(p_league uuid, p_weeks int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from leagues where id = p_league and owner = auth.uid()) then raise exception 'Only the league owner can change this'; end if;
  if p_weeks not in (1,2,4,8) then raise exception 'Season length must be 1, 2, 4 or 8 weeks'; end if;
  update leagues set season_weeks = p_weeks,
    season_anchor = date_trunc('week', (now() at time zone 'America/New_York') + interval '2 days')::date
   where id = p_league and season_weeks <> p_weeks;
end $$;

grant execute on function public.league_seasons(uuid), public.rankings_range(uuid, date, date), public.league_feed(uuid),
  public.league_awards(uuid, date), public.set_league_season(uuid, int) to authenticated;

-- ===== Levels =====
-- XP is computed here from the League trades stored on the server, so nobody can type in their own XP.
--   10 XP per closed League trade (max 10 trades a day count)
--    5 XP per winning trade (same daily cap)
--   20 XP per day traded
--  100 XP per finished week in profit
--  300 XP per week won in one of your leagues (at least 2 traders, in profit)
-- 1000 / 500 / 250 XP for 1st / 2nd / 3rd place in a finished League season (1st needs a profit)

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
  peers as (select m.league_id, m.user_id from league_members m
            where m.league_id in (select league_id from league_members where user_id = p_user)),
  lw as (select pr.league_id, c.season, c.user_id, sum(c.pl) as pl from comp_trades c join peers pr on pr.user_id = c.user_id
         where c.season + 5 <= today group by pr.league_id, c.season, c.user_id),
  rk as (select lw.*, rank() over (partition by league_id, season order by lw.pl desc) as rnk,
                count(*) over (partition by league_id, season) as cnt from lw),
  ls as (select pr.league_id, l.season_anchor + (floor((c.season - l.season_anchor) / (7.0 * l.season_weeks))::int) * 7 * l.season_weeks as s0,
                l.season_weeks, c.user_id, sum(c.pl) as pl
           from comp_trades c join peers pr on pr.user_id = c.user_id join leagues l on l.id = pr.league_id
          where c.season >= l.season_anchor group by 1, 2, 3, 4),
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
    'titles', (select count(*) from sr where sr.user_id = p_user and cnt >= 2 and rnk = 1 and sr.pl > 0))
  into r;
  return r || jsonb_build_object('xp', (r->>'trades')::int + (r->>'wins')::int + (r->>'days')::int + (r->>'green')::int + (r->>'won')::int + (r->>'season')::int);
end $$;

-- XP for you, the people in your leagues and the bots
create or replace function public.levels(p_users uuid[]) returns table(user_id uuid, xp int, parts jsonb)
language sql stable security definer set search_path = public as $$
  select u, (public.xp_parts(u)->>'xp')::int, public.xp_parts(u)
  from unnest(p_users[1:100]) u
  where u in (select public.my_peers()) or u in (select id from bots)
$$;

revoke all on function public.xp_parts(uuid) from anon, authenticated, public;
grant execute on function public.levels(uuid[]) to authenticated;
