-- Zenith Desk · migration 7: friends (watchlist + closed trades), weekly challenges, notification status
-- Run once in Supabase > SQL Editor, after migrations 2 to 6. Safe to run again. Nothing to edit.

-- ===== 1. Friends =====
-- People in one of your leagues can see your watchlist and your closed trades (symbol, side, size, prices, P&L,
-- dates). Notes, emotions, keys and open positions are never shared. Each user can turn either one off on their profile.
alter table public.profiles add column if not exists share_watchlist boolean not null default true;
alter table public.profiles add column if not exists share_trades boolean not null default true;

create or replace function public.friend_view(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare P record; wl jsonb := null; tr jsonb := null; st record;
begin
  if p_user = auth.uid() or not exists (select 1 from public.my_peers() x where x = p_user) then raise exception 'Only people in your leagues'; end if;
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

-- ===== 2. Weekly challenges =====
-- Three challenges a week, the same for everyone, picked from this list in rotation. Progress is counted here
-- from your League trades of that week (the trades the server keeps), so it can't be faked from the browser.
create table if not exists public.challenges(
  id text primary key,
  title text not null,
  descr text not null,
  kind text not null check (kind in ('trades','wins','green_days','profit','symbols','streak','disciplined','bigwin')),
  target numeric not null,
  xp int not null,
  sort int not null default 0,
  active boolean not null default true
);
alter table public.challenges enable row level security;
drop policy if exists "challenges readable" on public.challenges;
create policy "challenges readable" on public.challenges for select to authenticated using (true);
insert into public.challenges(id, title, descr, kind, target, xp, sort) values
  ('trades5',  'Get in the game',  'Close 5 League trades this week',                              'trades',      5,   80, 1),
  ('wins3',    'Three for three',  'Close 3 winning League trades this week',                      'wins',        3,   80, 2),
  ('green2',   'Two green days',   'Finish 2 days in profit this week',                            'green_days',  2,  120, 3),
  ('profit200','Make it count',    'End the week up at least $200',                                'profit',    200,  150, 4),
  ('syms3',    'Explorer',         'Trade 3 different stocks this week',                           'symbols',     3,   60, 5),
  ('streak3',  'Hot streak',       'Win 3 trades in a row',                                        'streak',      3,  120, 6),
  ('disc5',    'Cut losses short', 'Close 5 trades this week without any single loss over $100',   'disciplined', 5,  120, 7),
  ('big150',   'Let it run',       'Win $150 or more on a single trade',                           'bigwin',    150,  100, 8)
on conflict (id) do update set title = excluded.title, descr = excluded.descr, kind = excluded.kind, target = excluded.target, xp = excluded.xp, sort = excluded.sort;

create table if not exists public.challenge_claims(
  user_id uuid not null references auth.users(id) on delete cascade,
  week date not null,
  challenge_id text not null,         -- a challenge id, or 'bonus' for finishing all three
  xp int not null,
  item_id text,
  claimed_at timestamptz not null default now(),
  primary key (user_id, week, challenge_id)
);
alter table public.challenge_claims enable row level security;
drop policy if exists "own claims readable" on public.challenge_claims;
create policy "own claims readable" on public.challenge_claims for select to authenticated using (user_id = auth.uid());
revoke all on public.challenge_claims from anon, authenticated;
grant select on public.challenge_claims to authenticated;
grant select on public.challenges to authenticated;

create or replace function public.cur_week() returns date language sql stable as
$$ select date_trunc('week', (now() at time zone 'America/New_York') + interval '2 days')::date $$;

-- the three challenges of a week
create or replace function public.week_challenges(p_week date) returns setof public.challenges
language sql stable security definer set search_path = public as $$
  with a as (select c.*, row_number() over (order by sort, id) - 1 as rn, count(*) over () as n from challenges c where active)
  select id, title, descr, kind, target, xp, sort, active from a
   where rn in (((p_week - date '2026-01-05') / 7 * 3) % n, ((p_week - date '2026-01-05') / 7 * 3 + 1) % n, ((p_week - date '2026-01-05') / 7 * 3 + 2) % n)
   order by sort
$$;

create or replace function public.challenge_value(p_user uuid, p_week date, p_kind text) returns numeric
language sql stable security definer set search_path = public as $$
  with t as (select pl, sym, close_ts, (close_ts at time zone 'America/New_York')::date as d from comp_trades where user_id = p_user and season = p_week),
  s as (select pl > 0 as w, row_number() over (order by close_ts) - row_number() over (partition by pl > 0 order by close_ts) as g from t)
  select coalesce(case p_kind
    when 'trades' then (select count(*) from t)
    when 'wins' then (select count(*) from t where pl > 0)
    when 'green_days' then (select count(*) from (select d from t group by d having sum(pl) > 0) x)
    when 'profit' then (select sum(pl) from t)
    when 'symbols' then (select count(distinct sym) from t)
    when 'streak' then (select max(c) from (select count(*) as c from s where w group by g) x)
    when 'disciplined' then (select case when min(pl) >= -100 then count(*) else 0 end from t)
    when 'bigwin' then (select max(pl) from t)
  end, 0)
$$;
revoke all on function public.challenge_value(uuid, date, text) from anon, authenticated, public;

-- this week's (or last week's) challenges with your progress
create or replace function public.my_challenges(p_week date default null) returns jsonb
language sql stable security definer set search_path = public as $$
  with w as (select coalesce(p_week, public.cur_week()) as wk),
  c as (select ch.*, public.challenge_value(auth.uid(), (select wk from w), ch.kind) as v from w, public.week_challenges(w.wk) ch)
  select jsonb_build_object('week', (select wk from w),
    'ends', (select wk + 4 from w),
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'descr', c.descr, 'kind', c.kind, 'target', c.target, 'xp', c.xp,
               'value', round(c.v, 2), 'done', c.v >= c.target,
               'claimed', exists (select 1 from challenge_claims k where k.user_id = auth.uid() and k.week = (select wk from w) and k.challenge_id = c.id)) order by c.sort) from c), '[]'::jsonb),
    'bonus', (select to_jsonb(k) from challenge_claims k where k.user_id = auth.uid() and k.week = (select wk from w) and k.challenge_id = 'bonus'),
    'total_xp', coalesce((select sum(xp) from challenge_claims where user_id = auth.uid()), 0))
$$;

-- collect a finished challenge (this week or last week). 'bonus' needs all three, and gives 150 XP plus a free shop item.
create or replace function public.claim_challenge(p_week date, p_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); ch record; it text; done int;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if p_week not in (public.cur_week(), public.cur_week() - 7) then raise exception 'That week is closed'; end if;
  if p_id = 'bonus' then
    select count(*) into done from challenge_claims k where k.user_id = me and k.week = p_week and k.challenge_id in (select id from public.week_challenges(p_week));
    if done < 3 then raise exception 'Finish all three challenges first'; end if;
    select s.id into it from shop_items s where s.active and not s.exclusive and s.rarity in ('common', 'rare')
       and not exists (select 1 from user_items u where u.user_id = me and u.item_id = s.id)
     order by md5(me::text || p_week::text || s.id) limit 1;
    insert into challenge_claims(user_id, week, challenge_id, xp, item_id) values (me, p_week, 'bonus', 150, it) on conflict do nothing;
    if not found then return (select jsonb_build_object('xp', k.xp, 'item', k.item_id, 'already', true) from challenge_claims k where k.user_id = me and k.week = p_week and k.challenge_id = 'bonus'); end if;
    if it is not null then insert into user_items(user_id, item_id, source) values (me, it, 'gift') on conflict do nothing; end if;
    return jsonb_build_object('xp', 150, 'item', it);
  end if;
  select * into ch from public.week_challenges(p_week) w where w.id = p_id;
  if ch.id is null then raise exception 'Not a challenge of that week'; end if;
  if public.challenge_value(me, p_week, ch.kind) < ch.target then raise exception 'Not finished yet'; end if;
  insert into challenge_claims(user_id, week, challenge_id, xp) values (me, p_week, ch.id, ch.xp) on conflict do nothing;
  return jsonb_build_object('xp', ch.xp);
end $$;

-- ===== 3. XP: add challenge rewards (same as migration 5 plus 'chal') =====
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
    'chal',   coalesce((select sum(xp) from challenge_claims where user_id = p_user), 0),
    'titles', (select count(*) from sr where sr.user_id = p_user and cnt >= 2 and rnk = 1 and sr.pl > 0))
  into r;
  return r || jsonb_build_object('xp', (r->>'trades')::int + (r->>'wins')::int + (r->>'days')::int + (r->>'green')::int + (r->>'won')::int + (r->>'season')::int + (r->>'chal')::int);
end $$;
revoke all on function public.xp_parts(uuid) from anon, authenticated, public;

-- ===== 4. Notification status: one call for all your leagues =====
-- The app compares this with what it saw last time (ranking changes, new members, season ending).
create or replace function public.my_leagues_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare LG record; out jsonb := '[]'::jsonb; wk date := public.cur_week(); s0 date; s1 date; rk jsonb; srk jsonb;
begin
  for LG in select l.* from leagues l join league_members m on m.league_id = l.id and m.user_id = auth.uid() loop
    s0 := LG.season_anchor + (greatest(floor((wk - LG.season_anchor) / (7.0 * LG.season_weeks))::int, 0)) * 7 * LG.season_weeks;
    s1 := s0 + 7 * (LG.season_weeks - 1);
    select coalesce(jsonb_agg(jsonb_build_object('id', r.user_id, 'u', r.username, 'pl', r.pl, 'bot', r.is_bot) order by r.pl desc, r.trades desc), '[]'::jsonb)
      into rk from public.rankings_range(LG.id, wk, wk) r;
    select coalesce(jsonb_agg(r.user_id order by r.pl desc, r.trades desc), '[]'::jsonb) into srk from public.rankings_range(LG.id, s0, s1) r;
    out := out || jsonb_build_object('id', LG.id, 'name', LG.name, 'week', wk, 'season_start', s0, 'season_end', s1 + 4,
      'week_rank', rk, 'season_rank', srk,
      'members', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'u', p.username)), '[]'::jsonb) from league_members m join profiles p on p.id = m.user_id where m.league_id = LG.id));
  end loop;
  return out;
end $$;

grant execute on function public.friend_view(uuid), public.my_challenges(date), public.claim_challenge(date, text),
  public.my_leagues_status(), public.cur_week(), public.week_challenges(date) to authenticated;
