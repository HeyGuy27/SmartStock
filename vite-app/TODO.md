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
- [ ] Role-Based Access Control (RBAC) — **not done, deferred until the admin site is finished**.
  `users.role` exists as a DB column and rides along in the JWT, but no backend route or frontend
  view actually checks it. Every logged-in user currently has identical (admin-level) access
  regardless of role.
  - **Decision (discussed, not yet built)**: when a worker-facing view is needed, extend this
    same app with real RBAC rather than building a second platform. A worker needs to see/act on
    the same live inventory data as the admin, so a separate app would mean duplicating the API
    client, auth, and data-fetching logic, with a real risk of the two apps drifting out of sync —
    and it goes against the spec doc's own multi-user-type design (warehouse managers, sales
    staff, etc. as roles within one system, not separate builds). The existing `role` column is
    the natural hook: gate backend routes by role, and have `Sidebar.jsx`/page components
    conditionally restrict what a worker sees (e.g. Products yes, Settings/Admin/bulk alert
    actions no). Needs a page-by-page pass to decide exactly what a worker role can see/do before
    implementing.

### Phase 6: Advanced Intelligence & Alerts (Advanced)
- [ ] Real notification service (email/SMS via Twilio, etc.) for low-stock alerts — not built.
  The in-app notification bell derives from real inventory data, but nothing is delivered
  externally.
- [ ] Atlas AI voice commands / broader NLP — not built. Atlas is still scripted
  pattern-matching, not a real model.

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
  pipeline (category-differentiated return rates, delayed restocking of returned units).

## Known gaps (honest current state, vs. the original spec doc)

- **RBAC** — see Phase 5 above; role exists but isn't enforced anywhere.
- **No email/SMS alert delivery** — see Phase 6 above.
- **No external system integration** — no POS/ERP/e-commerce API/webhooks anywhere.
- **No cloud deployment** — local-only, no Docker/Vercel/AWS config.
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
