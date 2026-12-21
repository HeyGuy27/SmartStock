import { Router } from 'express';
import { validateBodyObject, validateString, validateStringArray, firstError } from '../lib/validate.js';
import db from '../db/connection.js';
import { requireRole } from '../middleware/auth.js';
import { getReferenceDate, computeForecastsForProducts } from '../lib/demandForecast.js';

const router = Router();

// Every route here is admin-only — the Promotions page itself is hidden from the worker sidebar,
// and Atlas (which could otherwise reach these via its own apply_promotion/end_promotion tools) is
// admin-only too, so there's no legitimate worker path to any of this, including the read.
router.use(requireRole('admin'));

function todayFromSimState() {
  // Must use SELECT *, not "SELECT current_date FROM ..." — SQLite treats a bare, unquoted
  // current_date in a SELECT as the CURRENT_DATE keyword (today's real date), not this column.
  const state = db.prepare('SELECT * FROM simulation_state WHERE id = 1').get();
  return state?.current_date || new Date().toISOString().slice(0, 10);
}

// Sizes the clearance discount off the AI model's own predicted sell-through pace, not just how
// long a product has already sat unsold. `daysOfStockLeft` (from computeForecastsForProducts) is
// "at the model's predicted rate, how many days to sell what's left" — null means the model
// predicts ~0 sales next week, i.e. it won't move on its own at all without a push, which is the
// most urgent case, not the least (a plain 0 would sort backwards). A declining trend already
// shows up here too, since it drags dailyPredicted down and daysOfStockLeft up — no need to also
// branch on `trend` separately.
function sizeClearanceDiscount(daysOfStockLeft) {
  if (daysOfStockLeft == null || daysOfStockLeft > 180) return 30;
  if (daysOfStockLeft > 90) return 25;
  if (daysOfStockLeft > 45) return 15;
  return 10;
}

// Every campaign (active + ended), each annotated with real uses/revenue/performance computed
// from sales rows recorded while that campaign's discount was actually live.
router.get('/', (req, res) => {
  const today = todayFromSimState();
  const rows = db.prepare(`
    SELECT pr.*, p.name as product_name, p.category as category
    FROM promotions pr JOIN products p ON p.id = pr.sku_id
    ORDER BY pr.created_at DESC
  `).all();

  const campaigns = rows.map((r) => {
    const salesDuring = db.prepare(`
      SELECT date, units_sold, unit_price
      FROM sales WHERE sku_id = ? AND date >= ? AND date <= ?
      ORDER BY date ASC
    `).all(r.sku_id, r.starts_on, r.ends_on || today);

    const uses = salesDuring.reduce((sum, d) => sum + d.units_sold, 0);
    const revenue = salesDuring.reduce((sum, d) => sum + d.units_sold * (d.unit_price ?? 0), 0);

    const bucketCount = 4;
    const chunkSize = Math.max(1, Math.ceil(salesDuring.length / bucketCount));
    const performance = [];
    for (let i = 0; i < bucketCount; i++) {
      const chunk = salesDuring.slice(i * chunkSize, (i + 1) * chunkSize);
      performance.push({ value: chunk.reduce((s, d) => s + d.units_sold, 0) });
    }

    return {
      id: r.id,
      displayId: `PRM-${String(r.id).padStart(3, '0')}`,
      name: r.campaign_name,
      category: r.category,
      productName: r.product_name,
      sku: r.sku_id,
      discount: `${r.discount_pct}%`,
      start: r.starts_on,
      end: r.ends_on || '—',
      status: r.status,
      uses,
      revenue: Math.round(revenue),
      performance,
    };
  });

  const activePromotions = campaigns.filter((c) => c.status === 'active').length;
  const promotionRevenue = campaigns.reduce((sum, c) => sum + c.revenue, 0);

  const deadStockDays = db.prepare('SELECT dead_stock_days FROM app_settings WHERE id = 1').get()?.dead_stock_days ?? 90;
  const deadStockRiskRow = db.prepare(`
    SELECT COALESCE(SUM(p.stock * p.price), 0) as value
    FROM products p
    WHERE p.days_unsold >= ?
      AND p.id NOT IN (SELECT sku_id FROM promotions WHERE status = 'active')
  `).get(deadStockDays);

  res.json({
    campaigns,
    summary: {
      activePromotions,
      promotionRevenue: Math.round(promotionRevenue),
      deadStockRiskValue: Math.round(deadStockRiskRow.value),
    },
  });
});

// Real AI-driven clearance suggestions for the Promotions page — was previously computed entirely
// client-side (a flat 15%/20% ternary off days-unsold alone, no model involved despite being
// labeled "AI recommendations"). Same 60-day candidacy threshold the page already used; what's new
// is the discount SIZE, now driven by the trained demand-forecast model's own predicted
// sell-through pace (see sizeClearanceDiscount above) instead of a hardcoded split.
router.get('/ai-recommendations', async (req, res) => {
  const candidates = db.prepare(`
    SELECT id, name, category, price, stock, threshold, days_unsold
    FROM products
    WHERE days_unsold > 60
      AND id NOT IN (SELECT sku_id FROM promotions WHERE status = 'active')
    ORDER BY days_unsold DESC
  `).all();

  if (candidates.length === 0) return res.json({ recommendations: [] });

  const referenceDate = getReferenceDate();
  if (!referenceDate) return res.json({ recommendations: [] });

  let forecasts;
  try {
    forecasts = await computeForecastsForProducts(candidates, referenceDate);
  } catch (err) {
    // AI service down/unreachable — no silent fake data; the frontend falls back to its own
    // heuristic (see Promotions.jsx) rather than showing recommendations that look AI-driven but
    // aren't.
    return res.status(502).json({ error: err.message });
  }

  const recommendations = candidates.map((c, i) => {
    const f = forecasts[i];
    const discountPct = sizeClearanceDiscount(f.daysOfStockLeft);
    return {
      id: c.id,
      product: c.name,
      daysUnsold: c.days_unsold,
      suggestDiscount: `${discountPct}%`,
      clearUnits: c.stock,
      revenuePotential: Math.round(c.stock * c.price * (1 - discountPct / 100)),
      predictedNext7: f.predictedNext7,
      daysOfStockLeft: f.daysOfStockLeft,
      trend: f.trend,
    };
  });

  res.json({ recommendations });
});

// Creates one promotions row per SKU (sharing campaignName/created_at). Replaces any existing
// active promo on that SKU rather than stacking — one discount per product at a time.
router.post('/apply', (req, res) => {
  const err = firstError(
    validateBodyObject(req.body),
    validateStringArray(req.body?.skus, 'skus', { required: true, maxItems: 500, maxLength: 64 }),
    validateString(req.body?.campaignName, 'campaignName', { maxLength: 200 }),
    validateString(req.body?.endsOn, 'endsOn', { maxLength: 10 }),
    validateString(req.body?.source, 'source', { maxLength: 50 })
  );
  if (err) return res.status(400).json({ error: err });
  if (req.body.endsOn !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(req.body.endsOn)) {
    return res.status(400).json({ error: 'endsOn must be a YYYY-MM-DD date' });
  }
  const { skus, campaignName, discountPct, endsOn, source } = req.body;
  const pct = Number(discountPct);
  if (!pct || pct <= 0 || pct >= 100) return res.status(400).json({ error: 'discountPct must be between 0 and 100' });

  const today = todayFromSimState();
  const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const insert = db.prepare(`
    INSERT INTO promotions (campaign_name, sku_id, discount_pct, starts_on, ends_on, status, source, created_at)
    VALUES (?, ?, ?, ?, ?, 'active', ?, ?)
  `);
  const endPriorActive = db.prepare(`UPDATE promotions SET status = 'ended', ends_on = COALESCE(ends_on, ?) WHERE sku_id = ? AND status = 'active'`);

  const createdIds = db.transaction(() => {
    const ids = [];
    for (const sku of skus) {
      const product = db.prepare('SELECT id, name FROM products WHERE id = ?').get(sku);
      if (!product) continue;
      endPriorActive.run(today, sku);
      const info = insert.run(campaignName || `${product.name} Promotion`, sku, pct, today, endsOn || null, source || 'manual', nowIso);
      ids.push(info.lastInsertRowid);
    }
    return ids;
  })();

  res.status(201).json({ createdIds });
});

// Ends one campaign row early.
router.post('/:id/end', (req, res) => {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM promotions WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: `Promotion ${id} not found` });

  const today = todayFromSimState();
  db.prepare(`UPDATE promotions SET status = 'ended', ends_on = ? WHERE id = ?`).run(today, id);
  const updated = db.prepare('SELECT * FROM promotions WHERE id = ?').get(id);
  res.json(updated);
});

// Reactivates a previously-ended campaign row. Blocked (409) if the same SKU already has a
// different active promotion, since only one discount per product can be active at a time
// (see /apply's supersede logic) — reactivating here would otherwise silently create a second
// active row for that SKU. Clears ends_on since the old end date was just "the day it got
// manually ended," not a real planned expiry anymore.
router.post('/:id/reactivate', (req, res) => {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM promotions WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: `Promotion ${id} not found` });
  if (existing.status === 'active') return res.status(400).json({ error: 'Promotion is already active' });

  const conflicting = db.prepare(`SELECT id FROM promotions WHERE sku_id = ? AND status = 'active' AND id != ?`).get(existing.sku_id, id);
  if (conflicting) return res.status(409).json({ error: 'This product already has a different active promotion — end it first' });

  db.prepare(`UPDATE promotions SET status = 'active', ends_on = NULL WHERE id = ?`).run(id);
  const updated = db.prepare('SELECT * FROM promotions WHERE id = ?').get(id);
  res.json(updated);
});

// Permanently removes a campaign row, regardless of status.
router.delete('/:id', (req, res) => {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM promotions WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: `Promotion ${id} not found` });

  db.prepare('DELETE FROM promotions WHERE id = ?').run(id);
  res.status(204).send();
});

export default router;
