-- Zenith Desk · migration 12: first-week missions, daily streak with a daily box, web push notifications
-- Run after migration 11, in the Supabase SQL Editor. Safe to run again.
--
-- What it adds:
--   * Daily check-in: once per New York day you collect a daily box. It gives XP (10 on day 1, +5 per day of
--     streak, up to 40), and every 7th day in a row it also gives a real item box. Missing a day resets the streak.
--   * First-week missions: 8 one-time missions with XP, and a free item box when you finish all of them.
--     "Join a league" and "3-day streak" are checked here on the server; the others come from the app.
--   * Web push: the browser's push subscription per device (push_subs), and the jobs that send
--     "market open + new shop", "League week ended" and "keep your streak" through the Edge Function `push`.
--     Sending needs the one-time setup in PUSH-SETUP.md (VAPID keys, the function and push_setup()).
--   * XP parts 'daily' and 'quest' (so they also become Zenith Coins), and boxes from streaks and missions.

-- ===== 1. Daily check-in =====
create table if not exists public.daily_claims(
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  streak int not null,
  xp int not null,
  box int not null default 0,
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.daily_claims enable row level security;
drop policy if exists "own daily readable" on public.daily_claims;
create policy "own daily readable" on public.daily_claims for select to authenticated using (user_id = auth.uid());

create or replace function public.ny_today() returns date language sql stable as
$$ select (now() at time zone 'America/New_York')::date $$;

-- current streak: today's (or, if not collected yet, yesterday's) row
create or replace function public.streak_of(p_user uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'today', (select streak from daily_claims where user_id = p_user and day = public.ny_today()),
    'streak', coalesce((select streak from daily_claims where user_id = p_user and day >= public.ny_today() - 1 order by day desc limit 1), 0),
    'best', coalesce((select max(streak) from daily_claims where user_id = p_user), 0),
    'days', (select count(*) from daily_claims where user_id = p_user))
$$;
revoke all on function public.streak_of(uuid) from anon, authenticated, public;

create or replace function public.my_streak() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when auth.uid() is null then null else public.streak_of(auth.uid()) end
$$;

create or replace function public.claim_daily() returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); d date := public.ny_today(); prev int; st int; x int; b int; r daily_claims;
begin
  if me is null then raise exception 'Sign in first'; end if;
  perform pg_advisory_xact_lock(hashtext('zd-wallet-' || me::text));
  select * into r from daily_claims where user_id = me and day = d;
  if found then
    return jsonb_build_object('new', false, 'day', d, 'streak', r.streak, 'xp', r.xp, 'box', r.box) || public.streak_of(me);
  end if;
  select streak into prev from daily_claims where user_id = me and day = d - 1;
  st := coalesce(prev, 0) + 1;
  x := 10 + 5 * least(st - 1, 6);
  b := case when st % 7 = 0 then 1 else 0 end;
  insert into daily_claims(user_id, day, streak, xp, box) values (me, d, st, x, b);
  return jsonb_build_object('new', true, 'day', d, 'streak', st, 'xp', x, 'box', b) || public.streak_of(me);
end $$;

-- ===== 2. First-week missions =====
create table if not exists public.quest_claims(
  user_id uuid not null references auth.users(id) on delete cascade,
  quest text not null,
  xp int not null,
  box int not null default 0,
  created_at timestamptz not null default now(),
  primary key (user_id, quest)
);
alter table public.quest_claims enable row level security;
drop policy if exists "own quests readable" on public.quest_claims;
create policy "own quests readable" on public.quest_claims for select to authenticated using (user_id = auth.uid());

-- the list lives here so nobody can claim made-up missions or amounts; keep it in step with QUESTS in js/quests.js
create or replace function public.quest_xp(p_id text) returns int language sql immutable as $$
  select case p_id
    when 'watch'   then 25
    when 'buy'     then 50
    when 'stop'    then 50
    when 'close'   then 50
    when 'green'   then 75
    when 'note'    then 25
    when 'league'  then 50
    when 'streak3' then 75
    when 'all'     then 100
  end
$$;

create or replace function public.my_quests() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(quest, created_at), '{}'::jsonb) from quest_claims where user_id = auth.uid()
$$;

create or replace function public.claim_quest(p_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); x int := public.quest_xp(p_id); b int := 0;
begin
  if me is null then raise exception 'Sign in first'; end if;
  if x is null then raise exception 'Unknown mission'; end if;
  perform pg_advisory_xact_lock(hashtext('zd-wallet-' || me::text));
  if exists (select 1 from quest_claims where user_id = me and quest = p_id) then
    return jsonb_build_object('ok', false, 'already', true);
  end if;
  if p_id = 'league' and not exists (select 1 from league_members where user_id = me) then
    raise exception 'Join a league first';
  end if;
  if p_id = 'streak3' and coalesce((select max(streak) from daily_claims where user_id = me), 0) < 3 then
    raise exception 'Collect your daily box 3 days in a row first';
  end if;
  if p_id = 'all' then
    if (select count(*) from quest_claims where user_id = me and quest <> 'all') < 8 then raise exception 'Finish the other missions first'; end if;
    b := 1;
  end if;
  insert into quest_claims(user_id, quest, xp, box) values (me, p_id, x, b);
  return jsonb_build_object('ok', true, 'xp', x, 'box', b);
end $$;

-- ===== 3. XP: everything from before, plus 'daily' and 'quest' =====
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and p.proname = 'xp_parts_core') then
    alter function public.xp_parts(uuid) rename to xp_parts_core;
  end if;
end $$;
revoke all on function public.xp_parts_core(uuid) from anon, authenticated, public;

create or replace function public.xp_parts(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb := public.xp_parts_core(p_user); dx int; qx int;
begin
  select coalesce(sum(xp), 0) into dx from daily_claims where user_id = p_user;
  select coalesce(sum(xp), 0) into qx from quest_claims where user_id = p_user;
  return r || jsonb_build_object('daily', dx, 'quest', qx, 'xp', coalesce((r->>'xp')::int, 0) + dx + qx);
end $$;
revoke all on function public.xp_parts(uuid) from anon, authenticated, public;

-- ===== 4. Boxes: as before, plus every 7th streak day and finishing the missions =====
create or replace function public.wallet_of(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare x jsonb; xp int; lv int; green int; extra int; spent int; opened int;
begin
  x := public.xp_parts(p_user);
  xp := coalesce((x->>'xp')::int, 0);
  lv := floor((1 + sqrt(1 + 4.0 * xp / 25)) / 2)::int;            -- same curve as the app: level L needs 25*L*(L-1) XP
  while 25 * (lv + 1) * lv <= xp loop lv := lv + 1; end loop;
  while lv > 1 and 25 * lv * (lv - 1) > xp loop lv := lv - 1; end loop;
  green := coalesce((x->>'green')::int, 0) / 100;
  extra := coalesce((select sum(box) from daily_claims where user_id = p_user), 0)
         + coalesce((select sum(box) from quest_claims where user_id = p_user), 0);
  select coalesce(sum(amount), 0) into spent from coin_ledger where user_id = p_user;
  select count(*) into opened from box_opens where user_id = p_user;
  return jsonb_build_object('xp', xp, 'level', lv, 'earned', xp, 'spent', spent, 'coins', xp - spent,
    'boxes_earned', (lv - 1) + green + extra, 'boxes_opened', opened, 'boxes', greatest(0, (lv - 1) + green + extra - opened));
end $$;
revoke all on function public.wallet_of(uuid) from anon, authenticated, public;

-- ===== 5. Web push subscriptions (one row per browser/device) =====
create table if not exists public.push_subs(
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  prefs jsonb not null default '{"open":true,"league":true,"streak":true}'::jsonb,
  created_at timestamptz not null default now(),
  last_ok timestamptz
);
create index if not exists push_subs_user on public.push_subs(user_id);
alter table public.push_subs enable row level security;
drop policy if exists "own push subs" on public.push_subs;
create policy "own push subs" on public.push_subs for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- save this device (a device that was signed in as someone else moves to you)
create or replace function public.push_save(p_endpoint text, p_p256dh text, p_auth text, p_prefs jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 1000 then raise exception 'Bad endpoint'; end if;
  insert into push_subs(user_id, endpoint, p256dh, auth, prefs)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth,
          jsonb_build_object('open', coalesce((p_prefs->>'open')::boolean, true), 'league', coalesce((p_prefs->>'league')::boolean, true),
                             'streak', coalesce((p_prefs->>'streak')::boolean, true)))
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, prefs = excluded.prefs;
end $$;

create or replace function public.push_drop(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from push_subs where endpoint = p_endpoint and user_id = auth.uid()
$$;

-- who gets which message (called only by the Edge Function, with the service role key)
create or replace function public.push_targets(p_kind text)
returns table(endpoint text, p256dh text, auth text, user_id uuid, streak int)
language sql stable security definer set search_path = public as $$
  select s.endpoint, s.p256dh, s.auth, s.user_id,
         coalesce((select d.streak from daily_claims d where d.user_id = s.user_id and d.day = public.ny_today() - 1), 0)
    from push_subs s
   where coalesce((s.prefs->>p_kind)::boolean, true)
     and (p_kind <> 'streak' or not exists (select 1 from daily_claims d where d.user_id = s.user_id and d.day = public.ny_today()))
     and (p_kind <> 'league' or exists (select 1 from league_members m where m.user_id = s.user_id))
$$;
revoke all on function public.push_targets(text) from anon, authenticated, public;
grant execute on function public.push_targets(text) to service_role;

-- ===== 6. Scheduling: pg_cron calls the Edge Function through pg_net =====
-- push_setup('https://<project>.supabase.co', '<the PUSH_SECRET you set on the function>') stores the address and
-- the shared secret, and creates the jobs. Times are in UTC; each job runs twice (EST and EDT) and the function
-- only sends when it is the right New York time, so exactly one of the two does something.
create table if not exists public.push_config(k text primary key, v text not null);
alter table public.push_config enable row level security;   -- no policies: the app can't read it

create or replace function public.push_call(p_kind text) returns void
language plpgsql security definer set search_path = public as $$
declare u text; s text;
begin
  select v into u from push_config where k = 'url';
  select v into s from push_config where k = 'secret';
  if u is null or s is null then return; end if;
  perform net.http_post(url := u || '/functions/v1/push', body := jsonb_build_object('kind', p_kind),
                        headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', s));
end $$;
revoke all on function public.push_call(text) from anon, authenticated, public;

create or replace function public.push_setup(p_url text, p_secret text) returns text
language plpgsql security definer set search_path = public as $$
begin
  begin create extension if not exists pg_net; exception when others then return 'Turn on pg_net first: Database > Extensions > pg_net'; end;
  begin create extension if not exists pg_cron; exception when others then return 'Turn on pg_cron first: Database > Extensions > pg_cron'; end;
  insert into push_config values ('url', rtrim(p_url, '/')), ('secret', p_secret) on conflict (k) do update set v = excluded.v;
  perform cron.unschedule(jobname) from cron.job where jobname like 'zenith-push-%';
  perform cron.schedule('zenith-push-open-a',   '30 13 * * 1-5', 'select public.push_call(''open'')');
  perform cron.schedule('zenith-push-open-b',   '30 14 * * 1-5', 'select public.push_call(''open'')');
  perform cron.schedule('zenith-push-league-a', '10 20 * * 5',   'select public.push_call(''league'')');
  perform cron.schedule('zenith-push-league-b', '10 21 * * 5',   'select public.push_call(''league'')');
  perform cron.schedule('zenith-push-streak-a', '0 22 * * *',    'select public.push_call(''streak'')');
  perform cron.schedule('zenith-push-streak-b', '0 23 * * *',    'select public.push_call(''streak'')');
  return 'Push jobs scheduled';
end $$;
revoke all on function public.push_setup(text, text) from anon, authenticated, public;

grant execute on function public.my_streak() to authenticated;
grant execute on function public.claim_daily() to authenticated;
grant execute on function public.my_quests() to authenticated;
grant execute on function public.claim_quest(text) to authenticated;
grant execute on function public.push_save(text, text, text, jsonb) to authenticated;
grant execute on function public.push_drop(text) to authenticated;
