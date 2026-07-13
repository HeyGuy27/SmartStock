# Running SmartStock locally

Three services, three terminals. Requires Node 18+ and Python 3.10+ (this machine has Node 22 and Python 3.14).

All paths below are relative to this repo's root (`final_ui/SmartStock/`).

## One-time setup

```bash
# 1. AI forecast service
cd ai_traning/ai-service
pip install -r requirements.txt

# 2. Backend
cd ../../backend
cp .env.example .env   # .env is gitignored (it holds the JWT secret) — without this, login fails
                        # for every fresh clone since process.env.JWT_SECRET is undefined.
                        # The example defaults work fine for local dev, no editing needed.
npm install
npm run seed        # creates + seeds SQLite DB: 75 products, ~2 years of real sales history, 1 admin user,
                    # app settings, simulation clock, and shrinkage-detection baselines

# 3. Frontend
cd ../vite-app
npm install
```

## Start all three (in order, separate terminals)

```bash
# Terminal 1 — AI forecast microservice (port 8000)
cd ai_traning/ai-service
python -m uvicorn main:app --port 8000

# Terminal 2 — Express backend (port 4000)
cd backend
npm run dev          # uses --watch, auto-restarts on file changes

# Terminal 3 — React frontend (port 5173)
cd vite-app
npm run dev
```

Open **http://localhost:5173**.

## Optional: Atlas AI assistant (2 more things — Ollama + a 4th terminal)

The app runs fully without this (Atlas falls back to the old keyword matcher), but for the real
LLM-powered assistant you need Ollama running with two models pulled — one for English
(`qwen2.5:14b-instruct`), one for Hebrew (`hf.co/dicta-il/DictaLM-3.0-Nemotron-12B-Instruct-GGUF:Q4_K_M`,
picked automatically when the site's language is set to Hebrew). Full detail, including why two
models and the reliability findings behind them, is in `local-ai/Atlas_Instructions.md`.

```bash
# One-time
# 1. Install Ollama: https://ollama.com/download (Windows installer)
ollama pull qwen2.5:14b-instruct                                              # ~9GB
ollama pull hf.co/dicta-il/DictaLM-3.0-Nemotron-12B-Instruct-GGUF:Q4_K_M       # ~7.5GB

cd local-ai/assistant-service
pip install -r requirements.txt
```

```bash
# Terminal 4 — Atlas's assistant-service (port 8100), every time
cd local-ai/assistant-service
python -m uvicorn main:app --port 8100
```

Ollama itself needs to be running too (it installs as a background service/tray app on Windows —
no separate terminal needed once it's installed, just confirm it's running before starting Terminal 4).

**GPU note**: both models together don't fit comfortably in 16GB of VRAM — only one is ever loaded
at a time, and Ollama swaps between them automatically (~20s) when the site's language toggle
switches. Not running the assistant and want to save power/GPU? Stop assistant-service (Ctrl+C) and
quit Ollama from the tray icon — nothing else breaks, Atlas just falls back to the keyword matcher.

## Login

```
email:    admin@smartstock.com
password: smartstock123
```

**Login fails right after a fresh clone?** Almost always means `backend/.env` is missing (see setup step above — it's gitignored, so `git pull` never brings it) or `npm run seed` was never run (also gitignored, so the DB/admin user don't exist yet either). Both are silent failures — the backend won't refuse to start, it'll just reject every login attempt.

## Resetting demo data

Any stock edits / added / deleted products during a demo persist in `backend/db/smartstock.db`. To wipe back to the pristine seed state before a demo:

```bash
cd backend
npm run seed
```

## What's real vs. what's still a placeholder

- **Real**: auth (JWT + bcrypt), SQLite-backed inventory CRUD, activity log (server-generated), Dashboard/Reports numbers (aggregated from ~54k rows of historical sales), AI demand forecast (actual trained XGBoost model, served live by the FastAPI microservice), AI-driven restock sizing (replaces the old static formula, with a graceful fallback if the AI service is down), Jewish-calendar-aware demand modeling (Passover/Rosh Hashanah/Hanukkah/Black Friday-Cyber Monday, via `@hebcal/core`/`pyluach`), a live accelerated store simulator (real simulated sales/returns/restocks that feed the same tables the AI trains on), live USD↔ILS exchange rate (cached, with fallback), an Inventory Rotation/Turnover report (quarterly/yearly), and a Smart Alerts system — sales-anomaly (spike/drop) detection and theft/shrinkage detection, with a dedicated Alerts page, bulk actions (Clear All / Read All), and sortable tables.
- **Not yet wired**: AtlasChat is still a scripted/keyword-matching assistant (no LLM call). No remote/cloud deployment yet — this is a local-only setup. No RBAC (single admin role). No ERP/POS/e-commerce integration — concretely, there is no `POST /sales` or `POST /returns` endpoint anywhere, so real sales/returns can currently only ever be produced by the store simulator (or the one-time historical seed); this also means anomaly/shrinkage detection currently only ever runs from the simulator's daily tick (or a manual debug endpoint), not on any independent schedule, so it goes stale if the simulator is off. Manual stock corrections via the Inventory page are also logged the same way regardless of reason, so there's no way yet to distinguish "legitimate correction" from "I noticed missing stock" when editing a quantity down.
