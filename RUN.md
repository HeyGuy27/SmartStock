# Running SmartStock locally

**Recommended: Docker.** From the repo root, `docker compose up --build` starts the app and the AI forecast service together, seeds demo data on first run, and serves everything at http://localhost:4000. See the Quick start section in [`README.md`](README.md#quick-start-docker). Atlas/Ollama still runs on the host as described below.

The rest of this file is the manual path: three services, three terminals. Requires Node 18+ and Python 3.10+ (this machine has Node 22 and Python 3.14).

All paths below are relative to this repo's root (`final_ui/SmartStock/`).

## One-time setup

```bash
# 1. AI forecast service
cd ai_training/ai-service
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
cd ai_training/ai-service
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
password: <value of DEMO_ADMIN_PASSWORD, or the built-in demo default in backend/db/seed.js>
```

**Login fails right after a fresh clone?** Almost always means `backend/.env` is missing (see setup step above — it's gitignored, so `git pull` never brings it) or `npm run seed` was never run (also gitignored, so the DB/admin user don't exist yet either). Both are silent failures — the backend won't refuse to start, it'll just reject every login attempt.

## Resetting demo data

Any stock edits / added / deleted products during a demo persist in `backend/db/smartstock.db`. To wipe back to the pristine seed state before a demo:

```bash
cd backend
npm run seed
```

## E2E tests (Playwright)

Browser-level smoke tests (`e2e/smoke.spec.js`) against the production stack: Express serving
the built frontend, backed by a freshly seeded throwaway database. No AI/Ollama services needed —
the suite exercises the app's fallbacks. One-time setup, then run:

```bash
npm install                 # repo root: @playwright/test
npx playwright install chromium
cd backend && npm install && cd ../vite-app && npm install && cd ..
npm run test:e2e            # builds the frontend, seeds a temp DB, runs headless Chromium
```
