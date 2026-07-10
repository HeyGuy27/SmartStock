# Atlas's local LLM assistant

## What this is, and why

Atlas used to be a ~360-line chain of `if (query.includes('...'))` checks
(`vite-app/src/hooks/useAtlasChat.jsx`'s `processQuery`, originally living directly in
`AtlasChat.jsx`). It worked for exact phrasings ("dead stock", "audit data") but missed anything
worded differently ("what's just sitting on the shelf not moving?"), and it could only ever
*suggest* actions — it never actually called a real API to change anything.

This folder adds a second local service that gives Atlas a real local language model instead,
which:
1. Understands free-typed questions by meaning, not exact keyword matches — including vague/broad
   ones ("what are the big changes?", "how can you help me?"), not just single clean intents.
2. Remembers the last few turns of the conversation, so follow-ups ("what about a bigger discount
   instead?") work without repeating context.
3. Can actually **execute** real actions on the site (create/end/reactivate/delete a promotion,
   trigger a restock) via tool-calling — with a confirmation step before anything mutates data.
4. Can pull a real number from the real AI demand-forecasting model for any product (or every
   product matching a category/plural term), not just read-only inventory stats.
5. Can render real charts in its own answers (category stock distribution, actual-vs-predicted
   demand), not just text — reusing the exact same chart-building code the old keyword matcher
   already had.

Atlas also now exists as **two surfaces** — the original floating widget, and a dedicated full-page
"Atlas" tab in the sidebar — sharing one conversation engine. See "Two surfaces" below.

**Why local and not a hosted API (Claude/OpenAI/etc.)?** Everything else in this project runs
free and self-contained (SQLite, a local Python forecasting service) — no external API keys, no
per-request cost. This keeps that same property: a free, open-weight model, run entirely on your
own machine via [Ollama](https://ollama.com), using your GPU. See the "Deploying to the cloud"
section below for what changes about this once the site itself moves off your PC.

**Why a separate top-level folder, not inside `backend/` or `ai_traning/`?** So it reads as
"local-machine-only, don't deploy this" at a glance. Nothing here is meant to run on whatever
server ends up hosting the actual website.

## Architecture

```
useAtlasChat.jsx hook (free-typed text + last ~10 messages of history)
    │  called independently by AtlasChat.jsx (floating widget) and AtlasPage.jsx (full-page tab)
    │  POST /api/assistant/query  (Node backend, authenticated)
    ▼
backend/routes/assistant.js
    │  forwards { message, history, context } — context is a FRESH server-side snapshot
    │  (live inventory + dead-stock threshold), not whatever the browser has cached
    ▼
local-ai/assistant-service (FastAPI, port 8100)
    │  builds a system prompt (tool catalog + inventory list), inserts history between the
    │  system prompt and the new user turn, and calls Ollama
    ▼
Ollama (localhost:11434, qwen2.5:14b-instruct, temperature=0 for deterministic tool selection)
    │  picks zero, one, or several tools + arguments, OR just replies in plain text
    ▲  { content, toolCalls: [{ name, arguments }, ...], error }
    │
backend/routes/assistant.js decides what happens next:
    - no toolCalls                → shows the model's own plain-text reply
    - any toolCall = navigate     → tells the frontend to change page (handleAction NAVIGATE),
                                     ignoring anything else called that turn
    - any toolCall = a WRITE tool → does NOT execute yet. Returns a "pending confirmation" for the
                                     first one found. The chat shows a Confirm/Cancel card. Only a
                                     user Confirm click triggers POST /api/assistant/confirm, which
                                     actually runs it.
    - otherwise, all read-only    → executes every one against live data, returning the raw data
                                     alongside the reply (plus which tool produced it). Exactly 1
                                     result uses a fast canned-template reply; 2+ results are sent
                                     to /synthesize (no tools, pure prose) so a broad question like
                                     "what's changed?" reads as one cohesive answer instead of
                                     several stitched-together template lines. Either way, if the
                                     data is chart-able (category distribution, demand forecast),
                                     useAtlasChat.jsx attaches a real chart below the reply text —
                                     see "Charts in Atlas's answers" below.
```

**The model never touches the database and never calls a write endpoint directly.** It only ever
decides "call tool X with these arguments." The Node backend is the sole executor, and for every
write tool it does this by calling the site's own already-existing, already-validated endpoints
(`/api/promotions/apply`, `/api/promotions/:id/end`, `/api/inventory/:id/restock`, etc.) — the
exact same code path a real button click uses, same auth, same validation, same activity logging.
Atlas can't do anything through chat that a logged-in user couldn't already do by clicking around
the UI.

Preset option buttons in the chat (Check Health Score, Audit Data, …) are untouched — they still
call the old keyword-based `processQuery` (now living in `useAtlasChat.jsx`) directly. That keeps
them instant and dependency-free: they work identically whether Ollama is running or not. Only
free-typed messages go through the LLM, and if the assistant service or Ollama is
unreachable/times out, `handleSend` transparently falls back to that same old `processQuery` — the
chat never just hangs or goes silent, it just gets dumber if the local model isn't running.

## The tool catalog

Defined once, in `assistant-service/tools.py` (the schema the model sees) and mirrored in
`backend/routes/assistant.js` (what actually executes each one).

**Read-only — execute immediately, no confirmation:**
`get_health_score`, `audit_data_quality`, `audit_activity_logs`, `get_last_activity`,
`get_marketing_suggestions`, `calculate_restock`, `get_demand_forecast`,
`get_category_distribution`, `get_dead_stock`, `navigate`.

**Write — always shown as a Confirm/Cancel card first:**
`apply_promotion`, `end_promotion`, `reactivate_promotion`, `delete_promotion`, `trigger_restock`.

Every tool that refers to a product takes a `sku`, not a raw database ID — the model is given the
current inventory list (name, category, stock, threshold, days unsold) in its prompt and matches
the user's wording ("the sunglasses", "that lamp thing") to the right SKU itself. `end_promotion`/
`reactivate_promotion`/`delete_promotion` resolve to "the active" or "the most recently ended"
promotion for that SKU server-side — there's no need to know a promotion's numeric ID either.

**`get_demand_forecast` also accepts a category/plural/general term**, not just one exact product
("the laptops", "webcams", "smart home stuff") — `resolveSkuMatches()` in `assistant.js` resolves
that to every real matching product (by name substring, category, or all-words-present in any
order, up to 5) and returns a forecast for each, which the single-result template or `/synthesize`
formats into one answer. This match is done deterministically in code, not by asking the model to
enumerate matches and call the tool once per product — see "Reliability fixes" below for why.

Deliberately **not** included: category CRUD, settings changes. Atlas didn't do those before this
upgrade either — the write set is scoped to promotions + restock, which is what Atlas's old
"Smart Marketing"/"Calculate Restock" branches already conceptually pointed at.

## Conversation memory & multi-tool synthesis

`useAtlasChat.jsx`'s `handleSend` sends the last 10 messages (5 exchanges — bounds prompt
growth/latency) as `history: [{ role, content }, ...]` with every query, for whichever surface is
active. `backend/routes/assistant.js` forwards it
unchanged to the assistant-service, which inserts it into the Ollama messages array between the
system prompt and the new user turn (`ollama_client.chat()`). This lets follow-ups ("what about a
bigger discount instead?") resolve without the user repeating themselves.

Because the model can return more than one tool call in a single turn, a broad question ("what are
the big changes?", "give me an update") can trigger several tools at once (recent activity + dead
stock + health score, say) rather than forcing a guess at just one. When that happens, the raw
per-tool results are sent to a second, tools-less endpoint (`POST /synthesize`) that asks the model
to weave them into one natural paragraph, instead of the user seeing several canned template lines
stitched together. Single-tool answers skip this extra round-trip entirely and stay on the fast
path.

An explicit "CRITICAL" rule in the system prompt forbids the model from stating any specific number
unless it came from a tool call in that exact turn — added after discovering that with history
present, the model would sometimes skip re-calling a tool and instead paraphrase a number from
earlier in the conversation as if it were fresh.

The floating widget also grew (now ~780×975px, capped at 90% viewport height) and gained an A-/A+
button pair to cycle message/input text through 5 Tailwind size steps; the full-page tab (see
below) has its own matching A-/A+ control in its header bar.

## Two surfaces: floating widget + full-page tab

Atlas is available in two places that share one conversation engine but keep separate
conversations:

- **`components/AtlasChat.jsx`** — the original floating, draggable bottom-right widget. Chrome
  only (drag behavior, collapsed/expanded sizing, the gradient header with text-size controls);
  unchanged behavior from earlier passes.
- **`pages/AtlasPage.jsx`** — a dedicated sidebar tab ("Atlas") with a full-page landing screen:
  the SmartStock logo/tagline, a dead-stock banner when relevant, and 4 shortcut cards regrouping
  the original 6 preset actions into broader categories — **Forecast** (category distribution,
  trend questions), **Restock** (reorder math), **Promotions** (clearance suggestions), **Audit**
  (health score, data/log audits). Each card shows 2 example questions as clickable pills; clicking
  one populates the input (doesn't auto-send) so the user can see/edit before sending. Sending a
  message flips the page to a full transcript view with a "New chat" button to return to the hero.

Both components call **`hooks/useAtlasChat.jsx`** — a shared hook holding every bit of
conversation state and logic (`messages`, `handleSend`, `processQuery` fallback,
confirm/cancel handling, text-size state, `resetConversation`). The actual message list and input
bar are also shared, presentational-only components: **`components/atlas/AtlasMessageList.jsx`**
and **`components/atlas/AtlasInputBar.jsx`**. Neither surface duplicates any conversation logic —
only chrome (positioning, sizing, drag, the hero screen) differs.

**Each surface has its own independent conversation, not a shared live transcript** — a deliberate
choice, not an oversight. `AtlasChat.jsx` (always mounted) and `AtlasPage.jsx` (mounted only while
its tab is active) each call `useAtlasChat(...)` separately. Sharing one live conversation across
both was considered and rejected: it would make the floating widget always mirror whatever the
full page is doing and vice versa, which is confusing UX nobody asked for.

## Charts in Atlas's answers

`get_category_distribution` and `get_demand_forecast` (both single-product and multi-match) now
attach a real Recharts bar chart under the reply text, instead of text-only. This turned out to be
a small addition, not a new pipeline: `backend/routes/assistant.js`'s `/query` response already
carried the raw structured tool data alongside the reply (`data: results[0].data`) — it just wasn't
being used on the frontend. The only backend change needed was naming which tool produced a
single-result reply (`tool: results[0].tool`) so the frontend doesn't have to guess from the data's
shape; the multi-tool synthesized path already carried `{ tool, data }` pairs.

On the frontend, `useAtlasChat.jsx` has:
- **`buildBarChart(title, chartData)`** — the actual chart JSX (the same `ResponsiveContainer`/
  `BarChart`/`Bar`/`Cell` markup the old keyword-matcher's Visual Insights branch always used;
  extracted into one shared function so both code paths render identical charts).
- **`buildChartForToolResult(tool, data)`** — maps a tool's raw data into `buildBarChart`'s input
  shape: `get_category_distribution` → stock-by-category bars; `get_demand_forecast` single-product
  → a 2-bar "last 7 days actual vs. next 7 days predicted" comparison; multi-match → one bar per
  matched product's predicted units. Every other tool (health score, audits, marketing suggestions,
  restock) stays plain text — only these two are chart-able.
- `handleSend` calls this for the single-result case (`res.tool`/`res.data`) and for each entry of
  the multi-tool synthesized case (`res.data` as an array), attaching any resulting chart(s) below
  the reply text in one `type: 'jsx'` message.

## Setup (adds a 4th terminal to the existing 3 from the root `RUN.md`)

```bash
# One-time
# 1. Install Ollama: https://ollama.com/download (Windows installer)
ollama pull qwen2.5:14b-instruct   # ~9GB download; swap for any tool-calling-capable model

cd local-ai/assistant-service
pip install -r requirements.txt

# Every time — 4 terminals total now:
# Terminal 1: ai_traning/ai-service   (forecasting, port 8000)  — unchanged
# Terminal 2: backend                 (Express, port 4000)      — unchanged
# Terminal 3: vite-app                (React, port 5173)        — unchanged
# Terminal 4 (new):
cd local-ai/assistant-service
python -m uvicorn main:app --port 8100
```

`backend/.env` needs `ASSISTANT_SERVICE_URL=http://localhost:8100` (already added). If Ollama is
running on a different host/port, set `OLLAMA_URL` as an environment variable before starting
`assistant-service`; to use a different model, set `OLLAMA_MODEL` (default `qwen2.5:14b-instruct`).
Neither requires a code change — see `ollama_client.py`.

**Not running this and want to save power/GPU?** Stop (don't just leave loaded) both: the
assistant-service process (`Ctrl+C` in its terminal) and Ollama itself (it runs as a background
server/tray app — quit it from the tray icon, or `ollama ps` to see what's loaded and stop the
Ollama service if it's still resident). Atlas falls back to the old keyword matcher automatically
when neither is running, so nothing else breaks.

### Choosing a model

Started on `qwen2.5:7b-instruct` (~4.7GB) but upgraded to **`qwen2.5:14b-instruct`** (~9GB) after
hitting SKU-matching mistakes and hallucinated numbers on the 7B model that the 14B model didn't
reproduce. Verified this fits safely before switching: `ollama ps` showed `100% GPU`, ~9.5GB
loaded; `nvidia-smi` showed ~12.3GB/16.3GB used with the rest of the stack also running — comfortable
headroom on a 16GB-class GPU (e.g. RTX 5070 Ti), no CPU spillover. `llama3.1:8b-instruct` is another
free, tool-calling-capable option if you want something lighter. All are swappable with a one-line
env var change.

## Reliability fixes learned the hard way

A few real bugs surfaced only through repeated, structured testing (not just trying a query once) —
worth documenting since the fixes are non-obvious and easy to accidentally undo later:

- **`temperature: 0` on every Ollama call** (`ollama_client.py`'s `_post()`). Ollama's default
  sampling temperature made tool selection genuinely non-deterministic — the exact same question,
  asked twice in a row, could get a correct answer once and a wrong SKU or no tool call at all the
  next time. Tool selection needs to be deterministic, not creative; pinning temperature to 0 made
  repeated identical tests 100% consistent.
- **System-prompt ordering ("lost in the middle").** The tool-selection/SKU-matching instructions
  used to come *before* the ~75-line inventory dump in the system prompt. With that ordering, the
  model would sometimes fail to match even an exact, verbatim product name ("Smart Light Bulb")
  that was clearly present in the inventory list — it wasn't a matching-logic problem, the model
  just wasn't reliably attending to instructions that were far (in tokens) from the actual
  question. A controlled A/B test (6 system-prompt structures × 6 test queries) confirmed moving
  the inventory list to sit *immediately before* the tool instructions (instead of after) fixed
  every failing case with zero regressions elsewhere — and confirmed the warm/self-description tone
  was unaffected by the reorder. `main.py`'s `SYSTEM_PROMPT_TEMPLATE` now lists inventory first,
  operational instructions last (closest to the user's turn).
- **Write-tool descriptions must not say "mutating."** Every write-tool schema used to include
  wording like *"MUTATING — requires confirmation"* to be transparent about what the tool does.
  Testing showed this backfired badly: the model would refuse to call these tools almost entirely
  (0/11 correct in a controlled test across different products). Stripping that phrasing from the
  descriptions in `tools.py` (while leaving everything else about the tool the same) took the same
  test to 11/11. The wording was also functionally pointless — the actual confirmation gate is
  enforced unconditionally in code via `WRITE_TOOL_NAMES` in `assistant.js`, never by the model's
  own judgment, so nothing was given up safety-wise by describing these tools in plain language.
- **`resolveSku()` / `describeProduct()`** (`assistant.js`) — the model is instructed to pass a real
  SKU code but will sometimes pass the product's plain name instead, even when it identified the
  right product correctly in its own reasoning. Resolved deterministically (exact SKU → exact name
  → partial name match) rather than relying on prompting alone to prevent this.
- **Tool-result errors must short-circuit the summary.** A tool that threw (e.g. "unknown product")
  used to still get passed through the normal per-tool template formatter, producing garbled text
  like "undefined: predicted ~undefined units...". `summarizeReadOnlyResult()` now checks for
  `data?.error` first and returns a clean message instead.
- **Chart-bearing replies were silently dropped from conversation history.** When charts were added
  (see above), those replies became `type: 'jsx'` messages — but `handleSend`'s history builder
  only ever included `type === 'text'` messages. In a multi-turn conversation, every chart-worthy
  reply vanished from what the model saw, so the model's own view of history became consecutive
  user questions with no assistant replies in between. It responded by trying to "catch up" —
  redundantly re-invoking `get_demand_forecast` for an earlier turn's product alongside the current
  one, producing a stray duplicate chart every time (confirmed 6/6 in isolated testing with the
  real history shape before the fix). Fixed by having `addMessage` accept an explicit text override
  so a jsx message still records its underlying reply text, and by basing the history filter on
  "does this message have text" rather than "is this message type text" — re-verified with a 4-turn
  regression (including that the anti-hallucination fix above still forces a fresh tool call rather
  than reusing a number from history, so this fix didn't reopen that one).

## Deploying to the cloud (read this before you ship)

Right now the whole app runs on one machine, so `backend` calling `localhost:8100` just works.
Once the *website* (frontend + `backend` + database) moves to somewhere like AWS, that machine is
no longer your PC — and Ollama, by default, only runs on your PC. Nothing here auto-deploys; you
have to deliberately choose one of:

1. **Keep the LLM on your own PC, reach it via a tunnel.** Run Ollama + this assistant-service
   locally as always, expose it through something like Cloudflare Tunnel (never raw port-forwarding
   — that puts your home IP directly on the internet). Put a shared-secret check in front of it so
   a leaked tunnel URL can't be used by a stranger to hit your GPU for free. Zero hosting cost, but
   the assistant only works while your PC is on. Completely fine for a project demo.
2. **Rent a small GPU cloud instance** (AWS `g4dn`/`g5`, etc.) and run Ollama there instead — real
   ongoing $/hour cost, but always-on independent of your PC.
3. **Point `OLLAMA_URL` (or swap `ollama_client.py` entirely) at a free-tier hosted inference API**
   for an open model (e.g. Groq, OpenRouter) once you need "always on" without renting a GPU.

Whichever you pick, only `local-ai/assistant-service`'s `OLLAMA_URL` (and possibly the HTTP client
in `ollama_client.py`) needs to change — nothing in `backend/` or `vite-app/` cares how or where
the model actually runs.

## Known limitations / possible next steps

- **Irregular plurals aren't caught by the category/plural matcher** — "webcams"→"webcam" or
  "laptops"→"laptop" work (naive trailing-"s" strip), but "mice" won't match "mouse". Would need a
  small synonym/lemma table or a fuzzier match to fix generally.
- **The multi-match cap is 5 products** per category/plural query — a genuinely huge category match
  just silently shows the first 5 rather than everything.
- **Only 2 tools are chart-able today** (`get_category_distribution`, `get_demand_forecast`) —
  extending charts to other tools (e.g. a marketing-suggestions bar-by-discount%) would follow the
  same `buildChartForToolResult()` pattern in `useAtlasChat.jsx` but wasn't needed yet.
- **The floating widget and full-page tab never share a live conversation** — by design (see "Two
  surfaces" above), but worth remembering if a future feature wants one continuous transcript
  across both; that would require lifting conversation state out of the per-surface hook call and
  into a shared provider, a more invasive change than anything done so far.
- The tool catalog is intentionally small (promotions + restock + read-only insights + demand
  forecast). Extending it to categories/settings would be straightforward (same pattern in
  `tools.py` + `assistant.js`) but was deliberately left out of this pass to keep scope proportionate.
- No fine-tuning yet — this is prompt-based tool-calling on a stock instruct model. A small
  LoRA/QLoRA fine-tune on hand-written SmartStock-specific examples (product names, common
  phrasing) would sharpen matching accuracy further, and is realistic on a 5070 Ti if wanted later.
