-- Zenith Desk migration 15: usage metrics for the owner (Admin > Metrics). No third-party analytics.
-- Paste everything in Supabase > SQL Editor > New query, then click Run. Safe to run again. Needs migrations 2 to 14.
--
-- What it adds:
--   * usage_days: one row per signed-in account per New York day it opened the app (no time, page, device or IP).
--   * usage_marks: the welcome tour finished or skipped (the tour itself only lived in the browser before).
--   * Schema "metrics" with plain views the owner can read in the Supabase dashboard (SQL Editor or Table Editor,
--     schema "metrics"). The app API cannot reach this schema.
--   * admin_metrics(): one call that the in-app Admin > Metrics page uses; it refuses anyone who is not in app_admins.
--
-- Every number leaves out simulated traders (migration 11) and the owner's own accounts (app_admins).
-- Activity before this migration is rebuilt from what the database already had (daily boxes, missions, League
-- trades, chat, cloud saves, last sign-in), so the first days of history are an estimate.
--
-- Quick reads in the SQL Editor:
--   select * from metrics.summary;
--   select * from metrics.daily order by day desc limit 30;
--   select * from metrics.retention order by cohort_week desc;
--   select * from metrics.funnel;

-- ===== 1. What the app records =====
create table if not exists public.usage_days(
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  primary key (user_id, day)
);
create index if not exists usage_days_day on public.usage_days(day);
alter table public.usage_days enable row level security;
revoke all on public.usage_days from anon, authenticated;

create table if not exists public.usage_marks(
  user_id uuid not null references auth.users(id) on delete cascade,
  mark text not null check (mark in ('tour_done', 'tour_skip', 'tour_seen')),
  at timestamptz not null default now(),
  primary key (user_id, mark)
);
alter table public.usage_marks enable row level security;
revoke all on public.usage_marks from anon, authenticated;

-- Called by the app once a day per account, and once when the welcome tour ends.
-- 'tour_seen' = the browser already had the tour done before this migration; kept only if nothing better is known.
create or replace function public.usage_ping(p_mark text default null) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return; end if;
  insert into usage_days(user_id, day) values (me, public.ny_today()) on conflict do nothing;
  if p_mark in ('tour_done', 'tour_skip') then
    insert into usage_marks(user_id, mark) values (me, p_mark) on conflict do nothing;
  elsif p_mark = 'tour_seen' and not exists (select 1 from usage_marks where user_id = me) then
    insert into usage_marks(user_id, mark) values (me, p_mark) on conflict do nothing;
  end if;
end $$;
revoke all on function public.usage_ping(text) from public, anon;
grant execute on function public.usage_ping(text) to authenticated;

-- ===== 2. Views for the owner (schema not exposed to the app API) =====
create schema if not exists metrics;
revoke all on schema metrics from public, anon, authenticated;

-- real people: no simulated traders, no owner accounts
create or replace view metrics.real_users as
select u.id as user_id,
       u.created_at,
       (u.created_at at time zone 'America/New_York')::date as signup_day,
       u.email_confirmed_at is not null as confirmed
from auth.users u
where not exists (select 1 from public.sim_accounts s where s.user_id = u.id)
  and not exists (select 1 from public.app_admins a where a.user_id = u.id)
  and coalesce(u.email, '') not like '%@sim.zenithdesk.invalid';

-- every New York day a real account did something
create or replace view metrics.active_days as
with a as (
  select user_id, day from public.usage_days
  union select user_id, day from public.daily_claims
  union select user_id, (created_at at time zone 'America/New_York')::date from public.quest_claims
  union select user_id, (close_ts at time zone 'America/New_York')::date from public.comp_trades
  union select user_id, (created_at at time zone 'America/New_York')::date from public.league_messages
  union select user_id, (updated_at at time zone 'America/New_York')::date from public.user_state
  union select id, (last_sign_in_at at time zone 'America/New_York')::date from auth.users where last_sign_in_at is not null
)
select a.user_id, a.day from a join metrics.real_users r on r.user_id = a.user_id where a.day >= r.signup_day;

-- closed trades: the journal of each cloud-saved account (Simulator and Alpaca) plus League trades
create or replace view metrics.trades as
select s.user_id, s.mode as source,
       (to_timestamp((t->>'closeTs')::numeric / 1000) at time zone 'America/New_York')::date as day
from public.user_state s
cross join lateral jsonb_array_elements(case when jsonb_typeof(s.data->'trades') = 'array' then s.data->'trades' else '[]'::jsonb end) t
join metrics.real_users r on r.user_id = s.user_id
where s.mode <> 'league' and coalesce(t->>'closeTs', '') ~ '^[0-9]+(\.[0-9]+)?$'
union all
select c.user_id, 'league', (c.close_ts at time zone 'America/New_York')::date
from public.comp_trades c join metrics.real_users r on r.user_id = c.user_id;

-- the last 90 days: sign-ups, daily / weekly / monthly active accounts, closed trades
create or replace view metrics.daily as
with d as (select generate_series(public.ny_today() - 89, public.ny_today(), interval '1 day')::date as day)
select d.day,
  (select count(*) from metrics.real_users r where r.signup_day = d.day) as signups,
  (select count(distinct a.user_id) from metrics.active_days a where a.day = d.day) as dau,
  (select count(distinct a.user_id) from metrics.active_days a where a.day between d.day - 6 and d.day) as wau,
  (select count(distinct a.user_id) from metrics.active_days a where a.day between d.day - 29 and d.day) as mau,
  (select count(*) from metrics.trades t where t.day = d.day) as trades
from d;

-- weekly sign-up cohorts (confirmed accounts). D1 = came back the next day; D7 = came back on day 7 to 13;
-- D30 = came back on day 30 to 59. "_n" is how many accounts are old enough to be counted.
create or replace view metrics.retention as
with c as (
  select r.user_id, r.signup_day, date_trunc('week', r.signup_day)::date as cohort_week,
    exists (select 1 from metrics.active_days a where a.user_id = r.user_id and a.day = r.signup_day + 1) as d1,
    exists (select 1 from metrics.active_days a where a.user_id = r.user_id and a.day between r.signup_day + 7 and r.signup_day + 13) as d7,
    exists (select 1 from metrics.active_days a where a.user_id = r.user_id and a.day between r.signup_day + 30 and r.signup_day + 59) as d30
  from metrics.real_users r where r.confirmed
)
select cohort_week, count(*) as users,
  count(*) filter (where signup_day + 1 < public.ny_today()) as d1_n,
  count(*) filter (where d1) as d1,
  count(*) filter (where signup_day + 13 < public.ny_today()) as d7_n,
  count(*) filter (where d7 and signup_day + 13 < public.ny_today()) as d7,
  count(*) filter (where signup_day + 59 < public.ny_today()) as d30_n,
  count(*) filter (where d30 and signup_day + 59 < public.ny_today()) as d30
from c group by cohort_week;

-- how far real accounts get
create or replace view metrics.funnel as
with r as (select * from metrics.real_users),
tc as (select user_id, count(*) as n from metrics.trades group by user_id)
select * from (values
  (1,  'Signed up',                     (select count(*) from r)),
  (2,  'Confirmed e-mail',              (select count(*) from r where confirmed)),
  (3,  'Picked a username',             (select count(*) from r join public.profiles p on p.id = r.user_id)),
  (4,  'Finished the welcome tour',     (select count(distinct m.user_id) from public.usage_marks m join r using (user_id) where m.mark = 'tour_done')),
  (5,  'Skipped the tour (or ended it before metrics began)', (select count(distinct m.user_id) from public.usage_marks m join r using (user_id) where m.mark in ('tour_skip', 'tour_seen')
                                           and not exists (select 1 from public.usage_marks x where x.user_id = m.user_id and x.mark = 'tour_done'))),
  (6,  'Closed a first trade',          (select count(*) from tc join r using (user_id))),
  (7,  'Closed 5+ trades',              (select count(*) from tc join r using (user_id) where tc.n >= 5)),
  (8,  'Did a first-week mission',      (select count(distinct q.user_id) from public.quest_claims q join r using (user_id))),
  (9,  'Finished all first-week missions', (select count(distinct q.user_id) from public.quest_claims q join r using (user_id) where q.quest = 'all')),
  (10, 'Joined a league (any kind)',    (select count(*) from r where exists (select 1 from public.league_members m where m.user_id = r.user_id)
                                           or exists (select 1 from public.public_queue q where q.user_id = r.user_id))),
  (11, 'Joined a public league',        (select count(*) from r where exists (select 1 from public.public_queue q where q.user_id = r.user_id)
                                           or exists (select 1 from public.league_members m join public.leagues l on l.id = m.league_id
                                                      where m.user_id = r.user_id and l.week is not null))),
  (12, 'Turned on push notifications',  (select count(distinct p.user_id) from public.push_subs p join r using (user_id)))
) as f(step, label, users);

-- one row per real account (no e-mail): what it has done so far
create or replace view metrics.per_user as
select r.user_id, r.signup_day, r.confirmed,
  (select count(*) from metrics.active_days a where a.user_id = r.user_id) as active_days,
  (select max(a.day) from metrics.active_days a where a.user_id = r.user_id) as last_active,
  (select count(*) from metrics.trades t where t.user_id = r.user_id) as trades,
  (select count(*) from public.quest_claims q where q.user_id = r.user_id) as missions
from metrics.real_users r;

create or replace view metrics.summary as
select
  (select count(*) from metrics.real_users) as signups,
  (select count(*) from metrics.real_users where confirmed) as confirmed,
  (select dau from metrics.daily where day = public.ny_today()) as active_today,
  (select wau from metrics.daily where day = public.ny_today()) as active_7d,
  (select mau from metrics.daily where day = public.ny_today()) as active_30d,
  (select round(100.0 * sum(d1) / nullif(sum(d1_n), 0), 1) from metrics.retention) as d1_pct,
  (select round(100.0 * sum(d7) / nullif(sum(d7_n), 0), 1) from metrics.retention) as d7_pct,
  (select round(100.0 * sum(d30) / nullif(sum(d30_n), 0), 1) from metrics.retention) as d30_pct,
  (select round(avg(trades), 1) from metrics.per_user where confirmed) as trades_per_user;

revoke all on all tables in schema metrics from public, anon, authenticated;

-- ===== 3. The in-app page (owner only) =====
create or replace function public.admin_metrics() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_app_admin(auth.uid()) then raise exception 'Owner only'; end if;
  return jsonb_build_object(
    'today', public.ny_today(),
    'summary', (select to_jsonb(s) from metrics.summary s),
    'daily', (select coalesce(jsonb_agg(to_jsonb(d) order by d.day), '[]'::jsonb) from metrics.daily d where d.day > public.ny_today() - 60),
    'retention', (select coalesce(jsonb_agg(to_jsonb(x) order by x.cohort_week desc), '[]'::jsonb)
                  from (select * from metrics.retention order by cohort_week desc limit 12) x),
    'funnel', (select jsonb_agg(to_jsonb(f) order by f.step) from metrics.funnel f),
    'missions', (select coalesce(jsonb_agg(jsonb_build_object('quest', q.quest, 'users', q.n) order by q.n desc), '[]'::jsonb)
                 from (select quest, count(*) as n from public.quest_claims c join metrics.real_users r using (user_id) group by quest) q),
    'trades', (select jsonb_build_object(
                 'zero', count(*) filter (where trades = 0),
                 'few', count(*) filter (where trades between 1 and 4),
                 'some', count(*) filter (where trades between 5 and 19),
                 'many', count(*) filter (where trades >= 20),
                 'avg', round(avg(trades), 1),
                 'median', percentile_cont(0.5) within group (order by trades),
                 'traders_7d', (select count(distinct t.user_id) from metrics.trades t where t.day > public.ny_today() - 7))
               from metrics.per_user where confirmed)
  );
end $$;
revoke all on function public.admin_metrics() from public, anon;
grant execute on function public.admin_metrics() to authenticated;
