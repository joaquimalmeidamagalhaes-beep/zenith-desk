-- Zenith Desk · migration 14: Zenith+ (free for everyone during the beta) and the Beta Founder badge
-- Run once in Supabase > SQL Editor, after migration 13. Safe to run again.
--
-- ONE switch decides who has Zenith+:
--   select plus_set_beta(true);   -- beta: every account has Zenith+ for free (the default)
--   select plus_set_beta(false);  -- launch: only accounts with a row in plus_subs that has not ended
-- Turning the beta off also fixes the Beta Founder cutoff: everyone whose profile was created before
-- that moment keeps the Beta Founder badge forever. No payments here: plus_subs is written only by
-- SQL or a future payment webhook (service role).
--
-- Zenith+ perks on the server: 1 extra box a week, 1 rare item a month, the Zenith+ frame (frame:14).

-- ===== 1. The switch =====
create table if not exists public.plus_config(
  id boolean primary key default true check (id),
  beta_free boolean not null default true,
  beta_ended_at timestamptz,
  updated_at timestamptz not null default now()
);
insert into public.plus_config(id) values (true) on conflict (id) do nothing;
alter table public.plus_config enable row level security;
revoke all on public.plus_config from anon, authenticated;

-- ===== 2. Real subscriptions later (empty during the beta) =====
create table if not exists public.plus_subs(
  user_id uuid primary key references auth.users(id) on delete cascade,
  until timestamptz,                 -- null = no end date
  source text not null default 'manual',
  ref text,                          -- payment reference, later
  created_at timestamptz not null default now()
);
alter table public.plus_subs enable row level security;
drop policy if exists "own plus readable" on public.plus_subs;
create policy "own plus readable" on public.plus_subs for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.plus_subs from anon, authenticated;

create or replace function public.is_plus(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select beta_free from plus_config where id), true)
      or exists (select 1 from plus_subs s where s.user_id = u and (s.until is null or s.until > now()))
$$;
revoke all on function public.is_plus(uuid) from anon, authenticated, public;

create or replace function public.is_founder(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles p where p.id = u
     and p.created_at < coalesce((select beta_ended_at from plus_config where id), 'infinity'::timestamptz))
$$;
revoke all on function public.is_founder(uuid) from anon, authenticated, public;

-- The switch itself: only from the SQL Editor (not callable from the app)
create or replace function public.plus_set_beta(p_on boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  update plus_config set beta_free = p_on,
    beta_ended_at = case when p_on then null else coalesce(beta_ended_at, now()) end,
    updated_at = now() where id;
  return (select to_jsonb(c) from plus_config c where id);
end $$;
revoke all on function public.plus_set_beta(boolean) from anon, authenticated, public;

-- ===== 3. Badges for a list of people (profile, leaderboard, chat) =====
create or replace function public.plus_of(p_ids uuid[]) returns table(user_id uuid, plus boolean, founder boolean)
language sql stable security definer set search_path = public as $$
  select p.id, public.is_plus(p.id), public.is_founder(p.id)
    from profiles p where p.id = any(p_ids[1:300])
$$;
grant execute on function public.plus_of(uuid[]) to authenticated;

-- ===== 4. Perk claims: 1 box per week (New York week), 1 rare item per month =====
create table if not exists public.plus_claims(
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('box','item')),
  period text not null,              -- 'box': Monday of the week (YYYY-MM-DD) · 'item': YYYY-MM
  item_id text,
  coins int not null default 0,
  created_at timestamptz not null default now(),
  primary key (user_id, kind, period)
);
alter table public.plus_claims enable row level security;
drop policy if exists "own plus claims" on public.plus_claims;
create policy "own plus claims" on public.plus_claims for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.plus_claims from anon, authenticated;

create or replace function public.plus_week() returns text language sql stable as $$
  select date_trunc('week', (now() at time zone 'America/New_York'))::date::text $$;
create or replace function public.plus_month() returns text language sql stable as $$
  select to_char(now() at time zone 'America/New_York', 'YYYY-MM') $$;

create or replace function public.my_plus() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'plus', public.is_plus(auth.uid()),
    'beta', coalesce((select beta_free from plus_config where id), true),
    'founder', public.is_founder(auth.uid()),
    'sub', (select to_jsonb(s) - 'ref' from plus_subs s where s.user_id = auth.uid()),
    'box_ready', not exists (select 1 from plus_claims c where c.user_id = auth.uid() and c.kind = 'box' and c.period = public.plus_week()),
    'item_ready', not exists (select 1 from plus_claims c where c.user_id = auth.uid() and c.kind = 'item' and c.period = public.plus_month()),
    'last_item', (select c.item_id from plus_claims c where c.user_id = auth.uid() and c.kind = 'item' order by c.created_at desc limit 1))
$$;
grant execute on function public.my_plus() to authenticated;

alter table public.user_items drop constraint if exists user_items_source_check;
alter table public.user_items add constraint user_items_source_check
  check (source in ('purchase','gift','admin','rank','coins','box','trade','plus'));

-- weekly box: adds 1 to the box count in wallet_of (below)
create or replace function public.plus_claim_box() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Sign in first'; end if;
  if not public.is_plus(me) then raise exception 'This is a Zenith+ perk'; end if;
  insert into plus_claims(user_id, kind, period) values (me, 'box', public.plus_week()) on conflict do nothing;
  if not found then raise exception 'You already took this week''s box. A new one comes on Monday.'; end if;
  return public.wallet_of(me);
end $$;
grant execute on function public.plus_claim_box() to authenticated;

-- monthly rare item: a rare you do not own (then epic, then common); 300 coins if you own them all
create or replace function public.plus_claim_item() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); it text; got text;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if not public.is_plus(me) then raise exception 'This is a Zenith+ perk'; end if;
  perform pg_advisory_xact_lock(hashtext('zd-wallet-' || me::text));
  if exists (select 1 from plus_claims where user_id = me and kind = 'item' and period = public.plus_month()) then
    raise exception 'You already took this month''s item. A new one comes on the 1st.';
  end if;
  select s.id, s.rarity into it, got from shop_items s
   where s.active and not s.exclusive and s.rarity in ('common','rare','epic','legendary')
     and not exists (select 1 from user_items u where u.user_id = me and u.item_id = s.id)
   order by case s.rarity when 'rare' then 0 when 'epic' then 1 when 'common' then 2 else 3 end, random()
   limit 1;
  if it is null then
    insert into plus_claims(user_id, kind, period, coins) values (me, 'item', public.plus_month(), 300);
    insert into coin_ledger(user_id, amount, reason) values (me, -300, 'plus');
    return jsonb_build_object('coins', 300);
  end if;
  insert into plus_claims(user_id, kind, period, item_id) values (me, 'item', public.plus_month(), it);
  insert into user_items(user_id, item_id, source) values (me, it, 'plus');
  return jsonb_build_object('item', it, 'rarity', got);
end $$;
grant execute on function public.plus_claim_item() to authenticated;

-- ===== 5. Boxes: as in migration 12, plus the Zenith+ weekly boxes =====
create or replace function public.wallet_of(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare x jsonb; xp int; lv int; green int; extra int; spent int; opened int;
begin
  x := public.xp_parts(p_user);
  xp := coalesce((x->>'xp')::int, 0);
  lv := floor((1 + sqrt(1 + 4.0 * xp / 25)) / 2)::int;
  while 25 * (lv + 1) * lv <= xp loop lv := lv + 1; end loop;
  while lv > 1 and 25 * lv * (lv - 1) > xp loop lv := lv - 1; end loop;
  green := coalesce((x->>'green')::int, 0) / 100;
  extra := coalesce((select sum(box) from daily_claims where user_id = p_user), 0)
         + coalesce((select sum(box) from quest_claims where user_id = p_user), 0)
         + (select count(*) from plus_claims where user_id = p_user and kind = 'box');
  select coalesce(sum(amount), 0) into spent from coin_ledger where user_id = p_user;
  select count(*) into opened from box_opens where user_id = p_user;
  return jsonb_build_object('xp', xp, 'level', lv, 'earned', xp, 'spent', spent, 'coins', xp - spent,
    'boxes_earned', (lv - 1) + green + extra, 'boxes_opened', opened, 'boxes', greatest(0, (lv - 1) + green + extra - opened));
end $$;
revoke all on function public.wallet_of(uuid) from anon, authenticated, public;

-- ===== 6. The Zenith+ frame: worn while you have Zenith+, never sold, boxed or traded =====
alter table public.shop_items drop constraint if exists shop_items_rarity_ok;
alter table public.shop_items add constraint shop_items_rarity_ok check (rarity in ('common','rare','epic','legendary','creator','rank','plus'));
alter table public.shop_items drop constraint if exists shop_items_price_ok;
alter table public.shop_items add constraint shop_items_price_ok check (price_cents > 0 or exclusive or rarity in ('rank','plus'));
insert into public.shop_items(id, slot, idx, name, rarity, price_cents, exclusive, active) values
  ('frame:14', 'frame', 14, 'Zenith+ frame', 'plus', 0, false, false)
on conflict (id) do update set slot = excluded.slot, idx = excluded.idx, name = excluded.name, rarity = excluded.rarity,
  price_cents = excluded.price_cents, exclusive = excluded.exclusive, active = excluded.active;

-- Avatar check from migration 13, plus: a Zenith+ member may wear Zenith+ items without a row
create or replace function public.check_avatar_items() returns trigger
language plpgsql security definer set search_path = public as $$
declare bad text; adm boolean := public.is_app_admin(new.id); pl boolean := public.is_plus(new.id);
begin
  if new.avatar is null then return new; end if;
  if tg_op = 'UPDATE' and new.avatar is not distinct from old.avatar then return new; end if;
  select string_agg(s.name, ', ' order by s.id) into bad
    from jsonb_each_text(new.avatar) e
    join public.shop_items s on s.slot = e.key and s.idx::text = e.value
   where not (s.exclusive and adm)
     and not (s.rarity = 'plus' and pl)
     and not exists (select 1 from public.user_items u where u.user_id = new.id and u.item_id = s.id);
  if bad is not null then
    raise exception 'Not in your inventory: %', bad using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.check_avatar_items() from anon, authenticated, public;

-- At launch, after select plus_set_beta(false), take the Zenith+ frame off people without Zenith+:
-- update public.profiles set avatar = jsonb_set(avatar, '{frame}', '0')
--  where avatar->>'frame' = '14' and not public.is_plus(id);

-- Check: select * from plus_config;  select my_plus();  (the second one only works from the app)
