-- Zenith Desk · migration 13: the owner earns items like everyone else
-- Run once in Supabase > SQL Editor, after migration 12. Safe to run again.
-- Before: accounts in app_admins could wear every shop item without owning it.
-- Now: they own only what they bought, won in a box, got in a trade, a challenge or a rank,
-- PLUS the creator-exclusive items (shop_items.exclusive = true). The ✦ OWNER tag (creators())
-- and the owner's admin powers do not change.

-- 1. my_items(): an admin also "owns" the creator-exclusive items, nothing else for free
create or replace function public.my_items() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'admin', public.is_app_admin(auth.uid()),
    'items', coalesce((select jsonb_agg(id order by id) from (
        select item_id as id from public.user_items where user_id = auth.uid()
        union
        select s.id from public.shop_items s where s.exclusive and public.is_app_admin(auth.uid())
      ) x), '[]'::jsonb))
$$;
grant execute on function public.my_items() to authenticated;

-- 2. Avatar check: an admin may wear creator items without a row; every other paid item needs one
create or replace function public.check_avatar_items() returns trigger
language plpgsql security definer set search_path = public as $$
declare bad text; adm boolean := public.is_app_admin(new.id);
begin
  if new.avatar is null then return new; end if;
  if tg_op = 'UPDATE' and new.avatar is not distinct from old.avatar then return new; end if;
  select string_agg(s.name, ', ' order by s.id) into bad
    from jsonb_each_text(new.avatar) e
    join public.shop_items s on s.slot = e.key and s.idx::text = e.value
   where not (s.exclusive and adm)
     and not exists (select 1 from public.user_items u where u.user_id = new.id and u.item_id = s.id);
  if bad is not null then
    raise exception 'Not in your inventory: %', bad using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.check_avatar_items() from anon, authenticated, public;

-- 3. Clean up. No migration ever wrote inventory rows for the owner, so every row the owner has
--    was bought, opened, traded, won or earned by rank. The only rows removed here are ones an
--    admin inserted by hand (source 'admin'), except creator items.
delete from public.user_items u
 using public.app_admins a, public.shop_items s
 where u.user_id = a.user_id and s.id = u.item_id and u.source = 'admin' and not s.exclusive;

-- 4. Take off any item the owner wears but no longer owns (that slot goes back to the free look 0)
update public.profiles p set avatar = (
  select coalesce(jsonb_object_agg(e.key,
           case when s.id is not null and not s.exclusive
                 and not exists (select 1 from public.user_items u where u.user_id = p.id and u.item_id = s.id)
                then to_jsonb(0) else e.value end), '{}'::jsonb)
    from jsonb_each(p.avatar) e
    left join public.shop_items s on s.slot = e.key and s.idx::text = e.value #>> '{}')
 where p.id in (select user_id from public.app_admins) and p.avatar is not null
   and jsonb_typeof(p.avatar) = 'object';

-- Check: what the owner owns now (creator items are added on top by my_items())
-- select a.user_id, u.item_id, u.source from public.app_admins a left join public.user_items u on u.user_id = a.user_id order by 1, 2;
