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
  - **Found, pre-existing and unrelated to RBAC — later fixed (2026-07-14, see below)**:
    `DELETE /inventory/:id` 500s with a `FOREIGN KEY constraint failed`. Only surfaced because
    deleting a just-created test product hit it.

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

- [x] **Hid remaining Hebrew UI (2026-07-13)**: the "Hebrew name (optional)" field in Add/Edit
  Category (`AddCategoryModal.jsx`, `EditCategoryModal.jsx`) and Add/Edit Product
  (`Inventory.jsx`) is now hidden, same treatment as the language toggle — the app is English-only
  end to end now. All 4 fields wrapped in `{false && (...)}` rather than deleted, so the
  `hebrewName` state/submit logic (and existing `hebrew_name` DB values) are untouched; restoring
  any of them is a one-line change (drop the `false &&`). Verified in the browser: Add Product, Add
  Category modals both render clean with no Hebrew field and no leftover layout gap.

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
  (`ai_training/ai-service/`), genuinely wired into the Dashboard's forecast chart, a per-product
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
- **No external system integration** — no POS/ERP/e-commerce API/webhooks anywhere. Deliberately
  scoped out (2026-07-14): the original spec doc (מסמך ייזום) frames this as a future-plan item
  beyond this deliverable, not a gap to close now.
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
  even with clean phrasing (model denies it exists). **Investigated 2026-07-14**: turned out to be
  much broader than one product — `apply_promotion` denies existence for multiple unrelated
  products (Espresso Maker, Electric Kettle, even "Smart Light Bulb," the established reliable
  regression check). A targeted tool-schema fix (matching `get_demand_forecast`'s more permissive
  "SKU or name" wording) cleanly fixed Espresso Maker 5/5, but silently regressed Smart Light Bulb
  on a completely different tool (`get_demand_forecast`, confirmed by reverting and re-testing) —
  reverted, not shipped, per the same "don't trade one regression for another" rule established
  above. Documented as a confirmed model-reliability ceiling in `local-ai/Atlas_Instructions.md`,
  not a code bug. Write-tool confirmations mean this fails safe (refusal or a wrong-product
  confirmation card the user must approve) — never an unconfirmed wrong mutation.
- **No multi-branch support** — the "HQ Branch" shown in the UI is a single hardcoded record,
  not a real concept in the database. Deferred (2026-07-14) per mentor guidance: the project
  already has enough features and one more branch-management layer wouldn't move the grade.
- ~~No barcode scanning~~ — **built.** Real camera-based QR scanning (SKU encoded as the scannable
  payload) on the Stock Counts page, plus a "View Scannable Code" button on both the Products and
  Stock Counts pages to generate one.
- ~~No inventory rotation/turnover report~~ — **built.** Quarterly/Yearly turnover + DSI, Reports
  page "Rotation" tab.
- ~~No theft/shrinkage detection~~ — **built.** Real anomaly (sales spike/drop) + shrinkage
  detection, dedicated Alerts page, bulk actions, sortable tables. See the Reality Manifest
  artifact for exactly what's real vs. still limited within this feature.
- ~~No real sales/returns entry point~~ — **built (2026-07-14).** See "Real sales/returns entry
  point (Sales Desk)" below.
- ~~No automatic AI model retraining~~ — **built (2026-07-14), on-demand not scheduled.** See "AI
  model retraining — one-click from Admin" below.

---

## Real sales/returns entry point — "Sales Desk" (complete)

Previously the *only* things that ever wrote to the `sales`/`returns` tables were the historical
seed and the live store simulator — there was no way for a real user to record an actual
transaction. New dedicated page, not a modal, per explicit product decision.

- [x] **`POST /api/sales`** (`backend/routes/sales.js`) — validates the product exists and the
  quantity doesn't exceed current stock (a real sale can't oversell, unlike the simulator which
  caps `unitsSold` at `startStock`), checks for an active promotion on that SKU/date and applies
  its discount unless the caller supplies its own `unitPrice` override, then in one transaction
  inserts the `sales` row and decrements `products.stock`/updates `last_sold_date`/`days_unsold` —
  kept consistent with exactly how the simulator writes a sale so reconciliation/reporting can't
  tell a manual sale from a simulated one. Logs a `'New Sale'` activity entry (a color mapping for
  this exact action name already existed in `api.js`, unused until now) for audit-trail visibility
  only — deliberately **not** added to `stockReconstruction.js`'s `MANUAL_DELTA_ACTIONS`, since the
  `sales` table itself is already summed directly by that reconciliation math.
- [x] **New `POST /api/returns`** (`backend/routes/returns.js`) — resellable returns increment
  stock and log `'Return'` (already excluded from `MANUAL_DELTA_ACTIONS` for the same
  double-counting reason); broken returns don't touch stock and instead insert a
  `pending_refund_decisions` row 2–7 days out, reusing the simulator's *existing*
  `advanceOneDay()` maturity pipeline completely unchanged — a manually-created pending refund
  decision matures exactly like a simulator-created one the next time a tick runs, so no new
  resolution logic was needed anywhere.
- [x] Both routes are worker-accessible (`requireAuth` only, no `requireRole('admin')`) — routine
  day-to-day actions, same bucket as per-item restock/stock edits under the RBAC model above.
- [x] **New `vite-app/src/pages/SalesDesk.jsx`** — Sell/Return mode toggle, product search+select
  (typeahead over live inventory), mode-specific fields (Sell: quantity + optional price override;
  Return: quantity + Resellable/Broken condition toggle), and a "Recent Transactions" panel
  mirroring `Inventory.jsx`'s existing "Recent Restocks" panel, unifying manually-recorded and
  simulator-generated Sale/Return/Refund entries into one live-updating list. New Sidebar item
  under INVENTORY (worker-visible, no role restriction), wired into `App.jsx`'s
  `WORKER_ALLOWED_PAGES`.
- [x] Verified end-to-end via direct API calls (stock decrement/increment, oversell rejection,
  `pending_refund_decisions` scheduling, 200 for a worker token) and live in the browser (recorded
  a real sale and a real broken return through the actual UI; Dashboard's Total Sales KPI and the
  Recent Transactions panel both reflected it immediately, correctly attributed to the real logged
  in user rather than "Store Simulator").
- [x] **QR scan support** — reused the existing `BarcodeScannerModal.jsx` (already powering Stock
  Counts' "Scan to Count") rather than building a second scanner. Gave it optional `title`/`hint`
  overrides (defaulting to its original Stock-Counts copy when omitted, so that page's usage needed
  zero changes) since the modal's hardcoded "Scan to Count" copy didn't fit a sales context. A
  scan resolves the decoded SKU against live inventory and selects the product directly, closing
  the scanner immediately — unlike Stock Counts' repeated-scan tally flow, since Sales Desk only
  ever needs one product per transaction. Verified: Stock Counts' own scanner still shows its
  original title/hint unchanged (no regression), Sales Desk's shows the new context-appropriate
  copy.

## AI model retraining — one-click from Admin (complete)

The forecasting model had been trained exactly once, at initial DB seed time, and never
retrained despite the simulator generating 150,000+ new sales rows since — previously a fully
manual, multi-step terminal process (`python train_model.py`, then manually restart the AI
service, since the model loads once at process startup with no hot-reload). Built as an
**on-demand admin-triggered button**, not a background scheduler, per explicit product decision —
research found the simulator can generate a month of data in under 2 minutes at default speed, so
a fixed "every N simulated days" trigger risked near-constant retraining without careful tuning.

- [x] **`ai_training/train_model.py` refactored** into an importable `train_and_save()` function
  (DB read → feature engineering → `XGBRegressor` fit → save model + encoders, all paths anchored
  to the script's own directory rather than the caller's cwd) — the `if __name__ == '__main__':`
  block still works unchanged as a standalone CLI script.
- [x] **`ai_training/ai-service/main.py` gained `POST /retrain`** — a plain `def`, not `async def`,
  so FastAPI/Starlette runs it in a threadpool automatically and it doesn't block `/predict` for
  the ~20 seconds a retrain takes. Calls `train_and_save()` then hot-swaps the module-level
  `model`/`encoders`/`sku_index`/`cat_index` globals in place via a new
  `load_model_and_encoders()` helper (also used at startup) — solves the "no hot-reload" problem
  directly instead of requiring a process restart.
- [x] **New `backend/routes/ai.js`** — `POST /api/ai/retrain`, admin-gated, proxies to the AI
  service using the exact same `fetch`/`AI_SERVICE_URL` pattern already in
  `backend/lib/demandForecast.js`. On success, also calls a new exported
  `invalidateTrainedCategoryCache()` from `categories.js` — without this, the `trainedForForecast`
  badges would stay stale until the whole Node backend restarted, since that cache is a
  module-level variable with no TTL (a second, independent staleness bug found during this work,
  fixed alongside the main one).
- [x] **New "AI Forecast Model" card in Admin → System Configuration** — matches the existing
  card chrome, a "Retrain Now" button with loading/success/error state showing the returned stats
  (rows trained, new MAE).
- [x] Verified end-to-end: direct `train_and_save()` call (150,450 rows, MAE 2.39, ~19s), full
  Node→ai-service HTTP chain, `/predict` still serving correct forecasts immediately after the
  hot-swap, `GET /api/categories`'s `trainedForForecast` flipping without a backend restart, worker
  gets 403, and the full flow live in the browser (button → loading state → real success message
  with real stats).

## Bug fix: `DELETE /api/inventory/:id` FOREIGN KEY constraint failure (complete)

TODO.md's original diagnosis was wrong: `activity_logs.sku` has no FK constraint at all (plain
`TEXT`), so it couldn't have been the blocker. The real, verified blockers were six tables with
real FKs to `products(id)` — `sales`, `returns` (transitively also `pending_refund_decisions` via
`returns.id`), `pending_returns`, `alerts`, `promotions`, and `stock_baselines` (the last of which
every product has, created at product-creation time) — meaning this almost certainly failed for
essentially every product with any real history, not just ones with activity-log entries as
previously assumed.

- [x] **Fixed (2026-07-14)**: the route now deletes referencing rows in FK-safe order inside a
  single `db.transaction()` before deleting the product itself — a deliberate hard-delete of that
  SKU's full transactional history, the only sane option given SQLite can't add
  `ON DELETE CASCADE` to a live populated table without a full rebuild (this codebase's migrations
  have always been additive-only, never rebuild-based).
- [x] Verified end-to-end: created a real test product, recorded a real sale and a real broken
  return against it (exercising `sales`, `returns`, and `pending_refund_decisions`), deleted it —
  204, not 500 — then confirmed zero orphaned rows across all 8 involved tables.

---

## Login page redesign (complete)

Rebuilt `Login.jsx` from a single-column dark form (generic `UserCircle` avatar icon, no real
branding) into a two-column split-screen, using a reference design ("Coinito") as the structural
base per explicit request.

- [x] **Left panel**: real SmartStock brand mark (same orange-square `Package` icon + wordmark
  already used in `Sidebar.jsx`, not a generic avatar), light-theme filled inputs, a password
  show/hide toggle (new — the reference design had one, the app didn't), "Remember me" +
  "Forgot password?" kept. Google/Facebook sign-in buttons and the "Sign Up" prompt removed
  entirely (no self-serve signup in this app — accounts are admin-created via the Team tab).
- [x] **Right panel**: a rotating (5s crossfade) image carousel — replacing the reference's static
  crypto-dashboard mockup with 3 real images: a live screenshot of *our own* Dashboard (captured in
  light mode specifically for this), plus 2 warehouse photos supplied by the user. New
  `vite-app/src/assets/login/` — first image-asset folder in this codebase (everything else uses
  lucide-react icons/emoji/external avatar URLs). Dot indicators, bottom gradient overlay,
  SmartStock-specific tagline text.
- [x] **Fixed**: the dashboard screenshot was initially full-bleed `object-cover` like the photos,
  which cropped it (cut off the Categories panel, made KPI cards partially unreadable) — looked
  broken rather than intentional. Since it's a UI screenshot, not photography, cropping it loses
  actual information the way cropping a photo doesn't. Split the slide rendering by type: warehouse
  photos stay full-bleed (real photography reads fine cropped/immersive), the dashboard screenshot
  is now shown fully framed and uncropped — a rounded, shadowed card centered on the blue panel via
  `object-contain`, matching how the Coinito reference actually presents its own dashboard mockup
  (a contained card, not a cropped background).
- [x] Standardized the login page's brand blue on `#1e3a8a` (already used for primary buttons/
  active nav state elsewhere), replacing the page's previous one-off `#4684cd`/`#0A3D73`.
- [x] Verified: full login flow still works end-to-end (existing admin creds), password toggle
  works, carousel auto-rotates and its dot indicators reflect the active slide, narrow-viewport
  fallback (visual panel hides below `lg`, form goes full-width) renders cleanly, `npm run build`
  clean.

## Mobile responsiveness (complete)

The app previously only really worked on desktop — the sidebar had a hard-coded `w-64` with no
mobile mechanism at all, and the floating Atlas chat widget was hard-coded to 630-780px wide,
guaranteed to overflow any phone viewport. Made the whole app (all 13 pages + Login) usable on
phone/tablet, using Tailwind's standard mobile-first breakpoints (`sm`/`md`/`lg`) rather than any
JS/UA device-sniffing — the idiomatic approach, and consistent with the one responsive pattern
already in the codebase (Login.jsx's `lg:` split).

- [x] **Sidebar** (`Sidebar.jsx`) — converted to a hamburger/off-canvas drawer below the `lg`
  (1024px) breakpoint, one consistent pattern for both phone and tablet (no separate tablet-only
  layout). Off-canvas via `-translate-x-full`/`translate-x-0` + `lg:static` at `lg+`, a `lg:hidden`
  backdrop that closes it on tap, a close (X) button, and each nav item now closes the drawer after
  navigating. Drawer open/close state lives in `App.jsx` and is threaded through `AuthContext` so
  `Header.jsx` (rendered separately inside all 12 page components, not once globally) can toggle it
  via a new hamburger button.
- [x] **Atlas floating widget** (`AtlasChat.jsx`) — hidden entirely below `lg` (`hidden lg:block`/
  `hidden lg:flex` on the FAB and open-panel wrappers). Accepted tradeoff, confirmed with the user:
  the full-page Atlas tab is `roles: ['admin']`-gated in the sidebar, so worker-role users have no
  mobile Atlas access — chosen over the alternative (a full-screen takeover on mobile) to keep
  scope tight. `react-draggable` behavior at `lg+` is unaffected since the CSS toggle never touches
  `display` in a way Draggable cares about — re-verified live (drag still works, panel still opens
  correctly) after the change.
- [x] **Table overflow fixes** — replicated the existing working `overflow-x-auto` + `min-w-[...]`
  pattern (already used correctly in `Inventory.jsx`, `InventoryCounting.jsx`, `ActivityLogs.jsx`,
  `Alerts.jsx`) into the places that were missing it: `Reports.jsx`'s 3 tables, `Promotions.jsx`'s
  campaign table, and `Admin.jsx`'s Team table — the last of which had no scroll wrapper *at all*
  (`overflow-hidden` was silently clipping columns instead of scrolling).
- [x] **Admin.jsx tabs row** — the 4-tab row (Team/System/Integrations/Branches) didn't wrap and
  overflowed well before phone width; now scrolls horizontally instead of clipping.
- [x] **Filter/title row wrapping** — `InventoryCounting.jsx`'s filter bar and `Promotions.jsx`'s
  page-title row now wrap/stack on narrow viewports instead of forcing horizontal overflow.
- [x] **Header** notification dropdown got a `max-w-[90vw]` clamp (its fixed `w-80` was tight
  against 320-375px phones).
- [x] Verified live via chrome-devtools at 375px (phone), 768px (tablet), and 1024px+ (desktop):
  Login, Dashboard, Reports, Admin (Team table + tabs), Promotions, Categories, SalesDesk, and
  InventoryCounting all render correctly at each width; hamburger drawer opens/closes/auto-closes
  on nav; Atlas FAB is absent below `lg` and reappears (still draggable, panel still opens
  correctly) at `lg+`.

## Atlas worker access scoping + user deletion (complete)

Reported: "the worker user has the chat bot on desktop, what can he do with it — can he do the same
things as the admin?" Investigated live with a real test worker account, using both free-text and
raw API calls against the worker's real JWT (not just code review):

- [x] **Write actions were already safe, verified live** — `apply_promotion`, `trigger_restock`
  (restock-all), etc. all 403 for a worker, because `executeWriteTool` (`backend/routes/
  assistant.js`) forwards the *caller's own* auth header to this server's real routes, which already
  `requireRole('admin')` (promotions.js, inventory.js's restock-all). No change needed there.
- [x] **Found and fixed a real gap on the read side**: `audit_activity_logs`, `get_last_activity`
  (who-did-what data, belongs to the fully worker-hidden Activity Logs page) and
  `get_marketing_suggestions` (belongs to the fully worker-hidden Promotions page) had **no role
  check at all** — a worker could get the same data through Atlas that the sidebar already hides
  them from on the real pages. Fixed with a new `ADMIN_ONLY_READ_TOOLS` set in `assistant.js`'s
  `/query` handler, checked against `req.user.role` before executing.
- [x] **Found a second copy of the same gap in the legacy fallback path**: `useAtlasChat.jsx`'s
  `processQuery` (used when the LLM is unreachable, *and* directly by every quick-option chip click,
  bypassing the backend entirely either way) computes the same audit-log/marketing analysis
  client-side with zero role check. Threaded `role: currentUser?.role` into the `appState` prop
  (`App.jsx`, both `AtlasChat.jsx` and `AtlasPage.jsx` call sites) and gated the same 3 branches
  there too, plus filtered the admin-only quick-option chips (Audit Logs, Smart Marketing, Create
  Clearance Promo) out of the greeting/follow-up option lists for non-admins.
- [x] Verified end-to-end with a real worker test account: quick-option chips correctly hide the
  admin-only ones; typing "audit logs" as free text still routes through the real LLM tool-calling
  path and gets rejected server-side with a friendly "This is only available to admin accounts."
  message instead of the actual log data.

Also reported: **Admin → Team could add users but not remove them** — `backend/routes/users.js` had
`GET`/`POST` only, no `DELETE`.
- [x] New `DELETE /api/users/:id` (admin-only, same router-level gate as the rest of `users.js`) —
  blocks deleting your own account while logged in (avoids a self-lockout mid-session) and blocks
  deleting the last remaining admin account, both with clear error messages.
- [x] `Admin.jsx` Team table gets a 4th "Actions" column — delete icon reuses the existing
  `ConfirmModal` pattern already used for category deletion (`Categories.jsx`), disabled with a
  tooltip on the current user's own row.
- [x] Verified live: created a real test user, deleted it through the UI end-to-end (confirm modal →
  delete → list refreshes), confirmed the self-delete button is disabled for the logged-in admin.

### Atlas widget on mobile — worker-only (follow-up)

The mobile-responsiveness pass (above) hid the Atlas floating widget entirely below `lg`, accepting
that workers would lose mobile Atlas access since the full-page tab is admin-only. Revisited: since
that's genuinely their only path to Atlas (admins already reach it via the sidebar's "Atlas" tab on
mobile through the hamburger drawer), the floating widget now stays visible and usable on mobile
**specifically for workers** — admins still don't see it below `lg`, avoiding redundant clutter with
their existing full-page tab.

- [x] **`AtlasChat.jsx`**: `showOnMobile = appState.role !== 'admin'` (role threaded through
  `appState` in `App.jsx`, already added for the earlier read-tool scoping work above) — the FAB and
  panel's `hidden lg:...` classes are now conditional on this instead of unconditional.
- [x] **Panel becomes a true full-screen takeover below `lg`** (`fixed inset-0`, no rounded corners,
  no drag handle cursor) instead of trying to shrink the existing 780×975px floating-card layout —
  the card size never made sense on a phone regardless of who could see it.
- [x] **Found and fixed a real bug while building this**: the full-screen panel had a visible gap at
  one edge instead of true edge-to-edge coverage. Root cause — `react-draggable`'s `bounds="parent"`
  is built for absolute/relative-positioned draggables; paired with `position: fixed` + `inset-0` it
  miscomputes the offsetParent bounds and applies a stray transform. Fixed by skipping `Draggable`
  entirely below `lg` (a new `useIsDesktop()` hook, `matchMedia('(min-width: 1024px)')) — dragging a
  full-screen panel around wasn't meaningful anyway, so this is the correct fix, not a workaround.
- [x] Verified live end-to-end with a real worker test account on an emulated 375px mobile viewport:
  FAB visible, panel opens full-screen with no gap, input bar correctly pinned to the bottom, a real
  quick-option query round-trips through the actual backend and renders the reply correctly, close
  button works. Re-verified admin at the same mobile width still sees no widget, and both roles are
  unaffected at `lg+` (unchanged floating draggable card, drag still works).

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
  server-side by reading `ai_training/encoders.json`'s trained category list. The AI service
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
  separate from `backend/`/`ai_training/`, so it reads as "local-machine-only, do not deploy" at a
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

## Real backend test suite (complete)

Prompted by a presentation-accuracy review: the final-project slide deck (`SmartStock.pdf`)
claimed load tests, E2E tests, unit tests, and integration tests validating Reorder Point/BI math
"with mathematical precision" — but the repo had zero test files, zero test framework, and no
`test` script anywhere. Rather than soften the slide's claim, built a real suite so it's true.

- [x] **Split `server.js` into `app.js` (exports the Express app, no `.listen()`) + a thin
  `server.js`** (imports `app`, calls `.listen()` + resumes the simulation) — the standard
  refactor needed so tests can drive the real app via `supertest` without binding a real port or
  starting the store simulation. Verified the live dev server behaves identically after the split
  (real login against the real demo DB still works).
- [x] **`backend/db/connection.js`** gets a `DB_PATH` env override (falls back to the existing
  hardcoded path when unset, so normal dev/prod is untouched) — lets the test suite point at a
  fresh throwaway SQLite file per run instead of ever touching the real demo `smartstock.db`.
- [x] **Exported `classify()` from `routes/rotation.js`** (was module-private) so the
  turnover-tier bucketing (fast/normal/slow/stagnant) is directly unit-testable.
- [x] **Vitest + supertest**, 8 test files / 35 tests, `npm test` in `backend/`:
  - Unit: `getLeadTimeDays` (pure), `classify()` tier boundaries (pure), `staticFallbackTarget`
    (the real Reorder Point formula) pinned to hand-computed expected values, including proof it
    reads the live admin-configurable `restock_buffer_pct` setting rather than a hardcoded number.
  - Integration (real Express app + real SQLite, via `supertest`): login success/failure, RBAC
    (worker blocked from admin-only routes, admin allowed, both verified against the same
    `requireAuth`/`requireRole` middleware the live app uses — not a reimplementation of it), a
    full record-a-sale journey (stock decrements, activity-log row written with the right
    user/change, insufficient-stock and unknown-SKU rejections), the AI-unavailable restock
    fallback path (`AI_SERVICE_URL` deliberately pointed at an unreachable port — proves the
    "Hybrid Forecasting" fallback described on the deck's engineering-challenges slide is real,
    not aspirational), and the Rotation/BI report's response shape and invariants end to end.
  - Test DB is schema-fresh per file (`schema.sql` re-applied in `beforeEach`) via a small
    hand-written fixture (`tests/setup/fixture.js`) — not the full production seed (too heavy/slow
    for a unit-test loop), so it's fast (~1s for the whole suite) and fully deterministic.
- [x] **Honest scope note, not swept under the rug**: this is unit + API-level integration
  testing. It does not include browser-driven E2E (Playwright/Cypress) or load testing — if the
  presentation specifically wants those claims to stay, that's still open work, not something this
  suite quietly covers.
- [x] Verified: `npm test` passes clean (35/35), and the real dev server was restarted and
  re-checked against the real demo DB afterward to confirm the refactor didn't change production
  behavior.
  visible UI text.

## Performance: caching for `/forecast/product/:sku` and `/forecast/products-trend` (complete)

Reported as real lag ("the site and the prediction was laggy") on a weaker laptop, worse than on
the dev machine. Traced to `backend/routes/forecast.js`: `/forecast/weekly` already had a
reference-date-keyed cache (predictions only change once the simulation advances to a new day), but
`/forecast/product/:sku` (product detail pages, Atlas's demand-forecast tool) and
`/forecast/products-trend` (Dashboard's Top Selling/On the Rise/In Decline widgets) did not — every
call recomputed a fresh forecast from scratch, which means 7 sequential AI-service round-trips
(1 per future day) across every product. `Dashboard.jsx` polls `products-trend` every 4s while a
demo simulation is running, so an open Dashboard tab meant the backend was re-running that full
7-round-trip computation from zero, every 4 seconds, indefinitely — the likely dominant cause of the
reported lag, and one that gets worse (not just proportionally, but compounding as polls outrun
their own resolution time) on slower hardware.

- [x] Added the same self-pruning, referenceDate-keyed cache pattern `/weekly` already used to both
  routes (`productDetailCache` keyed by `referenceDate|sku`, `productsTrendCache` keyed by
  `referenceDate` alone since it covers every product at once).
- [x] `/product/:sku` deliberately skips caching when the restock recommendation used its
  AI-timeout fallback (`rec.usedFallback`) — that's a transient failure, not a stable prediction, so
  it shouldn't get stuck in the cache for the rest of the simulated day.
- [x] Verified live: first call to `/forecast/products-trend` ~440ms, second (cached) call ~62ms,
  byte-identical response; `/forecast/product/:sku` ~113ms cold → ~59ms cached, byte-identical.
  Real-world effect is much larger than these numbers on this fast dev machine suggest — the cold
  path's cost is 7 sequential Python-service round-trips, which scale with the weaker machine's CPU,
  not just network latency. `npm test` still 35/35 after the change; Dashboard re-verified live in
  the browser to confirm identical rendered data post-fix.

## What's real vs. what's still a placeholder (moved from RUN.md, re-verified against current code)

RUN.md carried a "What's real vs. what's still a placeholder" snapshot that had gone stale — most of
its "not yet wired" list had actually shipped since it was written. Re-verified every claim against
the current code (not just memory) before moving this here.

- **Real** (everything RUN.md already said, plus what's shipped since): auth (JWT + bcrypt),
  SQLite-backed inventory CRUD, activity log (server-generated), Dashboard/Reports numbers
  (aggregated from ~54k rows of historical sales), AI demand forecast (trained XGBoost model, served
  live by the FastAPI microservice, with response caching — see the section above), AI-driven
  restock sizing (graceful fallback if the AI service is down), Jewish-calendar-aware demand
  modeling (`@hebcal/core`/`pyluach`), a live accelerated store simulator, live USD↔ILS exchange
  rate (cached, with fallback), an Inventory Rotation/Turnover report, a Smart Alerts system
  (sales-anomaly + shrinkage detection), **real admin/worker RBAC** (`requireRole` enforced across
  10 route files, not a single admin role anymore), **real `POST /api/sales` and `POST /api/returns`
  endpoints** (`backend/routes/sales.js:46`, `returns.js:32` — the Sales Desk page is a real manual
  entry point, not just the simulator/historical seed), **a real reason captured on manual stock
  decreases** (`StockDecreaseReasonModal.jsx` + `decreaseNote` on the inventory `PATCH` handler,
  distinguishing "legitimate correction" from "noticed missing stock"), **Atlas is a real local LLM
  assistant** (Qwen2.5, 15 tool-calling capabilities — not a keyword matcher; the keyword matcher is
  now only the fallback when the LLM service is unreachable), and **a real AWS deployment**
  (EC2 + Cloudflare Tunnel, a genuine public HTTPS URL — see `AWS_DEPLOYMENT.md`/`AWS_NAVIGATION.md`
  at the repo root). Also since shipped: real category management, promotions engine, barcode/QR
  scanning + inventory counting, broken-returns/supplier-refund handling, one-click AI retraining,
  Hebrew localization (currently hidden from the UI per instructor guidance, not deleted), and mobile
  responsiveness.
- **Still not wired** (re-verified, still genuinely true): no ERP/POS/e-commerce integration
  (deliberately scoped out). Anomaly/shrinkage detection still only ever runs from the simulator's
  daily tick or the manual `POST /api/alerts/run-detection` debug endpoint — confirmed no
  independent scheduler exists anywhere in the codebase outside `simulation.js`'s own tick loop, so
  detection still goes stale if the simulator is off.
