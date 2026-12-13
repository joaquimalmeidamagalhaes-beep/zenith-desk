-- Zenith Desk · migration 3: shop items, inventory and admin
-- Run once in Supabase > SQL Editor (safe to run again). Only this file: setup and migration 2 are already in.
-- Item ownership lives on the server. The app can never grant itself an item:
-- only this SQL Editor (or, later, a payment webhook using the service role) can add rows to user_items.

-- 1. Catalog (ids match the app: "slot:index")
create table if not exists public.shop_items(
  id text primary key,
  slot text not null,
  idx int not null,
  name text not null,
  rarity text not null check (rarity in ('common','rare','epic','legendary')),
  price_cents int not null check (price_cents > 0),
  currency text not null default 'usd',
  active boolean not null default true,
  unique (slot, idx)
);
alter table public.shop_items enable row level security;
drop policy if exists "shop items readable" on public.shop_items;
create policy "shop items readable" on public.shop_items for select to anon, authenticated using (true);

insert into public.shop_items(id, slot, idx, name, rarity, price_cents) values
  ('bg:8', 'bg', 8, 'Sunset background', 'rare', 199),
  ('bg:9', 'bg', 9, 'Ocean background', 'rare', 199),
  ('bg:10', 'bg', 10, 'Aurora background', 'epic', 299),
  ('bg:11', 'bg', 11, 'Bull market background', 'epic', 299),
  ('bg:12', 'bg', 12, 'Bear market background', 'epic', 299),
  ('bg:13', 'bg', 13, 'Galaxy background', 'legendary', 499),
  ('bg:14', 'bg', 14, 'Gold vault background', 'legendary', 499),
  ('skin:6', 'skin', 6, 'Alien skin', 'epic', 299),
  ('skin:7', 'skin', 7, 'Robot skin', 'epic', 299),
  ('skin:8', 'skin', 8, 'Galactic skin', 'epic', 299),
  ('hair:8', 'hair', 8, 'Spiky', 'common', 99),
  ('hair:9', 'hair', 9, 'Ponytail', 'common', 99),
  ('hair:10', 'hair', 10, 'Waves', 'common', 99),
  ('hair:11', 'hair', 11, 'Flame', 'legendary', 499),
  ('hc:8', 'hc', 8, 'Cyan hair', 'common', 99),
  ('hc:9', 'hc', 9, 'Lime hair', 'common', 99),
  ('hc:10', 'hc', 10, 'Gold hair', 'rare', 199),
  ('hc:11', 'hc', 11, 'Platinum hair', 'common', 99),
  ('eyes:5', 'eyes', 5, 'Star eyes', 'rare', 199),
  ('eyes:6', 'eyes', 6, 'Laser eyes', 'epic', 299),
  ('eyes:7', 'eyes', 7, 'Money eyes', 'epic', 299),
  ('mouth:5', 'mouth', 5, 'Tongue out', 'common', 99),
  ('mouth:6', 'mouth', 6, 'Gold grill', 'epic', 299),
  ('fh:4', 'fh', 4, 'Goatee', 'common', 99),
  ('fh:5', 'fh', 5, 'Full beard', 'rare', 199),
  ('acc:6', 'acc', 6, 'Beanie', 'common', 99),
  ('acc:7', 'acc', 7, 'Bandana', 'common', 99),
  ('acc:8', 'acc', 8, 'Monocle', 'rare', 199),
  ('acc:9', 'acc', 9, 'VR visor', 'epic', 299),
  ('acc:10', 'acc', 10, 'Top hat', 'epic', 299),
  ('acc:11', 'acc', 11, 'Halo', 'legendary', 499),
  ('acc:12', 'acc', 12, 'Crown', 'legendary', 499),
  ('outfit:4', 'outfit', 4, 'Tank top', 'common', 99),
  ('outfit:5', 'outfit', 5, 'Trader vest', 'rare', 199),
  ('outfit:6', 'outfit', 6, 'Tuxedo', 'epic', 299),
  ('outfit:7', 'outfit', 7, 'Jersey', 'rare', 199),
  ('oc:8', 'oc', 8, 'Teal outfit', 'common', 99),
  ('oc:9', 'oc', 9, 'Hot pink outfit', 'common', 99),
  ('oc:10', 'oc', 10, 'Lime outfit', 'common', 99),
  ('oc:11', 'oc', 11, 'Gold outfit', 'rare', 199),
  ('frame:1', 'frame', 1, 'Silver frame', 'common', 99),
  ('frame:2', 'frame', 2, 'Gold frame', 'rare', 199),
  ('frame:3', 'frame', 3, 'Neon frame', 'rare', 199),
  ('frame:4', 'frame', 4, 'Diamond frame', 'legendary', 499),
  ('frame:5', 'frame', 5, 'Fire frame', 'epic', 299),
  ('fx:1', 'fx', 1, 'Glow', 'rare', 199),
  ('fx:2', 'fx', 2, 'Green chart', 'rare', 199),
  ('fx:3', 'fx', 3, 'Sparkles', 'epic', 299),
  ('fx:4', 'fx', 4, 'Money rain', 'legendary', 499)
on conflict (id) do update set slot = excluded.slot, idx = excluded.idx, name = excluded.name, rarity = excluded.rarity, price_cents = excluded.price_cents;

-- 2. Admins (everything unlocked). Nobody can read or change this table from the app.
create table if not exists public.app_admins(user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.app_admins enable row level security;

-- 3. Inventory: one row per item a user owns
create table if not exists public.user_items(
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text not null references public.shop_items(id) on delete cascade,
  source text not null default 'purchase' check (source in ('purchase','gift','admin')),
  ref text,                -- payment reference (e.g. Stripe checkout session), unique when present
  created_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
create unique index if not exists user_items_ref on public.user_items(ref) where ref is not null;
alter table public.user_items enable row level security;
drop policy if exists "own items readable" on public.user_items;
create policy "own items readable" on public.user_items for select to authenticated using (user_id = auth.uid());
-- no insert/update/delete policies on purpose

create or replace function public.is_app_admin(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_admins where user_id = u)
$$;

create or replace function public.my_items() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'admin', public.is_app_admin(auth.uid()),
    'items', coalesce((select jsonb_agg(item_id order by item_id) from public.user_items where user_id = auth.uid()), '[]'::jsonb))
$$;

-- 4. The server refuses an avatar that wears a paid item you do not own
create or replace function public.check_avatar_items() returns trigger
language plpgsql security definer set search_path = public as $$
declare bad text;
begin
  if new.avatar is null then return new; end if;
  if tg_op = 'UPDATE' and new.avatar is not distinct from old.avatar then return new; end if;
  if public.is_app_admin(new.id) then return new; end if;
  select string_agg(s.name, ', ' order by s.id) into bad
    from jsonb_each_text(new.avatar) e
    join public.shop_items s on s.slot = e.key and s.idx::text = e.value
   where not exists (select 1 from public.user_items u where u.user_id = new.id and u.item_id = s.id);
  if bad is not null then
    raise exception 'Not in your inventory: %', bad using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists profiles_avatar_items on public.profiles;
create trigger profiles_avatar_items before insert or update of avatar on public.profiles
  for each row execute function public.check_avatar_items();

-- 5. Permissions
revoke all on public.app_admins from anon, authenticated;
revoke all on public.shop_items, public.user_items from anon, authenticated;
grant select on public.shop_items to anon, authenticated;
grant select on public.user_items to authenticated;
revoke all on function public.check_avatar_items() from anon, authenticated, public;
grant execute on function public.my_items() to authenticated;
grant execute on function public.is_app_admin(uuid) to authenticated;

-- 6. Make YOUR account admin: put your login e-mail below and run this line too.
-- insert into public.app_admins(user_id) select id from auth.users where email = 'SEU_EMAIL_AQUI' on conflict do nothing;
