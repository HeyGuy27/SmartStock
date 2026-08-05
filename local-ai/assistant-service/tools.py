"""
The fixed tool catalog Atlas's local LLM is allowed to call. Each entry is an OpenAI-style
function-calling schema (the format Ollama's /api/chat `tools` parameter expects for
tool-calling-capable models like qwen2.5/llama3.1).

WRITE_TOOL_NAMES marks which tools mutate real data — the Node backend (backend/routes/assistant.js)
uses this to decide whether a tool call executes immediately (read-only) or comes back as a
pending confirmation the user must approve first (write). The model itself has no concept of this
distinction; it just picks whichever tool best matches the user's request.

Deliberately: the write-tool descriptions below don't mention "mutating"/"requires confirmation" —
testing showed that wording made the model refuse to call these tools almost entirely (0/11 in a
controlled test), apparently reading it as a caution/refusal cue. It's also unnecessary: the
confirmation gate is enforced unconditionally in code via WRITE_TOOL_NAMES, not by the model's own
judgment, so nothing is lost in safety terms by describing these tools in plain, neutral language.

All tools that reference a specific product take `sku` (not a raw promotion/product database id) —
the model is given a short inventory summary in its context and matches the user's wording (a
product name) to the right SKU itself, which is a much more natural fit for a chat interface than
asking the user to know internal IDs.
"""

VALID_PAGES = [
    "dashboard", "products", "categories", "counting", "promotions",
    "alerts", "logs", "reports", "admin", "settings",
]

READ_ONLY_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "get_health_score",
            "description": "Computes an overall warehouse health score (0-100) from out-of-stock and dead-stock counts. Use for questions like 'how's the warehouse doing', 'health score', 'any issues overall'.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "audit_data_quality",
            "description": "Scans inventory for data problems: missing/zero prices, duplicate product names, negative stock. Use for 'audit the data', 'check data quality'.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "audit_activity_logs",
            "description": "Scans recent activity logs for unusual/large negative stock changes (possible shrinkage or errors). Use for 'audit the logs', 'anything unusual happen', 'check for anomalies'.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_last_activity",
            "description": "Reports the single most recent activity log entry — who did what, when. Use for 'who did that last', 'when was the last change'.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_marketing_suggestions",
            "description": "Lists dead-stock-risk products with a suggested clearance discount percentage for each, based on days unsold and revenue potential. Read-only — does not create any promotion. Use for 'suggest some promotions', 'what should I put on sale'.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "calculate_restock",
            "description": "Computes the recommended reorder quantity for one product (or, if no product is named, lists all products at imminent risk of stockout). Read-only math — does not place any order.",
            "parameters": {
                "type": "object",
                "properties": {
                    "sku": {"type": "string", "description": "The product's SKU, matched from the inventory context provided. Omit if the user didn't name a specific product."},
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_demand_forecast",
            "description": "Gets the AI model's real demand forecast: predicted units for next week, how that compares to the model's own forecast for last week (trending up/down/stable), and roughly how many days of stock are left at that pace. The result includes a real chart. Use for 'what's the forecast for X', 'is X trending up or down', 'will X sell well next week', 'show me a graph/chart for X', 'plot X'.",
            "parameters": {
                "type": "object",
                "properties": {
                    "sku": {"type": "string", "description": "The product's SKU or name, matched from the inventory context provided. Can also be a category or a plural/general term ('the laptops', 'webcams') — matching against multiple products is handled automatically, just pass the term as the user said it."},
                },
                "required": ["sku"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_category_distribution",
            "description": "Shows how total stock is distributed across product categories. Use for 'category breakdown', 'distribution by category', 'trends by category'.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_dead_stock",
            "description": "Lists products that haven't sold in a long time (dead stock / slow-moving inventory). Use for 'what's not selling', 'dead stock', 'stuff just sitting on the shelf'.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_top_selling_products",
            "description": "Ranks products by real all-time units sold and revenue, showing both the best and worst performers, plus which products have the highest and lowest profit margin. This is the only tool with real sales-volume/profitability rankings — get_demand_forecast's 'rising'/'declining' is a different thing (% change in predicted demand, not total sales), don't use it for these questions. Use for 'best seller', 'most selling product', 'top performer', 'least selling product', 'worst seller', 'most profitable item', 'least profitable item', 'highest margin', 'lowest margin'.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "navigate",
            "description": "Navigates the user to a different page in the app.",
            "parameters": {
                "type": "object",
                "properties": {
                    "page": {"type": "string", "enum": VALID_PAGES, "description": "The page id to navigate to."},
                },
                "required": ["page"],
            },
        },
    },
]

WRITE_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "apply_promotion",
            "description": "Creates a discount campaign on a product. Use for 'discount X', 'put X on sale', 'knock N% off X', 'mark down X', 'run a promo on X' — any request to lower a product's price, however it's phrased.",
            "parameters": {
                "type": "object",
                "properties": {
                    "sku": {"type": "string", "description": "The product's SKU, matched from the inventory context."},
                    "discountPct": {"type": "number", "description": "Discount percentage, between 1 and 99."},
                    "campaignName": {"type": "string", "description": "Optional campaign name. If omitted, a sensible default is generated."},
                    "endsOn": {"type": "string", "description": "Optional end date, YYYY-MM-DD. Omit for an open-ended promotion."},
                },
                "required": ["sku", "discountPct"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "end_promotion",
            "description": "Ends the currently active promotion on a product early. Use for 'stop the discount on X', 'end the promo on X', 'cancel the sale on X'.",
            "parameters": {
                "type": "object",
                "properties": {
                    "sku": {"type": "string", "description": "The product's SKU, matched from the inventory context — whose active promotion should be ended."},
                },
                "required": ["sku"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "reactivate_promotion",
            "description": "Reactivates the most recently ended promotion on a product. Fails if that product already has a different active promotion. Use for 'bring back the discount on X', 'reactivate the promo on X', 'restart the sale on X'.",
            "parameters": {
                "type": "object",
                "properties": {
                    "sku": {"type": "string", "description": "The product's SKU, matched from the inventory context — whose most recently ended promotion should be reactivated."},
                },
                "required": ["sku"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "delete_promotion",
            "description": "Permanently deletes the most recently ended promotion on a product. Cannot delete an active promotion (end it first). Use for 'delete the old promo on X', 'remove that promotion on X entirely', 'get rid of the discount history on X'.",
            "parameters": {
                "type": "object",
                "properties": {
                    "sku": {"type": "string", "description": "The product's SKU, matched from the inventory context — whose most recently ended promotion should be deleted."},
                },
                "required": ["sku"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "trigger_restock",
            "description": "Places a restock order sized to the AI's demand forecast. If sku is given, restocks just that product; if omitted, restocks every product currently below its threshold. Use for 'order more X', 'restock X', 'place an order for X', 'reorder X now'.",
            "parameters": {
                "type": "object",
                "properties": {
                    "sku": {"type": "string", "description": "Optional: a specific product's SKU. Omit to restock every below-threshold product at once."},
                },
                "required": [],
            },
        },
    },
]

ALL_TOOLS = READ_ONLY_TOOLS + WRITE_TOOLS
WRITE_TOOL_NAMES = {t["function"]["name"] for t in WRITE_TOOLS}
