# SPEC-055 — "Full game" on Google Play: the purchase, Restore, verification for online hosting

Status: ready (needs from Andrei: the product in Play Console and a Google Cloud service account, step 1; needs SPEC-054)
Complexity: L
Branch: SPEC-055-play-purchase
Decided by:
- **Andrei (2026-11-26):**
  - the Park is free, and one purchase "Full game" ($2.99) opens every world, the bonus worlds and hosting online rooms;
  - no ads, no subscriptions, no coins for money;
  - the purchase is behind the parents' gate, with "Restore purchase";
  - only the room creator needs the purchase.
- **Andrei (2026-11-29):** Google Play first.
- Everything else: Claude (spec author).

## Description
SPEC-045 built the groundwork: `entitlement()`, `hasFull()`, the "purchase" world lock, the child's "Ask a grown-up" card and the grown-ups' Full game section, with disabled buttons and `CFG.MONETIZATION.enforce` off. This spec makes the purchase work in the Android app:
- buying through Google Play Billing;
- restoring;
- refunds removing it;
- and a server check, so that only a real owner can host online.

## Context
- **Google Play Billing:** by August 31, 2026, all new apps and updates must use **Billing Library 8 or later**. Version 8 can be used until August 31, 2027. A non-consumable one-time product must be acknowledged within 3 days, or Google refunds it.
- **Kids' category (Families policy):** purchases only behind a parental gate (SPEC-025's gate); no third-party SDKs that collect data.
- SPEC-013/014: the Room trusts `hello.entitlement` for now. The Worker has secrets (`IP_SALT`); a server receipt check was planned "with the store spec" (BACKLOG).

## Out of scope
- iOS purchases (later, the same entitlement model); the web demo switch (a later decision: `CFG.MONETIZATION.webDemo` exists and stays off); price changes (Play Console).

## Acceptance criteria
### The billing bridge
1. **Our own small Capacitor plugin** (`android/app/src/main/java/.../billing/`, Kotlin, ~200 lines) on **Play Billing Library 8.x**: no third-party billing SDK, so nothing outside Google touches purchases. JS API in `src/client/billing.js`:
   - `products()` → the localized price of `full_game`;
   - `buy()`;
   - `restore()` → owned purchases;
   - events `purchased`, `pending`, `failed`.

   Pending purchases are enabled (`enablePendingPurchases` with one-time products).
2. **The flow:**
   - **buy:** the grown-ups' **Get the full game — {price}** opens Play's sheet. On PURCHASED, the purchase is acknowledged (`acknowledgePurchase`) and the entitlement saved; worlds open at once with the "Full game!" card (four languages). PENDING shows "Waiting for the payment"; when it completes, it is granted. Cancelled or failed shows a calm message;
   - **restore:** on every start (`queryPurchasesAsync`) and on the grown-ups' **Restore purchase**. A purchase no longer owned (refund or chargeback) removes the entitlement;
   - **the child** never sees a price or the Play sheet: the child card says "Ask a grown-up" and opens the parents' gate first (SPEC-045, RR).
3. **The switch:** in the native build `CFG.MONETIZATION.enforce` is **true**: worlds after the Park need `full_game`, and so does hosting. On the web it stays false (the beta). The `?full=` debug flag does nothing natively.

### Verification for online hosting
4. **`POST /verify`** on the Worker (SPEC-013/014):
   - the app sends `{ productId, purchaseToken }` once after a purchase or restore;
   - the Worker checks it with the Google Play Developer API (`purchases.products.get`, service account from the secret `GOOGLE_PLAY_SA`, an OAuth JWT signed in the Worker), and needs purchase state *purchased*;
   - it answers with an **entitlement ticket**: `{ product, exp: now + 30 days, nonce }`, HMAC-signed with the secret `ENTITLEMENT_KEY`. No account, email or purchase token is in it, and nothing is stored on the server (only an in-memory rate limit, SPEC-013's `Limiter`).
5. **Hosting:**
   - `hello` carries the ticket instead of `entitlement: "full"`, and the Room verifies the HMAC and `exp`;
   - the app refreshes the ticket on start when it is older than 7 days and online;
   - offline, the app still plays every world (the local entitlement); only hosting needs a fresh ticket;
   - a guest never needs one;
   - SPEC-014's protocol grace applies.
6. **Privacy:**
   - the purchase token goes only to our Worker, over TLS, is never logged and never stored;
   - `docs/server-privacy.md` and the privacy policy texts (SPEC-056) say so;
   - the Data safety answers (SPEC-056) list "purchase history: processed for app functionality, not shared".

### Tests
7. **Tests:**
   - a fake billing plugin for the web build and Playwright: buy, pending → granted, cancel, restore, refund removal, the gate before the sheet, worlds open after buying, hosting refused without a ticket and allowed with one;
   - Worker tests against `wrangler dev` with a mocked Google API: valid, invalid, refunded, wrong product, expired or forged ticket, rate limit, no token in logs;
   - Kotlin unit tests for the plugin's state mapping.
8. **On a device** (step 6): Andrei's Google account as a **license tester** in Play Console (test purchases, no money): buy, restore after reinstall, refund from Play Console removes it on the next start, host a room after buying.

### Docs
9. **Docs to update:** `docs/monetization.md` (the flow, the ticket, how to test with license testers, how a refund works), `docs/server-privacy.md`, `CLAUDE.md` (never log purchase tokens; the secrets), BACKLOG (the server receipt check row closed).

## Implementation steps (TDD where it applies)
1. **Andrei, once (the run prints these and waits):**
   - in Play Console, create the one-time product `full_game` ("Full game", $2.99, local prices automatic) — it can only be created after the first build with the BILLING permission is uploaded to a test track (SPEC-056 step 2), so this spec waits for that;
   - in Google Cloud, create a project and a service account and enable the Google Play Android Developer API. In Play Console → Users and permissions, invite the service account with "View financial data" and "Manage orders and subscriptions". Claude Code guides each click;
   - put its JSON key into the Worker secret: `wrangler secret put GOOGLE_PLAY_SA`, pasting it at the prompt;
   - add his Google account as a license tester.
2. The Kotlin plugin and `billing.js`; the fake plugin; Playwright flow tests.
3. The switch and the grown-ups section live; the child card.
4. Worker `/verify`, the ticket, hosting with tickets; Worker tests.
5. Privacy texts and docs.
6. On-device test with a license tester; fixes; reviews; merge.
