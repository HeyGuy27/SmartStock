import { Router } from 'express';
import db from '../db/connection.js';
import { getReferenceDate } from '../lib/demandForecast.js';
import { getLeadTimeDays } from '../lib/leadTime.js';
import {
  getRecommendedRestockQty,
  getRecommendedRestockQtyBatch,
  staticFallbackTarget,
  fallbackExplanation,
} from '../lib/restockRecommendation.js';
import { requireRole } from '../middleware/auth.js';
import { validateBodyObject, validateString, validateNumber, firstError } from '../lib/validate.js';

const MAX_STOCK = 1_000_000;
const MAX_PRICE = 10_000_000;

const router = Router();

// No sales history yet (e.g. a freshly seeded DB) means there's nothing for the AI model to
// forecast from — fall back straight to the static formula rather than calling the AI service.
function fallbackRecommendation(product) {
  return {
    recommendedQty: staticFallbackTarget(product.threshold) - product.stock,
    leadTimeDays: getLeadTimeDays(product.category),
    usedFallback: true,
    explanation: fallbackExplanation(product),
  };
}

function logActivity({ user, action, item, sku, change, reason }) {
  db.prepare(`
    INSERT INTO activity_logs (timestamp, user, emp_id, action, item, sku, change, device_id, reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    new Date().toISOString().replace('T', ' ').slice(0, 19),
    user.name,
    `EMP-${String(user.id).padStart(3, '0')}`,
    action,
    item,
    sku,
    change,
    'WEB-APP',
    reason || null
  );
}

router.get('/', (req, res) => {
  const products = db.prepare('SELECT * FROM products ORDER BY id').all();
  res.json(products);
});

router.post('/', (req, res) => {
  const err = firstError(
    validateBodyObject(req.body),
    validateString(req.body?.id, 'id', { required: true, maxLength: 64 }),
    validateString(req.body?.name, 'name', { required: true, maxLength: 200 }),
    validateString(req.body?.category, 'category', { required: true, maxLength: 100 }),
    validateNumber(req.body?.price, 'price', { min: 0, max: MAX_PRICE }),
    validateNumber(req.body?.stock, 'stock', { min: 0, max: MAX_STOCK, integer: true }),
    validateNumber(req.body?.threshold, 'threshold', { min: 0, max: MAX_STOCK, integer: true }),
    validateString(req.body?.img, 'img', { maxLength: 500 }),
    validateString(req.body?.hebrewName, 'hebrewName', { maxLength: 200 })
  );
  if (err) return res.status(400).json({ error: err });
  const { id, name, category, price, stock, threshold, img, hebrewName } = req.body;

  if (!db.prepare('SELECT 1 FROM categories WHERE name = ?').get(category)) {
    return res.status(400).json({ error: `Category "${category}" does not exist` });
  }

  const existing = db.prepare('SELECT id FROM products WHERE id = ?').get(id);
  if (existing) {
    return res.status(409).json({ error: `Product ${id} already exists` });
  }

  db.prepare(`
    INSERT INTO products (id, name, category, price, stock, threshold, img, last_sold_date, days_unsold, revenue_potential, hebrew_name)
    VALUES (@id, @name, @category, @price, @stock, @threshold, @img, NULL, 0, 0, @hebrewName)
  `).run({
    id,
    name,
    category,
    price: Number(price) || 0,
    stock: Number(stock) || 0,
    threshold: Number(threshold) || 0,
    img: img || '📦',
    hebrewName: (typeof hebrewName === 'string' ? hebrewName.trim() : '') || null,
  });

  logActivity({
    user: req.user,
    action: 'Product Added',
    item: name,
    sku: id,
    change: `+${Number(stock) || 0}`,
  });

  // Ground-truth baseline for shrinkage detection (see backend/lib/shrinkageDetection.js) — every
  // product needs one, not just those present at migration time, or shrinkage detection silently
  // never works for products created after that point.
  db.prepare(`
    INSERT INTO stock_baselines (sku_id, baseline_date, baseline_stock, last_alert_gap)
    VALUES (?, ?, ?, 0)
  `).run(id, getReferenceDate() ?? new Date().toISOString().slice(0, 10), Number(stock) || 0);

  const created = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  res.status(201).json(created);
});

router.patch('/:id', (req, res) => {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);

  if (!existing) {
    return res.status(404).json({ error: `Product ${id} not found` });
  }

  const err = firstError(
    validateBodyObject(req.body),
    validateString(req.body?.name, 'name', { maxLength: 200 }),
    validateString(req.body?.category, 'category', { maxLength: 100 }),
    validateNumber(req.body?.price, 'price', { min: 0, max: MAX_PRICE }),
    validateNumber(req.body?.stock, 'stock', { min: 0, max: MAX_STOCK, integer: true }),
    validateNumber(req.body?.threshold, 'threshold', { min: 0, max: MAX_STOCK, integer: true }),
    validateString(req.body?.img, 'img', { maxLength: 500 }),
    validateString(req.body?.hebrewName, 'hebrewName', { maxLength: 200 }),
    validateString(req.body?.decreaseReason, 'decreaseReason', { maxLength: 50 }),
    validateString(req.body?.decreaseNote, 'decreaseNote', { maxLength: 500 })
  );
  if (err) return res.status(400).json({ error: err });

  // Whitelist editable fields — never spread the raw body into the row (mass assignment
  // would let a client rewrite id/cost/revenue fields).
  const { hebrewName } = req.body;
  const rest = {};
  for (const field of ['name', 'category', 'price', 'stock', 'threshold', 'img']) {
    if (req.body[field] !== undefined) {
      rest[field] = ['price', 'stock', 'threshold'].includes(field) ? Number(req.body[field]) : req.body[field];
    }
  }
  const updated = {
    ...existing,
    ...rest,
    hebrew_name: hebrewName !== undefined
      ? (typeof hebrewName === 'string' ? hebrewName.trim() : '') || null
      : existing.hebrew_name,
  };

  if (!db.prepare('SELECT 1 FROM categories WHERE name = ?').get(updated.category)) {
    return res.status(400).json({ error: `Category "${updated.category}" does not exist` });
  }

  db.prepare(`
    UPDATE products
    SET name = @name, category = @category, price = @price, stock = @stock,
        threshold = @threshold, img = @img, last_sold_date = @last_sold_date,
        days_unsold = @days_unsold, revenue_potential = @revenue_potential, hebrew_name = @hebrew_name
    WHERE id = @id
  `).run(updated);

  if (typeof req.body.stock === 'number' && req.body.stock !== existing.stock) {
    const delta = req.body.stock - existing.stock;
    // 'Reported Missing' is deliberately excluded from stockReconstruction.js's
    // MANUAL_DELTA_ACTIONS, so a decrease tagged this way flows through as a genuine unexplained
    // gap that the shrinkage detector picks up on its own — instead of masking it the way a plain
    // 'Inventory Update' would.
    const action = delta > 0
      ? 'Restock'
      : (req.body.decreaseReason === 'missing' ? 'Reported Missing' : 'Inventory Update');
    logActivity({
      user: req.user,
      action,
      item: existing.name,
      sku: id,
      change: delta > 0 ? `+${delta}` : `${delta}`,
      reason: delta < 0 ? (req.body.decreaseNote || null) : null,
    });
  }

  const result = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  res.json(result);
});

// AI-driven single-product restock: sizes the reorder to cover predicted demand over the
// product's lead time (see backend/lib/restockRecommendation.js), replacing the old flat
// threshold+5+10% formula that used to live client-side in Inventory.jsx.
router.post('/:id/restock', async (req, res) => {
  const { id } = req.params;
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!product) return res.status(404).json({ error: `Product ${id} not found` });

  const referenceDate = getReferenceDate();
  const rec = referenceDate
    ? await getRecommendedRestockQty(product, referenceDate)
    : fallbackRecommendation(product);

  const restockAmount = Math.max(1, rec.recommendedQty);
  const newStock = product.stock + restockAmount;
  db.prepare('UPDATE products SET stock = ? WHERE id = ?').run(newStock, id);

  logActivity({
    user: req.user,
    action: 'Restock',
    item: product.name,
    sku: id,
    change: `+${restockAmount}`,
  });

  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  res.json({
    ...updated,
    restockMeta: { recommendedQty: restockAmount, leadTimeDays: rec.leadTimeDays, usedFallback: rec.usedFallback, explanation: rec.explanation ?? null },
  });
});

// AI-driven bulk restock: one batched AI call across every below-threshold product (not one
// call per product), then a single fast synchronous transaction applies all the results —
// replaces the old per-item flat formula that used to live client-side in App.jsx.
router.post('/restock-all', requireRole('admin'), async (req, res) => {
  const products = db.prepare('SELECT * FROM products WHERE stock < threshold').all();
  if (products.length === 0) return res.json([]);

  const referenceDate = getReferenceDate();
  const recMap = referenceDate
    ? await getRecommendedRestockQtyBatch(products, referenceDate)
    : new Map(products.map((p) => [p.id, fallbackRecommendation(p)]));

  const results = [];
  const applyRestocks = db.transaction(() => {
    for (const p of products) {
      const rec = recMap.get(p.id);
      const restockAmount = Math.max(1, rec.recommendedQty);
      const newStock = p.stock + restockAmount;
      db.prepare('UPDATE products SET stock = ? WHERE id = ?').run(newStock, p.id);
      results.push({
        id: p.id,
        name: p.name,
        category: p.category,
        img: p.img,
        price: p.price,
        orderQty: restockAmount,
        leadTimeDays: rec.leadTimeDays,
        usedFallback: rec.usedFallback,
        explanation: rec.explanation ?? null,
        newStock,
      });
    }
  });
  applyRestocks();

  results.forEach((r) => {
    logActivity({ user: req.user, action: 'Restock', item: r.name, sku: r.id, change: `+${r.orderQty}` });
  });

  res.json(results);
});

// Six tables carry a real FK to products(id): sales, returns (transitively also
// pending_refund_decisions via returns.id), pending_returns, alerts, promotions, and
// stock_baselines — the last of which every product has, created at product-creation time. SQLite
// enforces these immediately (foreign_keys = ON, no ON DELETE CASCADE — adding that would need a
// full table rebuild on a live populated DB, which this codebase's migrations deliberately avoid),
// so a naive `DELETE FROM products` fails for essentially every product. This is a deliberate
// hard-delete of that SKU's full transactional history — there's no equivalent of category
// delete's "reassign to Uncategorized" for a product's own sales/returns rows.
const deleteProductCascade = db.transaction((skuId) => {
  db.prepare('DELETE FROM pending_refund_decisions WHERE return_id IN (SELECT id FROM returns WHERE sku_id = ?)').run(skuId);
  db.prepare('DELETE FROM returns WHERE sku_id = ?').run(skuId);
  db.prepare('DELETE FROM pending_returns WHERE sku_id = ?').run(skuId);
  db.prepare('DELETE FROM sales WHERE sku_id = ?').run(skuId);
  db.prepare('DELETE FROM alerts WHERE sku_id = ?').run(skuId);
  db.prepare('DELETE FROM promotions WHERE sku_id = ?').run(skuId);
  db.prepare('DELETE FROM stock_baselines WHERE sku_id = ?').run(skuId);
  db.prepare('DELETE FROM products WHERE id = ?').run(skuId);
});

router.delete('/:id', requireRole('admin'), (req, res) => {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);

  if (!existing) {
    return res.status(404).json({ error: `Product ${id} not found` });
  }

  deleteProductCascade(id);

  logActivity({
    user: req.user,
    action: 'Product Removed',
    item: existing.name,
    sku: id,
    change: `-${existing.stock}`,
  });

  res.status(204).send();
});

export default router;
