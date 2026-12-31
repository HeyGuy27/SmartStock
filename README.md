# SmartStock — Intelligent Inventory Management System

[![CI](https://github.com/HeyGuy27/SmartStock/actions/workflows/ci.yml/badge.svg)](https://github.com/HeyGuy27/SmartStock/actions/workflows/ci.yml)

SmartStock is a full-stack retail inventory platform: a real backend and database, an AI demand-forecasting model, a live store simulator, and an LLM-powered assistant that can act on the system on the user's behalf. It's not a frontend prototype over mock data — every page reads and writes a real SQLite database through a real API.

_Originally built as a final project with [yalior](https://github.com/yalior)._

**Live demo:** https://smartstock-bwn8.onrender.com (free tier — first load after idle can take about a minute)

Demo login: `admin@smartstock.com` / `smartstock123`. The store simulation starts stopped, so the data is frozen until you turn it on: after logging in, open **Settings → Store Simulation** and flip the switch. Sales, restocks and alerts will then evolve day by day, and you can stop it again from the banner at the top.

> **First load can take about a minute.** The demo runs on Render's free tier, which sleeps after idle; the landing and login screens say so too. XGBoost forecasting runs live in the demo. Atlas's local LLM does not run there (privacy + no GPU on the free tier), so the demo assistant answers with its keyword fallback and says so honestly; the full Atlas runs locally with Ollama.

## Quick start (Docker)

One command brings up the app and the AI forecast service, with demo data seeded automatically on first run:

```bash
docker compose up --build
```

Then open **http://localhost:4000** and log in with the demo account documented in [`RUN.md`](RUN.md#login).

- Stop: `docker compose down` (the database volume is kept, so your data survives restarts)
- Reset to pristine demo data: `docker compose down -v`, then `docker compose up`
- Optional overrides (host port, a real `JWT_SECRET`): copy [`.env.example`](.env.example) to `.env`. The built-in secret is a dev-only default — set a real one before exposing the stack beyond localhost.
- The AI forecast service is internal to the Compose network (only the backend calls it), so its port is not published to the host.
- Atlas, the Ollama-powered assistant, stays outside Compose (multi-GB models, host GPU). Run `assistant-service` on the host as described in [`RUN.md`](RUN.md) and the app reaches it via `host.docker.internal:8100`; without it, Atlas falls back to its keyword matcher and everything else works.

Prefer running the services directly, without Docker? See [`RUN.md`](RUN.md).

### Deploy your own demo (Render)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/HeyGuy27/SmartStock)

The [`render.yaml`](render.yaml) Blueprint creates two free Docker web services (app + AI forecast service). Free-tier caveats: services sleep after ~15 minutes idle, so the first load after a sleep is slow, and the demo database resets on restart (no persistent disk on the free plan). Atlas/Ollama does not run on Render, so the assistant uses its keyword-matcher fallback there.

## Screenshots

### Landing
![SmartStock landing page](docs/screenshots/landing.png)

### Dashboard
![SmartStock dashboard](docs/screenshots/dashboard.png)

### Products & inventory
![SmartStock products](docs/screenshots/products.png)

### Atlas assistant
![Atlas assistant](docs/screenshots/atlas.png)

### AI demand insight
![AI demand insight](docs/screenshots/ai-insight.png)

### Purchase orders
![SmartStock purchase orders](docs/screenshots/purchase-orders.png)

_Screenshots use simulation data._

## What it does

- **Inventory & sales management** — products, categories, stock counts, returns, promotions, rotation, all backed by a real relational schema (15 tables).
- **AI demand forecasting** — an XGBoost model trained on historical + live sales data predicts future demand per product, factoring in weekday effects and Jewish holidays.
- **AI-driven restocking & purchase orders** — recommended reorder quantities are sized from the forecasted demand over each product's lead time (not a flat rule), with a safe static fallback if the AI service is unavailable. Restock buttons place a real purchase order (ordered → received/cancelled); stock only increases when the order is received, logged as an explained movement so shrinkage detection treats it as replenishment. Duplicate open orders are allowed but flagged with a warning.
- **Automated anomaly & shrinkage detection** — statistical (z-score) detection of unusual sales spikes/drops, and a ledger-based stock-reconciliation algorithm that catches unexplained inventory loss.
- **Live store simulator** — a background engine that advances the store day-by-day, generating realistic sales, triggering restocks, and running the detection algorithms automatically, so the app has a constantly-evolving dataset to demo against.
- **Atlas — AI assistant (agent)** — a natural-language assistant with real tool-calling: it can look up inventory, pull forecasts, and take actions (create promotions, trigger restocks) — any action that mutates data requires explicit user confirmation before it executes, and every executed action is written to an audit log with safe undo.
- **Auth & roles** — JWT + bcrypt login with `admin`/`worker` roles enforced on both the backend (route middleware) and frontend (UI gating).
- **CSV import & export** — bulk-import products by SKU with per-row error reporting and partial success; export round-trips back into import.
- **Shrinkage handling workflow** — alerts move through acknowledged → investigating → resolved (a reason is required to resolve), with who/when history and reopen.
- **Hebrew/English, RTL, dark & light** — full i18n with a visible EN | עב toggle, mirrored RTL layout, and dark/light themes across the app including the landing and login screens.
- **Dashboards & reporting** — real-time KPIs, financial reports with explicit date ranges, activity logs.
- **Live currency conversion** — USD→ILS rate pulled from a public exchange-rate API, cached and refreshed daily.
- **Deployed to AWS** — EC2 + Cloudflare Tunnel (see `AWS_DEPLOYMENT.md` / `AWS_NAVIGATION.md`).

## Architecture

Four processes, one SQLite database. With Docker Compose the frontend build is served by the backend itself, so the whole stack is two containers plus the optional host-side assistant:

```mermaid
flowchart LR
    Browser["Browser"] -->|"http://localhost:4000"| App

    subgraph Compose["Docker Compose"]
        App["app container<br/>Express backend :4000<br/>serves the built React frontend + REST API"]
        AI["ai container<br/>FastAPI + XGBoost forecast service :8000<br/>(internal only)"]
        DB[("SQLite<br/>named volume")]
        App -->|"HTTP /predict, /retrain"| AI
        App --> DB
        AI -->|"reads live sales for /retrain"| DB
    end

    App -.->|"optional, host.docker.internal:8100"| Assistant["assistant-service on the host<br/>FastAPI + Ollama (Atlas)"]
```

- **`vite-app/`** — React 19 + Vite frontend. a landing page plus 14 screens (Dashboard, Inventory, Sales Desk, Purchase Orders, Categories, Promotions, Reports, Alerts, Activity Logs, Inventory Counting, Admin, Settings, Atlas, Login), Tailwind CSS 4, Recharts, i18next (Hebrew/English).
- **`backend/`** — Node.js + Express REST API, `better-sqlite3` database, JWT/bcrypt auth, role-based middleware, the store simulator (`simulation.js`), and the algorithm library (`lib/`: demand forecast client, restock recommendation, anomaly detection, shrinkage detection, lead time, exchange rate).
- **`ai_training/ai-service/`** — Python FastAPI microservice serving the trained XGBoost model (`/predict`) and an admin-triggered retrain endpoint (`/retrain`) that retrains on live data straight from the database.
- **`local-ai/assistant-service/`** — Python FastAPI microservice fronting Ollama for Atlas. Routes between two local LLMs by language: `qwen2.5:14b-instruct` for English, `DictaLM-3.0` for Hebrew (Qwen and Mistral were both tested and tested poorly on Hebrew).

## The algorithms

| Algorithm | Where | What it does |
|---|---|---|
| Demand forecasting | `ai_training/`, `backend/lib/demandForecast.js` | XGBoost model predicting per-product demand, holiday- and weekday-aware |
| Restock sizing | `backend/lib/restockRecommendation.js` | `recommendedQty = (threshold + forecasted demand over lead time × safety buffer) − current stock`, with a static fallback if the AI service times out |
| Anomaly detection | `backend/lib/anomalyDetection.js` | Rolling 28-day mean/stdev per product; flags any day where sales are ≥2.5σ from the norm |
| Shrinkage detection | `backend/lib/shrinkageDetection.js`, `stockReconstruction.js` | Reconstructs expected stock from the sales/returns/restock ledger and diffs it against actual stock to catch unexplained loss |

The AI model isn't trained once and frozen — `ai-service`'s `/retrain` endpoint (admin-triggered, not automatic) re-trains directly on the live `sales` table, so forecasts can be refreshed with real data generated by the store simulator over time.

### Model performance

Measured against simple baselines on a time-based split (train first 80%, test last 20% = 10,545 rows, Jan–May 2026), plus a 3-fold walk-forward backtest. Full methodology and caveats in [`docs/model-evaluation.md`](docs/model-evaluation.md); reproduce with `python ai_training/evaluate_model.py`.

| Method | MAE | RMSE | WAPE |
| --- | ---: | ---: | ---: |
| **XGBoost** | **1.00** | **1.38** | **63.6%** |
| Per-SKU historical mean | 1.04 | 1.44 | 66.5% |
| 14-day rolling mean | 1.05 | 1.46 | 67.3% |
| Same day last week (lag 7) | 1.33 | 1.94 | 84.9% |

The model's MAE is ~4% below the best baseline (0.995 vs 1.040 for the per-SKU historical mean), and it wins in every backtest fold. The evaluation sets `is_promotion` to 0 on test rows, matching the live system, where flash promotions are random and not known in advance. Note: the historical data is simulated, so this shows the model beats naive forecasting on that data — not a claim about accuracy in a real store.

## Tech stack

- **Frontend:** React 19, Vite, Tailwind CSS 4, Recharts, i18next, lucide-react
- **Backend:** Node.js, Express, better-sqlite3, JWT, bcrypt
- **AI/ML:** Python, FastAPI, XGBoost, scikit-learn, pandas
- **AI Assistant:** Ollama (local LLMs — Qwen 2.5 14B / DictaLM 3.0), FastAPI
- **Database:** SQLite
- **Deployment:** Render (live demo, two Docker services), Docker Compose; AWS EC2 + Cloudflare Tunnel documented in `AWS_DEPLOYMENT.md`
- **Tests & CI:** 90 backend tests, 6 Playwright E2E tests, frontend build, Docker build and Python compile check in GitHub Actions on every PR

## Project structure

```
SmartStock/
├── vite-app/           React frontend
├── backend/             Express API + SQLite DB + simulator + algorithms
├── ai_training/           Model training + FastAPI forecast service
├── local-ai/             Atlas assistant service (Ollama-backed)
├── RUN.md                How to run all services locally
├── AWS_DEPLOYMENT.md      How the AWS deployment was built
├── AWS_NAVIGATION.md      How to operate/check the live deployment
├── use_case_diagram.md   Use case diagram (Mermaid)
└── class_diagram.md      Class / data model diagram (Mermaid)
```

## Running locally

Full step-by-step instructions (including the optional Atlas/Ollama setup) are in **[RUN.md](RUN.md)**. Short version:

```bash
# 1. AI forecast service
cd ai_training/ai-service && pip install -r requirements.txt && python -m uvicorn main:app --port 8000

# 2. Backend
cd backend && cp .env.example .env && npm install && npm run seed && npm run dev

# 3. Frontend
cd vite-app && npm install && npm run dev
```

Then open `http://localhost:5173`.

## Documentation

- [RUN.md](RUN.md) — running every service locally
- [AWS_DEPLOYMENT.md](AWS_DEPLOYMENT.md) — how the AWS deployment was built, and why
- [AWS_NAVIGATION.md](AWS_NAVIGATION.md) — operating the live deployment
- [use_case_diagram.md](use_case_diagram.md) / [class_diagram.md](class_diagram.md) — system diagrams
- [vite-app/TODO.md](vite-app/TODO.md) — development history and roadmap

## License

[MIT](LICENSE)
