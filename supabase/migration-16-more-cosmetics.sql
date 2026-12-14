-- Zenith Desk · migration 16: more cosmetics, fairer prices, boxes that can repeat, achievement and event items
-- Run once in Supabase > SQL Editor, after migration 14 (it does not need migration 15; safe to run again). Only this file.
--
-- No real money anywhere: coins come only from XP, boxes are only earned by playing.
--   * 66 new shop items (115 in the shop and boxes), 6 achievement items and 5 event items.
--   * Coin prices follow the box odds: common 200, rare 450, epic 1,200, legendary 4,000.
--   * A box rolls any shop item of the rolled rarity, even one you own. A repeat gives coins back:
--     common 50, rare 110, epic 300, legendary 1,000. A legendary at least once every 50 boxes.
--   * Achievement and event items are never in the shop or a box, and can't be traded.
-- Item ids are "slot:index" and must match js/cosmetics.js (same order).

-- 1. Where an item comes from: the shop pool, an achievement or an event
alter table public.shop_items add column if not exists obtain text not null default 'shop';
alter table public.shop_items drop constraint if exists shop_items_obtain_ok;
alter table public.shop_items add constraint shop_items_obtain_ok check (obtain in ('shop','achievement','event'));

-- 2. New items (active = in the shop and box pool; achievement and event items stay out of it)
insert into public.shop_items(id, slot, idx, name, rarity, price_cents, obtain, active) values
  ('hc:12', 'hc', 12, 'Purple hair', 'common', 99, 'shop', true),
  ('hc:13', 'hc', 13, 'Orange hair', 'common', 99, 'shop', true),
  ('hc:14', 'hc', 14, 'Mint hair', 'common', 99, 'shop', true),
  ('hc:15', 'hc', 15, 'Ruby hair', 'rare', 199, 'shop', true),
  ('oc:12', 'oc', 12, 'Navy outfit', 'common', 99, 'shop', true),
  ('oc:13', 'oc', 13, 'Maroon outfit', 'common', 99, 'shop', true),
  ('oc:14', 'oc', 14, 'Olive outfit', 'common', 99, 'shop', true),
  ('oc:15', 'oc', 15, 'Lavender outfit', 'rare', 199, 'shop', true),
  ('skin:9', 'skin', 9, 'Pastel skin', 'rare', 199, 'shop', true),
  ('skin:10', 'skin', 10, 'Ice skin', 'epic', 299, 'shop', true),
  ('skin:11', 'skin', 11, 'Golden skin', 'legendary', 499, 'shop', true),
  ('bg:16', 'bg', 16, 'Candlesticks background', 'rare', 199, 'shop', true),
  ('bg:17', 'bg', 17, 'Wall Street at night background', 'rare', 199, 'shop', true),
  ('bg:18', 'bg', 18, 'Synthwave background', 'epic', 299, 'shop', true),
  ('bg:19', 'bg', 19, 'Ticker tape background', 'epic', 299, 'shop', true),
  ('bg:20', 'bg', 20, 'Volatility storm background', 'epic', 299, 'shop', true),
  ('bg:21', 'bg', 21, 'To the moon background', 'legendary', 499, 'shop', true),
  ('hair:12', 'hair', 12, 'Bob', 'common', 99, 'shop', true),
  ('hair:13', 'hair', 13, 'Side part', 'common', 99, 'shop', true),
  ('hair:14', 'hair', 14, 'Undercut', 'common', 99, 'shop', true),
  ('hair:15', 'hair', 15, 'Braids', 'rare', 199, 'shop', true),
  ('hair:16', 'hair', 16, 'Pompadour', 'rare', 199, 'shop', true),
  ('hair:17', 'hair', 17, 'Locs', 'epic', 299, 'shop', true),
  ('hair:18', 'hair', 18, 'Galaxy hair', 'legendary', 499, 'shop', true),
  ('eyes:8', 'eyes', 8, 'Calm', 'common', 99, 'shop', true),
  ('eyes:9', 'eyes', 9, 'Focused', 'common', 99, 'shop', true),
  ('eyes:10', 'eyes', 10, 'Heart eyes', 'rare', 199, 'shop', true),
  ('eyes:11', 'eyes', 11, 'Robot eyes', 'epic', 299, 'shop', true),
  ('eyes:12', 'eyes', 12, 'Diamond eyes', 'legendary', 499, 'shop', true),
  ('mouth:7', 'mouth', 7, 'Whistle', 'common', 99, 'shop', true),
  ('mouth:8', 'mouth', 8, 'Fangs', 'rare', 199, 'shop', true),
  ('mouth:9', 'mouth', 9, 'Bubblegum', 'epic', 299, 'shop', true),
  ('mouth:10', 'mouth', 10, 'Diamond grill', 'legendary', 499, 'shop', true),
  ('fh:6', 'fh', 6, 'Chinstrap', 'common', 99, 'shop', true),
  ('fh:7', 'fh', 7, 'Handlebar', 'rare', 199, 'shop', true),
  ('fh:8', 'fh', 8, 'Viking beard', 'epic', 299, 'shop', true),
  ('acc:13', 'acc', 13, 'Beret', 'common', 99, 'shop', true),
  ('acc:14', 'acc', 14, 'Trader visor', 'common', 99, 'shop', true),
  ('acc:15', 'acc', 15, 'Eye patch', 'common', 99, 'shop', true),
  ('acc:16', 'acc', 16, 'Aviators', 'rare', 199, 'shop', true),
  ('acc:17', 'acc', 17, 'Cowboy hat', 'rare', 199, 'shop', true),
  ('acc:18', 'acc', 18, 'Flower crown', 'rare', 199, 'shop', true),
  ('acc:19', 'acc', 19, 'Bull horns', 'epic', 299, 'shop', true),
  ('acc:20', 'acc', 20, 'Wizard hat', 'epic', 299, 'shop', true),
  ('acc:21', 'acc', 21, 'Astronaut helmet', 'legendary', 499, 'shop', true),
  ('acc:22', 'acc', 22, 'Diamond crown', 'legendary', 499, 'shop', true),
  ('outfit:9', 'outfit', 9, 'Polo', 'common', 99, 'shop', true),
  ('outfit:10', 'outfit', 10, 'Sweater', 'common', 99, 'shop', true),
  ('outfit:11', 'outfit', 11, 'Bomber jacket', 'rare', 199, 'shop', true),
  ('outfit:12', 'outfit', 12, 'Hawaiian shirt', 'rare', 199, 'shop', true),
  ('outfit:13', 'outfit', 13, 'Leather jacket', 'epic', 299, 'shop', true),
  ('outfit:14', 'outfit', 14, 'Knight armor', 'legendary', 499, 'shop', true),
  ('outfit:15', 'outfit', 15, 'Space suit', 'legendary', 499, 'shop', true),
  ('frame:15', 'frame', 15, 'Bronze frame', 'common', 99, 'shop', true),
  ('frame:16', 'frame', 16, 'Emerald frame', 'rare', 199, 'shop', true),
  ('frame:17', 'frame', 17, 'Ruby frame', 'epic', 299, 'shop', true),
  ('frame:18', 'frame', 18, 'Ice frame', 'epic', 299, 'shop', true),
  ('frame:19', 'frame', 19, 'Holographic frame', 'legendary', 499, 'shop', true),
  ('frame:20', 'frame', 20, 'Circuit frame', 'legendary', 499, 'shop', true),
  ('fx:6', 'fx', 6, 'Bubbles', 'common', 99, 'shop', true),
  ('fx:7', 'fx', 7, 'Confetti', 'rare', 199, 'shop', true),
  ('fx:8', 'fx', 8, 'Floating hearts', 'rare', 199, 'shop', true),
  ('fx:9', 'fx', 9, 'Lightning', 'epic', 299, 'shop', true),
  ('fx:10', 'fx', 10, 'Flames', 'epic', 299, 'shop', true),
  ('fx:11', 'fx', 11, 'Orbit', 'legendary', 499, 'shop', true),
  ('fx:12', 'fx', 12, 'Rocket', 'legendary', 499, 'shop', true),
  ('acc:23', 'acc', 23, 'Laurel wreath', 'legendary', 499, 'achievement', false),
  ('acc:24', 'acc', 24, 'Challenger headband', 'epic', 299, 'achievement', false),
  ('bg:22', 'bg', 22, 'Hall of Fame background', 'legendary', 499, 'achievement', false),
  ('outfit:16', 'outfit', 16, 'Champion cape', 'legendary', 499, 'achievement', false),
  ('frame:21', 'frame', 21, 'Collector frame', 'legendary', 499, 'achievement', false),
  ('fx:13', 'fx', 13, 'Blue flame', 'epic', 299, 'achievement', false),
  ('acc:25', 'acc', 25, 'Santa hat', 'rare', 199, 'event', false),
  ('outfit:17', 'outfit', 17, 'Holiday sweater', 'epic', 299, 'event', false),
  ('fx:14', 'fx', 14, 'Snowfall', 'legendary', 499, 'event', false),
  ('acc:26', 'acc', 26, 'Party hat', 'rare', 199, 'event', false),
  ('bg:23', 'bg', 23, 'Fireworks background', 'epic', 299, 'event', false)
on conflict (id) do update set slot = excluded.slot, idx = excluded.idx, name = excluded.name, rarity = excluded.rarity,
  price_cents = excluded.price_cents, obtain = excluded.obtain, active = excluded.active;

-- 3. Prices: each rarity step costs more than the one before, like the odds
update public.shop_items set coin_price = case rarity when 'common' then 200 when 'rare' then 450 when 'epic' then 1200 when 'legendary' then 4000 end
 where obtain = 'shop' and rarity in ('common','rare','epic','legendary');
update public.shop_items set coin_price = null where obtain <> 'shop';

alter table public.user_items drop constraint if exists user_items_source_check;
alter table public.user_items add constraint user_items_source_check
  check (source in ('purchase','gift','admin','rank','coins','box','trade','plus','achievement','event'));
alter table public.box_opens add column if not exists dup boolean not null default false;

-- 4. The daily shop only sells shop items
create or replace function public.shop_rotation(p_day date)
returns table(item_id text, section text, sort int)
language sql stable security definer set search_path = public as $$
  with pool as (
    select s.id, s.rarity from shop_items s
     where s.active and s.obtain = 'shop' and not s.exclusive and s.rarity in ('common','rare','epic','legendary') and s.coin_price is not null),
  feat as (
    select id from pool where rarity in ('epic','legendary') order by md5('f' || p_day::text || id) limit 2),
  daily as (
    select id from pool where id not in (select id from feat) order by md5('d' || p_day::text || id) limit 6)
  select id, 'featured', (row_number() over (order by md5('f' || p_day::text || id)))::int from feat
  union all
  select id, 'daily', (10 + row_number() over (order by md5('d' || p_day::text || id)))::int from daily
$$;
revoke all on function public.shop_rotation(date) from anon, authenticated, public;

-- 5. Boxes
create or replace function public.dup_coins(p_rarity text) returns int language sql immutable as $$
  select case p_rarity when 'common' then 50 when 'rare' then 110 when 'epic' then 300 when 'legendary' then 1000 else 50 end $$;

-- boxes opened since your last legendary
create or replace function public.box_pity(p_user uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from box_opens b
   where b.user_id = p_user
     and b.id > coalesce((select max(id) from box_opens where user_id = p_user and rarity = 'legendary'), 0)
$$;
revoke all on function public.box_pity(uuid) from anon, authenticated, public;

create or replace function public.open_box() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); w jsonb; roll float := random(); since int; rar text; it text; dup boolean; back int := 0;
begin
  if me is null then raise exception 'Sign in first'; end if;
  perform pg_advisory_xact_lock(hashtext('zd-wallet-' || me::text));
  w := public.wallet_of(me);
  if (w->>'boxes')::int < 1 then raise exception 'No boxes to open. Level up or finish a green week to earn one.'; end if;
  since := public.box_pity(me);
  -- odds: common 60%, rare 28%, epic 10%, legendary 2%; the 50th box without a legendary is a legendary
  rar := case when since >= 49 or roll < .02 then 'legendary' when roll < .12 then 'epic' when roll < .40 then 'rare' else 'common' end;
  select s.id into it from shop_items s
   where s.active and s.obtain = 'shop' and not s.exclusive and s.rarity = rar
   order by random() limit 1;
  if it is null then raise exception 'The box pool is empty'; end if;
  dup := exists (select 1 from user_items where user_id = me and item_id = it);
  if dup then
    back := public.dup_coins(rar);
    insert into coin_ledger(user_id, amount, reason, item_id) values (me, -back, 'duplicate', it);
  else
    insert into user_items(user_id, item_id, source) values (me, it, 'box');
  end if;
  insert into box_opens(user_id, item_id, rarity, coins, dup) values (me, it, rar, back, dup);
  return jsonb_build_object('item', it, 'rarity', rar, 'dup', dup, 'coins', back, 'boxes', (w->>'boxes')::int - 1,
                            'pity', case when rar = 'legendary' then 50 else 50 - (since + 1) end);
end $$;
grant execute on function public.open_box() to authenticated;

-- 6. Only shop items can be traded (never achievement or event items)
create or replace function public.is_tradable(p_user uuid, p_item text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_items u join shop_items s on s.id = u.item_id
                  where u.user_id = p_user and u.item_id = p_item and u.source <> 'admin'
                    and not s.exclusive and s.obtain = 'shop' and s.rarity in ('common','rare','epic','legendary'))
$$;
revoke all on function public.is_tradable(uuid, text) from anon, authenticated, public;

-- 7. Achievements: one item each, checked on the server
create table if not exists public.item_achievements(
  item_id text primary key references public.shop_items(id) on delete cascade,
  kind text not null check (kind in ('level','chal','green','rank','boxes','streak')),
  target int not null check (target > 0),
  label text not null,
  sort int not null default 0
);
alter table public.item_achievements enable row level security;
insert into public.item_achievements(item_id, kind, target, label, sort) values
  ('acc:23', 'level', 20, 'Reach level 20', 1),
  ('acc:24', 'chal', 5, 'Finish all 3 weekly challenges in 5 different weeks', 2),
  ('bg:22', 'green', 10, 'Finish 10 League weeks in profit', 3),
  ('outfit:16', 'rank', 4, 'Reach Diamond rank', 4),
  ('frame:21', 'boxes', 50, 'Open 50 boxes', 5),
  ('fx:13', 'streak', 30, 'Reach a 30-day streak on the daily box', 6)
on conflict (item_id) do update set kind = excluded.kind, target = excluded.target, label = excluded.label, sort = excluded.sort;

create or replace function public.ach_progress(p_user uuid, p_kind text) returns int
language plpgsql stable security definer set search_path = public as $$
begin
  return case p_kind
    when 'level'  then coalesce((public.wallet_of(p_user)->>'level')::int, 1)
    when 'chal'   then (select count(*)::int from challenge_claims where user_id = p_user and challenge_id = 'bonus')
    when 'green'  then coalesce((public.xp_parts(p_user)->>'green')::int, 0) / 100
    when 'rank'   then coalesce((select peak from user_ranks where user_id = p_user), 0)
    when 'boxes'  then (select count(*)::int from box_opens where user_id = p_user)
    when 'streak' then coalesce((select max(streak) from daily_claims where user_id = p_user), 0)
    else 0 end;
end $$;
revoke all on function public.ach_progress(uuid, text) from anon, authenticated, public;

-- 8. Events: take the daily box on N different days between starts and ends (New York dates) to earn each item.
--    Add more later: insert an event, then its items (they must be shop_items with obtain = 'event').
create table if not exists public.item_events(
  id text primary key,
  name text not null,
  starts date not null,
  ends date not null,
  check (ends >= starts)
);
create table if not exists public.item_event_items(
  item_id text primary key references public.shop_items(id) on delete cascade,
  event_id text not null references public.item_events(id) on delete cascade,
  days int not null default 1 check (days > 0)
);
alter table public.item_events enable row level security;
alter table public.item_event_items enable row level security;
insert into public.item_events(id, name, starts, ends) values
  ('holiday-2026', 'Holiday Rally', '2026-12-15', '2027-01-04'),
  ('newyear-2027', 'New Year 2027', '2026-12-29', '2027-01-04')
on conflict (id) do update set name = excluded.name, starts = excluded.starts, ends = excluded.ends;
insert into public.item_event_items(item_id, event_id, days) values
  ('acc:25', 'holiday-2026', 1),
  ('outfit:17', 'holiday-2026', 3),
  ('fx:14', 'holiday-2026', 7),
  ('acc:26', 'newyear-2027', 1),
  ('bg:23', 'newyear-2027', 3)
on conflict (item_id) do update set event_id = excluded.event_id, days = excluded.days;

-- 9. Collection: gives you what you have earned, and returns the progress for the Collection tab
create or replace function public.collection_sync() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); a record; e record; i record; prog int; d int; has boolean;
        today date := (now() at time zone 'America/New_York')::date;
        got text[] := '{}'; ach jsonb := '[]'::jsonb; ev jsonb := '[]'::jsonb; its jsonb;
begin
  if me is null then raise exception 'Sign in first'; end if;
  perform pg_advisory_xact_lock(hashtext('zd-wallet-' || me::text));
  for a in select * from item_achievements order by sort loop
    prog := public.ach_progress(me, a.kind);
    has := exists (select 1 from user_items where user_id = me and item_id = a.item_id);
    if not has and prog >= a.target then
      insert into user_items(user_id, item_id, source) values (me, a.item_id, 'achievement') on conflict do nothing;
      got := got || a.item_id; has := true;
    end if;
    ach := ach || jsonb_build_object('item', a.item_id, 'label', a.label, 'progress', least(prog, a.target), 'target', a.target, 'owned', has);
  end loop;
  -- events that are on, start within 14 days, or ended in the last 14 days
  for e in select * from item_events where ends >= today - 14 and starts <= today + 14 order by starts loop
    select count(distinct day)::int into d from daily_claims where user_id = me and day between e.starts and e.ends;
    its := '[]'::jsonb;
    for i in select * from item_event_items where event_id = e.id order by days loop
      has := exists (select 1 from user_items where user_id = me and item_id = i.item_id);
      if not has and d >= i.days then
        insert into user_items(user_id, item_id, source) values (me, i.item_id, 'event') on conflict do nothing;
        got := got || i.item_id; has := true;
      end if;
      its := its || jsonb_build_object('item', i.item_id, 'days', i.days, 'owned', has);
    end loop;
    ev := ev || jsonb_build_object('id', e.id, 'name', e.name, 'starts', e.starts, 'ends', e.ends, 'days', d,
                                   'live', today between e.starts and e.ends, 'soon', today < e.starts, 'items', its);
  end loop;
  return jsonb_build_object('granted', to_jsonb(got), 'achievements', ach, 'events', ev, 'pity', 50 - public.box_pity(me));
end $$;
grant execute on function public.collection_sync() to authenticated;

revoke all on public.item_achievements, public.item_events, public.item_event_items from anon, authenticated;

-- Check: select obtain, rarity, count(*), min(coin_price) from shop_items group by 1, 2 order by 1, 2;
