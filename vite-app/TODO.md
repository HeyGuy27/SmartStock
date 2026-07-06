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
- [ ] Role-Based Access Control (RBAC) — **not done**. `users.role` exists as a DB column and
  rides along in the JWT, but no backend route or frontend view actually checks it. Every
  logged-in user currently has identical (admin-level) access regardless of role.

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
- **No inventory rotation/turnover report** — flagged explicitly as a top need in the spec doc,
  not built.
- **No barcode scanning.**
- **No theft/shrinkage detection.**
