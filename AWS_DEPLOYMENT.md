# AWS Deployment — how we did it

This is a record of how SmartStock got deployed to AWS: every decision, every command, in the
order it actually happened. Written so this can be redone, understood, or torn down by someone who
wasn't in the room for it. For "how do I check on any of this right now," see `AWS_NAVIGATION.md`
instead — this file is history, that one is a live reference.

## Why EC2, not Lambda or a PaaS

SmartStock is three always-on processes (Express backend, two Python FastAPI services) plus a
SQLite file — not a request/response-only workload. Two specific things rule out serverless:

1. **`backend/simulation.js`** runs a self-rescheduling `setTimeout` loop (the store simulator)
   that only exists in a live process's memory. There is no way for this to survive a
   request-scoped execution model like Lambda — a fresh invocation has no memory of whether the
   simulation was running.
2. **`better-sqlite3`** needs a real, persistent local file. Lambda's local disk (`/tmp`) is wiped
   between invocations.

Elastic Beanstalk and App Runner were also considered and rejected — both are built around one
platform/service per environment, which adds PaaS abstraction for no real benefit when you just
need three co-located processes on one box, the same way `RUN.md` already runs them locally.

**A single EC2 instance running all three processes, supervised by systemd, is the simplest,
cheapest, most direct match for how this app already works.**

## Decisions made along the way

- **Keep SQLite as a file on the instance's disk** — no RDS. 36 files in the backend depend on
  `better-sqlite3`'s synchronous API; migrating to a managed Postgres/MySQL would mean rewriting
  the entire data layer to async, for a school project with no real concurrent-write load. A
  cheaper alternative discussed but not yet built: periodically back up the SQLite file to S3.
- **No Cognito** — the existing bcrypt+JWT auth already works and is tested; Cognito would be a
  real migration for a system with no actual problem to solve.
- **Region: eu-north-1** (Stockholm) — the user's choice.
- **No RDS, no ALB, no Elastic IP, no ACM certificate** — all of these cost real money against a
  capped university credit balance and aren't needed for a single-instance deployment.
- **Public HTTPS via Cloudflare Tunnel, not a load balancer** — free, and `cloudflared` connects
  *outbound* from the instance to Cloudflare's edge, so no inbound port ever needs to be open to
  the public internet. This is also why the EC2 security group only allows SSH.
- **Atlas/Ollama stays on the user's own PC/GPU** — never deployed to AWS. A second Cloudflare
  Tunnel exposes the local `assistant-service` so the AWS-hosted backend can reach it.
- **Quick Tunnels, not named tunnels** — the user doesn't own a domain, so both tunnels use
  Cloudflare's free, loginless Quick Tunnels. The tradeoff: the public URL is randomly generated
  and **changes every time the tunnel process restarts** (see `AWS_NAVIGATION.md` for what to do
  when that happens).

## AWS account setup (done before this deployment)

- Created a dedicated IAM user, `smartstock-deploy`, in AWS account `158202615269` — separate from
  whatever `S3-LAB_User` was originally for, so this project's access is easy to reason about and
  fully revocable on its own.
- Attached two AWS-managed policies: **`PowerUserAccess`** (everything needed to build/deploy —
  EC2, S3, RDS if ever needed, CloudWatch, etc. — deliberately excluding IAM/Organization
  management, so this user can't touch account structure or other users) and
  **`AWSBillingReadOnlyAccess`** (cost visibility).
- Enabled the account-level **"IAM user and role access to billing information"** toggle (root
  login only, Billing → Account) — without this, no IAM user can see cost data regardless of
  policy.
- Configured a local AWS CLI profile named `smartstock` with this user's access keys
  (`aws configure --profile smartstock`).

## Step 1 — Local code change (before any AWS resources existed)

`backend/app.js` was changed to serve the frontend's production build directly. The frontend
(`vite-app/src/api.js`) only ever calls relative `/api/...` paths — no hardcoded `localhost`, no
env-var-based API base URL — which means frontend and backend must be served from the same origin
in production. Rather than adding nginx as a separate reverse proxy, Express itself now serves
`vite-app/dist` as static files, with a SPA-fallback route for anything that isn't `/api/*`:

```js
app.use(express.static(frontendDist));
app.get(/^\/(?!api\/).*/, (req, res) => res.sendFile(path.join(frontendDist, 'index.html')));
```

Placed after every existing `/api/*` route registration so it never shadows a real endpoint.

## Step 2 — AWS provisioning

All commands run with `--profile smartstock --region eu-north-1`.

1. Found the default VPC and a subnet in it.
2. Resolved the current Ubuntu 24.04 LTS AMI via the SSM public parameter
   (`/aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id`) rather
   than hardcoding an AMI ID that goes stale.
3. Generated an SSH key pair (`smartstock-ec2-key`), saved the private key to `~/.ssh/`, restricted
   its Windows ACLs to the current user only.
4. Created a security group (`smartstock-sg`) allowing **only inbound SSH (22), restricted to the
   creator's IP at the time** — no app ports open at all, since Cloudflare Tunnel connects
   outbound.
5. Launched a `t3.small` instance, 20GB gp3 root volume (the default 8GB wasn't enough headroom for
   two Python venvs + Node's `node_modules` + the frontend build), tagged `Name=smartstock-prod`.
6. Waited for `instance-status-ok`, then verified SSH access.

## Step 3 — Instance base setup

Over SSH as the `ubuntu` user:

- `apt update && apt upgrade`, installed `git`, `python3-venv`, `python3-pip`, `build-essential`
  (fallback in case `better-sqlite3` needs to compile from source rather than using a prebuilt
  binary).
- Installed Node.js 20.x LTS via the NodeSource setup script.
- Added a 2GB swapfile as cheap insurance against OOM during the frontend build / Python package
  installs on a 2GB-RAM instance (in practice, never needed — peak usage stayed well under 1GB).

## Step 4 — Getting the code onto the instance

Initially done the fast way: the GitHub repo (`github.com/yalior/SmartStock`) is private, and
rather than pausing to set up a deploy key mid-deploy, the working tree was archived locally —
excluding `node_modules`, `.git`, `dist`, `__pycache__`, `venv`, `backend/.env`, and the local
SQLite file — into a 9.7MB `tar.gz`, `scp`'d to the instance, and extracted to `~/SmartStock`.

**Later upgraded to a real `git pull` workflow**, once it was worth the one-time setup cost:

1. Generated a dedicated ed25519 keypair *on the instance* (`ssh-keygen -t ed25519 -f
   ~/.ssh/smartstock_deploy_key`) — the private key never leaves the box.
2. Added the public half as a **read-only Deploy Key** on the GitHub repo (Settings → Deploy keys
   → Add deploy key, "Allow write access" left unchecked — this key can only ever `fetch`/`pull`,
   never push).
3. Pointed the instance's SSH config at that key for `github.com` specifically
   (`~/.ssh/config`, `IdentityFile ~/.ssh/smartstock_deploy_key`), so it doesn't interfere with the
   instance's own `smartstock-ec2-key` used for inbound SSH from the dev machine.
4. Converted the existing tar-deployed `~/SmartStock` into a real checkout **without disturbing
   any untracked runtime files** (`.env`, the SQLite DB, `node_modules`, `dist`, the Python venvs —
   all already covered by the repo's own `.gitignore` files): `git init -b main`, added `origin`,
   `git fetch`, then `git reset origin/main` (updates the index and HEAD, deliberately does **not**
   touch working-tree files — a plain `git checkout` or `clone` here would have been destructive).
5. One cleanup needed: since the original tar came from a Windows machine, every tracked file had
   CRLF line endings against git's LF-normalized index, so `git status` showed the entire tree as
   "modified" (confirmed via `git diff` — every line a pure remove+re-add of identical text, not a
   real change). Fixed with one `git checkout -- .` to snap the working tree back to the index's
   canonical form.
6. `git branch --set-upstream-to=origin/main main`, then verified `git pull` reports "Already up to
   date" — the checkout genuinely matches `origin/main`, not just superficially.

Future code updates are now a plain `git pull` + restart the affected systemd service — see
`AWS_NAVIGATION.md`'s "Updating deployed code" for the exact commands. The tar+scp method still
works as a fallback if the deploy key is ever revoked.

## Step 5 — Backend setup

```bash
cd ~/SmartStock/backend
cp .env.example .env
# JWT_SECRET replaced with a real random value (crypto.randomBytes(48).toString('hex')) —
# never the .env.example placeholder, which would let anyone forge valid login tokens.
npm install       # compiles better-sqlite3 fresh for this Linux target — a Windows-built
                   # node_modules would not work here
npm run seed       # fresh demo data: 75 products, ~2 years of sales history, admin login
                   # admin@smartstock.com / <value of DEMO_ADMIN_PASSWORD, or the built-in demo default in backend/db/seed.js> — chosen over copying the local dev
                   # DB, to avoid any risk of copying a SQLite file mid-write
```

## Step 6 — Frontend build

```bash
cd ~/SmartStock/vite-app
npm install && npm run build   # output: vite-app/dist, served by Step 1's Express change
```

## Step 7 — Python services

Each service gets its own virtual environment:

```bash
cd ~/SmartStock/ai_training/ai-service && python3 -m venv venv && venv/bin/pip install -r requirements.txt
cd ~/SmartStock/local-ai/assistant-service && python3 -m venv venv && venv/bin/pip install -r requirements.txt
```

`ai-service` (xgboost/scikit-learn/pandas/numpy) is CPU-only, no GPU needed on the AWS side.
`assistant-service` itself is lightweight (fastapi/uvicorn/requests) — the heavy part, Ollama,
deliberately never runs on AWS at all (see below).

## Step 8 — systemd units

Three services, each `Type=simple`, `Restart=on-failure`, `RestartSec=5`:

- **`smartstock-backend`** — `node server.js` in `backend/`, port 4000.
- **`smartstock-ai`** — `uvicorn main:app --host 127.0.0.1 --port 8000` in `ai_training/ai-service/`.
- **`smartstock-assistant`** — created but later **stopped and disabled** (see below).

Bound to `127.0.0.1` on the Python services as defense-in-depth on top of the security group
already blocking those ports from outside.

`backend/server.js` already reads `simulation_state.is_running` on startup and resumes the
simulation automatically if it was running — so a systemd restart or instance reboot doesn't lose
simulation state, as long as the SQLite file persists (it does, on the EBS root volume).

Enabled and started with `sudo systemctl daemon-reload && sudo systemctl enable --now
smartstock-backend smartstock-ai smartstock-assistant`.

## Step 9 — Verification (before touching Cloudflare)

Each service's own `/health` endpoint was checked over `localhost` on the instance, `systemctl
status` confirmed all three `active (running)`, and `curl localhost:4000/` was checked to return
the real built `index.html` — proving Step 1's static-serving change worked before adding any
external networking on top of it. A full login → dashboard-data round trip was also verified via
`curl` against `/api/auth/login` and `/api/dashboard/summary`.

## Step 10 — Cloudflare Tunnels

Installed `cloudflared` on both the local PC (via `winget install Cloudflare.cloudflared`) and the
EC2 instance (via the official `.deb` package). No Cloudflare account or domain — the user doesn't
own one, so both tunnels use **Quick Tunnels** (`cloudflared tunnel --url http://localhost:PORT`),
which need no login and no DNS setup, at the cost of a random URL that changes on every restart.

- **Local PC → `assistant-service`** (port 8100): started as a background process (not yet
  systemd-managed on Windows — see the open item below).
- **EC2 → the public site** (port 4000): set up as a systemd unit (`smartstock-tunnel`), so it
  restarts automatically and survives reboots the same way the app services do.

Both verified reachable via `curl` and (for the public site) a real browser login.

## Step 11 — Wiring Atlas's real LLM into the deployed backend

Two changes, made together:

1. **A shared-secret check added to `assistant-service`** (`local-ai/assistant-service/main.py`).
   Originally this service trusted "only ever called by localhost" as its entire security model —
   true when everything ran on one machine, no longer true once it's reachable via a public tunnel
   URL. A new `verify_secret` FastAPI dependency checks an `X-Assistant-Secret` header against
   `ASSISTANT_SHARED_SECRET`; it's a no-op when that env var is unset (so plain local dev is
   unaffected), and applied to `/query`, `/synthesize`, and `/warm-up` (not `/health`, which stays
   open for basic monitoring).
2. **The Node backend** (`backend/routes/assistant.js`) sends that header on all three calls, and
   its `ASSISTANT_SERVICE_URL` on the EC2 instance was repointed from `http://localhost:8100` to
   the local PC's tunnel URL.

A real random secret (`crypto.randomBytes(32).toString('hex')`) was generated once and set as
`ASSISTANT_SHARED_SECRET` in **both** places: the environment the local `assistant-service` process
runs with, and a new line in the EC2 instance's `backend/.env`.

Verified: a request to `assistant-service` without the header now returns `401`; with the correct
header, `200`. And end-to-end through the real public site: asking Atlas a question returned a real
tool-call response (`"tool":"get_health_score"` with real structured data) — not the client-side
keyword-matcher fallback — proving the full chain (public site → EC2 backend → Cloudflare tunnel →
local `assistant-service`, secret-checked → Ollama → back) actually works.

**Cleanup**: once `ASSISTANT_SERVICE_URL` pointed at the local PC's tunnel, the EC2 instance's own
`smartstock-assistant` systemd service became dead weight — nothing calls it anymore. It was
stopped and disabled (`systemctl stop/disable smartstock-assistant`) rather than left running
unused, the same reasoning as stopping the forgotten `S3-LAB_User` EC2 instance earlier in this
project's AWS work.

## Known open items (not yet done)

- **The local PC's Ollama tunnel isn't persistent** — it's a background process, not a Windows
  service. If the PC reboots or the process dies, the tunnel (and its URL) is gone until manually
  restarted, and the EC2 backend's `ASSISTANT_SERVICE_URL` would need updating to match the new URL.
- **Both tunnel URLs are Quick Tunnels** — neither is stable across a `cloudflared` restart on
  either side. If this needs to be durable long-term (not just for testing/a demo), the fix is a
  real domain + named tunnels, which the user has said isn't a priority right now.
- **No SQLite backup mechanism yet** — discussed (periodic S3 upload) but not built.
