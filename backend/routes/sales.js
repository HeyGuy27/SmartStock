import { Router } from 'express';
import { validateBodyObject, validateString, validateNumber, firstError } from '../lib/validate.js';
import db from '../db/connection.js';
import { isWeekend } from '../lib/demandForecast.js';

const router = Router();

router.get('/recent', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  const rows = db.prepare(`
    SELECT s.id, s.sku_id, p.name, p.img, s.date, s.units_sold, s.is_weekend, s.is_promotion
    FROM sales s
    JOIN products p ON p.id = s.sku_id
    WHERE s.units_sold > 0
    ORDER BY s.id DESC
    LIMIT ?
  `).all(limit);
  res.json(rows);
});

function todayFromSimState() {
  // Must use SELECT *, not "SELECT current_date FROM ..." — SQLite treats a bare, unquoted
  // current_date in a SELECT as the CURRENT_DATE keyword (today's real date), not this column.
  const state = db.prepare('SELECT * FROM simulation_state WHERE id = 1').get();
  return state?.current_date || new Date().toISOString().slice(0, 10);
}

function logActivity({ user, action, item, sku, change, reason }) {
  db.prepare(`
    INSERT INTO activity_logs (timestamp, user, emp_id, action, item, sku, change, device_id, reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    new Date().toISOString().replace('T', ' ').slice(0, 19),
    user.name,
    `EMP-${String(user.id).padStart(3, '0')}`,
    action, item, sku, change,
    'WEB-APP',
    reason || null
  );
}

// Real manual sale entry — the counterpart to the simulator's own sale-writing code, kept
// consistent with it so reconciliation/reporting can't tell a manual sale from a simulated one.
// The 'New Sale' activity log entry below is for audit-trail visibility only — it is deliberately NOT
// added to stockReconstruction.js's MANUAL_DELTA_ACTIONS, since the sales table itself is already
// summed directly by that reconciliation math; counting the log too would double-count.
router.post('/', (req, res) => {
  const err = firstError(
    validateBodyObject(req.body),
    validateString(req.body?.skuId, 'skuId', { required: true, maxLength: 64 }),
    validateNumber(req.body?.quantity, 'quantity', { required: true, min: 1, max: 1_000_000, integer: true }),
    validateNumber(req.body?.unitPrice, 'unitPrice', { min: 0.01, max: 10_000_000 })
  );
  if (err) return res.status(400).json({ error: err });
  const { skuId, quantity, unitPrice } = req.body;
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(skuId);
  if (!product) {
    return res.status(404).json({ error: `Product ${skuId} not found` });
  }

  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty <= 0) {
    return res.status(400).json({ error: 'quantity must be a positive integer' });
  }
  if (qty > product.stock) {
    return res.status(400).json({ error: `Only ${product.stock} unit(s) in stock` });
  }

  let override = null;
  if (unitPrice !== undefined) {
    override = Number(unitPrice);
    if (!Number.isFinite(override) || override <= 0) {
      return res.status(400).json({ error: 'unitPrice must be a positive number' });
    }
  }

  const date = todayFromSimState();
  const activePromo = db.prepare(`
    SELECT discount_pct FROM promotions
    WHERE sku_id = ? AND status = 'active' AND starts_on <= ? AND (ends_on IS NULL OR ends_on >= ?)
  `).get(skuId, date, date);

  const isPromotion = activePromo ? 1 : 0;
  const effectivePrice = override !== null
    ? override
    : (activePromo ? product.price * (1 - activePromo.discount_pct / 100) : product.price);

  const insertSale = db.prepare(`
    INSERT INTO sales (sku_id, date, units_sold, is_weekend, is_promotion, is_stockout, unit_price)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `);

  const recordSale = db.transaction(() => {
    insertSale.run(skuId, date, qty, isWeekend(date), isPromotion, effectivePrice);
    db.prepare(`
      UPDATE products SET stock = stock - ?, last_sold_date = ?, days_unsold = 0 WHERE id = ?
    `).run(qty, date, skuId);
  });
  recordSale();

  logActivity({
    user: req.user,
    action: 'New Sale',
    item: product.name,
    sku: skuId,
    change: `-${qty}`,
  });

  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(skuId);
  res.status(201).json({ date, unitsSold: qty, unitPrice: effectivePrice, isPromotion: !!isPromotion, product: updated });
});

export default router;
