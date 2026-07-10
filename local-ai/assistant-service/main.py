"""
Atlas's local LLM tool-selection service. Deliberately mirrors ai_traning/ai-service's shape
(bare FastAPI, no auth/CORS restrictions — trusted-localhost-only, called exclusively by the Node
backend, never directly by the browser) so anyone who's already set up this repo recognizes the
pattern immediately.

This service NEVER touches the database and NEVER calls a write endpoint itself — it only decides
*which* tool(s) (if any) best match the user's message, and with what arguments. The Node backend
(backend/routes/assistant.js) is the one that actually executes anything, using the exact same
validated code paths the rest of the app already uses. See local-ai/Atlas_Instructions.md for the full
request/response flow and the read-only-vs-confirmation safety split.
"""
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from tools import ALL_TOOLS
from ollama_client import chat, chat_plain, OLLAMA_MODEL

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("smartstock.assistant")

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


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


class HistoryTurn(BaseModel):
    role: str
    content: str


class QueryRequest(BaseModel):
    message: str
    context: QueryContext
    history: list[HistoryTurn] = []


class ToolResult(BaseModel):
    tool: str
    data: dict


class SynthesizeRequest(BaseModel):
    message: str
    results: list[ToolResult]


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
match is fine) — never ask the user for a raw SKU code themselves.

If the user refers to a category, product type, or plural/general term instead of one exact product \
(e.g. "the laptops", "webcams", "smart home stuff"), don't try to guess a single specific product — \
just pass their term through as the "sku" argument as-is; matching it against multiple real products \
is handled for you automatically. Only reply that nothing matches if the tool itself reports no \
product found, and in that case mention a few of the categories/products that DO exist instead of \
just asking for more details.
"""

SYNTHESIZE_PROMPT_TEMPLATE = """You are Atlas, SmartStock's AI assistant. The user asked: "{message}"

You already looked up the following, from real live data:
{results_lines}

Write ONE natural, cohesive answer (2-5 sentences) that weaves these together for the user — don't \
just list them one after another mechanically, actually summarize what it means for them."""


def build_system_prompt(ctx: QueryContext) -> str:
    lines = "\n".join(
        f"- {i.id} | {i.name} | {i.category} | stock={i.stock} | threshold={i.threshold} | daysUnsold={i.daysUnsold}"
        for i in ctx.inventory
    ) or "(no inventory data provided)"
    return SYSTEM_PROMPT_TEMPLATE.format(inventory_lines=lines, dead_stock_days=ctx.deadStockDays)


@app.get("/health")
def health():
    return {"status": "ok", "model": OLLAMA_MODEL, "tools_available": len(ALL_TOOLS)}


@app.post("/query")
def query(req: QueryRequest):
    system_prompt = build_system_prompt(req.context)
    history = [{"role": h.role, "content": h.content} for h in req.history]
    try:
        result = chat(system_prompt, req.message, ALL_TOOLS, history)
    except Exception as err:
        logger.warning("Ollama call failed: %s", err)
        return {"content": None, "toolCalls": [], "error": str(err)}

    return {"content": result["content"], "toolCalls": result["tool_calls"], "error": None}


@app.post("/synthesize")
def synthesize(req: SynthesizeRequest):
    results_lines = "\n".join(f"- {r.tool}: {r.data}" for r in req.results) or "(nothing found)"
    prompt = SYNTHESIZE_PROMPT_TEMPLATE.format(message=req.message, results_lines=results_lines)
    try:
        content = chat_plain(prompt, req.message)
    except Exception as err:
        logger.warning("Ollama synthesize call failed: %s", err)
        return {"content": None, "error": str(err)}
    return {"content": content, "error": None}
