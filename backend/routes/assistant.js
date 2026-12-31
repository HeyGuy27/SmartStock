import { Router } from 'express';
import { validateBodyObject, validateString, firstError } from '../lib/validate.js';
import db from '../db/connection.js';
import { getRecommendedRestockQty } from '../lib/restockRecommendation.js';
import { getReferenceDate, computeForecastsForProducts } from '../lib/demandForecast.js';
import { forecastComparisonPhrase } from '../lib/forecastWording.js';
import { requireRole } from '../middleware/auth.js';
import { recordAssistantAction, listAssistantActions, undoAssistantAction } from '../lib/assistantAudit.js';

const router = Router();

// 'disabled' is how the public demo declares it has no local LLM (see render.yaml): Atlas then
// answers through the keyword fallback, and the UI shows an honest demo-mode note instead of
// letting visitors discover the limitation by getting weak answers.
const ASSISTANT_DISABLED = process.env.ASSISTANT_SERVICE_URL === 'disabled';
const ASSISTANT_SERVICE_URL = ASSISTANT_DISABLED
  ? null
  : (process.env.ASSISTANT_SERVICE_URL || 'http://localhost:8100');
// Sent as X-Assistant-Secret on every call to assistant-service. Empty locally (matches that
// service's own default — no header enforced), set to a real value once assistant-service is
// reachable via a public Cloudflare Tunnel URL rather than true localhost, so a leaked tunnel URL
// alone isn't enough to run free inference against the GPU it's proxying to.
const ASSISTANT_SHARED_SECRET = process.env.ASSISTANT_SHARED_SECRET || '';
// Write tools execute by calling this server's OWN existing, already-validated routes (same
// promotion/restock logic real button-clicks use) rather than duplicating their business rules
// here — simplest way to guarantee "Atlas can't do anything a real API caller couldn't."
const SELF_BASE_URL = `http://localhost:${process.env.PORT || 4000}/api`;

const WRITE_TOOL_NAMES = new Set([
  'apply_promotion', 'end_promotion', 'reactivate_promotion', 'delete_promotion', 'trigger_restock',
]);

// Mirrors the pages these tools' data belongs to (Activity Logs, Promotions), both fully
// worker-hidden in Sidebar.jsx — without this, a worker could get the same audit-log/marketing
// data through Atlas that the sidebar already hides them from on the real pages. Write tools don't
// need an equivalent set: executeWriteTool forwards the caller's own auth header to this server's
// real routes, which already 403 a worker via requireRole('admin') (verified live).
const ADMIN_ONLY_READ_TOOLS = new Set([
  'audit_activity_logs', 'get_last_activity', 'get_marketing_suggestions',
]);

function withTimeout(promise, timeoutMs) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Assistant service timed out')), timeoutMs)),
  ]);
}

// Honest status (QA 2026-12-22): llmAvailable must reflect a real reachability
// check of the assistant service, not just configuration — the public demo
// reported true while answering through the keyword fallback. Cached briefly
// so UI polls don't hammer the service; a failed/slow check means fallback.
let statusCache = { at: 0, llmAvailable: false };
router.get('/status', async (req, res) => {
  if (ASSISTANT_DISABLED) return res.json({ llmAvailable: false });
  if (Date.now() - statusCache.at < 15000) {
    return res.json({ llmAvailable: statusCache.llmAvailable });
  }
  let llmAvailable = false;
  try {
    const health = await withTimeout(
      fetch(`${ASSISTANT_SERVICE_URL}/health`, {
        headers: ASSISTANT_SHARED_SECRET ? { 'X-Assistant-Secret': ASSISTANT_SHARED_SECRET } : {},
      }),
      2500
    );
    llmAvailable = health.ok;
  } catch {
    llmAvailable = false;
  }
  statusCache = { at: Date.now(), llmAvailable };
  res.json({ llmAvailable });
});

function findPromotionId(sku, status) {
  const row = db.prepare(`
    SELECT id FROM promotions WHERE sku_id = ? AND status = ? ORDER BY created_at DESC LIMIT 1
  `).get(sku, status);
  return row?.id ?? null;
}

// The model is instructed to pass a real SKU code, but sometimes passes the product's plain name
// instead (e.g. "Smart Light Bulb" instead of "SKU-E12") even when it correctly identified the
// right product in its own reasoning — a tool-argument-formatting slip, not a matching failure.
// Falling back to a name lookup here fixes the actual observed failure with a deterministic rule,
// rather than hoping prompting alone gets the model to never do this.
function resolveSku(input) {
  if (!input) throw new Error('No product specified');
  const byId = db.prepare('SELECT id FROM products WHERE id = ?').get(input);
  if (byId) return byId.id;
  const byName = db.prepare('SELECT id FROM products WHERE LOWER(name) = LOWER(?)').get(input);
  if (byName) return byName.id;
  // hebrew_name is user-supplied at product-creation time (see Inventory.jsx's Add/Edit Product
  // modals) — lets a Hebrew product reference resolve directly instead of depending on the model
  // to translate it to English first (see Atlas_Instructions.md's "Hebrew query understanding").
  // No LOWER() needed: Hebrew has no case, so it'd be a no-op — kept off for clarity, not omitted
  // by oversight.
  const byHebrewName = db.prepare('SELECT id FROM products WHERE hebrew_name = ?').get(input);
  if (byHebrewName) return byHebrewName.id;
  const byPartialName = db.prepare('SELECT id FROM products WHERE LOWER(name) LIKE LOWER(?)').get(`%${input}%`);
  if (byPartialName) return byPartialName.id;
  const byPartialHebrewName = db.prepare('SELECT id FROM products WHERE hebrew_name LIKE ?').get(`%${input}%`);
  if (byPartialHebrewName) return byPartialHebrewName.id;
  // Naive singularization (mirrors resolveSkuMatches below) so a plural phrasing like "Monitor
  // Stands" still substring-matches the singular product name "Monitor Stand" — write tools only
  // ever need one match, so this stays a last-resort fallback rather than the primary path.
  if (/s$/i.test(input)) {
    const bySingular = db.prepare('SELECT id FROM products WHERE LOWER(name) LIKE LOWER(?)').get(`%${input.replace(/s$/i, '')}%`);
    if (bySingular) return bySingular.id;
  }
  throw new Error(`Unknown product "${input}"`);
}

// Like resolveSku, but returns every match instead of just the first — used where the model is
// allowed to name a category/plural/general term ("the laptops", "webcams") rather than one exact
// product. Doing this match deterministically in code (not by asking the LLM to scan the product
// list and call the tool once per match) is what actually makes it reliable: testing showed the
// 14B model would often call the tool zero or one times regardless of how strongly the prompt
// asked for multiple calls, and sometimes matched the wrong product entirely.
function resolveSkuMatches(input, limit = 5) {
  if (!input) throw new Error('No product specified');
  const byId = db.prepare('SELECT id FROM products WHERE id = ?').get(input);
  if (byId) return [byId.id];
  const byName = db.prepare('SELECT id FROM products WHERE LOWER(name) = LOWER(?)').get(input);
  if (byName) return [byName.id];
  // hebrew_name, same rationale as resolveSku above — user-supplied at creation time, checked
  // against both the product's own name and (via the categories table) its category's name, so a
  // Hebrew category term like "אלקטרוניקה" multi-matches every Electronics product the same way
  // "electronics" already does.
  const byHebrewName = db.prepare('SELECT id FROM products WHERE hebrew_name = ?').get(input);
  if (byHebrewName) return [byHebrewName.id];
  // Naive singularization (strip trailing "s") so regular plurals like "webcams"/"laptops" still
  // substring-match "webcam"/"laptop" — irregular plurals ("mice") aren't caught by this heuristic.
  const term = input.replace(/s$/i, '');
  let matches = db.prepare(`
    SELECT p.id FROM products p WHERE LOWER(p.name) LIKE LOWER(?) OR LOWER(p.category) LIKE LOWER(?)
      OR p.hebrew_name LIKE ?
      OR EXISTS (SELECT 1 FROM categories c WHERE c.name = p.category AND c.hebrew_name LIKE ?)
    ORDER BY p.name LIMIT ?
  `).all(`%${term}%`, `%${term}%`, `%${term}%`, `%${term}%`, limit);
  if (!matches.length) {
    // Word-order-independent fallback: every word of the term appears somewhere in the name.
    // Catches the model paraphrasing a product ("wifi routers" for "Router WiFi 6") rather than
    // quoting it verbatim — a plain substring match misses these since the word order differs.
    const words = term.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length > 1) {
      const all = db.prepare('SELECT id, name, hebrew_name FROM products').all();
      matches = all.filter((p) => words.every((w) =>
        p.name.toLowerCase().includes(w) || (p.hebrew_name && p.hebrew_name.includes(w))
      )).slice(0, limit);
    }
  }
  if (matches.length) return matches.map((m) => m.id);
  throw new Error(`Unknown product "${input}"`);
}

// ---------- read-only tools: run immediately against fresh live data ----------

function getHealthScore() {
  const products = db.prepare('SELECT * FROM products').all();
  const total = products.length;
  if (total === 0) return { score: 100, label: 'Excellent', total: 0 };
  const outOfStock = products.filter((p) => p.stock === 0).length;
  const deadStock = products.filter((p) => p.days_unsold > 20).length;
  const score = Math.max(0, Math.round(100 - (outOfStock / total) * 50 - (deadStock / total) * 50));
  const label = score >= 80 ? 'Excellent' : score >= 50 ? 'Needs Attention' : 'Critical';
  return { score, label, outOfStock, deadStock, total };
}

function auditDataQuality() {
  const products = db.prepare('SELECT * FROM products').all();
  const missingPrice = products.filter((p) => !p.price || p.price <= 0).map((p) => p.name);
  const negativeStock = products.filter((p) => p.stock < 0).map((p) => p.name);
  const seen = new Set();
  const duplicates = [];
  for (const p of products) {
    const key = p.name.toLowerCase();
    if (seen.has(key)) duplicates.push(p.name);
    seen.add(key);
  }
  return { missingPrice, negativeStock, duplicates, clean: !missingPrice.length && !negativeStock.length && !duplicates.length };
}

function auditActivityLogs() {
  const rows = db.prepare('SELECT * FROM activity_logs ORDER BY timestamp DESC LIMIT 200').all();
  const spikes = rows.filter((r) => {
    const n = parseInt(r.change, 10);
    return !isNaN(n) && n <= -50;
  });
  return {
    clean: spikes.length === 0,
    spikes: spikes.map((r) => ({ timestamp: r.timestamp, user: r.user, item: r.item, sku: r.sku, change: r.change })),
  };
}

function getLastActivity() {
  const row = db.prepare('SELECT * FROM activity_logs ORDER BY timestamp DESC LIMIT 1').get();
  if (!row) return { found: false };
  return { found: true, user: row.user, action: row.action, item: row.item, sku: row.sku, timestamp: row.timestamp };
}

function getMarketingSuggestions() {
  const products = db.prepare('SELECT * FROM products').all();
  const suggestions = products
    .filter((p) => p.days_unsold > 20)
    .map((p) => {
      let discount = 10;
      if (p.days_unsold > 90) discount = 40;
      else if (p.days_unsold > 60) discount = 25;
      else if (p.days_unsold > 30) discount = 15;
      if (p.revenue_potential > 1000) discount += 5;
      return { sku: p.id, name: p.name, daysUnsold: p.days_unsold, suggestedDiscountPct: discount };
    });
  return { suggestions };
}

async function calculateRestock(sku) {
  const referenceDate = db.prepare('SELECT MAX(date) as d FROM sales').get()?.d;
  if (sku) {
    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(resolveSku(sku));
    const rec = referenceDate ? await getRecommendedRestockQty(product, referenceDate) : null;
    return {
      sku: product.id,
      name: product.name,
      stock: product.stock,
      threshold: product.threshold,
      recommendedQty: rec?.recommendedQty ?? Math.max(0, product.threshold + 5 - product.stock),
    };
  }
  const atRisk = db.prepare('SELECT id, name, stock, threshold FROM products WHERE stock <= threshold').all();
  return { atRisk };
}

async function generalTrendForecast(referenceDate) {
  const allProducts = db.prepare('SELECT id, name, category, price, stock, threshold FROM products').all();
  const forecasts = await computeForecastsForProducts(allProducts, referenceDate);
  const rising = forecasts.filter((f) => f.trend === 'rising').sort((a, b) => b.pctChange - a.pctChange).slice(0, 5);
  const declining = forecasts.filter((f) => f.trend === 'declining').sort((a, b) => a.pctChange - b.pctChange).slice(0, 5);
  return { generalTrend: true, rising, declining };
}

// rawSku may be an exact SKU, an exact/partial product name, or a category/plural/general term
// ("the laptops", "webcams") — resolveSkuMatches decides how many real products that maps to.
// A single match returns the same flat shape as before (so the existing single-result summary/
// confirmation-card code is untouched); 2+ matches return a `{ multiple, products }` shape that
// summarizeReadOnlyResult formats into one combined answer.
async function getDemandForecast(rawSku) {
  const referenceDate = getReferenceDate();
  if (!referenceDate) throw new Error('No sales data yet');

  // No product/category named at all (e.g. "what's the sales trend?") — pre-existing gap found
  // testing Atlas's Hebrew preset prompts, but reproduced identically in English too, so it's a
  // real tool-catalog gap, not a language issue. Mirrors calculate_restock's existing pattern of
  // falling back to a general list instead of throwing "no product specified".
  if (!rawSku) return generalTrendForecast(referenceDate);

  // Casual phrasing ("cool, anything trending down rn") reliably makes the model pass a
  // descriptive phrase ("trending down") as the sku instead of omitting it — confirmed via
  // repeated testing that this is a genuine, consistent model behavior, not a one-off. Every
  // prompt-level fix tried (three variants) traded this bug for a *different* regression on
  // otherwise-working exact-name lookups elsewhere in the same prompt — this model is fragile to
  // any addition near this instruction. Fixed at the code layer instead, which can't regress
  // anything else: if the term genuinely doesn't resolve to any real product/category, fall back
  // to the same general trend overview rather than a bare "Unknown product" error — a strictly
  // more useful answer for a demand-forecast question either way, and resolveSkuMatches's own
  // fuzzy/word-overlap matching already means a real near-miss (typo, paraphrase) still resolves
  // correctly before ever reaching this fallback.
  try {
    const skus = resolveSkuMatches(rawSku);
    const products = skus.map((sku) => db.prepare('SELECT id, name, category, price, stock, threshold FROM products WHERE id = ?').get(sku));
    const forecasts = await computeForecastsForProducts(products, referenceDate);
    return forecasts.length === 1 ? forecasts[0] : { multiple: true, term: rawSku, products: forecasts };
  } catch {
    return generalTrendForecast(referenceDate);
  }
}

function getCategoryDistribution() {
  return { categories: db.prepare('SELECT category, SUM(stock) as totalStock FROM products GROUP BY category').all() };
}

function getDeadStock(deadStockDays) {
  return {
    deadStock: db.prepare('SELECT id, name, days_unsold as daysUnsold FROM products WHERE days_unsold > ? ORDER BY days_unsold DESC')
      .all(deadStockDays),
  };
}

// Real all-time units/revenue/margin per product — the same aggregate query routes/reports.js's
// /category-stats already uses for the Sales Report page's "Product Performance" table, reused
// here so Atlas's answer matches what the Sales Report actually shows instead of being computed a
// second, possibly-inconsistent way. Added after live testing showed Atlas had no tool for
// "most/least selling" or "most/least profitable" questions at all — it was answering them by
// grabbing the closest-sounding tools it did have (get_last_activity, get_demand_forecast's %
// -change trend), producing confident-sounding but wrong answers. get_demand_forecast measures %
// change in predicted demand, not real total sales, so it's a fundamentally different ranking.
function getTopSellingProducts() {
  const rows = db.prepare(`
    SELECT p.id as sku, p.name as name,
           COALESCE(SUM(s.units_sold), 0) as sold,
           COALESCE(SUM(s.units_sold * COALESCE(s.unit_price, p.price)), 0) as revenue,
           COALESCE(SUM(s.units_sold * p.cost), 0) as cost
    FROM sales s
    JOIN products p ON p.id = s.sku_id
    GROUP BY p.id
  `).all();

  const withMargin = rows.map((r) => {
    const profit = r.revenue - r.cost;
    const margin = r.revenue > 0 ? Math.round((profit / r.revenue) * 1000) / 10 : 0;
    return { sku: r.sku, name: r.name, sold: r.sold, revenue: Math.round(r.revenue), margin };
  });

  const bySold = [...withMargin].sort((a, b) => b.sold - a.sold);
  const byMargin = withMargin.filter((p) => p.revenue > 0).sort((a, b) => b.margin - a.margin);

  return {
    topSelling: bySold.slice(0, 5),
    leastSelling: bySold.slice(-5).reverse(),
    mostProfitable: byMargin.slice(0, 5),
    leastProfitable: byMargin.slice(-5).reverse(),
  };
}

// The model only ever decides WHICH tool to call — it never sees the query results (they don't
// exist yet when it responds), so the reply text has to be built here from the real data, not
// trusted from the model's own `content` field.
function summarizeReadOnlyResult(name, data) {
  if (data?.error) return `I couldn't look that up: ${data.error}`;
  switch (name) {
    case 'get_health_score':
      return `Health score: ${data.score}/100 (${data.label}). ${data.outOfStock} out-of-stock, ${data.deadStock} dead-stock, out of ${data.total} products.`;
    case 'audit_data_quality':
      return data.clean
        ? 'Data looks clean — no missing prices, duplicate names, or negative stock found.'
        : `Found issues: ${data.missingPrice.length} missing/zero price, ${data.duplicates.length} duplicate name(s), ${data.negativeStock.length} negative stock.`;
    case 'audit_activity_logs':
      return data.clean ? 'Logs look normal — no unusual drops detected.' : `Found ${data.spikes.length} unusual large drop(s) in recent activity.`;
    case 'get_last_activity':
      return data.found ? `${data.user} performed "${data.action}" on ${data.item} (${data.sku}) at ${data.timestamp}.` : 'No activity logged yet.';
    case 'get_marketing_suggestions':
      return data.suggestions.length
        ? `${data.suggestions.length} product(s) could use a clearance discount: ${data.suggestions.slice(0, 5).map((s) => `${s.name} (${s.suggestedDiscountPct}%)`).join(', ')}.`
        : 'Nothing needs a clearance discount right now.';
    case 'calculate_restock':
      return data.atRisk
        ? `${data.atRisk.length} product(s) at or below threshold: ${data.atRisk.slice(0, 5).map((p) => p.name).join(', ')}.`
        : `${data.name}: recommend ordering ${data.recommendedQty} units (currently ${data.stock}, threshold ${data.threshold}).`;
    case 'get_demand_forecast':
      if (data.generalTrend) {
        const fmt = (p) => `${p.name} (${p.pctChange > 0 ? '+' : ''}${p.pctChange}%)`;
        const risingText = data.rising.length ? data.rising.map(fmt).join(', ') : 'none';
        const decliningText = data.declining.length ? data.declining.map(fmt).join(', ') : 'none';
        return `Rising: ${risingText}. Declining: ${decliningText}.`;
      }
      if (data.multiple) {
        return `${data.products.length} product(s) matching "${data.term}": ` + data.products.map((p) =>
          `${p.name} — ~${p.predictedNext7} units next week (${p.trend}, ${p.pctChange > 0 ? '+' : ''}${p.pctChange}%)`
        ).join('; ') + '.';
      }
      return `${data.name}: predicted ~${data.predictedNext7} units next week (${data.trend} forecast; ${forecastComparisonPhrase(data.pctChange).replace(/^Next/, 'next')})${data.daysOfStockLeft != null ? `, about ${data.daysOfStockLeft} days of stock left at that pace` : ''}.`;
    case 'get_category_distribution':
      return data.categories.map((c) => `${c.category}: ${c.totalStock} units`).join(', ');
    case 'get_dead_stock':
      return data.deadStock.length
        ? `${data.deadStock.length} dead-stock product(s): ${data.deadStock.slice(0, 5).map((d) => `${d.name} (${d.daysUnsold}d)`).join(', ')}.`
        : 'No dead stock right now.';
    case 'get_top_selling_products': {
      const bySold = (p) => `${p.name} (${p.sold} sold)`;
      const byMargin = (p) => `${p.name} (${p.margin}% margin)`;
      return `Top sellers: ${data.topSelling.map(bySold).join(', ')}. Least selling: `
        + `${data.leastSelling.map(bySold).join(', ')}. Most profitable: ${data.mostProfitable.map(byMargin).join(', ')}. `
        + `Least profitable: ${data.leastProfitable.map(byMargin).join(', ')}.`;
    }
    default:
      return JSON.stringify(data);
  }
}

// Resolves+names the product for display in the confirmation card — falls back to the model's
// raw value if it doesn't resolve, so the card still renders; the real /confirm call is what
// actually enforces resolution (and surfaces a clean error if it truly can't find the product).
function describeProduct(rawSku) {
  try {
    const sku = resolveSku(rawSku);
    const name = db.prepare('SELECT name FROM products WHERE id = ?').get(sku)?.name;
    return name ? `${name} (${sku})` : sku;
  } catch {
    return rawSku;
  }
}

function describeWriteToolCall(name, args) {
  switch (name) {
    case 'apply_promotion':
      return `Apply a ${args.discountPct}% discount to ${describeProduct(args.sku)}${args.campaignName ? ` ("${args.campaignName}")` : ''}${args.endsOn ? ` until ${args.endsOn}` : ''}?`;
    case 'end_promotion':
      return `End the active promotion on ${describeProduct(args.sku)}?`;
    case 'reactivate_promotion':
      return `Reactivate the most recently ended promotion on ${describeProduct(args.sku)}?`;
    case 'delete_promotion':
      return `Permanently delete the most recently ended promotion on ${describeProduct(args.sku)}?`;
    case 'trigger_restock':
      return args.sku ? `Restock ${describeProduct(args.sku)} now (AI-recommended quantity)?` : 'Restock every below-threshold product now (AI-recommended quantities)?';
    default:
      return 'Proceed with this action?';
  }
}

async function executeReadOnlyTool(name, args, deadStockDays) {
  switch (name) {
    case 'get_health_score': return getHealthScore();
    case 'audit_data_quality': return auditDataQuality();
    case 'audit_activity_logs': return auditActivityLogs();
    case 'get_last_activity': return getLastActivity();
    case 'get_marketing_suggestions': return getMarketingSuggestions();
    case 'calculate_restock': return calculateRestock(args?.sku);
    case 'get_demand_forecast': return getDemandForecast(args?.sku);
    case 'get_category_distribution': return getCategoryDistribution();
    case 'get_dead_stock': return getDeadStock(deadStockDays);
    case 'get_top_selling_products': return getTopSellingProducts();
    default: throw new Error(`Unknown read-only tool: ${name}`);
  }
}

// ---------- write tools: only ever run from POST /confirm, after the user approves ----------

async function executeWriteTool({ name, arguments: args }, authHeader) {
  const headers = { 'Content-Type': 'application/json', Authorization: authHeader };

  switch (name) {
    case 'apply_promotion': {
      const { discountPct, campaignName, endsOn } = args;
      const sku = resolveSku(args.sku);
      const r = await fetch(`${SELF_BASE_URL}/promotions/apply`, {
        method: 'POST', headers,
        body: JSON.stringify({ skus: [sku], discountPct, campaignName, endsOn, source: 'manual' }),
      });
      if (!r.ok) throw new Error((await r.json()).error || `Failed (${r.status})`);
      return r.json();
    }
    case 'end_promotion': {
      const sku = resolveSku(args.sku);
      const id = findPromotionId(sku, 'active');
      if (!id) throw new Error(`No active promotion found for ${sku}`);
      const r = await fetch(`${SELF_BASE_URL}/promotions/${id}/end`, { method: 'POST', headers });
      if (!r.ok) throw new Error((await r.json()).error || `Failed (${r.status})`);
      return r.json();
    }
    case 'reactivate_promotion': {
      const sku = resolveSku(args.sku);
      const id = findPromotionId(sku, 'ended');
      if (!id) throw new Error(`No ended promotion found for ${sku}`);
      const r = await fetch(`${SELF_BASE_URL}/promotions/${id}/reactivate`, { method: 'POST', headers });
      if (!r.ok) throw new Error((await r.json()).error || `Failed (${r.status})`);
      return r.json();
    }
    case 'delete_promotion': {
      const sku = resolveSku(args.sku);
      const id = findPromotionId(sku, 'ended');
      if (!id) throw new Error(`No ended promotion found for ${sku}`);
      const r = await fetch(`${SELF_BASE_URL}/promotions/${id}`, { method: 'DELETE', headers });
      if (!r.ok) throw new Error((await r.json()).error || `Failed (${r.status})`);
      return { deleted: true };
    }
    case 'trigger_restock': {
      const path = args.sku ? `${SELF_BASE_URL}/inventory/${resolveSku(args.sku)}/restock` : `${SELF_BASE_URL}/inventory/restock-all`;
      const r = await fetch(path, { method: 'POST', headers });
      if (!r.ok) throw new Error((await r.json()).error || `Failed (${r.status})`);
      return r.json();
    }
    default:
      throw new Error(`Unknown write tool: ${name}`);
  }
}

router.post('/query', async (req, res) => {
  const err = firstError(
    validateBodyObject(req.body),
    validateString(req.body?.message, 'message', { required: true, maxLength: 2000 }),
    validateString(req.body?.lang, 'lang', { maxLength: 10 })
  );
  if (err) return res.status(400).json({ error: err });
  if (req.body.history !== undefined && (!Array.isArray(req.body.history) || req.body.history.length > 50)) {
    return res.status(400).json({ error: 'history must be an array of at most 50 items' });
  }
  const { message, history, lang } = req.body;

  const inventory = db.prepare('SELECT id, name, category, stock, threshold, days_unsold as daysUnsold FROM products').all();
  const deadStockDays = db.prepare('SELECT dead_stock_days FROM app_settings WHERE id = 1').get()?.dead_stock_days ?? 90;
  // Same "today" the Promotions page itself uses (routes/promotions.js's todayFromSimState) — the
  // store simulator runs its own virtual clock, not the real wall-clock date, so a promotion's
  // endsOn must be computed relative to THIS date, not new Date(). Without it, the model previously
  // had no date at all in its context and hallucinated one from training data (reproduced live:
  // "apply a 10% discount ... for a month" always came back with endsOn 2023-11-30, regardless of
  // the real or simulated date).
  // Must use SELECT *, not "SELECT current_date FROM ..." — SQLite treats a bare, unquoted
  // current_date in a SELECT as the CURRENT_DATE keyword (today's real date), not this column.
  const currentDate = db.prepare('SELECT * FROM simulation_state WHERE id = 1').get()?.current_date
    || new Date().toISOString().slice(0, 10);

  if (ASSISTANT_DISABLED) {
    return res.json({ fallback: true, error: 'Local LLM assistant is disabled in this deployment' });
  }
  let assistantRes;
  try {
    const response = await withTimeout(
      fetch(`${ASSISTANT_SERVICE_URL}/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Assistant-Secret': ASSISTANT_SHARED_SECRET },
        body: JSON.stringify({ message, context: { inventory, deadStockDays, currentDate }, history: Array.isArray(history) ? history : [], lang }),
      }),
      30000, // generous enough to cover a cold Ollama model load (~20s); warm calls return in <1s
    );
    if (!response.ok) throw new Error(`Assistant service returned ${response.status}`);
    assistantRes = await response.json();
  } catch (err) {
    // Local LLM service down/unreachable/slow — frontend falls back to the old keyword matcher.
    return res.json({ fallback: true, error: err.message });
  }

  if (assistantRes.error) return res.json({ fallback: true, error: assistantRes.error });

  const toolCalls = assistantRes.toolCalls || [];
  if (toolCalls.length === 0) {
    return res.json({ reply: assistantRes.content || "I'm not sure how to help with that." });
  }

  const navigateCall = toolCalls.find((tc) => tc.name === 'navigate');
  if (navigateCall) {
    const page = navigateCall.arguments?.page;
    return res.json({ reply: `Navigating to ${page}.`, action: { type: 'NAVIGATE', payload: page } });
  }

  const writeCall = toolCalls.find((tc) => WRITE_TOOL_NAMES.has(tc.name));
  if (writeCall) {
    const writeArgs = writeCall.arguments || {};

    // apply_promotion's discountPct is marked required in the tool schema, but smaller local
    // models don't always honor that — found via live testing that the model sometimes omits it
    // entirely, which used to render a broken "Apply a undefined% discount..." confirm card that
    // only failed *after* the user clicked Confirm (a real 400 from the same validation
    // /api/promotions already enforces). Catching it here means the user never sees a confirm card
    // that was always going to fail — they get a clarifying question instead, before any commitment.
    if (writeCall.name === 'apply_promotion') {
      const pct = writeArgs.discountPct;
      if (!Number.isFinite(pct) || pct <= 0 || pct > 99) {
        return res.json({ reply: `What discount percentage would you like to apply to ${describeProduct(writeArgs.sku)}?` });
      }
    }

    // Same class of bug: the model sometimes names a product that doesn't match anything in real
    // inventory — invents a plausible-sounding name (e.g. "Light Bulb Pack of 6") instead of using
    // one from the actual product list it was given. describeProduct() silently falls back to
    // showing that raw guess for display, so the confirm card rendered fine ("Apply a 15% discount
    // to Light Bulb Pack of 6..."), but executeWriteTool's own resolveSku() call then threw "Unknown
    // product" only after the user clicked Confirm — reproduced live. Resolving it here first means
    // an unresolvable product asks a clarifying question instead of showing a card that was always
    // going to fail. trigger_restock's sku is legitimately optional (omitted = restock everything),
    // so only check when the model actually supplied one.
    if (writeArgs.sku) {
      try {
        resolveSku(writeArgs.sku);
      } catch {
        return res.json({ reply: `I couldn't find a product matching "${writeArgs.sku}" — could you double-check the name?` });
      }
    }

    return res.json({
      reply: describeWriteToolCall(writeCall.name, writeArgs),
      pendingConfirmation: { toolCall: writeCall },
    });
  }

  // All remaining calls are read-only — run every one, then either use the existing fast
  // single-tool template, or (2+ results) ask the model to weave them into one cohesive answer,
  // which is what makes broad questions ("what's changed?") read as a real synthesized response
  // instead of one narrow canned line.
  const results = [];
  for (const tc of toolCalls) {
    if (ADMIN_ONLY_READ_TOOLS.has(tc.name) && req.user.role !== 'admin') {
      results.push({ tool: tc.name, data: { error: 'This is only available to admin accounts.' } });
      continue;
    }
    try {
      const data = await executeReadOnlyTool(tc.name, tc.arguments, deadStockDays);
      results.push({ tool: tc.name, data });
    } catch (err) {
      results.push({ tool: tc.name, data: { error: err.message } });
    }
  }

  if (results.length === 1) {
    return res.json({ reply: summarizeReadOnlyResult(results[0].tool, results[0].data), data: results[0].data, tool: results[0].tool });
  }

  try {
    const synthRes = await withTimeout(
      fetch(`${ASSISTANT_SERVICE_URL}/synthesize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Assistant-Secret': ASSISTANT_SHARED_SECRET },
        body: JSON.stringify({ message, results, lang }),
      }),
      30000,
    );
    const synth = await synthRes.json();
    if (synth.content) return res.json({ reply: synth.content, data: results });
  } catch {
    // fall through to the template-stitched fallback below
  }

  return res.json({ reply: results.map((r) => summarizeReadOnlyResult(r.tool, r.data)).join(' '), data: results });
});

// Thin proxy to assistant-service's /warm-up — keeps the existing "frontend never talks to
// assistant-service directly" convention, same as /query and /confirm. Fire-and-forget: any
// failure here (assistant-service down, timeout) must never surface as an error to the caller —
// this is a pure best-effort optimization, not a real feature the language switch depends on.
router.post('/warm-up', async (req, res) => {
  if (ASSISTANT_DISABLED) return res.json({ status: 'ok' });
  const { lang } = req.body;
  try {
    await withTimeout(
      fetch(`${ASSISTANT_SERVICE_URL}/warm-up`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Assistant-Secret': ASSISTANT_SHARED_SECRET },
        body: JSON.stringify({ lang }),
      }),
      5000, // assistant-service's own handler returns immediately (real load runs in its background task)
    );
  } catch {
    // best-effort only
  }
  res.json({ status: 'ok' });
});

// Before/after snapshots for the audit log. Write tools run through this server's own HTTP
// routes, so snapshots bracket the call rather than sharing its transaction.
function promoSnapshot(id) {
  return id ? (db.prepare('SELECT * FROM promotions WHERE id = ?').get(id) ?? null) : null;
}

function captureBefore(toolCall) {
  const args = toolCall.arguments || {};
  switch (toolCall.name) {
    case 'apply_promotion': {
      const sku = resolveSku(args.sku);
      const prior = db.prepare(`SELECT * FROM promotions WHERE sku_id = ? AND status = 'active'`).all(sku);
      return { target: sku, before: { prior } };
    }
    case 'end_promotion': {
      const sku = resolveSku(args.sku);
      return { target: sku, before: { row: promoSnapshot(findPromotionId(sku, 'active')) } };
    }
    case 'reactivate_promotion':
    case 'delete_promotion': {
      const sku = resolveSku(args.sku);
      return { target: sku, before: { row: promoSnapshot(findPromotionId(sku, 'ended')) } };
    }
    case 'trigger_restock': {
      if (args.sku) {
        const sku = resolveSku(args.sku);
        const p = db.prepare('SELECT stock FROM products WHERE id = ?').get(sku);
        return { target: sku, before: { items: [{ sku, stock: p.stock }] } };
      }
      const items = db.prepare('SELECT id as sku, stock FROM products WHERE stock < threshold').all();
      return { target: 'all-below-threshold', before: { items } };
    }
    default:
      return { target: null, before: null };
  }
}

function captureAfter(toolCall, before, result) {
  switch (toolCall.name) {
    case 'apply_promotion':
      return {
        created: (result.createdIds || []).map((id) => promoSnapshot(id)).filter(Boolean),
        prior: (before.prior || []).map((r) => promoSnapshot(r.id)).filter(Boolean),
      };
    case 'end_promotion':
    case 'reactivate_promotion':
      return { row: promoSnapshot(before.row?.id) };
    case 'delete_promotion':
      return { row: null };
    case 'trigger_restock': {
      const items = (before.items || []).map(({ sku }) => ({
        sku,
        stock: db.prepare('SELECT stock FROM products WHERE id = ?').get(sku)?.stock,
      }));
      return { items };
    }
    default:
      return null;
  }
}

router.post('/confirm', async (req, res) => {
  const { toolCall } = req.body;
  if (!toolCall?.name || !WRITE_TOOL_NAMES.has(toolCall.name)) {
    return res.status(400).json({ error: 'A valid write toolCall is required' });
  }
  try {
    const { target, before } = captureBefore(toolCall);
    const result = await executeWriteTool(toolCall, req.headers.authorization);
    const after = captureAfter(toolCall, before, result);
    const auditId = recordAssistantAction({
      user: req.user,
      action: toolCall.name,
      target,
      summary: describeWriteToolCall(toolCall.name, toolCall.arguments || {}).replace(/\?$/, ''),
      before,
      after,
    });
    res.json({ success: true, result, auditId });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Recent Atlas actions + undo. Admin-only, consistent with the write tools themselves
// (promotions/restock-all already require admin via their own routes).
router.get('/audit', requireRole('admin'), (req, res) => {
  res.json({ actions: listAssistantActions(req.query.limit) });
});

router.post('/audit/:id/undo', requireRole('admin'), (req, res) => {
  try {
    const result = undoAssistantAction(Number(req.params.id), req.user);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(err.status || 400).json({ success: false, error: err.message });
  }
});

export default router;
