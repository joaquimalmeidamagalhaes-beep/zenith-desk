# Turning on push notifications (one time, about 10 minutes)

The app already asks each device for permission (Settings › Notifications, and a prompt in the daily box).
To actually **send** notifications, the server needs these steps. The secret values are in
`PUSH-KEYS-private.md`, which is kept outside this public repository (project files / your Mac).

1. **Run `migration-12-missions-streak-push.sql`** in the Supabase SQL Editor (after migration 11).
2. **Turn on two extensions**: Database › Extensions › `pg_net` and `pg_cron` (both free).
3. **Add three secrets**: Edge Functions › Secrets (Manage secrets) › add
   `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `PUSH_SECRET` with the values from `PUSH-KEYS-private.md`.
4. **Create the function `push`**: Edge Functions › Deploy a new function › Via Editor, name it `push`,
   paste `supabase/functions/push/index.ts`, and **turn off "Verify JWT"** (the database calls it with its own secret,
   and the app's test button sends the user's token, which the function checks itself). Deploy.
   With the CLI instead: `supabase functions deploy push --no-verify-jwt`.
5. **Schedule the jobs**: in the SQL Editor run the `select public.push_setup(...)` line from `PUSH-KEYS-private.md`.
   It should answer `Push jobs scheduled`.
6. **Test**: in the app, Settings › Notifications › Turn on, then **Send me a test**.

What gets sent (New York time; the jobs run twice so daylight saving time is covered):
- Weekdays 9:30 AM: market open + new daily shop (Mondays also mention the new League week). Skips US holidays.
- Fridays ~4:10 PM: League week closed (only people in a league).
- Every day 6 PM: streak reminder, only to people who haven't opened today's daily box.

On iPhone/iPad, web notifications work only after **Share › Add to Home Screen** (iOS 16.4+) and opening the app
from that icon. Each device turns notifications on separately.

To stop everything: `select cron.unschedule(jobname) from cron.job where jobname like 'zenith-push-%';`
If you ever rotate the VAPID keys, change `VAPID_PUBLIC` in `js/push.js` too; every device must turn notifications on again.
