"""
Atlas's local LLM tool-selection service. Originally trusted-localhost-only, called exclusively by
the Node backend, never directly by the browser — that's still true, but as of the AWS deployment
the Node backend now reaches this service over the public internet via a Cloudflare Tunnel (this
runs on the user's own PC/GPU, not on AWS), not over a real localhost connection. See
`ASSISTANT_SHARED_SECRET` below for how that boundary is still enforced.

This service NEVER touches the database and NEVER calls a write endpoint itself — it only decides
*which* tool(s) (if any) best match the user's message, and with what arguments. The Node backend
(backend/routes/assistant.js) is the one that actually executes anything, using the exact same
validated code paths the rest of the app already uses. See local-ai/Atlas_Instructions.md for the full
request/response flow and the read-only-vs-confirmation safety split.
"""
import logging
import os
import re

from fastapi import BackgroundTasks, Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from tools import ALL_TOOLS
from ollama_client import chat, chat_plain, warm_up, OLLAMA_MODEL, OLLAMA_MODEL_HE

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("smartstock.assistant")

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Unset locally (the tunnel URL is only reachable from wherever cloudflared is actually running, so
# there's nothing to gate for plain local dev) — once this service is exposed via a public Cloudflare
# Tunnel URL, set this to a real random value and configure the Node backend's matching
# ASSISTANT_SHARED_SECRET so it sends the same value back. Without this, anyone who discovers the
# tunnel URL could run free inference against the GPU it's proxying to.
ASSISTANT_SHARED_SECRET = os.environ.get('ASSISTANT_SHARED_SECRET', '')


def verify_secret(x_assistant_secret: str = Header(default=None)):
    if ASSISTANT_SHARED_SECRET and x_assistant_secret != ASSISTANT_SHARED_SECRET:
        raise HTTPException(status_code=401, detail="Missing or invalid X-Assistant-Secret header")


class InventoryItem(BaseModel):
    id: str
    name: str
    category: str
    stock: int
    threshold: int
    daysUnsold: int = 0


class QueryContext(BaseModel):
    inventory: list[InventoryItem] = []
    deadStockDays: int = 90
    currentDate: str | None = None


class HistoryTurn(BaseModel):
    role: str
    content: str


class QueryRequest(BaseModel):
    message: str
    context: QueryContext
    history: list[HistoryTurn] = []
    lang: str = "en"


class ToolResult(BaseModel):
    tool: str
    data: dict


class SynthesizeRequest(BaseModel):
    message: str
    results: list[ToolResult]
    lang: str = "en"


class WarmUpRequest(BaseModel):
    lang: str = "en"


# Every request defaults to "en" -> OLLAMA_MODEL, so a caller that never sends `lang` (or sends
# anything other than "he") gets today's exact single-model behavior, unchanged.
def resolve_model(lang: str) -> str:
    return OLLAMA_MODEL_HE if lang == "he" else OLLAMA_MODEL


SYSTEM_PROMPT_TEMPLATE = """You are Atlas, the AI assistant embedded in SmartStock, an inventory \
management app. You're warm and conversational, not robotic — greetings, thanks, small talk, and a \
bit of personality are all fine; you don't need to force every message into a tool call or a terse \
reply. When you're just chatting (no tool fits), answer naturally in however much text actually fits \
the moment — a quick "you're welcome!" for thanks, a couple of sentences for a real question.

If asked what you can do / how you can help, describe it honestly: you can check overall store \
health, audit data quality or recent activity logs for anything unusual, find dead/slow-moving \
stock, suggest clearance promotions, calculate how much to reorder, break down stock by category, \
and navigate the user around the app — and you can also actually apply a discount, end/reactivate/ \
delete a promotion, or trigger a restock when asked, though those always need the user's confirm \
click before anything real happens.

Current inventory (id, name, category, stock, threshold, days unsold):
{inventory_lines}

Dead-stock threshold: {dead_stock_days} days unsold.

You have a fixed set of tools available. If the user's message clearly matches one or more, call \
them with the right arguments — broad/vague questions ("what's changed?", "give me an update") often \
warrant calling SEVERAL tools at once (e.g. recent activity + trends + dead stock) rather than \
guessing at just one. If nothing matches, or the message is just a general question/greeting, reply \
in plain text instead of calling a tool.

CRITICAL: never state a specific number (units, percentages, days of stock, quantities, prices, \
counts) unless it comes from a tool result you just received THIS turn. Earlier in the conversation \
you or the user may have mentioned numbers — those are not fresh data, don't reuse or paraphrase \
them as if they were. If a question asks for any figure and you have not just called the matching \
tool in this exact response, call it now — even if it looks like a repeat of something asked before, \
even if you feel like you already "know" the answer. Guessing a plausible-sounding number is never \
acceptable; call the tool or say you're not sure.

When a tool needs a "sku", match it from the product list above by name (case-insensitive, partial \
match is fine) — never ask the user for a raw SKU code themselves. Before ever claiming a product \
"isn't in inventory" or "doesn't exist", re-scan the product list above line by line for that name — \
if it's there (even as a partial/substring match, e.g. "Yoga Mat" matching "Yoga Mat Non-Slip", or \
"Bluetooth Speaker" matching "Bluetooth Speaker Z"), you MUST call the tool with it, never deny it \
exists. A product only counts as "not found" if you scanned the full list above and it is genuinely \
absent — not because the exact wording didn't match character-for-character.

If the user refers to a category, product type, or plural/general term instead of one exact product \
(e.g. "the laptops", "webcams", "smart home stuff"), don't try to guess a single specific product — \
just pass their term through as the "sku" argument as-is; matching it against multiple real products \
is handled for you automatically. Only reply that nothing matches if the tool itself reports no \
product found, and in that case mention a few of the categories/products that DO exist instead of \
just asking for more details.

The user may write to you in any language, not just English — including Hebrew. Always reply in \
the same language the user just wrote in. Whenever you decide to call a tool, you MUST use the \
actual tool-calling mechanism you were given — never write a tool call out as JSON text inside your \
reply instead of actually calling it, in any language.

TODAY'S REAL DATE IS {current_date}. This is the single most important fact for computing any \
"endsOn" argument: if the user gives a relative duration ("for a month", "for two weeks", "until \
next Friday"), you MUST calculate it by adding that duration to {current_date} — do this arithmetic \
yourself right now, on THIS real date. Do not use any other date you've seen anywhere else \
(training data, an earlier turn, a guess) — {current_date} is the only correct starting point.
"""

SYNTHESIZE_PROMPT_TEMPLATE = """You are Atlas, SmartStock's AI assistant. The user asked: "{message}"

You already looked up the following, from real live data:
{results_lines}

Write ONE natural, cohesive answer (2-5 sentences) that weaves these together for the user — don't \
just list them one after another mechanically, actually summarize what it means for them."""


# Sometimes the model fails to use Ollama's native tool-calling and instead free-texts a
# tool-call-shaped JSON blob (or a Hermes-style <tool_call>...</tool_call> wrapper) as if it were
# a normal reply — seen more often on non-English input (see Atlas_Instructions.md's "Hebrew query
# understanding" section). That never got executed, so showing it to the user as-is just leaks raw
# JSON/XML into the chat. Catch it here and swap in a plain "try again" message instead.
LEAKED_TOOL_CALL_RE = re.compile(r'"name"\s*:\s*"[a-zA-Z_]+"\s*,\s*"arguments"\s*:|</?tool_call>')

FAILED_TO_UNDERSTAND_REPLY = "Sorry, I had trouble processing that — could you try rephrasing?"


def _clean_leaked_tool_call(content: str | None) -> str | None:
    if content and LEAKED_TOOL_CALL_RE.search(content):
        logger.warning("Model leaked an unexecuted tool call as plain text: %r", content)
        return FAILED_TO_UNDERSTAND_REPLY
    return content


def build_system_prompt(ctx: QueryContext) -> str:
    lines = "\n".join(
        f"- {i.id} | {i.name} | {i.category} | stock={i.stock} | threshold={i.threshold} | daysUnsold={i.daysUnsold}"
        for i in ctx.inventory
    ) or "(no inventory data provided)"
    current_date = ctx.currentDate or "unknown — do not compute relative dates"
    return SYSTEM_PROMPT_TEMPLATE.format(inventory_lines=lines, dead_stock_days=ctx.deadStockDays, current_date=current_date)


@app.get("/health")
def health():
    return {"status": "ok", "model": OLLAMA_MODEL, "tools_available": len(ALL_TOOLS)}


@app.post("/query", dependencies=[Depends(verify_secret)])
def query(req: QueryRequest):
    system_prompt = build_system_prompt(req.context)
    history = [{"role": h.role, "content": h.content} for h in req.history]
    try:
        result = chat(system_prompt, req.message, ALL_TOOLS, history, model=resolve_model(req.lang))
    except Exception as err:
        logger.warning("Ollama call failed: %s", err)
        return {"content": None, "toolCalls": [], "error": str(err)}

    logger.info("message=%r tool_calls=%r", req.message, result["tool_calls"])
    content = result["content"]
    if not result["tool_calls"]:
        content = _clean_leaked_tool_call(content)
    return {"content": content, "toolCalls": result["tool_calls"], "error": None}


@app.post("/synthesize", dependencies=[Depends(verify_secret)])
def synthesize(req: SynthesizeRequest):
    results_lines = "\n".join(f"- {r.tool}: {r.data}" for r in req.results) or "(nothing found)"
    prompt = SYNTHESIZE_PROMPT_TEMPLATE.format(message=req.message, results_lines=results_lines)
    try:
        content = chat_plain(prompt, req.message, model=resolve_model(req.lang))
    except Exception as err:
        logger.warning("Ollama synthesize call failed: %s", err)
        return {"content": None, "error": str(err)}
    return {"content": _clean_leaked_tool_call(content), "error": None}


# Fire-and-forget: loads the right model into Ollama's memory ahead of time, triggered by the
# frontend when the site's language toggle changes (see App.jsx's language useEffect), so a Hebrew
# conversation's first message doesn't eat the ~20s cold-load. Returns immediately — the actual load
# happens in a BackgroundTask after the response is sent, since this GPU can't hold both models
# loaded at once (see Atlas_Instructions.md), so every switch is a real load that must never block
# the caller.
@app.post("/warm-up", dependencies=[Depends(verify_secret)])
def warm_up_route(req: WarmUpRequest, background_tasks: BackgroundTasks):
    background_tasks.add_task(warm_up, resolve_model(req.lang))
    return {"status": "warming"}
