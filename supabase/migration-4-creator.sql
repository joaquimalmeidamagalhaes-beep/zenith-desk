-- Zenith Desk · migration 4: creator-only items and the CREATOR tag
-- Run once in Supabase > SQL Editor, after migration 3. Safe to run again.
-- Creator items are never sold. Only accounts in app_admins can wear them
-- (the avatar check from migration 3 refuses them for everyone else).

alter table public.shop_items add column if not exists exclusive boolean not null default false;
alter table public.shop_items drop constraint if exists shop_items_price_cents_check;
alter table public.shop_items drop constraint if exists shop_items_price_ok;
alter table public.shop_items add constraint shop_items_price_ok check (price_cents > 0 or exclusive);
alter table public.shop_items drop constraint if exists shop_items_rarity_check;
alter table public.shop_items drop constraint if exists shop_items_rarity_ok;
alter table public.shop_items add constraint shop_items_rarity_ok check (rarity in ('common','rare','epic','legendary','creator'));

insert into public.shop_items(id, slot, idx, name, rarity, price_cents, exclusive, active) values
  ('outfit:8', 'outfit', 8, 'Zenith founder jacket', 'creator', 0, true, false),
  ('frame:6',  'frame',  6, 'Creator frame',         'creator', 0, true, false),
  ('fx:5',     'fx',     5, 'Zenith aura',           'creator', 0, true, false),
  ('bg:15',    'bg',    15, 'Zenith background',     'creator', 0, true, false)
on conflict (id) do update set slot = excluded.slot, idx = excluded.idx, name = excluded.name, rarity = excluded.rarity,
  price_cents = excluded.price_cents, exclusive = excluded.exclusive, active = excluded.active;

-- Creator items can never be given to a non-admin, not even by mistake
create or replace function public.block_exclusive_grant() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.shop_items where id = new.item_id and exclusive) and not public.is_app_admin(new.user_id) then
    raise exception 'Creator items are only for the creator';
  end if;
  return new;
end $$;
drop trigger if exists user_items_no_exclusive on public.user_items;
create trigger user_items_no_exclusive before insert or update on public.user_items
  for each row execute function public.block_exclusive_grant();

-- Who gets the CREATOR tag (visible to every signed-in user)
create or replace function public.creators() returns setof uuid
language sql stable security definer set search_path = public as $$
  select user_id from public.app_admins
$$;
revoke all on function public.block_exclusive_grant() from anon, authenticated, public;
grant execute on function public.creators() to authenticated;
