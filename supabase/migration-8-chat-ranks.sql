-- Zenith Desk · migration 8: league chat, ranked tiers (Bronze to Zenith) and rank frames
-- Run once in Supabase > SQL Editor, after migrations 2 to 7. Safe to run again.

-- ===== 1. League chat =====
-- Members of a league can read and write its chat. Closed League trades show up in the chat on
-- their own (the app merges league_feed2 into the conversation), so nobody can fake a result.
create table if not exists public.league_messages(
  id bigint generated always as identity primary key,
  league_id uuid not null references public.leagues(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index if not exists league_messages_league on public.league_messages(league_id, id desc);
alter table public.league_messages enable row level security;
drop policy if exists "chat read" on public.league_messages;
create policy "chat read" on public.league_messages for select to authenticated using (public.is_member(league_id));
drop policy if exists "chat write" on public.league_messages;
create policy "chat write" on public.league_messages for insert to authenticated
  with check (user_id = auth.uid() and public.is_member(league_id));
-- you can delete your own messages; the league creator can delete any message in the league
drop policy if exists "chat delete" on public.league_messages;
create policy "chat delete" on public.league_messages for delete to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.leagues l where l.id = league_id and l.owner = auth.uid()));
revoke all on public.league_messages from anon, authenticated;
grant select, insert, delete on public.league_messages to authenticated;

-- anti-spam: at most 5 messages in 10 seconds
create or replace function public.chat_rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from league_messages where user_id = new.user_id and created_at > now() - interval '10 seconds') >= 5 then
    raise exception 'Slow down: too many messages' using errcode = 'P0001';
  end if;
  new.body := btrim(new.body);
  new.created_at := now();
  return new;
end $$;
drop trigger if exists league_messages_rate on public.league_messages;
create trigger league_messages_rate before insert on public.league_messages for each row execute function public.chat_rate_limit();
revoke all on function public.chat_rate_limit() from anon, authenticated, public;

-- latest messages (newer than p_after) with the sender's name and character
create or replace function public.league_chat(p_league uuid, p_after bigint default 0)
returns table(id bigint, user_id uuid, username text, avatar jsonb, body text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select * from (
    select m.id, m.user_id, p.username, p.avatar, m.body, m.created_at
      from league_messages m join profiles p on p.id = m.user_id
     where m.league_id = p_league and m.id > coalesce(p_after, 0) and public.is_member(p_league)
     order by m.id desc limit 80) x
  order by id
$$;

-- closed League trades for the chat, with entry and exit prices (for the trade card)
create or replace function public.league_feed2(p_league uuid)
returns table(user_id uuid, username text, avatar jsonb, is_bot boolean, sym text, dir text, qty int, entry numeric, exit numeric, pl numeric, open_ts timestamptz, close_ts timestamptz)
language sql stable security definer set search_path = public as $$
  select * from (
    select c.user_id, p.username, p.avatar, false, c.sym, c.dir, c.qty, c.entry, c.exit, c.pl, c.open_ts, c.close_ts
      from comp_trades c join league_members m on m.user_id = c.user_id and m.league_id = p_league join profiles p on p.id = c.user_id
     where public.is_member(p_league) and c.close_ts > now() - interval '21 days'
    union all
    select t.bot_id, b.username, b.avatar, true, t.sym, t.dir, t.qty, t.entry, t.exit, t.pl, t.open_ts, t.close_ts
      from bot_trades t join league_bots lb on lb.bot_id = t.bot_id and lb.league_id = p_league join bots b on b.id = t.bot_id
     where public.is_member(p_league) and t.close_ts > now() - interval '21 days') f
  order by close_ts desc limit 60
$$;

-- newest message id in each of your leagues (for the unread dot)
create or replace function public.chat_heads() returns table(league_id uuid, last_id bigint, last_user uuid)
language sql stable security definer set search_path = public as $$
  select distinct on (m.league_id) m.league_id, m.id, m.user_id
    from league_messages m join league_members lm on lm.league_id = m.league_id and lm.user_id = auth.uid()
   order by m.league_id, m.id desc
$$;

grant execute on function public.league_chat(uuid, bigint), public.league_feed2(uuid), public.chat_heads() to authenticated;

-- ===== 2. Ranked tiers =====
-- Rank Points (RP) measure how well you trade lately, not how much you play.
-- They add up your last 8 finished League weeks (older weeks drop off, so a rank can go down):
--   return:    20 RP per +1% weekly return on the $10,000 account, from -60 (-3%) up to +100 (+5%)
--   consistency: +10 if at least half of the week's trades were winners (needs 3+ trades)
--   placement: +40 / +25 / +15 for 1st / 2nd / 3rd in one of your leagues that week (needs 3+ trades, 2+ traders)
-- One week is worth -60 to +150 RP. A week counts as "ranked" with 3+ trades; you need 2 ranked weeks
-- in the window to get a rank (placement). Tiers by RP:
--   Bronze 0 · Silver 100 · Gold 250 · Platinum 450 · Diamond 650 · Master 850 · Zenith 1050
create or replace function public.rank_tier(p_rp int) returns int language sql immutable as $$
  select case when p_rp >= 1050 then 6 when p_rp >= 850 then 5 when p_rp >= 650 then 4 when p_rp >= 450 then 3
              when p_rp >= 250 then 2 when p_rp >= 100 then 1 else 0 end
$$;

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
  wpl as (select e.league_id, a.season, e.id, sum(a.pl) as pl from ent e join allt a on a.id = e.id group by 1, 2, 3),
  rk as (select wpl.*, rank() over (partition by league_id, season order by pl desc) as rnk,
                count(*) over (partition by league_id, season) as cnt from wpl),
  place as (select season, min(rnk) filter (where cnt >= 2) as best from rk where id = p_user group by season),
  pts as (
    select w.season, coalesce(m.n, 0) as n, coalesce(m.pl, 0) as pl, coalesce(m.w, 0) as wins, p.best,
      case when coalesce(m.n, 0) = 0 then 0 else
        greatest(-60, least(100, round(m.pl / 5)::int))
        + case when m.n >= 3 and m.w * 2 >= m.n then 10 else 0 end
        + case when m.n >= 3 then (case p.best when 1 then 40 when 2 then 25 when 3 then 15 else 0 end) else 0 end
      end as pts
    from weeks w left join mine m on m.season = w.season left join place p on p.season = w.season)
  select jsonb_build_object(
    'rp', greatest(0, coalesce(sum(pts), 0))::int,
    'qualified', count(*) filter (where n >= 3),
    'weeks', coalesce(jsonb_agg(jsonb_build_object('week', season, 'pts', pts, 'pl', round(pl, 2), 'n', n, 'place', best) order by season desc), '[]'::jsonb))
  into r from pts;
  return r || jsonb_build_object('tier', case when (r->>'qualified')::int < 2 then -1 else public.rank_tier((r->>'rp')::int) end);
end $$;
revoke all on function public.rank_parts(uuid) from anon, authenticated, public;

-- highest tier ever reached (frames you earn stay yours even if the rank drops)
create table if not exists public.user_ranks(
  user_id uuid primary key references auth.users(id) on delete cascade,
  peak int not null default 0,
  peak_rp int not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.user_ranks enable row level security;
drop policy if exists "ranks readable" on public.user_ranks;
create policy "ranks readable" on public.user_ranks for select to authenticated using (true);
revoke all on public.user_ranks from anon, authenticated;
grant select on public.user_ranks to authenticated;

-- rank frames: earned, never sold (frame:7 Bronze ... frame:13 Zenith)
alter table public.shop_items drop constraint if exists shop_items_rarity_ok;
alter table public.shop_items add constraint shop_items_rarity_ok check (rarity in ('common','rare','epic','legendary','creator','rank'));
alter table public.shop_items drop constraint if exists shop_items_price_ok;
alter table public.shop_items add constraint shop_items_price_ok check (price_cents > 0 or exclusive or rarity = 'rank');
insert into public.shop_items(id, slot, idx, name, rarity, price_cents, exclusive, active) values
  ('frame:7',  'frame', 7,  'Bronze rank frame',   'rank', 0, false, false),
  ('frame:8',  'frame', 8,  'Silver rank frame',   'rank', 0, false, false),
  ('frame:9',  'frame', 9,  'Gold rank frame',     'rank', 0, false, false),
  ('frame:10', 'frame', 10, 'Platinum rank frame', 'rank', 0, false, false),
  ('frame:11', 'frame', 11, 'Diamond rank frame',  'rank', 0, false, false),
  ('frame:12', 'frame', 12, 'Master rank frame',   'rank', 0, false, false),
  ('frame:13', 'frame', 13, 'Zenith rank frame',   'rank', 0, false, false)
on conflict (id) do update set slot = excluded.slot, idx = excluded.idx, name = excluded.name, rarity = excluded.rarity,
  price_cents = excluded.price_cents, exclusive = excluded.exclusive, active = excluded.active;
alter table public.user_items drop constraint if exists user_items_source_check;
alter table public.user_items add constraint user_items_source_check check (source in ('purchase','gift','admin','rank'));

-- your rank: updates your best tier and hands out the frames you reached
create or replace function public.my_rank() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid(); r jsonb; t int; old int;
begin
  if me is null then raise exception 'Sign in first'; end if;
  r := public.rank_parts(me);
  t := (r->>'tier')::int;
  select peak into old from user_ranks where user_id = me;
  if t >= 0 then
    insert into user_ranks(user_id, peak, peak_rp, updated_at) values (me, t, (r->>'rp')::int, now())
      on conflict (user_id) do update set peak = greatest(user_ranks.peak, excluded.peak),
        peak_rp = greatest(user_ranks.peak_rp, excluded.peak_rp), updated_at = now();
    insert into user_items(user_id, item_id, source)
      select me, 'frame:' || (7 + g), 'rank' from generate_series(0, t) g on conflict do nothing;
  end if;
  return r || jsonb_build_object('prev_peak', coalesce(old, -1), 'peak', greatest(coalesce(old, -1), t));
end $$;

-- ranks of the people in your leagues and of the bots
create or replace function public.ranks(p_users uuid[]) returns table(user_id uuid, rp int, qualified int, tier int, peak int)
language sql stable security definer set search_path = public as $$
  select u, (x->>'rp')::int, (x->>'qualified')::int, (x->>'tier')::int, (select peak from user_ranks where user_ranks.user_id = u)
  from (select u, public.rank_parts(u) as x from unnest(p_users[1:100]) u
        where u in (select public.my_peers()) or u = auth.uid() or u in (select id from bots)) z
$$;
grant execute on function public.my_rank(), public.ranks(uuid[]), public.rank_tier(int) to authenticated;

-- ===== 3. XP: same as migration 7 plus 'rank' (150 XP for each tier you reach: Silver 150 ... Zenith 900) =====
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
    'rank',   coalesce((select peak from user_ranks where user_id = p_user), 0) * 150,
    'titles', (select count(*) from sr where sr.user_id = p_user and cnt >= 2 and rnk = 1 and sr.pl > 0))
  into r;
  return r || jsonb_build_object('xp', (r->>'trades')::int + (r->>'wins')::int + (r->>'days')::int + (r->>'green')::int
    + (r->>'won')::int + (r->>'season')::int + (r->>'chal')::int + (r->>'rank')::int);
end $$;
revoke all on function public.xp_parts(uuid) from anon, authenticated, public;
