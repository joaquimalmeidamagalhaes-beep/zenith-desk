// Zenith Desk · Edge Function "alpaca-oauth"
// Swaps the one-time code from Alpaca's login page for an access token, so users never copy API keys.
// The client secret stays here (Supabase secrets ALPACA_CLIENT_ID and ALPACA_CLIENT_SECRET), never in the app.
// The app lives at https://zenithdesk.github.io/. The old address stays allowed only while users move over.
const APP = "https://zenithdesk.github.io";
const OLD = "https://joaquimalmeidamagalhaes-beep.github.io";
const REDIRECTS = [APP + "/alpaca.html", OLD + "/zenith-desk/alpaca.html"];
const cors = (req: Request) => ({
  "Access-Control-Allow-Origin": req.headers.get("origin") === OLD ? OLD : APP,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Vary": "Origin",
});

Deno.serve(async (req) => {
  const CORS = cors(req);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const id = Deno.env.get("ALPACA_CLIENT_ID"), secret = Deno.env.get("ALPACA_CLIENT_SECRET");
  if (!id || !secret) return json({ error: "Alpaca login is not set up yet (missing secrets)." }, 500);
  if (req.method === "GET") return json({ client_id: id });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  let body: { code?: string; redirect_uri?: string } = {};
  try { body = await req.json(); } catch { /* empty */ }
  if (!body.code || !body.redirect_uri || !REDIRECTS.includes(body.redirect_uri)) return json({ error: "Bad request" }, 400);
  const r = await fetch("https://api.alpaca.markets/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "authorization_code", code: body.code, client_id: id, client_secret: secret, redirect_uri: body.redirect_uri }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) return json({ error: j.message || `Alpaca refused the login (${r.status}). Try again.` }, 400);
  return json({ access_token: j.access_token, scope: j.scope });
});
