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
import { parseCsv } from '../lib/csv.js';
import { createPurchaseOrder } from '../lib/purchaseOrders.js';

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

// CSV import: upsert products by SKU from a CSV document sent as JSON { csv: "..." }
// (no multipart / new dependency; the 2mb JSON body cap applies, plus the caps below).
// Header row required: sku,name,category,price,stock,threshold[,hebrewName] — any order,
// case-insensitive. Permissions match product creation (any authenticated user).
//
// Partial success by design: every row is validated first, valid rows are applied in one
// transaction, invalid rows are skipped and reported with their row number and reason —
// a shop importing a real catalog fixes the handful of bad rows instead of losing the
// whole file to one typo. A SKU repeated within the file is an error on the later rows
// (ambiguous which values should win), never a silent last-wins.
const MAX_IMPORT_ROWS = 1000;
const MAX_IMPORT_CHARS = 1_000_000;
const IMPORT_COLUMNS = {
  sku: 'sku',
  name: 'name',
  category: 'category',
  price: 'price',
  stock: 'stock',
  threshold: 'threshold',
  hebrewname: 'hebrewName',
  hebrew_name: 'hebrewName',
};
const REQUIRED_IMPORT_COLUMNS = ['sku', 'name', 'category', 'price', 'stock', 'threshold'];

router.post('/import', (req, res) => {
  const err = firstError(
    validateBodyObject(req.body),
    validateString(req.body?.csv, 'csv', { required: true, maxLength: MAX_IMPORT_CHARS })
  );
  if (err) return res.status(400).json({ error: err });

  let rows;
  try {
    rows = parseCsv(req.body.csv);
  } catch (e) {
    return res.status(400).json({ error: `Could not parse CSV: ${e.message}` });
  }
  // Drop fully blank lines (common at end of spreadsheet exports).
  rows = rows.filter((r) => r.some((c) => c.trim() !== ''));
  if (rows.length === 0) return res.status(400).json({ error: 'CSV is empty' });

  const header = rows[0].map((h) => IMPORT_COLUMNS[h.trim().toLowerCase()] || null);
  const unknown = rows[0].filter((h, i) => !header[i] && h.trim() !== '');
  if (unknown.length > 0) {
    return res.status(400).json({ error: `Unknown column(s): ${unknown.join(', ')}. Expected: sku,name,category,price,stock,threshold,hebrewName` });
  }
  const missing = REQUIRED_IMPORT_COLUMNS.filter((c) => !header.includes(c));
  if (missing.length > 0) {
    return res.status(400).json({ error: `Missing required column(s): ${missing.join(', ')}` });
  }
  if (new Set(header.filter(Boolean)).size !== header.filter(Boolean).length) {
    return res.status(400).json({ error: 'Duplicate column in header row' });
  }

  const dataRows = rows.slice(1);
  if (dataRows.length === 0) return res.status(400).json({ error: 'CSV has a header but no data rows' });
  if (dataRows.length > MAX_IMPORT_ROWS) {
    return res.status(400).json({ error: `Too many rows: ${dataRows.length} (max ${MAX_IMPORT_ROWS} per import)` });
  }

  const categories = new Set(db.prepare('SELECT name FROM categories').all().map((c) => c.name));
  const errors = [];
  const valid = [];
  const seenSkuRow = new Map();

  dataRows.forEach((cells, idx) => {
    const rowNumber = idx + 2; // header is spreadsheet row 1
    const rec = {};
    header.forEach((col, i) => {
      if (col) rec[col] = (cells[i] ?? '').trim();
    });
    const fail = (error) => errors.push({ row: rowNumber, sku: rec.sku || null, error });

    if (cells.length > header.length) return fail(`Expected ${header.length} fields, got ${cells.length}`);
    const rowErr = firstError(
      validateString(rec.sku, 'sku', { required: true, maxLength: 64 }),
      validateString(rec.name, 'name', { required: true, maxLength: 200 }),
      validateString(rec.category, 'category', { required: true, maxLength: 100 }),
      validateNumber(rec.price, 'price', { required: true, min: 0, max: MAX_PRICE }),
      validateNumber(rec.stock, 'stock', { required: true, min: 0, max: MAX_STOCK, integer: true }),
      validateNumber(rec.threshold, 'threshold', { required: true, min: 0, max: MAX_STOCK, integer: true }),
      validateString(rec.hebrewName, 'hebrewName', { maxLength: 200 })
    );
    if (rowErr) return fail(rowErr);
    if (!categories.has(rec.category)) return fail(`Category "${rec.category}" does not exist`);
    if (seenSkuRow.has(rec.sku)) {
      return fail(`Duplicate SKU "${rec.sku}" in file (first occurrence at row ${seenSkuRow.get(rec.sku)})`);
    }
    seenSkuRow.set(rec.sku, rowNumber);
    valid.push({
      row: rowNumber,
      sku: rec.sku,
      name: rec.name,
      category: rec.category,
      price: Number(rec.price),
      stock: Number(rec.stock),
      threshold: Number(rec.threshold),
      // undefined = column absent (keep existing value on update); '' = clear it.
      hebrewName: header.includes('hebrewName') ? (rec.hebrewName || null) : undefined,
    });
  });

  let created = 0;
  let updated = 0;
  const applyAll = db.transaction((items) => {
    for (const item of items) {
      const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(item.sku);
      if (!existing) {
        db.prepare(`
          INSERT INTO products (id, name, category, price, stock, threshold, img, last_sold_date, days_unsold, revenue_potential, hebrew_name)
          VALUES (@sku, @name, @category, @price, @stock, @threshold, '📦', NULL, 0, 0, @hebrewName)
        `).run({ ...item, hebrewName: item.hebrewName ?? null });
        // Same shrinkage baseline as single-product creation.
        db.prepare(`
          INSERT INTO stock_baselines (sku_id, baseline_date, baseline_stock, last_alert_gap)
          VALUES (?, ?, ?, 0)
        `).run(item.sku, getReferenceDate() ?? new Date().toISOString().slice(0, 10), item.stock);
        logActivity({ user: req.user, action: 'Product Added', item: item.name, sku: item.sku, change: `+${item.stock}`, reason: 'CSV import' });
        created += 1;
      } else {
        db.prepare(`
          UPDATE products
          SET name = @name, category = @category, price = @price, stock = @stock,
              threshold = @threshold, hebrew_name = @hebrewName
          WHERE id = @sku
        `).run({ ...item, hebrewName: item.hebrewName === undefined ? existing.hebrew_name : item.hebrewName });
        // Log the stock delta as a manual 'Inventory Update' so shrinkage reconstruction
        // treats the imported count as explained, not as an unexplained gap.
        const delta = item.stock - existing.stock;
        if (delta !== 0) {
          logActivity({
            user: req.user,
            action: 'Inventory Update',
            item: item.name,
            sku: item.sku,
            change: delta > 0 ? `+${delta}` : `${delta}`,
            reason: 'CSV import',
          });
        }
        updated += 1;
      }
    }
  });
  applyAll(valid);

  res.json({
    totalRows: dataRows.length,
    created,
    updated,
    failed: errors.length,
    errors,
  });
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

// Restock mode: default (no body / mode 'instant') adds stock immediately — Atlas's
// trigger_restock tool and the simulator depend on that. The UI instead sends
// { mode: 'purchase-order' } so the AI-sized quantity becomes a real purchase order
// and stock only moves when that order is received (see lib/purchaseOrders.js).
function parseRestockMode(req, res) {
  const mode = req.body?.mode;
  if (mode === undefined || mode === null || mode === 'instant') return 'instant';
  if (mode === 'purchase-order') return 'purchase-order';
  res.status(400).json({ error: "mode must be 'instant' or 'purchase-order'" });
  return null;
}

// AI-driven single-product restock: sizes the reorder to cover predicted demand over the
// product's lead time (see backend/lib/restockRecommendation.js), replacing the old flat
// threshold+5+10% formula that used to live client-side in Inventory.jsx.
router.post('/:id/restock', async (req, res) => {
  const { id } = req.params;
  const mode = parseRestockMode(req, res);
  if (!mode) return;
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!product) return res.status(404).json({ error: `Product ${id} not found` });

  const referenceDate = getReferenceDate();
  const rec = referenceDate
    ? await getRecommendedRestockQty(product, referenceDate)
    : fallbackRecommendation(product);

  const restockAmount = Math.max(1, rec.recommendedQty);
  const restockMeta = { recommendedQty: restockAmount, leadTimeDays: rec.leadTimeDays, usedFallback: rec.usedFallback, explanation: rec.explanation ?? null };

  if (mode === 'purchase-order') {
    const { order, warning } = createPurchaseOrder(
      { items: [{ sku: id, qty: restockAmount }], note: 'Smart restock recommendation' },
      req.user,
    );
    return res.status(201).json({ ...product, restockMeta, purchaseOrder: order, warning });
  }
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
  res.json({ ...updated, restockMeta });
});

// AI-driven bulk restock: one batched AI call across every below-threshold product (not one
// call per product), then a single fast synchronous transaction applies all the results —
// replaces the old per-item flat formula that used to live client-side in App.jsx.
router.post('/restock-all', requireRole('admin'), async (req, res) => {
  const mode = parseRestockMode(req, res);
  if (!mode) return;
  const products = db.prepare('SELECT * FROM products WHERE stock < threshold').all();
  if (products.length === 0) {
    return mode === 'purchase-order'
      ? res.json({ purchaseOrder: null, items: [], warning: null })
      : res.json([]);
  }

  const referenceDate = getReferenceDate();
  const recMap = referenceDate
    ? await getRecommendedRestockQtyBatch(products, referenceDate)
    : new Map(products.map((p) => [p.id, fallbackRecommendation(p)]));

  const results = products.map((p) => {
    const rec = recMap.get(p.id);
    const restockAmount = Math.max(1, rec.recommendedQty);
    return {
      id: p.id,
      name: p.name,
      category: p.category,
      img: p.img,
      price: p.price,
      orderQty: restockAmount,
      leadTimeDays: rec.leadTimeDays,
      usedFallback: rec.usedFallback,
      explanation: rec.explanation ?? null,
      // In purchase-order mode stock has not moved yet, so newStock stays current.
      newStock: mode === 'purchase-order' ? p.stock : p.stock + restockAmount,
    };
  });

  if (mode === 'purchase-order') {
    // One PO for the whole restock run (there is no supplier entity to split by —
    // the old client-side supplier grouping was cosmetic).
    const { order, warning } = createPurchaseOrder(
      {
        items: results.map((r) => ({ sku: r.id, qty: r.orderQty })),
        note: 'Smart restock recommendation (all low-stock products)',
      },
      req.user,
    );
    return res.status(201).json({ purchaseOrder: order, items: results, warning });
  }

  const applyRestocks = db.transaction(() => {
    for (const r of results) {
      db.prepare('UPDATE products SET stock = ? WHERE id = ?').run(r.newStock, r.id);
    }
  });
  applyRestocks();

  results.forEach((r) => {
    logActivity({ user: req.user, action: 'Restock', item: r.name, sku: r.id, change: `+${r.orderQty}` });
  });

  res.json(results);
});

// Seven tables carry a real FK to products(id): sales, returns (transitively also
// pending_refund_decisions via returns.id), pending_returns, alerts, promotions,
// purchase_order_items, and stock_baselines — the last of which every product has, created at product-creation time. SQLite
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
  db.prepare('DELETE FROM purchase_order_items WHERE sku = ?').run(skuId);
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
