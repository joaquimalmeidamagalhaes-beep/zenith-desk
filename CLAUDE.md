# Zenith Desk: map for Claude

Paper-trading web app (UI written in English, shown in Portuguese or English via `js/i18n.js`). Static site on GitHub Pages from `main`, no build step.
**Read this map first, then open only the files you need.** Find a function with
`grep -n "function NAME\|NAME=" js/*.js`. Do not read all of `js/` to make a small change.

## How the code is loaded
- `index.html` is only the page shell: `<head>`, the header/nav containers, then `<link>`s and `<script>`s.
- `js/*.js` are **classic scripts** (not ES modules) that share one global scope, loaded in the
  order listed in `index.html`. Every file starts with `'use strict';`.
- A function in any file can call a function in any other file **at run time**. But top-level code
  that runs immediately (not inside a function or callback) can only use names from files loaded
  **before** it. Start-up code lives in `js/main.js`, which loads last.
- No `import`/`export`, no bundler. To add a file: create it, add a `<script src>` in the right
  place in `index.html`, and add it to `FILES` in `sw.js`.
- Every `<script>` has `defer` (the `#boot` loading screen in `index.html` paints first; `main.js` removes it). Code that must
  wait for all files, like auth callbacks in `cloud.js`, uses `afterLoad(f)` (runs after DOMContentLoaded).
- External libraries from jsdelivr: supabase-js@2 (script tag), lightweight-charts@4.2.0 (loaded on
  demand in `chart.js`).

## Where things live
| File | What is in it |
|---|---|
| `js/core.js` | `APP_NAME`, `APP_VER`, Beta badge, icons `IC`, `ROUTES`, state `S` + `saveNow`/localStorage keys, formatters (`$`, `pct`, `esc`, `num`), NY time and market session, `toast`, `modal` |
| `js/i18n.js` | Language (English / Português): `LANG`, `setLang`, `langPick()`; dictionary `PT` (exact text) + `PT_RX` (patterns), applied to every text node by a MutationObserver. New UI text: write it in English and add its Portuguese to `PT`. Wrap user text in `.notr`; canvas text uses `tr()`. Loads right after core.js |
| `js/market.js` | Market data: Finnhub / Alpaca quotes, WebSocket `connectWS`, `applyQuote`, `onTick`, $500 equity floor |
| `js/orders.js` | Simulator: `acct`, `validate`, `submit`, `processOrders`, `fill`, `cancelOrder`, `flatten`, risk checks, alerts |
| `js/alpaca.js` | Alpaca paper broker: `alpReq`, submit/cancel/replace, `alpSync` every 4 s, `switchBroker` |
| `js/cloud.js` | Supabase client `sb`, login screen, `ME`, state sync (`cloudPush`/`cloudPull`), `loadProfile`, `onSession` |
| `js/invite.js` | Invite links `?join=CODE&by=<uid>` (`inviteLink`, `inviteShare`, pending invite in `zenithdesk.invite`, `inviteTry` after sign-in calls `join_by_invite`), invite card `inviteCard`, 2-tap league `quickLeague` |
| `js/league.js` | League tab: private and public leagues, `leagueLoad`, `leaguePost`, `viewLiga`, rank card |
| `js/league-social.js` | Season podium, league chat & lounge, shareable trade card image |
| `js/logos.js` | Company logos by ticker (`LOGO_DOMAIN` overrides) |
| `js/avatar.js` | Character builder data (`AV`, shop catalog `SHOP`, owned items), levels/XP, `avSVG`, `avatar`, `avatarFull` |
| `js/ranks.js` | Ranked tiers Bronze to Zenith, `rkBadge`, `myRank`, avatar editor `avatarBuilder`, `editProfile` |
| `js/replay.js` | Market replay (`#replay`) |
| `js/review.js` | Automatic trade review (plan checks, MFE/MAE) |
| `js/tour.js` | Welcome tour (`zenithdesk.tour.<id>`; tests must set it or it blocks clicks) |
| `js/shop.js` | Daily shop, Zenith Coins, boxes, inventory, item trades (`#loja`, `viewShop`) |
| `js/profile.js` | Profile page (`#perfil`, `viewPerfil`, badges) |
| `js/social.js` | Friends' watchlists/trades, weekly challenges, notifications bell |
| `js/bots.js` | League bots (`botsRun`, strategies on IEX 5-min bars) |
| `js/library.js` | Stock library (`#biblioteca`), symbol search/suggestions, `libPicker` |
| `js/nav.js` | Router `route()`, `render()`, side rail, phone nav + sheets (`sheet`, `moreSheet`), header KPIs, `selectSym` |
| `js/trade.js` | Views registry `V`, Trade screen layout `V.operar`, ticket state `tk`, watchlist + chips |
| `js/chart.js` | Own real-time chart (lightweight-charts), indicators, position lines, TradingView fallback |
| `js/ticket.js` | Order ticket: `buildTicket`, `updTicket`, `refPrice` |
| `js/alpaca-oauth.js` | "Connect with Alpaca" OAuth (`ALP_PENDING` flag) |
| `js/trade-tools.js` | Pre-trade checklist, news & earnings tab |
| `js/scanner.js` | Scanner (`#scanner`, `viewScan`) |
| `js/trade-panel.js` | Trade screen bottom panel: `sendTicket`, positions/orders/alerts tabs, `modifyOrder`, `protect` |
| `js/journal.js` | Stats, Trade journal `V.diario`, Reports `V.relatorios`, Orders `V.ordens` |
| `js/settings.js` | Settings `V.ajustes`, simulator fixed rules `simRules`, reset, backup |
| `js/simple.js` | Beginner mode: `uiMode`/`setUiMode` (`zenithdesk.ui`), simple ticket `buildSimple`/`updSimple`/`sendSimple`, company names `coName`, one-line term hints `GLOSS` + `term(key,label)` |
| `js/quests.js` | First-week missions `QUESTS` (ids/XP must match `quest_xp()` in migration 12), `questsCheck` (runs on every save), header button `#qbtn`, daily box `dailyCheck`/`dailyModal`, streak `STREAK` |
| `js/start.js` | Beginner first screen and unlocking screens: `stage()` (0 = no closed trade → starter screen `V_start` with money, next mission, company chips and the simple ticket; 1 = journal/reports; 9 = all), `navOk(route)`, `showAll` (`zenithdesk.full`), `unlockCheck` toast. Only in Simple mode |
| `js/push.js` | Web push: `VAPID_PUBLIC`, `pushOn`/`pushOff`/`pushTest`, Settings card `pushCard`, prompt `pushPromptHTML` (server side: `supabase/functions/push`, `supabase/PUSH-SETUP.md`) |
| `js/plus.js` | Zenith+ (free for all during the beta): `hasPlus`, `plusLoad`/`plusFetch`, badges `plusTag`/`founderTag` (shown via `creatorTag`), page `V.plus`, Reports patterns `plusInsights`, replay `plusScenarios`, trade-card brand `cardBrand`, frame `PLUS_FRAME` (14). Loads just before main.js |
| `js/main.js` | Start-up: first render, WebSocket, service worker |

CSS (`css/`, same cascade order as before the split): `base.css` (theme variables, layout, desktop
components), `mobile.css` (≤900px phone layout), `features.css` (login, avatars, league, chat,
ranks, podium, trade card), `shop.css`, `profile.css`.

Other files: `sw.js` (offline cache, network-first), `manifest.webmanifest`, icons, `favicon.svg`,
`logo.svg`, `alpaca.html` (OAuth redirect), `terms.html`, `privacy.html`,
`supabase/functions/alpaca-oauth` and `supabase/functions/push` (Edge Functions). The VAPID private key and
`PUSH_SECRET` live only in project files (`PUSH-KEYS-private.md`), never in the repo.

## Conventions
- Route ids and some names are Portuguese (`operar`, `diario`, `relatorios`, `ordens`, `ajustes`,
  `liga`, `perfil`, `loja`, `biblioteca`); UI text is English.
- Views: `V.<route>=v=>{...}` writes into `#view`. HTML is built with template strings; escape user
  text with `esc()`.
- localStorage keys start with `zenithdesk.` (state per broker mode: `zenithdesk.v1`,
  `zenithdesk.alpaca.v1`, league; mode in `zenithdesk.mode`).
- API keys never go to the cloud (`stripSecrets`). The Supabase publishable key in `cloud.js` is public.
- Never commit `make-me-owner.sql` (it has the owner's e-mail); it lives only outside the repo.

## Release checklist
1. Bump `APP_VER` in `js/core.js` (format `YYYY.MM.DD-N`).
2. If you added or renamed a file, update `index.html` and `FILES` in `sw.js`. Bump the cache
   name `C` in `sw.js` whenever files change.
3. Test desktop and phone (Playwright, iPhone 13). The container cannot reach jsdelivr,
   Supabase, Alpaca or Finnhub: serve supabase-js and lightweight-charts from local npm and
   route other hosts to mocks.
4. Work on the session branch, open a PR, and publish (merge to `main`) only with the owner's OK.
5. After publishing, copy the changed files to the two mirrors, keeping the folder layout:
   `/mnt/project-files/app-pregao/` and the owner's Mac `~/Documents/Zenith Desk/`.

## Database migrations (Supabase SQL Editor, in order)
`supabase/setup.sql`, then `migration-2-profiles`, `-3-shop`, `-4-creator`, `-5-levels-seasons`,
`-6-rules`, `-7-social`, `-8-chat-ranks`, `-9-daily-shop`, `-10-public-leagues`, `-11-sim-traders`
(simulated league accounts; switch with `select sim_set(true|false)`, remove with `sim_purge()`), `-12-missions-streak-push`
(daily box/streak, first-week missions, push subscriptions and jobs; renames the previous `xp_parts` to `xp_parts_core`,
so a later XP change edits `xp_parts_core`)., `-13-owner-earns-items`
(the owner owns only earned/bought items plus the creator-exclusive ones; no automatic badges), `-14-zenith-plus`
(Zenith+ switch: `select plus_set_beta(true|false)`; off = only `plus_subs` keep Plus and the Beta Founder cutoff is fixed; weekly box, monthly item, Zenith+ frame), `-17-invites`
(invite links: `invites` table, `join_by_invite`, `my_invites`; redefines the `xp_parts` wrapper from migration 12 to add 'invite'; numbers 15 and 16 are taken by other branches).
New schema changes go in a new numbered `migration-N-*.sql`; add it to this list.
