"""
Thin wrapper over Ollama's /api/chat endpoint. No SDK, no external LLM library — plain `requests`,
same "keep the dependency list tiny" spirit as ai_traning/ai-service's requirements.txt.

Swapping models later is a one-line env var change (OLLAMA_MODEL), not a code change.
"""
import os
import requests

OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://localhost:11434")
OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "qwen2.5:14b-instruct")
REQUEST_TIMEOUT_S = 30


def _post(messages: list, tools: list | None) -> dict:
    # temperature=0: tool selection needs to be deterministic, not creative. Testing with the full
    # production system prompt (~9k chars) showed the default sampling temperature made the model
    # flaky at even exact-name matches — sometimes skipping the tool call, sometimes picking the
    # wrong SKU outright. Pinning to 0 made the same test 100% consistent.
    payload = {"model": OLLAMA_MODEL, "messages": messages, "stream": False, "options": {"temperature": 0}}
    if tools:
        payload["tools"] = tools
    res = requests.post(f"{OLLAMA_URL}/api/chat", json=payload, timeout=REQUEST_TIMEOUT_S)
    res.raise_for_status()
    return res.json().get("message", {})


def chat(system_prompt: str, user_message: str, tools: list, history: list | None = None) -> dict:
    """
    Sends one chat turn to Ollama with the given tool catalog and (optional) prior conversation
    history. Returns { "content": str, "tool_calls": [{"name": str, "arguments": dict}, ...] } —
    tool_calls is a (possibly empty) list; the model may pick more than one for a broad question.
    Raises requests.RequestException on any network/timeout failure — the caller decides how to
    degrade (see main.py's fallback-to-plain-reply behavior).
    """
    messages = [{"role": "system", "content": system_prompt}]
    for turn in (history or []):
        messages.append({"role": turn["role"], "content": turn["content"]})
    messages.append({"role": "user", "content": user_message})

    message = _post(messages, tools)
    tool_calls = [
        {"name": tc.get("function", {}).get("name"), "arguments": tc.get("function", {}).get("arguments") or {}}
        for tc in (message.get("tool_calls") or [])
    ]
    return {"content": message.get("content", ""), "tool_calls": tool_calls}


def chat_plain(system_prompt: str, user_message: str) -> str:
    """Tools-less variant used for the /synthesize pass — just wants prose, never a tool call."""
    message = _post(
        [{"role": "system", "content": system_prompt}, {"role": "user", "content": user_message}],
        tools=None,
    )
    return message.get("content", "")
