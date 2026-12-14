-- Zenith Desk · migration 11: simulated traders that fill the public league groups during the beta
-- Run once in Supabase > SQL Editor, after migrations 2 to 10. Safe to run again. Nothing to edit.
--
-- What it does
--  * Creates 150 simulated accounts (sim_config.target) with ordinary usernames, avatars made only of free
--    items, and a few bios. They cannot sign in (no password), never write in the chat, never buy or trade
--    items, and are never in private leagues, so they are never anyone's friend.
--  * They sit in the public league queue (Bronze, Silver and Gold) and are placed into groups on Monday
--    like everyone else. They stay in the queue even in a week with no trades.
--  * Their trades are computed on the server from real IEX 5-minute bars of 10 liquid symbols. The app of
--    any signed-in member with Alpaca connected sends the bars of finished days (the same bars it already
--    downloads for the bots), and each simulated trader trades them with its own style (momentum, dip
--    buying, fading, breakouts, VWAP trend, discretionary), size, stop, target and timing. Results come
--    from the real prices, are small, and are not tilted in their favor, so they don't dominate the rankings.
--  * Which accounts are simulated is kept in a table that the app cannot read.
--
-- One switch (run in the SQL Editor):
--    select public.sim_set(false);   -- turn off: they leave this week's groups and the queue, and stop trading
--    select public.sim_set(true);    -- turn back on
--    select public.sim_purge();      -- delete every simulated account and everything it did, for good

-- ===== 1. Tables (none of them can be read by the app) =====
create table if not exists public.sim_config(
  id boolean primary key default true check (id),
  enabled boolean not null default true,
  target int not null default 150 check (target between 0 and 600)
);
insert into public.sim_config(id) values (true) on conflict do nothing;

create table if not exists public.sim_accounts(
  user_id uuid primary key references auth.users(id) on delete cascade,
  n int unique not null,
  params jsonb not null
);

-- 5-minute IEX bars of finished days, sent by members' apps (first copy of each bar wins)
create table if not exists public.market_bars(
  day date not null, sym text not null, ts timestamptz not null,
  o numeric not null, h numeric not null, l numeric not null, c numeric not null,
  primary key (day, sym, ts)
);

alter table public.sim_config enable row level security;
alter table public.sim_accounts enable row level security;
alter table public.market_bars enable row level security;
revoke all on public.sim_config, public.sim_accounts, public.market_bars from anon, authenticated;

-- ===== 2. Creating the accounts =====
create or replace function public.sim_hash(p text) returns bigint language sql immutable as $$
  select ('x' || substr(md5(p), 1, 12))::bit(48)::bigint
$$;
create or replace function public.sim_pick(p_arr text[], p_key text) returns text language sql immutable as $$
  select p_arr[1 + public.sim_hash(p_key) % cardinality(p_arr)]
$$;
create or replace function public.sim_frac(p_key text) returns numeric language sql immutable as $$
  select (public.sim_hash(p_key) % 1000000) / 1000000.0
$$;

create or replace function public.sim_seed() returns int
language plpgsql security definer set search_path = public as $$
declare
  F text[] := array['Lucas','Ana','Pedro','Julia','Rafael','Camila','Bruno','Mariana','Diego','Larissa','Thiago','Beatriz','Gabriel','Leticia',
    'Matheus','Isabela','Felipe','Carolina','Gustavo','Fernanda','Joao','Sofia','Daniel','Laura','Marco','Elena','Luca','Chiara','Mateo',
    'Valentina','Santiago','Lucia','Nico','Paula','Jake','Emma','Ryan','Olivia','Tyler','Chloe','Ethan','Mia','Noah','Ava','Liam','Zoe',
    'Owen','Grace','Max','Hannah','Leo','Nina','Sam','Kate','Alex','Jordan','Chris','Taylor','Kevin','Rachel','Omar','Yara','Arjun','Priya',
    'Kenji','Yuki','Min','Hana','Tomas','Ines','Hugo','Clara','Jonas','Lena','Victor','Alice','Andre','Bianca','Caio','Duda','Enzo','Igor',
    'Renan','Vitor','Otavio','Helena','Murilo','Davi','Rui','Tiago'];
  L text[] := array['Silva','Santos','Costa','Lima','Rocha','Alves','Souza','Ferreira','Pereira','Gomes','Martins','Ribeiro','Carvalho',
    'Moreira','Barros','Teixeira','Nunes','Mendes','Rossi','Garcia','Lopez','Navarro','Romero','Smith','Miller','Brown','Carter','Hayes',
    'Reed','Walsh','Kim','Park','Tanaka','Sato','Patel','Shah','Muller','Weber','Novak','Dubois','Moreau','Fischer','Berg','Costa'];
  W text[] := array['swing','tape','candle','gap','pips','delta','theta','alpha','chart','wick','bid','scalp','trend','pivot','vwap','macro',
    'breakout','bull','bear','green','redday','dip','momo','options','futures','charts','trades','fx','quant','value','growth','tick','spread',
    'rsi','fib','orb','flow','float','premarket','afterhours','lotto','theta','gamma','sigma'];
  W2 text[] := array['Quiet','Lucky','Patient','Late','Early','Calm','Lazy','Rookie','Weekend','Night','Morning','Coffee','Slow','Sharp',
    'Steady','Brave','Humble','Tiny','Big','Red','Green','Gold','Silver','Midday','Cheap','Bold'];
  N2 text[] := array['Candle','Trader','Bull','Bear','Wick','Pip','Tape','Chart','Scalper','Gap','Swing','Hands','Hawk','Owl','Fox','Shark',
    'Pilot','Monk','Ninja','Hunter','Desk','Ticker'];
  BIO text[] := array['Learning one candle at a time.','Swing trader. Patience pays.','Small size, tight stops.','Day job in IT, trading at lunch.',
    'Trying to stop revenge trading.','Mostly SPY and QQQ.','Paper first, real money later.','Engineer by day.','Momentum or nothing.',
    'Cutting losers faster every week.','Still learning risk management.','Chart nerd.','Trading from Sao Paulo.','Coffee, charts, repeat.',
    'Opening range is my thing.','Buying dips since 2020.','Here to beat my friends.','Student. Long NVDA, long patience.',
    'Process over profits.','No FOMO. Mostly.','Journaling every trade.','Retired, finally have time for this.','VWAP or bust.'];
  SY text[] := array['SPY','QQQ','AAPL','NVDA','TSLA','AMD','MSFT','META','AMZN','GOOGL'];
  STY text[] := array['momentum','momentum','reversion','reversion','fade','breakout','breakout','trend','trend','discretionary','discretionary','index'];
  have int; tgt int; i int; k text; uid uuid; uname text; p int; a jsonb; prm jsonb; syms text[]; nsy int; div int; made int := 0; created timestamptz; fn text; ln text;
begin
  select target into tgt from sim_config;
  select coalesce(max(n), 0) into have from sim_accounts;
  for i in have + 1 .. tgt loop
    k := 'zsim-' || i;
    uid := md5(k)::uuid;
    fn := sim_pick(F, k || 'f'); ln := sim_pick(L, k || 'l');
    p := sim_hash(k || 'p') % 8;
    uname := case p
      when 0 then lower(fn) || '_' || sim_pick(W, k || 'w')
      when 1 then fn || left(ln, 1) || (10 + sim_hash(k || 'd') % 89)
      when 2 then lower(fn) || '.' || lower(ln)
      when 3 then sim_pick(W2, k || 'a') || sim_pick(N2, k || 'b')
      when 4 then lower(fn) || 'trades'
      when 5 then lower(fn) || (1979 + sim_hash(k || 'y') % 26)
      when 6 then left(lower(fn), 1) || lower(ln) || '_' || sim_pick(W, k || 'w')
      else fn || '_' || ln end;
    uname := left(regexp_replace(uname, '[^A-Za-z0-9_.]', '', 'g'), 17);
    while exists (select 1 from profiles where lower(username) = lower(uname)) loop
      uname := left(uname, 15) || (10 + sim_hash(uname || i) % 89);
    end loop;
    -- a third keep the default look; the rest picked free items only
    if sim_frac(k || 'av') < 0.33 then a := '{}'::jsonb;
    else a := jsonb_build_object('bg', sim_hash(k||'bg') % 8, 'skin', sim_hash(k||'sk') % 6, 'hair', sim_hash(k||'hr') % 8,
      'hc', sim_hash(k||'hc') % 8, 'eyes', sim_hash(k||'ey') % 5, 'mouth', sim_hash(k||'mo') % 5,
      'fh', case when sim_frac(k||'fh') < 0.6 then 0 else sim_hash(k||'fh2') % 4 end,
      'acc', case when sim_frac(k||'ac') < 0.5 then 0 else sim_hash(k||'ac2') % 6 end,
      'outfit', sim_hash(k||'ou') % 4, 'oc', sim_hash(k||'oc') % 8, 'frame', 0, 'fx', 0);
    end if;
    nsy := 3 + sim_hash(k || 'ns') % 6;
    select array_agg(s order by sim_hash(k || s)) into syms from (select s from unnest(SY) s order by sim_hash(k || 'sy' || s) limit nsy) z;
    prm := jsonb_build_object(
      'style', sim_pick(STY, k || 'st'),
      'act', round(0.3 + 0.55 * sim_frac(k || 'act'), 2),                -- chance of trading on a given day
      'size', round(0.2 + 0.7 * sim_frac(k || 'sz') + case when sim_frac(k || 'big') < 0.1 then 0.5 else 0 end, 2), -- share of $10k
      'emin', 5 + sim_hash(k || 'em') % 120,                              -- minutes after the open of the first entry
      'hold', 25 + sim_hash(k || 'ho') % 300,                             -- minutes they hold at most
      'stop', round(0.4 + 2.1 * sim_frac(k || 'sp'), 2),                  -- % stop
      'tgt', case when sim_frac(k || 'tg0') < 0.25 then 0 else round(0.6 + 3.4 * sim_frac(k || 'tg'), 2) end, -- % target (0 = none)
      'short', sim_frac(k || 'sh') < 0.45,
      'tpd', 1 + (sim_hash(k || 'tpd') % 3),                              -- most trades in a day
      'syms', to_jsonb(syms));
    div := case when sim_frac(k || 'dv') < 0.40 then 0 when sim_frac(k || 'dv') < 0.73 then 1 else 2 end;
    created := now() - make_interval(days => (3 + sim_hash(k || 'cr') % 45)::int, mins => (sim_hash(k || 'cm') % 1440)::int);
    insert into auth.users(instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
      values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', 'sim-' || i || '@sim.zenithdesk.invalid', '', created,
        '{"provider":"email","providers":["email"]}', '{}', created, created, '', '', '', '')
      on conflict (id) do nothing;
    insert into profiles(id, username, avatar, bio, fav_symbol, created_at)
      values (uid, uname, a, case when sim_frac(k || 'bio') < 0.3 then sim_pick(BIO, k || 'bt') else '' end,
              case when sim_frac(k || 'fav') < 0.4 then syms[1] else '' end, created)
      on conflict (id) do nothing;
    insert into sim_accounts(user_id, n, params) values (uid, i, prm) on conflict (user_id) do update set params = excluded.params;
    insert into public_queue(user_id, division, active, joined_at) values (uid, div, true, created) on conflict (user_id) do nothing;
    made := made + 1;
  end loop;
  return made;
end $$;
revoke all on function public.sim_seed(), public.sim_hash(text), public.sim_pick(text[], text), public.sim_frac(text) from anon, authenticated, public;

-- ===== 3. They stay in the queue while the switch is on =====
create or replace function public.sim_keep_active() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not new.active and (select enabled from sim_config) and exists (select 1 from sim_accounts where user_id = new.user_id) then
    new.active := true; new.paused_reason := null;
  end if;
  return new;
end $$;
drop trigger if exists public_queue_sim on public.public_queue;
create trigger public_queue_sim before update on public.public_queue for each row execute function public.sim_keep_active();
revoke all on function public.sim_keep_active() from anon, authenticated, public;

-- never part of item trades or gifts
create or replace function public.sim_no_items() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from sim_accounts where user_id in (new.from_user, new.to_user)) then raise exception 'This trader isn''t accepting trades'; end if;
  return new;
end $$;
drop trigger if exists item_trades_sim on public.item_trades;
create trigger item_trades_sim before insert on public.item_trades for each row execute function public.sim_no_items();
revoke all on function public.sim_no_items() from anon, authenticated, public;

-- mid-week switch on: add them to this week's groups that have room (up to 26)
create or replace function public.sim_fill_now() returns int
language plpgsql security definer set search_path = public as $$
declare W date := public.cur_week(); S record; gid uuid; added int := 0;
begin
  if not exists (select 1 from leagues where week = W) then return 0; end if;
  for S in select a.user_id, q.division from sim_accounts a join public_queue q on q.user_id = a.user_id
            where q.active and not exists (select 1 from league_members m join leagues l on l.id = m.league_id and l.week = W where m.user_id = a.user_id)
            order by md5(a.user_id::text || W::text) loop
    select l.id into gid from leagues l
     where l.week = W and (select count(*) from league_members m where m.league_id = l.id) < 26
     order by abs(coalesce(l.division, 0) - S.division), (select count(*) from league_members m where m.league_id = l.id) limit 1;
    exit when gid is null;
    insert into league_members(league_id, user_id) values (gid, S.user_id) on conflict do nothing;
    added := added + 1;
  end loop;
  return added;
end $$;
revoke all on function public.sim_fill_now() from anon, authenticated, public;

-- ===== 4. Trading on real bars =====
-- last close before a moment
create or replace function public.sim_px(p_day date, p_sym text, p_before timestamptz) returns numeric
language sql stable set search_path = public as $$
  select c from market_bars where day = p_day and sym = p_sym and ts < p_before order by ts desc limit 1
$$;

create or replace function public.sign_of(p_dir text) returns int language sql immutable as $$
  select case when p_dir = 'short' then -1 else 1 end
$$;
create or replace function public.sim_trade_day(p_day date) returns int
language plpgsql security definer set search_path = public as $$
declare
  W date := date_trunc('week', p_day)::date;
  op timestamptz := (p_day::timestamp + time '09:30') at time zone 'America/New_York';
  lastx timestamptz := (p_day::timestamp + time '15:55') at time zone 'America/New_York';
  S record; P jsonb; k int; key text; te timestamptz; tx timestamptz; vs text; vd text; e numeric; x numeric; q int;
  stp numeric; tgt numeric; B record; xt timestamptz; syms text[]; sty text; made int := 0; orh numeric; orl numeric; vw numeric; cnt int;
begin
  if not (select enabled from sim_config) then return 0; end if;
  if (select count(distinct sym) from market_bars where day = p_day) < 3 then return 0; end if;
  for S in select a.user_id, a.params from sim_accounts a
            where exists (select 1 from league_members m join leagues l on l.id = m.league_id and l.week = W where m.user_id = a.user_id) loop
    P := S.params; sty := P->>'style';
    select array_agg(v) into syms from jsonb_array_elements_text(P->'syms') v where exists (select 1 from market_bars where day = p_day and sym = v);
    if syms is null then continue; end if;
    for k in 1 .. (P->>'tpd')::int loop
      key := S.user_id::text || p_day || k;
      if sim_frac(key || 'go') > (P->>'act')::numeric * (case when k = 1 then 1 else 0.55 end) then continue; end if;
      te := op + make_interval(mins => ((P->>'emin')::int + (k - 1) * (40 + sim_hash(key || 'gap') % 80) + sim_hash(key || 'j') % 25)::int);
      te := date_trunc('hour', te) + floor(extract(minute from te) / 5) * interval '5 minutes';
      if te > op + interval '6 hours' then continue; end if;   -- nothing after 3:30 PM
      vs := null; vd := 'long';
      if sty in ('momentum', 'reversion', 'fade') then
        select z.u into vs from (
          select u, sim_px(p_day, u, te) / nullif((select o from market_bars where day = p_day and sym = u order by ts limit 1), 0) - 1 as r
            from unnest(syms) u) z
         where z.r is not null
         order by case when sty = 'reversion' then z.r else -z.r end offset least(k - 1, cardinality(syms) - 1) limit 1;
        if sty = 'fade' then vd := case when (P->>'short')::boolean then 'short' else 'long' end; end if;
      elsif sty = 'breakout' then
        vs := syms[1 + ((k - 1 + sim_hash(key || 'bs')) % cardinality(syms))::int];
        select max(h), min(l) into orh, orl from market_bars where day = p_day and sym = vs and ts < op + interval '30 minutes';
        select mb.ts + interval '5 minutes', case when mb.h > orh then 'long' else 'short' end into te, vd
          from market_bars mb where mb.day = p_day and mb.sym = vs and mb.ts >= greatest(te - interval '60 minutes', op + interval '30 minutes')
           and mb.ts < op + interval '5 hours 30 minutes' and (mb.h > orh or ((P->>'short')::boolean and mb.l < orl))
         order by mb.ts limit 1;
        if not found then continue; end if;
      elsif sty = 'trend' then
        vs := syms[1 + (sim_hash(key || 'ts') % cardinality(syms))];
        select sum((h + l + c) / 3) / nullif(count(*), 0) into vw from market_bars where day = p_day and sym = vs and ts < te;
        vd := case when sim_px(p_day, vs, te) >= vw then 'long' else 'short' end;
        if vd = 'short' and not (P->>'short')::boolean then continue; end if;
      elsif sty = 'index' then
        select coalesce((array_agg(z order by sim_hash(key || z)))[1], syms[1]) into vs from unnest(syms) z where z in ('SPY', 'QQQ');
        vd := case when (P->>'short')::boolean and sim_frac(key || 'id') < 0.3 then 'short' else 'long' end;
      else -- discretionary
        vs := syms[1 + (sim_hash(key || 'ds') % cardinality(syms))];
        vd := case when (P->>'short')::boolean and sim_frac(key || 'dd') < 0.35 then 'short' else 'long' end;
      end if;
      if vs is null then continue; end if;
      e := sim_px(p_day, vs, te);
      if e is null then continue; end if;
      e := round(e + case when vd = 'long' then 0.01 else -0.01 end, 2);
      q := floor(10000 * (P->>'size')::numeric * (0.8 + 0.4 * sim_frac(key || 'q')) / e);
      if q < 1 then continue; end if;
      if q > 20 then q := (q / 5) * 5; end if;   -- people like round numbers
      stp := round(e * (1 - sign_of(vd) * (P->>'stop')::numeric / 100), 2);
      tgt := case when (P->>'tgt')::numeric > 0 then round(e * (1 + sign_of(vd) * (P->>'tgt')::numeric / 100), 2) end;
      tx := least(lastx, te + make_interval(mins => ((P->>'hold')::int * (0.6 + 0.8 * sim_frac(key || 'h')))::int));
      x := null; xt := null;
      for B in select * from market_bars where day = p_day and sym = vs and ts >= te and ts < tx order by ts loop
        if vd = 'long' then
          if B.l <= stp then x := least(B.o, stp) - 0.01; xt := B.ts + interval '3 minutes'; exit; end if;
          if tgt is not null and B.h >= tgt then x := greatest(B.o, tgt); xt := B.ts + interval '4 minutes'; exit; end if;
        else
          if B.h >= stp then x := greatest(B.o, stp) + 0.01; xt := B.ts + interval '3 minutes'; exit; end if;
          if tgt is not null and B.l <= tgt then x := least(B.o, tgt); xt := B.ts + interval '4 minutes'; exit; end if;
        end if;
      end loop;
      if x is null then
        select c, ts + interval '5 minutes' into x, xt from market_bars where day = p_day and sym = vs and ts < tx order by ts desc limit 1;
        if x is null or xt <= te then continue; end if;
        x := x - sign_of(vd) * 0.01;
      end if;
      x := round(x, 2);
      insert into comp_trades(user_id, client_id, season, sym, dir, qty, entry, exit, pl, open_ts, close_ts, created_at)
        values (S.user_id, 't' || (extract(epoch from te) * 1000)::bigint || substr(md5(key), 1, 4), W, vs, vd, q, e, x,
                round((x - e) * q * sign_of(vd), 2), te + make_interval(secs => (sim_hash(key || 's') % 240)::int), least(xt, lastx) + make_interval(secs => (sim_hash(key || 'x') % 50)::int), now())
        on conflict (user_id, client_id) do nothing;
      get diagnostics cnt = row_count; made := made + cnt;
    end loop;
  end loop;
  return made;
end $$;

revoke all on function public.sim_px(date, text, timestamptz), public.sim_trade_day(date), public.sign_of(text) from anon, authenticated, public;

-- ===== 5. What the app calls (works for any signed-in member) =====
create or replace function public.bars_allowed() returns text[] language sql immutable as $$
  select array['SPY','QQQ','AAPL','NVDA','TSLA','AMD','MSFT','META','AMZN','GOOGL']
$$;

-- which of these finished days the server still needs bars for
create or replace function public.bars_needed(p_days date[]) returns date[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(d order by d), '{}') from unnest(p_days) d
   where auth.uid() is not null and (select enabled from sim_config)
     and d >= (now() at time zone 'America/New_York')::date - 14
     and (d::timestamp + time '16:05') at time zone 'America/New_York' < now()
     and (select count(distinct sym) from market_bars where day = d) < 8
$$;

-- p_bars: {"SPY":[{"t":"2026-12-14T14:30:00Z","o":..,"h":..,"l":..,"c":..}, ...], ...} as Alpaca returns it
create or replace function public.bars_put(p_day date, p_bars jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare op timestamptz := (p_day::timestamp + time '09:30') at time zone 'America/New_York'; n int;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if (p_day::timestamp + time '16:05') at time zone 'America/New_York' > now() or p_day < (now() at time zone 'America/New_York')::date - 14 then return 0; end if;
  if jsonb_typeof(p_bars) <> 'object' then raise exception 'bad bars'; end if;
  insert into market_bars(day, sym, ts, o, h, l, c)
    select p_day, s.key, (b->>'t')::timestamptz, (b->>'o')::numeric, (b->>'h')::numeric, (b->>'l')::numeric, (b->>'c')::numeric
      from jsonb_each(p_bars) s, jsonb_array_elements(case when jsonb_typeof(s.value) = 'array' then s.value else '[]' end) b
     where s.key = any(public.bars_allowed())
       and (b->>'t')::timestamptz >= op and (b->>'t')::timestamptz < op + interval '6 hours 30 minutes'
       and (b->>'l')::numeric > 0 and (b->>'h')::numeric >= (b->>'l')::numeric
       and (b->>'o')::numeric between (b->>'l')::numeric and (b->>'h')::numeric
       and (b->>'c')::numeric between (b->>'l')::numeric and (b->>'h')::numeric
     limit 1000
    on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 then perform public.sim_trade_day(p_day); end if;
  return n;
end $$;
revoke all on function public.bars_needed(date[]), public.bars_put(date, jsonb) from anon, public;
grant execute on function public.bars_needed(date[]), public.bars_put(date, jsonb) to authenticated;

-- ===== 6. The switch =====
create or replace function public.sim_set(p_on boolean) returns text
language plpgsql security definer set search_path = public as $$
declare made int := 0; added int := 0; d date;
begin
  update sim_config set enabled = p_on;
  if p_on then
    made := public.sim_seed();
    update public_queue set active = true, paused_reason = null where user_id in (select user_id from sim_accounts);
    added := public.sim_fill_now();
    for d in select distinct day from market_bars where day >= public.cur_week() order by 1 loop perform public.sim_trade_day(d); end loop;
    return format('On: %s simulated traders (%s new), %s added to this week''s groups', (select count(*) from sim_accounts), made, added);
  else
    update public_queue set active = false, paused_reason = 'off' where user_id in (select user_id from sim_accounts);
    delete from league_members m using leagues l
     where l.id = m.league_id and l.week = public.cur_week() and m.user_id in (select user_id from sim_accounts);
    return 'Off: simulated traders left this week''s groups and the queue. Their past weeks stay in old standings.';
  end if;
end $$;

-- delete them for good (their trades, results and group seats go with them)
create or replace function public.sim_purge() returns text
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update sim_config set enabled = false;
  delete from auth.users where id in (select user_id from sim_accounts);
  get diagnostics n = row_count;
  return format('Deleted %s simulated accounts', n);
end $$;
revoke all on function public.sim_set(boolean), public.sim_purge() from anon, authenticated, public;

-- ===== 7. Turn it on (running this file again keeps the switch where you left it) =====
select public.sim_set((select enabled from public.sim_config));
