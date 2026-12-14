-- Zenith Desk · migration 9: daily shop, Zenith Coins, free boxes and item trades between friends
-- Run once in Supabase > SQL Editor, after migration 8 (safe to run again). Only this file.
--
-- No real money anywhere in this file:
--   * Coins are earned by playing: 1 coin for every XP point (see xp_parts). They can't be bought.
--   * Boxes are free: 1 for every level you reach and 1 for every green League week.
--   * Trades are item-for-item (or a gift) between people who share a league. Coins can't be traded.
-- The shop rotates every trading day at the market open, 9:30 AM New York time.

-- 1. Coin prices and new item sources
alter table public.shop_items add column if not exists coin_price int;
update public.shop_items set coin_price = case rarity when 'common' then 200 when 'rare' then 400 when 'epic' then 800 when 'legendary' then 1500 end
 where rarity in ('common','rare','epic','legendary');

alter table public.user_items drop constraint if exists user_items_source_check;
alter table public.user_items add constraint user_items_source_check
  check (source in ('purchase','gift','admin','rank','coins','box','trade'));

-- 2. Coin ledger (what you spent; negative amount = coins given back)
create table if not exists public.coin_ledger(
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount int not null,
  reason text not null,
  item_id text,
  created_at timestamptz not null default now()
);
create index if not exists coin_ledger_user on public.coin_ledger(user_id);
alter table public.coin_ledger enable row level security;
drop policy if exists "own ledger readable" on public.coin_ledger;
create policy "own ledger readable" on public.coin_ledger for select to authenticated using (user_id = auth.uid());

-- 3. Opened boxes
create table if not exists public.box_opens(
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text,
  rarity text,
  coins int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists box_opens_user on public.box_opens(user_id);
alter table public.box_opens enable row level security;
drop policy if exists "own boxes readable" on public.box_opens;
create policy "own boxes readable" on public.box_opens for select to authenticated using (user_id = auth.uid());

-- 4. Trades
create table if not exists public.item_trades(
  id bigint generated always as identity primary key,
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  give text[] not null default '{}',
  want text[] not null default '{}',
  note text not null default '' check (char_length(note) <= 120),
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled','failed')),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  check (from_user <> to_user),
  check (cardinality(give) <= 4 and cardinality(want) <= 4 and cardinality(give) + cardinality(want) >= 1)
);
create index if not exists item_trades_to on public.item_trades(to_user, status);
create index if not exists item_trades_from on public.item_trades(from_user, status);
alter table public.item_trades enable row level security;
drop policy if exists "own trades readable" on public.item_trades;
create policy "own trades readable" on public.item_trades for select to authenticated using (auth.uid() in (from_user, to_user));

-- 5. The day's shop. A new shop starts at 9:30 AM New York time, Monday to Friday; the weekend keeps Friday's.
create or replace function public.shop_day(p_at timestamptz default now()) returns date
language sql stable as $$
  with t as (select ((p_at at time zone 'America/New_York') - interval '9 hours 30 minutes')::date as d)
  select case extract(isodow from d) when 6 then d - 1 when 7 then d - 2 else d end from t
$$;

create or replace function public.shop_rotation(p_day date)
returns table(item_id text, section text, sort int)
language sql stable security definer set search_path = public as $$
  with pool as (
    select s.id, s.rarity from shop_items s
     where s.active and not s.exclusive and s.rarity in ('common','rare','epic','legendary') and s.coin_price is not null),
  feat as (
    select id from pool where rarity in ('epic','legendary') order by md5('f' || p_day::text || id) limit 2),
  daily as (
    select id from pool where id not in (select id from feat) order by md5('d' || p_day::text || id) limit 6)
  select id, 'featured', (row_number() over (order by md5('f' || p_day::text || id)))::int from feat
  union all
  select id, 'daily', (10 + row_number() over (order by md5('d' || p_day::text || id)))::int from daily
$$;

-- 6. Coins and boxes: earned from XP and green weeks, minus what you spent or opened
create or replace function public.wallet_of(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare x jsonb; xp int; lv int; green int; spent int; opened int;
begin
  x := public.xp_parts(p_user);
  xp := coalesce((x->>'xp')::int, 0);
  lv := floor((1 + sqrt(1 + 4.0 * xp / 25)) / 2)::int;            -- same curve as the app: level L needs 25*L*(L-1) XP
  while 25 * (lv + 1) * lv <= xp loop lv := lv + 1; end loop;
  while lv > 1 and 25 * lv * (lv - 1) > xp loop lv := lv - 1; end loop;
  green := coalesce((x->>'green')::int, 0) / 100;
  select coalesce(sum(amount), 0) into spent from coin_ledger where user_id = p_user;
  select count(*) into opened from box_opens where user_id = p_user;
  return jsonb_build_object('xp', xp, 'level', lv, 'earned', xp, 'spent', spent, 'coins', xp - spent,
    'boxes_earned', (lv - 1) + green, 'boxes_opened', opened, 'boxes', greatest(0, (lv - 1) + green - opened));
end $$;

create or replace function public.daily_shop() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); d date := public.shop_day(); w jsonb := '{}'::jsonb;
begin
  if me is not null then w := public.wallet_of(me); end if;
  return jsonb_build_object(
    'day', d,
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', r.item_id, 'section', r.section, 'price', s.coin_price) order by r.sort)
                         from public.shop_rotation(d) r join shop_items s on s.id = r.item_id), '[]'::jsonb),
    'prices', (select jsonb_object_agg(id, coin_price) from shop_items where coin_price is not null),
    'wallet', w,
    'incoming', case when me is null then 0 else (select count(*) from item_trades where to_user = me and status = 'pending') end);
end $$;

-- 7. Buy one of today's items with coins
create or replace function public.buy_item(p_item text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); pr int; w jsonb;
begin
  if me is null then raise exception 'Sign in first'; end if;
  perform pg_advisory_xact_lock(hashtext('zd-wallet-' || me::text));
  if not exists (select 1 from public.shop_rotation(public.shop_day()) r where r.item_id = p_item) then
    raise exception 'That item is not in today''s shop';
  end if;
  if exists (select 1 from user_items where user_id = me and item_id = p_item) then raise exception 'You already own it'; end if;
  select coin_price into pr from shop_items where id = p_item;
  w := public.wallet_of(me);
  if (w->>'coins')::int < pr then raise exception 'Not enough coins: you have %, it costs %', (w->>'coins')::int, pr; end if;
  insert into coin_ledger(user_id, amount, reason, item_id) values (me, pr, 'shop', p_item);
  insert into user_items(user_id, item_id, source) values (me, p_item, 'coins');
  return jsonb_build_object('item', p_item, 'price', pr, 'coins', (w->>'coins')::int - pr);
end $$;

-- 8. Open a free box. You always get an item you don't own yet (or 300 coins if you own them all).
--    Odds: common 60%, rare 28%, epic 10%, legendary 2%. Never owner or rank items.
create or replace function public.open_box() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); w jsonb; roll float := random(); rar text; it text; got text;
begin
  if me is null then raise exception 'Sign in first'; end if;
  perform pg_advisory_xact_lock(hashtext('zd-wallet-' || me::text));
  w := public.wallet_of(me);
  if (w->>'boxes')::int < 1 then raise exception 'No boxes to open. Level up or finish a green week to earn one.'; end if;
  rar := case when roll < .02 then 'legendary' when roll < .12 then 'epic' when roll < .40 then 'rare' else 'common' end;
  -- the rolled rarity first; if you own all of those, the next rarity down, then up
  select s.id, s.rarity into it, got from shop_items s
   where s.active and not s.exclusive and s.rarity in ('common','rare','epic','legendary')
     and not exists (select 1 from user_items u where u.user_id = me and u.item_id = s.id)
   order by (s.rarity = rar) desc,
            abs(array_position(array['common','rare','epic','legendary'], s.rarity) - array_position(array['common','rare','epic','legendary'], rar)),
            random()
   limit 1;
  if it is null then
    insert into box_opens(user_id, coins) values (me, 300);
    insert into coin_ledger(user_id, amount, reason) values (me, -300, 'box');
    return jsonb_build_object('coins', 300, 'boxes', (w->>'boxes')::int - 1);
  end if;
  insert into box_opens(user_id, item_id, rarity) values (me, it, got);
  insert into user_items(user_id, item_id, source) values (me, it, 'box');
  return jsonb_build_object('item', it, 'rarity', got, 'boxes', (w->>'boxes')::int - 1);
end $$;

-- 9. Trades between people who share a league
-- tradable: shop items you hold (bought, from a box, a challenge or a trade). Never owner, rank or admin-granted items.
create or replace function public.is_tradable(p_user uuid, p_item text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_items u join shop_items s on s.id = u.item_id
                  where u.user_id = p_user and u.item_id = p_item and u.source <> 'admin'
                    and not s.exclusive and s.rarity in ('common','rare','epic','legendary'))
$$;

create or replace function public.trade_items(p_user uuid) returns table(item_id text, source text, got_at timestamptz)
language sql stable security definer set search_path = public as $$
  select u.item_id, u.source, u.created_at from user_items u
   where u.user_id = p_user and p_user in (select public.my_peers()) and public.is_tradable(p_user, u.item_id)
   order by u.item_id
$$;

create or replace function public.trade_offer(p_to uuid, p_give text[], p_want text[], p_note text default '') returns bigint
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); i text; nid bigint;
begin
  if me is null then raise exception 'Sign in first'; end if;
  p_give := coalesce(p_give, '{}'); p_want := coalesce(p_want, '{}');
  if p_to = me then raise exception 'Pick a friend'; end if;
  if p_to not in (select public.my_peers()) then raise exception 'You can only trade with people in your leagues'; end if;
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

-- takes an item off a character if its owner no longer has it
create or replace function public.strip_avatar(p_user uuid, p_item text) returns void
language plpgsql security definer set search_path = public as $$
declare sl text; ix int;
begin
  select slot, idx into sl, ix from shop_items where id = p_item;
  update profiles set avatar = jsonb_set(avatar, array[sl], '0'::jsonb)
   where id = p_user and avatar ? sl and (avatar->>sl) = ix::text;
end $$;

create or replace function public.trade_respond(p_id bigint, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); t item_trades; i text; bad text;
begin
  if me is null then raise exception 'Sign in first'; end if;
  select * into t from item_trades where id = p_id for update;
  if t.id is null or t.to_user <> me then raise exception 'Offer not found'; end if;
  if t.status <> 'pending' then raise exception 'This offer is already %', t.status; end if;
  if not p_accept then
    update item_trades set status = 'declined', closed_at = now() where id = p_id;
    return jsonb_build_object('status', 'declined');
  end if;
  -- lock both wallets in a fixed order
  perform pg_advisory_xact_lock(hashtext('zd-wallet-' || least(t.from_user, t.to_user)::text));
  perform pg_advisory_xact_lock(hashtext('zd-wallet-' || greatest(t.from_user, t.to_user)::text));
  foreach i in array t.give loop
    if not public.is_tradable(t.from_user, i) or exists (select 1 from user_items where user_id = t.to_user and item_id = i) then bad := i; end if;
  end loop;
  foreach i in array t.want loop
    if not public.is_tradable(t.to_user, i) or exists (select 1 from user_items where user_id = t.from_user and item_id = i) then bad := i; end if;
  end loop;
  if bad is not null then
    update item_trades set status = 'failed', closed_at = now() where id = p_id;
    return jsonb_build_object('status', 'failed', 'item', bad);
  end if;
  foreach i in array t.give loop
    update user_items set user_id = t.to_user, source = 'trade', created_at = now() where user_id = t.from_user and item_id = i;
    perform public.strip_avatar(t.from_user, i);
  end loop;
  foreach i in array t.want loop
    update user_items set user_id = t.from_user, source = 'trade', created_at = now() where user_id = t.to_user and item_id = i;
    perform public.strip_avatar(t.to_user, i);
  end loop;
  update item_trades set status = 'accepted', closed_at = now() where id = p_id;
  return jsonb_build_object('status', 'accepted');
end $$;

create or replace function public.trade_cancel(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  update item_trades set status = 'cancelled', closed_at = now() where id = p_id and from_user = auth.uid() and status = 'pending';
  if not found then raise exception 'Offer not found'; end if;
end $$;

create or replace function public.my_trades() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'mine', t.from_user = auth.uid(), 'other', o.id, 'username', o.username, 'avatar', o.avatar,
           'give', t.give, 'want', t.want, 'note', t.note, 'status', t.status, 'at', t.created_at, 'closed', t.closed_at) order by t.status <> 'pending', t.created_at desc), '[]'::jsonb)
    from (select * from item_trades where auth.uid() in (from_user, to_user)
           order by status <> 'pending', created_at desc limit 40) t
    join profiles o on o.id = case when t.from_user = auth.uid() then t.to_user else t.from_user end
$$;

-- people you can trade with (everyone who shares a league with you)
create or replace function public.trade_friends() returns table(id uuid, username text, avatar jsonb)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.avatar from profiles p
   where p.id in (select public.my_peers()) and p.id <> auth.uid()
   order by lower(p.username)
$$;

-- 10. Permissions
revoke all on public.coin_ledger, public.box_opens, public.item_trades from anon, authenticated;
grant select on public.coin_ledger, public.box_opens, public.item_trades to authenticated;
revoke all on function public.wallet_of(uuid) from anon, authenticated, public;
revoke all on function public.is_tradable(uuid, text) from anon, authenticated, public;
revoke all on function public.strip_avatar(uuid, text) from anon, authenticated, public;
revoke all on function public.shop_rotation(date) from anon, authenticated, public;
grant execute on function public.shop_day(timestamptz) to anon, authenticated;
grant execute on function public.daily_shop() to authenticated;
grant execute on function public.buy_item(text) to authenticated;
grant execute on function public.open_box() to authenticated;
grant execute on function public.trade_items(uuid) to authenticated;
grant execute on function public.trade_offer(uuid, text[], text[], text) to authenticated;
grant execute on function public.trade_respond(bigint, boolean) to authenticated;
grant execute on function public.trade_cancel(bigint) to authenticated;
grant execute on function public.my_trades() to authenticated;
grant execute on function public.trade_friends() to authenticated;
