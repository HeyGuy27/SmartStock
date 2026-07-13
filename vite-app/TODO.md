# SmartStock - Development Roadmap & To-Do List

This document tracks the actual state of the SmartStock platform against its original roadmap,
plus the substantial work that happened outside that original scope.

### Phase 1: Browser Persistence (Easy)
- [x] ~~Save `inventoryData`/`activityLogs` to `localStorage`~~ — **superseded**. The project
  skipped this stopgap entirely and went straight to a real backend + database (see Phase 4).

### Phase 2: Implement React Router (Medium)
- [ ] Install `react-router-dom`.
- [ ] Replace the custom `currentPage` state logic in `App.jsx` with a real router structure (`<BrowserRouter>`, `<Routes>`, `<Route>`).
- [ ] Update `Sidebar.jsx` and `Header.jsx` to use `<Link>` components for navigation, providing real URLs (e.g., `/dashboard`, `/inventory`).
- Still not started — navigation is still in-memory state, no real URLs per page.

### Phase 3: Export Functionality (Medium)
- [x] Implement CSV Export using native Blob API (Inventory page).
- [x] Add a "Download CSV" button to the `Inventory` page.
- [x] Add export buttons to the `Reports` page — `handleExportPdf` (`window.print()`) and
  `handleExportPeriodsExcel` (CSV Blob download), present on both the Overview and
  Quarterly/Yearly tabs.
- [x] Wire the buttons to parse real state into downloadable files.
- **Complete.**

### Phase 4: Full-Stack Integration (Hard/Advanced)
- [x] Backend service — Node.js/Express (`backend/`).
- [x] Real database — SQLite via `better-sqlite3`, not the originally-planned
  PostgreSQL/MongoDB (a deliberate MVP scope choice: no separate DB server to run for a demo).
- [x] Replaced all mocked `initialInventory`/`initialLogs` data with real API calls.
- **Complete**, via a lighter-weight stack than originally sketched.

### Phase 5: Authentication Security (Hard/Advanced)
- [x] Real login flow — JWT + bcrypt, not a third-party identity provider (Firebase Auth/Clerk/
  Auth0 were considered but a custom auth layer was built instead).
- [x] Role-Based Access Control (RBAC) — **built** (2026-07-13). A real `worker` role now exists
  alongside `admin`, enforced on both layers, not just hidden UI:
  - **Backend**: new `requireRole(...roles)` middleware (`backend/middleware/auth.js`), applied
    after `requireAuth`. Admin-only: `DELETE /inventory/:id`, `POST /inventory/restock-all`,
    `PATCH /settings`, `POST /simulation/start|stop|speed`, `DELETE /activity-logs`, all
    `categories.js` write routes, every `promotions.js` route (blanket `router.use()`, since
    Promotions is fully worker-hidden), and the new `users.js` router. Everything else (product
    reads/writes, per-item restock, alerts, stock-counts, categories read) stays open to workers.
  - **New `backend/routes/users.js`** — real admin-only `GET /` (list) and `POST /` (create, with
    bcrypt hashing matching the existing seed convention) — replaces the fake single-admin-account
    assumption.
  - **Frontend**: `Sidebar.jsx` filters its menu by an optional `roles: ['admin']` allowlist per
    item — a worker sees exactly Dashboard/Products/Stock Counts/Alerts, and the whole MARKETING
    group disappears when empty. Role badge (Sidebar footer + `Header.jsx`) restyled as a slate
    pill via the existing `categoryBadgeClasses()` helper, matching the app's category-tag visual
    language rather than looking bolted on. `App.jsx`'s `setCurrentPage` is now a guarded wrapper
    (blocks a worker landing on a restricted page even via Atlas's own `NAVIGATE` tool action, not
    just Sidebar clicks). Two targeted action-level guardrails: delete-product
    (`Inventory.jsx`) and the global "Restock Now" button (`Dashboard.jsx`) are admin-only even
    though their pages are worker-visible.
  - **Admin.jsx's Team tab rebuilt for real** — the old mock roster (hardcoded users, every button
    `disabled`, a string admitting "not yet built") is gone. Real fetch-backed list + a working
    "Add User" flow (`AddUserModal.jsx`, mirrors `AddCategoryModal.jsx`'s structure, role chosen
    via a 2-button toggle) wired to the new `users.js` endpoints. Table simplified to 3 real
    columns (User/Role/Email) — dropped the fake "Active" status and dead Edit button rather than
    keep them as decoration.
  - Verified via direct API calls (403 on all 9 gated endpoints as a worker, 200 on all open ones,
    clean admin regression) and in the browser (worker sidebar/badge/guardrails, admin Team tab
    create+list flow, `npm run build` clean).
  - **Found but not fixed, pre-existing and unrelated to RBAC**: `DELETE /inventory/:id` 500s with
    a `FOREIGN KEY constraint failed` if the product has any `activity_logs` rows referencing its
    SKU — the route deletes the product before cleaning up logs that reference it. Only surfaced
    because deleting a just-created test product (which had a "Product Added" log entry) hit it.

- [x] **Fixed (2026-07-13): Dashboard page couldn't be scrolled to the bottom** — reported via
  screenshot showing the "Low Stock"/"Dead Stock" row cut off with no way to reach "On the Rise"/
  "In Decline" below it. Root cause: `Dashboard.jsx` was the only page in the app that didn't
  follow the layout pattern every other page (`Admin.jsx`, `Inventory.jsx`, `Categories.jsx`,
  etc.) already uses — those all wrap themselves in their own `h-screen overflow-hidden` root with
  an internal `flex-1 overflow-auto` body, so `Header` stays pinned and only the body scrolls.
  Dashboard instead had a plain, unconstrained root div and depended on `App.jsx`'s shared outer
  scroll container. That outer scroll technically still worked (verified via keyboard/programmatic
  scroll), but it meant Dashboard's `Header` scrolled away with the content — the one page in the
  app where the header wasn't pinned — which is the likely source of the "stuck" feeling. Fixed by
  restructuring `Dashboard.jsx`'s root to match the same `h-screen overflow-hidden` +
  `flex-1 overflow-auto` pattern as every other page. Verified: Header now stays pinned while
  scrolling, and the full page (including "On the Rise"/"In Decline") is reachable.

- [x] **Fixed (2026-07-13): Sidebar footer (profile/logout) spilling under the Windows taskbar**
  — reported via screenshot showing the whole nav list plus a large empty gap, then the "Admin"
  profile footer partially hidden below the visible screen. Root cause: the app used `h-screen`
  (CSS `100vh`) everywhere as its full-height unit — `App.jsx`'s root, `Sidebar.jsx`'s `h-full`
  (inherited from it), and independently on all 11 page roots. `100vh` reports the browser's
  *layout* viewport height, which is not guaranteed to equal what's actually visible on screen —
  in the reported environment it was taller than the real visible area, so content sized to fill
  it (like the sidebar's footer, pinned via `mt-auto`) ended up rendered below the fold, behind the
  taskbar. Reproduced the general height-mismatch class of bug locally by shrinking the viewport
  (confirmed the sidebar nav list is internally scrollable — `overflow-y-auto` on the menu region —
  so no items are ever truly unreachable, but the footer being pushed off-screen entirely is the
  distinct bug here). Fixed by switching every `h-screen`/`min-h-screen` in the codebase (`App.jsx`,
  `Login.jsx`, and all 11 page roots) to Tailwind's `h-dvh`/`min-h-dvh` (dynamic viewport height) —
  the standard fix for "100vh taller than the actually-visible viewport," which explicitly measures
  the real visible area instead of the nominal layout viewport. No visible behavior change in a
  normal full-window desktop browser (verified via `npm run build` + browser reload); only changes
  behavior when browser/OS chrome eats into the nominal viewport height.

### Phase 6: Advanced Intelligence & Alerts (Advanced)
- [ ] Real notification service (email/SMS via Twilio, etc.) for low-stock alerts — not built.
  The in-app notification bell derives from real inventory data, but nothing is delivered
  externally.
- ~~Atlas AI voice commands / broader NLP~~ — **built.** Atlas now runs a real local LLM with
  tool-calling instead of keyword pattern-matching — see "Atlas AI — local LLM tool-calling
  assistant" below and `local-ai/Atlas_Instructions.md` for full detail.

---

## Built beyond the original roadmap

The project grew well past this original 6-phase plan. Summary of what actually shipped:

- **Real AI demand forecasting** — XGBoost regression model + a Python FastAPI microservice
  (`ai_traning/ai-service/`), genuinely wired into the Dashboard's forecast chart, a per-product
  AI insight modal, and a rising/declining trend classifier. Retrains directly from the live
  database so simulated sales actually improve the model over time.
- **Live store simulator** — accelerated "game time" engine (`backend/simulation.js`) that
  writes real sales/returns/restocks into the database on a configurable tick interval, with
  realistic imperfect restock behavior (most orders land close to ideal, some badly
  over/under-order) so the data stays useful as AI training signal, not just a demo prop.
- **AI-driven restocking** — replaced the old static `threshold+5+10%` reorder formula
  (previously duplicated three times) with one that sizes every reorder to the AI model's
  predicted demand over each product's actual lead time, across the simulator's auto-restock,
  the Inventory page's quick-restock, and the Dashboard's global restock — with graceful
  fallback to the static formula if the AI service is ever unavailable.
- **Jewish-calendar-aware demand modeling** — real Hebrew-calendar spikes for Passover, Rosh
  Hashanah, and Hanukkah, plus a genuine Black Friday/Cyber Monday window, replacing a flat
  "any day in Nov/Dec" assumption. Computed via real calendar libraries (not a hardcoded date
  table), so it stays correct for any future year.
- **Quarterly/Yearly historical reports**, **dead-stock detection** (real, backend-computed
  `days_unsold`, surfaced on Dashboard/Categories/Promotions), and a **returns simulation**
  pipeline (category-differentiated return rates, delayed restocking of returned units, plus
  broken-return supplier-refund negotiation — see "Broken returns & supplier refunds" below).

## Known gaps (honest current state, vs. the original spec doc)

- **No email/SMS alert delivery** — see Phase 6 above.
- **No external system integration** — no POS/ERP/e-commerce API/webhooks anywhere.
- **No cloud deployment** — local-only, no Docker/Vercel/AWS config. **⚠ Before deploying: read
  the "Atlas AI" section below** — the assistant now depends on Ollama running locally, which
  needs a deliberate decision once the site itself isn't on this PC anymore.
- **Atlas's local LLM has known matching/tool-selection edge cases** — see "Known limitations" in
  `local-ai/Atlas_Instructions.md`. Not launch-blocking (it fails safe — worst case it asks for
  clarification instead of acting), but worth knowing about before a live demo.
- **Atlas now runs a second, Hebrew-focused local model (DictaLM-3.0) when the site is in Hebrew
  mode, auto-switching via the language toggle, plus a real Hebrew↔English product/category alias
  system** (DictaLM alone: ~79% pass/partial, up from ~30-55% on Qwen alone; with the alias table:
  3 of the remaining 4 gaps closed, tested 2026-07-10/11) — see `local-ai/Atlas_Instructions.md`'s
  "Two models: Qwen for English, DictaLM for Hebrew" and "Hebrew↔English product/category alias
  table" sections for the full breakdown. `products`/`categories` gained an optional `hebrew_name`
  column, editable via a new field in the Add/Edit Category and Add/Edit Product modals — not a
  hardcoded lookup table, it grows with the catalog as users fill it in. The GPU can't hold both
  models loaded at once, so switching language triggers a real ~20s model swap in the background
  (proactively started the moment the toggle flips, not on the first message) — a message sent
  right after switching can still eat that delay. Residual gap: one specific failure mode remains —
  the model occasionally hallucinates a real-but-unrelated SKU outright (confirmed not an alias/
  translation issue) — a genuine model-reliability limit, not something more aliases or prompt
  tuning would fix. Write-tool confirmation
  gate still prevents any wrong mutation regardless.
- **Hebrew mode hidden from the UI (2026-07-11), per instructor guidance that it's unnecessary for
  this deliverable** — deliberately a hide, not a delete: `App.jsx`'s `language` state is now
  hardcoded to `'en'` (ignores `localStorage`, so no stale Hebrew setting can resurface) and Atlas's
  own `LANGUAGE` chat action is a no-op; `Settings.jsx`'s language dropdown has the Hebrew option
  removed and is disabled (English-only). Everything above this bullet — the full site translation,
  DictaLM routing, the Hebrew↔English alias table — is untouched and still real, just unreachable
  from the UI. Each change is commented with the exact revert steps if this needs to come back.
- **Fixed: casual/slang phrasing ("cool, anything trending down rn") breaking Atlas's English LLM**
  (2026-07-11) — went from 0/5 to 4/5 on repeated trials of the exact reported phrasing, zero
  regressions. See `local-ai/Atlas_Instructions.md`'s "Casual/slang phrasing breaking
  get_demand_forecast" for the full case study — genuinely interesting/reusable lesson: 3 different
  system-prompt wording attempts each fixed the reported bug but broke a different, previously-100%
  -reliable query elsewhere in the same prompt (this model turned out to be fragile to *any* addition
  near that specific instruction, not just certain wording) — fixed at the code layer instead
  (`getDemandForecast` in `assistant.js` now falls back to a general trend overview instead of
  throwing when a term doesn't resolve), which carries no such risk since it doesn't touch the
  prompt at all. Known residual gap: this only catches "invented a made-up term" failures — a
  different failure mode (casual phrasing resolving to a real-but-wrong entity, e.g. matching the
  wrong category) survives untouched, same underlying reliability ceiling documented for Hebrew.
  Also surfaced a separate, unrelated bug while testing: "Espresso Maker" fails 100% of the time
  even with clean phrasing (model denies it exists) — not yet investigated.
- **No multi-branch support** — the "HQ Branch" shown in the UI is a single hardcoded record,
  not a real concept in the database.
- ~~No barcode scanning~~ — **built.** Real camera-based QR scanning (SKU encoded as the scannable
  payload) on the Stock Counts page, plus a "View Scannable Code" button on both the Products and
  Stock Counts pages to generate one.
- ~~No inventory rotation/turnover report~~ — **built.** Quarterly/Yearly turnover + DSI, Reports
  page "Rotation" tab.
- ~~No theft/shrinkage detection~~ — **built.** Real anomaly (sales spike/drop) + shrinkage
  detection, dedicated Alerts page, bulk actions, sortable tables. See the Reality Manifest
  artifact for exactly what's real vs. still limited within this feature.
- **No real sales/returns entry point** — newly surfaced gap: there's no `POST /sales` or
  `POST /returns` anywhere; only the simulator (or the historical seed) ever writes those tables.
  This is why anomaly/shrinkage detection currently only runs off the simulator's tick.
- **No automatic AI model retraining** — `ai_traning/train_model.py` genuinely trains from the
  live database (not a static CSV), but nothing ever calls it automatically. Diagnosed on
  2026-07-08: the model had been trained exactly once, at initial DB seed time, on ~54,825 rows —
  never retrained despite the simulator advancing years of in-game time and generating 145,950+
  rows since (including realistic patterns, like the promotions demand-boost, that didn't exist
  when it was last trained). Manually retrained it once (MAE dropped to 2.33 units on the current
  data) and restarted the AI service to pick up the new model file, but there's still no
  scheduled/triggered retraining — it remains a fully manual step (`python train_model.py` from
  `ai_traning/`, then restart the AI service, since the model is loaded once at process startup,
  not hot-reloaded). Adding/removing categories (see below) is now a concrete, user-facing trigger
  for this same staleness — a brand-new category's products get silently mis-encoded until a
  retrain happens, which the Categories page now at least surfaces honestly instead of hiding.

---

## Polish pass (complete)

- [x] **Manual stock-decrease reason tracking** — tag stepper-driven decreases as
  correction/miscount (business-as-usual) vs. missing/suspected theft (flows through the existing
  shrinkage-detection pipeline instead of a new one). `activity_logs.reason` + a new
  `'Reported Missing'` action.
- [x] **Currency preference persistence** — `currency` state now survives reload via
  `localStorage`, mirroring the existing `theme` pattern.
- [x] **Promotions — real persistence + real simulated effect** — new `promotions` table,
  `POST /api/promotions/apply`/`:id/end`, simulator sells at the discounted price and boosts
  demand while a discount is active, `sales.unit_price` records actual sold price so historical
  revenue reports stay accurate.
- [x] **Category Analytics — data-driven AI Strategic Insight** — replaced the 3 hardcoded
  `aiInsight` strings with `getCategoryInsight()`, a rule-based function driven by real
  out-of-stock/low-stock/dead-stock/health-% numbers already computed on the page.

## Inventory Counting + automated cycle count + barcode scanning (complete)

Researched how real retailers actually do inventory counting (RFID/robots for big-box chains,
perpetual inventory + periodic barcode-scanner cycle counts for smaller/mid-size chains) before
building this, rather than guessing.

- [x] **Manual batch stock counting** — new "Stock Counts" page (`InventoryCounting.jsx`): enter
  counted quantities for many products at once, live discrepancy column, submit as one batch.
  Shortages update stock and log as `'Reported Missing'` (reuses the existing shrinkage pipeline,
  raises an immediate alert), overages log as routine `'Inventory Update'` corrections, exact
  matches log a quiet `'Stock Count'` audit entry. No schema changes — reuses `stock_baselines`,
  `activity_logs.reason`, and `alerts` exactly as they already existed. New
  `backend/routes/stockCounts.js`.
- [x] **Automated weekly cycle count** — a software stand-in for RFID/robot-driven full-store
  sweeps, running off the simulator's own tick (`runAutomatedCycleCount()` in
  `backend/lib/shrinkageDetection.js`, wired into `backend/simulation.js`'s `advanceOneDay()` on a
  deterministic 1-in-7-day cadence). Reuses the existing `computeShrinkageMap()` reconciliation,
  but unlike the passive per-tick detector it has no minimum-gap noise threshold (catches small
  losses immediately) and resets `stock_baselines` each time (the passive detector never does,
  so its reconciliation window would otherwise grow forever).
- [x] **Real barcode (QR) scanning** — products have no UPC field, so the SKU itself is the
  scannable payload, encoded as a QR code (`qrcode` npm package) rather than fabricating fake UPC
  numbers. "View Scannable Code" button (Products page and Stock Counts page) generates one;
  "Scan to Count" on the Stock Counts page opens a real device camera
  (`BarcodeScannerModal.jsx`, decoded live via `jsqr`) and increments that product's counted
  quantity by 1 per scan — a scan-to-tally flow matching how a real handheld scanner is used
  during a cycle count, not a single lookup-then-type-a-number flow.

## Real category management (complete)

The Categories page was previously pure display — exactly 3 hardcoded categories
(Electronics/Lifestyles/Accessories), no schema table backing them, and a fake never-computed
"45%/30%/25% of Sales" figure. Made fully real:

- [x] **New `categories` table** (`name`, `icon`, `color`) — `products.category` now has a real
  `REFERENCES categories(name)` FK on fresh seeds; the live DB got an additive migration
  (`backend/db/migrate_add_categories.js`) plus application-layer validation in
  `POST/PATCH /api/inventory` (rejects any category that doesn't exist) since SQLite can't add a
  FK to an already-populated column without a full table rebuild.
- [x] **Add Category** — name, icon picker, color picker, and an optional searchable multi-select
  to immediately assign existing products to the new category (`AddCategoryModal.jsx`,
  `ProductMultiSelect.jsx`).
- [x] **Delete Category** — always succeeds (force-delete, per explicit product decision): any
  products still in that category get reassigned to a permanent, undeletable `Uncategorized`
  fallback in the same transaction. `Uncategorized` itself is protected from deletion.
- [x] **Move Products into a category** — a standalone bulk-reassign action usable at any time (not
  just at creation), sharing the same `PATCH /api/categories/:name/products` endpoint and
  `ProductMultiSelect` UI as the creation flow's optional assignment step.
- [x] **Real, computed "% of Inventory Value"** replacing the old hardcoded/fake percentage, and
  fixed a pre-existing bug where the dead-stock risk callout only ever checked
  `catName === 'Accessories'` (harmless while categories were frozen at 3, but would have silently
  hidden the callout for every other category once they became dynamic).
- [x] **AI-forecast staleness surfaced honestly, not hidden** — see the "No automatic AI model
  retraining" known-gap above. Adding a category (or moving products into one the model hasn't
  seen) shows a "Forecasts pending model retrain" badge on that category's card, computed
  server-side by reading `ai_traning/encoders.json`'s trained category list. The AI service
  (`ai-service/main.py`) also now logs a warning server-side whenever it silently falls back to
  index 0 for an unseen category or SKU, instead of that fallback being completely invisible.
  Confirmed via testing: adding/removing categories never crashes forecasting — it only makes
  forecasts for that category's products quietly wrong until a manual retrain, same limitation as
  the existing "no automatic retraining" gap, not a new one.

## Broken returns & supplier refunds (complete)

Every matured return used to be treated identically — straight back to sellable stock, no concept
of condition. Now some returns come back broken, and the store negotiates a refund with the
supplier:

- [x] **Category-varying "broken" rate** on top of the existing category-varying return rate
  (`CATEGORY_BROKEN_RATES` in `backend/simulation.js`) — Electronics far more likely to come back
  damaged (30%) than Accessories (8%) or Lifestyles (12%).
- [x] **Broken returns never restock** — `returns.is_broken` flags them; only resellable returns
  (`is_broken=0`) still add back to `products.stock`.
- [x] **Deferred supplier refund decision** (2–7 days, mirroring the existing 3–14 day
  sale→return delay pattern) — a new `pending_refund_decisions` table matures into one of three
  outcomes: declined (20%, store eats the full cost), partial refund (50%, 30–70% of the product's
  real `cost`), or full refund (30%). Logged as new activity actions — `'Refund Requested'`,
  `'Refund Approved'`, `'Refund Declined'` — visible with zero extra UI work in both Activity Logs
  and the per-product insight modal (the existing action-color/filter plumbing is fully generic).
- [x] **Recovered refunds offset "Total Purchase"** — both the Dashboard's KPI card and the new
  Sales Report "Purchase" figure (below) net `refund_amount` out of cost-of-goods, attributed to
  when the supplier's decision resolved (`new periodSupplierRefunds()` in `backend/lib/period.js`).
- [x] **Correctness fix**: `backend/lib/stockReconstruction.js`'s historical stock/shrinkage math
  used to sum *every* return as stock that came back on-shelf — now excludes broken returns
  (`is_broken = 0` filter), otherwise never-restocked broken units would have silently inflated
  reconstructed inventory and could misfire as false shrinkage.
- Additive migration: `backend/db/migrate_add_broken_returns.js`.

## Sales Report — added "Total Purchase" (complete)

The user asked whether Dashboard needed its own yearly/quarterly view. It doesn't — the Sales
Report page's Quarterly/Yearly tab already fully covers period switching, KPIs, a comparison table,
a chart, and CSV export. The one real gap found: `periodReports.js` already computed `cost`
internally (to derive profit) but never returned it, so Reports had no purchase-cost figure at all.
Closed that specific gap instead of duplicating a period view on Dashboard — added a "Purchase" KPI
card, a "Purchase" column in the Period Comparison table, and a matching CSV export column, all net
of supplier refunds per above.

## Dashboard KPI cards — real calendar month + previous-month toggle (complete)

The 4 KPI cards (Total Sales/Returns/Purchase/Profit) used to be a rolling 30-day window with no
way to look at any other period — easy to mistake for an all-time total, which it never was.

- [x] **Real calendar month, not a rolling window** — `backend/lib/period.js`'s new
  `monthBounds(dateStr, monthsAgo)` computes actual first/last-day-of-month bounds (mirrors the
  existing quarter/year math in `boundsFor()`). The "current month" view is capped at the live
  simulated date (the month is still in progress) and compared against the same elapsed-day-count
  slice of the previous month, for a fair comparison.
- [x] **"View Previous Month" toggle** — `GET /api/dashboard/summary?view=previous` returns the
  full prior calendar month compared against the full month before that; the Dashboard shows a
  `periodLabel` (e.g. "December 2028") above the cards and a button to flip between the two views.
  Top Selling / Categories breakdown automatically re-scope to whichever month is selected, since
  they already just consume the same `recentStart`/`recentEnd` the KPI numbers do.
- [x] **Auto-resets on a real month rollover with no reload** — an emergent property of always
  computing "the month containing the live reference date" fresh on every poll, not something that
  needed separate rollover-detection code.
- [x] **Bug fix: cards could go stale across a month boundary while the browser tab was
  backgrounded.** Root cause: browsers throttle `setInterval` in an inactive tab, so if the
  simulated clock crossed into a new month while the tab wasn't focused, the 4-second poll could
  stall, leaving the cards stuck on the old month until a manual reload or SPA page switch forced a
  fresh fetch. Fixed with a `visibilitychange` listener in `Dashboard.jsx` that immediately
  refetches the summary the instant the tab becomes visible again, instead of waiting on the
  (possibly throttled) interval. Verified directly: no fetch fires while the tab is marked hidden,
  and one fires immediately when it's marked visible again.

## Restock Buffer — real, adjustable slider (complete)

The "Smart Restock Params" card's Restock Buffer control used to be a `Toggle` bound to local
component state that nothing else read — confirmed purely decorative (its own tooltip admitted
"not yet wired"). Replaced with a real, persisted 0–15% slider, matching the existing AI Dead Stock
Rule slider's interaction pattern (drag → release → persist → "Saved" checkmark), same card size.

- [x] **New `app_settings.restock_buffer_pct` column** (additive migration
  `backend/db/migrate_add_restock_buffer.js`), exposed via `GET/PATCH /api/settings` alongside
  `deadStockDays`/`defaultThreshold` with the same integer-range validation pattern.
- [x] **Actually affects restock sizing now, on both code paths** — previously the only "10%"
  buffer that existed anywhere lived in `staticFallbackTarget()`, the rarely-hit degraded-mode
  formula used only when the AI service times out; the primary AI-driven path applied no buffer at
  all. Since the card's own subtitle already claims this configures "the AI's buffer percentage for
  predictive restocks," the live setting now adds a genuine safety margin on top of the AI's
  predicted demand (`backend/lib/restockRecommendation.js`), as well as keeping the fallback
  formula in sync with the same real setting instead of a separate hardcoded `0.1`. Verified via
  direct API calls: the same product/stock/forecast recommends 29/30/33 units at 0%/5%/15% buffer.
- [x] No new plumbing needed at any of the 4 existing call sites (simulator auto-restock, quick
  restock, global restock, per-product AI insight) — the setting is read directly from the DB
  inside the shared lib function (same pattern as `lib/exchangeRate.js`'s live-rate lookup), so
  every caller picks it up automatically.

## Decimal product prices + ended-promotion reactivate/delete (complete)

- [x] **Decimal prices no longer get rounded away on display.** Typing `39.6` into Add/Edit Product
  was always stored and sent correctly (`price` is a real `REAL` column, no rounding anywhere in the
  write path) — the rounding was purely a display bug: `utils/formatMoney.js`'s shared
  `formatMoney()` unconditionally called `Math.round()`. Added an optional `decimals = 0` parameter
  (default preserves every existing caller's whole-number behavior — Dashboard/Reports/Promotions/
  Categories are all unaffected), and `Inventory.jsx`'s Products table Price column (its only call
  site in that file) now passes `decimals: 2`, so `$39.60` displays as `$39.60`, not `$40`.
- [x] **Ended promotions can now be reactivated or permanently deleted.** Previously
  `backend/routes/promotions.js` only had create (`POST /apply`) and end (`POST /:id/end`) — once a
  campaign was ended, `Promotions.jsx`'s table rendered zero action buttons for it, forever. Added
  `POST /:id/reactivate` (blocked with a 409 if the same product already has a different active
  promotion, since only one discount per SKU can be active at a time) and `DELETE /:id` (hard
  delete, mirroring the existing delete-route pattern in `categories.js`/`inventory.js`). New
  "Reactivate"/delete-with-`ConfirmModal` actions appear on any ended campaign row.
- **Manual coupon/promotion creation already existed** — the "Create Promotion" button on the
  Promotions page (product + discount % + expiry modal) was already live, posting to the same
  `/promotions/apply` endpoint the AI-recommendation flow uses. Noting this here since it came up as
  an open question — nothing new was needed.

## Atlas AI — local LLM tool-calling assistant (complete)

Atlas used to be a ~360-line chain of `.includes()` keyword checks (`AtlasChat.jsx`'s old
`processQuery`) — read-only/navigation only, never actually calling a real API. Full design,
architecture, setup instructions, and the complete tool catalog are documented in
**`local-ai/Atlas_Instructions.md`** — this entry is a summary; that file is the source of truth
for anyone needing to explain or extend this later.

- [x] **Real local NLP, not keyword matching** — free-typed chat messages now go to a genuinely
  local, free, open-weight LLM (Ollama, `qwen2.5:14b-instruct`, swappable via one env var), run
  entirely on-machine (no external API, no per-request cost, consistent with how the rest of the
  project already avoids third-party service dependencies). New service:
  `local-ai/assistant-service` (FastAPI, port 8100) — kept in its own top-level folder, deliberately
  separate from `backend/`/`ai_traning/`, so it reads as "local-machine-only, do not deploy" at a
  glance. Started on the 7B model, upgraded to 14B after verifying VRAM headroom (`nvidia-smi`/
  `ollama ps`: ~9.5GB loaded, ~12.3GB/16.3GB used total, 100% GPU, no CPU spillover).
- [x] **Can now actually control the website, not just suggest** — via tool-calling, Atlas can
  create/end/reactivate/delete a real promotion or trigger a real restock, in addition to its
  existing read-only insights (health score, data/log audits, dead stock, category breakdown,
  restock math, and now real AI demand forecasts per-product via `get_demand_forecast`) and page
  navigation.
- [x] **Conversation memory + multi-tool synthesis + warmer tone** — the chat now sends its last
  10 messages as history so follow-ups work without repeating context; broad questions ("what's
  changed?", "how can you help me?") can trigger several tools at once and get woven into one
  natural answer via a new `/synthesize` endpoint instead of canned per-tool template lines; the
  system prompt now permits genuine small talk and an honest self-description instead of forcing
  every reply into a tool call.
- [x] **Category/plural product matching** — "the laptops", "webcams", etc. now resolve
  deterministically in code (`resolveSkuMatches()` in `assistant.js`, name/category substring +
  all-words-present fallback) to every real matching product (up to 5), each with a real forecast,
  rather than relying on the model to enumerate matches itself.
- [x] **Safety design**: the model only ever decides *which* tool + arguments — it never touches
  the database directly. `backend/routes/assistant.js` is the sole executor, and every write tool
  calls the site's own existing, already-validated endpoints (same code path a real button click
  uses). Any mutating tool call (promotions, restock) surfaces as a Confirm/Cancel card in the chat
  first; read-only tools and navigation execute immediately.
- [x] **Graceful degradation** — preset option buttons still call the old keyword-matching
  `processQuery` directly (instant, works with no dependency on Ollama). Free-typed messages fall
  back to that same old matcher automatically if the local LLM service is slow/down/errors, so the
  chat never hangs or goes silent — it just gets dumber, exactly like it behaved before this
  upgrade.
- [x] **Reliability fixes found via repeated/structured testing, not just a single try**:
  `temperature: 0` (tool selection was silently non-deterministic without it), reordering the
  system prompt so operational instructions sit closer to the user's question than the ~75-line
  inventory dump (a "lost in the middle" effect that caused exact-name product matches to
  intermittently fail), and removing "MUTATING — requires confirmation" wording from write-tool
  descriptions (the model was reading it as a refusal cue and calling those tools 0/11 times in
  testing — the actual confirmation gate is enforced in code regardless of the description text,
  so nothing unsafe about removing it). Full writeup in `local-ai/Atlas_Instructions.md`'s
  "Reliability fixes learned the hard way" section.
- [x] **Chat UI polish** — window resized (~780×975px, capped at 90vh) and gained an A-/A+ button
  pair to cycle text size across 5 steps.
- [x] **Full-page "Atlas" tab** (`vite-app/src/pages/AtlasPage.jsx`) — Atlas is no longer only the
  floating widget; a dedicated sidebar tab gives it a full-page landing experience (SmartStock logo,
  tagline, 4 shortcut cards — Forecast/Restock/Promotions/Audit — regrouping the original 6 preset
  actions, each with example questions that populate the input without auto-sending). Sending a
  message flips to a full transcript view with a "New chat" button to return to the hero. Shared
  conversation logic was extracted into `hooks/useAtlasChat.jsx` + `components/atlas/AtlasMessageList.jsx`/
  `AtlasInputBar.jsx` so the floating widget and the full page run identical behavior with zero
  duplicated code — each keeps its own independent conversation (a deliberate choice, not a bug: a
  shared live transcript would make the widget and full page fight over the same conversation).
  Dark mode needed no extra design work — it falls out of the app's existing `dark:` class
  convention for free.
- [x] **Real charts in the LLM's own answers, not just the old keyword-matcher's** —
  `get_category_distribution` and `get_demand_forecast` (both single-product and multi-match) now
  render an actual Recharts bar chart alongside the reply text, reusing the exact chart-building
  code the old fallback matcher already had (`buildBarChart()` in `useAtlasChat.jsx`). Turned out to
  be a small addition, not a new pipeline: the backend's `/query` response already carried the raw
  structured data, it just wasn't being used — only needed one added field (naming which tool
  produced a single-result reply) plus the frontend chart-building logic.
- [x] **Bug found and fixed while building that**: chart-bearing replies are stored as
  `type: 'jsx'`, and the conversation-history builder only ever included `type === 'text'` messages
  — so every chart reply silently vanished from history the moment it was sent. In a multi-turn
  conversation the model then saw only consecutive user questions with no assistant replies between
  them, and tried to "catch up" by redundantly re-invoking `get_demand_forecast` for earlier turns'
  products alongside the current one, producing stray duplicate charts (confirmed 6/6 in isolated
  testing before the fix). Fixed by recording the reply text on the message regardless of render
  type, and basing the history filter on "has text" rather than "is type text" — re-verified with a
  4-turn regression test, including confirming the earlier anti-hallucination fix still forces a
  fresh tool call rather than reusing a number from history.
- [x] **Hero visual redesign** — full-page content column widened ~40%, and the logo/heading/cards/
  spacing scaled up and top-anchored (previously vertically centered with a lot of empty space
  above), matching a reference mockup provided during review.
- [x] **"Back" button on the full-page tab** — a non-destructive way to peek at the shortcut-cards
  hero screen mid-conversation without losing it, distinct from "New chat" (which actually resets).
  Sending a message from the hero while "Back" is active flips back to the transcript automatically
  and the prior exchange is still there.
- [x] **Tested: Atlas's own Hebrew query/tool-calling understanding** — separate from the Hebrew
  *site* localization below (that's static UI text only). Built a 19-query test harness (see
  `local-ai/Atlas_Instructions.md`'s "Hebrew query understanding — tested findings" section for full
  detail). Initial result on Qwen alone: unreliable (~30%, then ~45-55% after a prompt fix), mostly
  the model abandoning Ollama's native tool-calling under Hebrew input. Investigated further —
  ruled out a translate-to-English pipeline (Qwen/Mistral both hallucinate unrelated content when
  asked to translate Hebrew, not just mistranslate) and Mistral as a direct replacement (never
  engages native tool-calling at all, any language) — then found and integrated
  **DictaLM-3.0-Nemotron-12B**, a Hebrew-focused model, auto-selected when the site is in Hebrew
  mode: **~79% pass/partial (11/19 fully clean)**, with every remaining miss sharing one specific,
  scoped root cause (Hebrew product terms not translated to the English SKU) rather than Qwen's
  scattered failure modes. See "Two models: Qwen for English, DictaLM for Hebrew" in
  `Atlas_Instructions.md` for the full writeup, including the proactive model warm-up on language
  switch and the verified-unaffected English path.

**⚠ Cloudflare Tunnel reminder — read this before deploying to AWS/cloud:** this assistant depends
on Ollama running on this development PC. Once the site itself is hosted elsewhere, that's no
longer automatically true. Before shipping, decide one of: (a) keep the LLM on this PC and reach it
from the cloud-hosted backend via a Cloudflare Tunnel (**not** raw port-forwarding) with an auth
token in front of it — free, but the assistant only works while this PC is on; (b) rent a small GPU
cloud instance (AWS `g4dn`/`g5`) and run Ollama there instead — real ongoing cost, always-on; or
(c) point `OLLAMA_URL` at a free-tier hosted API for an open model (e.g. Groq, OpenRouter). Full
writeup of the tradeoffs is in `local-ai/Atlas_Instructions.md`'s "Deploying to the cloud" section —
don't forget this exists once deployment planning starts.

## Hebrew localization (complete)

The Settings page's language dropdown ("Regional & Financial") used to be fully disabled decoration
— a `<select disabled>` with one hardcoded "English (United States)" option and a tooltip admitting
it wasn't built yet. There was no i18n library, no translation files, and no RTL support anywhere —
a genuinely greenfield build, not something to "turn on."

Scope decisions: **text-only Hebrew, current LTR layout kept** (no RTL mirroring — sidebar/tables/
charts stay exactly where they are, only visible text changes), and **translate everything** across
all pages/components in one pass (~1000+ strings estimated across 12 pages and ~21 components),
rather than a partial/phased rollout. Atlas's own AI-generated chat replies are explicitly out of
scope (separate effort, tracked above) — this covers static UI text only, including Atlas's own
*canned* strings (greeting, quick-option labels) which are static text, not LLM output.

- [x] Added `i18next` + `react-i18next`, static per-namespace JSON resources
  (`src/locales/en|he/*.json`, 15 namespaces: `common`, `charts`, `modals`, `dashboard`, `inventory`,
  `reports`, `categories`, `admin`, `alerts`, `activityLogs`, `inventoryCounting`, `promotions`,
  `login`, `settings`, `atlas`), `src/i18n.js` init, wired into `main.jsx`/`App.jsx` following the
  exact same lifted-state + localStorage-persist pattern already used for `theme`/`currency`.
- [x] Real language dropdown in Settings (replacing the disabled placeholder), plus a `LANGUAGE`
  case in `handleAtlasAction` for symmetry with the existing `THEME`/`CURRENCY` actions.
- [x] Translated all 12 pages + 21 components (9 modals, Sidebar, Header, ErrorBoundary, both chart
  wrapper components, and the whole Atlas surface — floating widget, full-page tab, and the shared
  `useAtlasChat` hook), executed as 6 parallel batches by namespace, each independently verified
  (JSON validation, and several batches ran their own `vite build`/Node smoke tests). Full app build
  confirmed clean afterward; extensive manual click-through in Hebrew mode (Dashboard, Inventory,
  Categories + Add Category modal, Atlas hero + chat) found zero missing-translation-key warnings
  and zero regressions.
- [x] **Two real bugs found and fixed during translation, not just extraction**:
  - Several `<select>` filter dropdowns (Inventory's category/status filters, ActivityLogs'
    user/action filters) relied on their **English display text doubling as the internal filter
    value** (no explicit `value` attribute on the `<option>`) — translating the visible text alone
    would have silently broken those filters the moment Hebrew was active. Fixed by adding explicit
    `value="All Categories"` etc. so display text and comparison value are decoupled.
  - Atlas's quick-option chips and shortcut-card examples are both **rendered text and functional
    input** — their exact string gets fed into `processQuery()`'s hardcoded English `.includes()`
    matching. Translating them directly would have broken every preset shortcut in Hebrew mode
    (Hebrew text would never match an English substring check). Fixed by splitting each into
    `{ labelKey, query }` — the chip displays `t(labelKey)` but still passes the untouched English
    `query` into the click handler. Verified live: clicking a Hebrew-labeled "warehouse health
    score" chip correctly populates the input with the English question and returns the real,
    correct health-score data.
- [x] Known non-goals/limitations, by design: backend-sourced error text (`api.js`, raw
  `err.message` in a few banners) stays English-only; category/product/supplier names are DB data,
  never translated; no RTL layout mirroring; a handful of color-swatch accessibility labels (e.g.
  "blue", "teal" in the category color picker) remain English — cosmetic, screen-reader-only, not
  visible UI text.
