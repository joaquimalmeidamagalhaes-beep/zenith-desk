// Zenith Desk · Edge Function "push"
// Sends web push notifications. Two callers:
//   * pg_cron (migration 12, push_call) with the header x-push-secret and {"kind": "open" | "league" | "streak"}.
//     It sends only at the right New York time, so the twice-a-day UTC jobs cover both EST and EDT.
//   * the app's "Send me a test" button, with the user's sign-in token and {"kind": "test"}: only that user's devices.
// Secrets (Supabase > Edge Functions > Secrets): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, PUSH_SECRET.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase. Deploy with --no-verify-jwt.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const APP = "https://joaquimalmeidamagalhaes-beep.github.io";
const URL0 = APP + "/zenith-desk/";
const CORS = {
  "Access-Control-Allow-Origin": APP,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// US market holidays (same list as HOL in js/core.js)
const HOL = new Set(["2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19", "2026-07-03", "2026-09-07",
  "2026-11-26", "2026-12-25", "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05",
  "2027-09-06", "2027-11-25", "2027-12-24"]);

function nyNow() {
  const p: Record<string, string> = {};
  new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short" }).formatToParts(new Date()).forEach((x) => p[x.type] = x.value);
  return { date: `${p.year}-${p.month}-${p.day}`, min: (+p.hour % 24) * 60 + +p.minute, dow: p.weekday };
}

type Msg = { title: string; body: string; url: string; tag: string };
function message(kind: string, streak = 0): Msg | null {
  const n = nyNow(), wk = !["Sat", "Sun"].includes(n.dow), trading = wk && !HOL.has(n.date);
  if (kind === "open") {
    if (!trading || n.min < 9 * 60 + 25 || n.min > 9 * 60 + 45) return null;
    return n.dow === "Mon"
      ? { title: "The market is open 🔔", body: "New League week and a new daily shop. Good luck this week!", url: URL0 + "#operar", tag: "open" }
      : { title: "The market is open 🔔", body: "A new daily shop is up, and your watchlist is moving.", url: URL0 + "#operar", tag: "open" };
  }
  if (kind === "league") {
    if (n.dow !== "Fri" || n.min < 16 * 60 || n.min > 16 * 60 + 30) return null;
    return { title: "League week closed 🏆", body: "See where you finished this week.", url: URL0 + "#liga", tag: "league" };
  }
  if (kind === "streak") {
    if (n.min < 17 * 60 + 50 || n.min > 18 * 60 + 15) return null;
    return streak > 0
      ? { title: `Keep your ${streak}-day streak 🔥`, body: "Your daily box is waiting. Open the app before midnight New York time.", url: URL0, tag: "streak" }
      : { title: "Your daily box is waiting 🎁", body: "Open Zenith Desk to collect it and start a streak.", url: URL0, tag: "streak" };
  }
  if (kind === "test") return { title: "Notifications are on ✅", body: "This is how Zenith Desk will tap you on the shoulder.", url: URL0, tag: "test" };
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const pub = Deno.env.get("VAPID_PUBLIC_KEY"), priv = Deno.env.get("VAPID_PRIVATE_KEY"), secret = Deno.env.get("PUSH_SECRET");
  if (!pub || !priv || !secret) return json({ error: "Push is not set up yet (missing secrets)." }, 500);
  webpush.setVapidDetails(APP, pub, priv);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });

  let kind = "";
  try { kind = String((await req.json()).kind || ""); } catch (_) { /* empty body */ }

  let subs: { endpoint: string; p256dh: string; auth: string; streak?: number }[] = [];
  if (kind === "test") {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(token);
    if (!u?.user) return json({ error: "Sign in first" }, 401);
    const { data } = await db.from("push_subs").select("endpoint,p256dh,auth").eq("user_id", u.user.id);
    subs = data || [];
  } else {
    if (req.headers.get("x-push-secret") !== secret) return json({ error: "Forbidden" }, 403);
    if (!message(kind, 1)) return json({ sent: 0, skipped: "not the right New York time" });
    const { data, error } = await db.rpc("push_targets", { p_kind: kind });
    if (error) return json({ error: error.message }, 500);
    subs = data || [];
  }

  let sent = 0, gone = 0;
  for (let i = 0; i < subs.length; i += 50) {
    await Promise.all(subs.slice(i, i + 50).map(async (s) => {
      const m = message(kind, s.streak || 0);
      if (!m) return;
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(m), { TTL: 3600 });
        sent++;
        await db.from("push_subs").update({ last_ok: new Date().toISOString() }).eq("endpoint", s.endpoint);
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) { gone++; await db.from("push_subs").delete().eq("endpoint", s.endpoint); }
      }
    }));
  }
  return json({ sent, gone, of: subs.length });
});
