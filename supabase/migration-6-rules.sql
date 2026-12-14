-- Zenith Desk · migration 6: same League rules for everyone, checked on the server
-- Run once in Supabase > SQL Editor. Safe to run again.
--  * Equity floor: a League week can never end below $500 (a $10,000 week can lose at most $9,500).
--    A trade that would go past it is recorded with the loss capped at the floor.
--  * Leverage: one trade can't be bigger than 2x the week's equity (plus 2% for price moves).

create or replace function public.comp_trades_rules() returns trigger
language plpgsql security definer set search_path = public as $$
declare wk numeric;
begin
  select coalesce(sum(pl), 0) into wk from comp_trades where user_id = new.user_id and season = new.season;
  if new.entry * new.qty > 2 * greatest(10000 + wk, 500) * 1.02 then
    raise exception 'League trades are limited to 2x leverage';
  end if;
  if wk + new.pl < -9500 then
    new.pl := round(-9500 - wk, 2);
  end if;
  return new;
end $$;
drop trigger if exists comp_trades_rules on public.comp_trades;
create trigger comp_trades_rules before insert on public.comp_trades
  for each row execute function public.comp_trades_rules();
revoke all on function public.comp_trades_rules() from anon, authenticated, public;
