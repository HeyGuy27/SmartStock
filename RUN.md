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
npm install
npm run seed        # creates + seeds SQLite DB: 75 products, ~2 years of real sales history, 1 admin user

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

## Login

```
email:    admin@smartstock.com
password: smartstock123
```

## Resetting demo data

Any stock edits / added / deleted products during a demo persist in `backend/db/smartstock.db`. To wipe back to the pristine seed state before a demo:

```bash
cd backend
npm run seed
```

## What's real vs. what's still a placeholder

- **Real**: auth (JWT + bcrypt), SQLite-backed inventory CRUD, activity log (server-generated), Dashboard/Reports numbers (aggregated from ~54k rows of historical sales), AI demand forecast (actual trained XGBoost model, served live by the FastAPI microservice).
- **Not yet wired**: AtlasChat is still a scripted/keyword-matching assistant (no LLM call). No remote/cloud deployment yet — this is a local-only setup. No RBAC (single admin role). No ERP/POS/e-commerce integration.
