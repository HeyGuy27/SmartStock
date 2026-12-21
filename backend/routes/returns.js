import { Router } from 'express';
import { validateBodyObject, validateString, validateNumber, firstError } from '../lib/validate.js';
import db from '../db/connection.js';

const router = Router();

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

// Real manual return entry — mirrors the simulator's own return-maturation code (simulation.js)
// exactly, including reusing its existing pending_refund_decisions maturity pipeline unchanged: a
// manually-created broken return matures into a decision the next time a simulator tick runs, same
// as a simulator-created one. Resellable returns log as 'Return' (already excluded from
// stockReconstruction.js's MANUAL_DELTA_ACTIONS to avoid double-counting against the returns table).
router.post('/', (req, res) => {
  const err = firstError(
    validateBodyObject(req.body),
    validateString(req.body?.skuId, 'skuId', { required: true, maxLength: 64 }),
    validateNumber(req.body?.quantity, 'quantity', { required: true, min: 1, max: 1_000_000, integer: true })
  );
  if (err) return res.status(400).json({ error: err });
  if (req.body.isBroken !== undefined && typeof req.body.isBroken !== 'boolean') {
    return res.status(400).json({ error: 'isBroken must be a boolean' });
  }
  const { skuId, quantity, isBroken } = req.body;
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(skuId);
  if (!product) {
    return res.status(404).json({ error: `Product ${skuId} not found` });
  }

  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty <= 0) {
    return res.status(400).json({ error: 'quantity must be a positive integer' });
  }

  const date = todayFromSimState();
  const broken = !!isBroken;

  let returnId;
  if (!broken) {
    const applyReturn = db.transaction(() => {
      db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(qty, skuId);
      const info = db.prepare(`
        INSERT INTO returns (sku_id, date, units_returned) VALUES (?, ?, ?)
      `).run(skuId, date, qty);
      returnId = info.lastInsertRowid;
    });
    applyReturn();

    logActivity({
      user: req.user,
      action: 'Return',
      item: product.name,
      sku: skuId,
      change: `+${qty}`,
    });
  } else {
    const decisionDate = new Date(new Date(`${date}T00:00:00Z`).getTime() + (2 + Math.floor(Math.random() * 6)) * 86400000)
      .toISOString().slice(0, 10);

    const applyReturn = db.transaction(() => {
      const info = db.prepare(`
        INSERT INTO returns (sku_id, date, units_returned, is_broken, refund_status)
        VALUES (?, ?, ?, 1, 'pending')
      `).run(skuId, date, qty);
      returnId = info.lastInsertRowid;
      db.prepare('INSERT INTO pending_refund_decisions (return_id, decision_date) VALUES (?, ?)').run(returnId, decisionDate);
    });
    applyReturn();

    logActivity({
      user: req.user,
      action: 'Refund Requested',
      item: product.name,
      sku: skuId,
      change: '0',
      reason: `${qty} unit(s) returned broken — supplier refund requested`,
    });
  }

  const updated = db.prepare('SELECT * FROM products WHERE id = ?').get(skuId);
  const returnRow = db.prepare('SELECT * FROM returns WHERE id = ?').get(returnId);
  res.status(201).json({ return: returnRow, product: updated });
});

export default router;
