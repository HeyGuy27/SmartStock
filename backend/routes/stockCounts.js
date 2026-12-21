import { Router } from 'express';
import { validateBodyObject, validateString, firstError } from '../lib/validate.js';
import db from '../db/connection.js';
import { getReferenceDate } from '../lib/demandForecast.js';
import { severityFor } from '../lib/shrinkageDetection.js';

const router = Router();

// Same reason as backend/routes/inventory.js's own logActivity: manual/admin actions taken
// through the live web app stamp real wall-clock time, unlike the simulator's own actions which
// stamp the in-game simDate.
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

const insertAlert = db.prepare(`
  INSERT OR IGNORE INTO alerts (type, severity, sku_id, message, detail, created_at, is_read)
  VALUES ('shrinkage', ?, ?, ?, ?, ?, 0)
`);

const resetBaseline = db.prepare(`
  UPDATE stock_baselines SET baseline_date = ?, baseline_stock = ?, last_alert_gap = 0 WHERE sku_id = ?
`);

// A physical count is stronger evidence than the statistical reconciliation job (it's ground
// truth, not inference) — a batch of counted quantities is reconciled against live products.stock
// right here, with shortages immediately raising a shrinkage alert (no need to wait for
// runShrinkageDetection()'s next tick, and no minimum-gap noise gate — a confirmed 1-unit loss is
// still a real, confirmed loss).
router.post('/', (req, res) => {
  const err = firstError(validateBodyObject(req.body), validateString(req.body?.note, 'note', { maxLength: 500 }));
  if (err) return res.status(400).json({ error: err });
  const { counts, note } = req.body;
  if (!Array.isArray(counts) || counts.length === 0 || counts.length > 500) {
    return res.status(400).json({ error: 'counts (non-empty array, max 500) is required' });
  }
  for (const entry of counts) {
    if (!entry || typeof entry.sku !== 'string' || !entry.sku || entry.sku.length > 64 ||
        !Number.isInteger(Number(entry.countedStock)) || Number(entry.countedStock) < 0 || Number(entry.countedStock) > 1_000_000) {
      return res.status(400).json({ error: 'each count needs a sku and countedStock (integer 0..1000000)' });
    }
  }

  // Must use SELECT *, not "SELECT current_date FROM ..." — SQLite treats a bare, unquoted
  // current_date in a SELECT as the CURRENT_DATE keyword (today's real date), not this column.
  const simState = db.prepare('SELECT * FROM simulation_state WHERE id = 1').get();
  const simDate = simState?.current_date;
  const baselineDate = getReferenceDate() ?? new Date().toISOString().slice(0, 10);
  const trimmedNote = typeof note === 'string' ? note.trim() : '';

  const verified = [];
  const shortages = [];
  const overages = [];

  const applyCounts = db.transaction(() => {
    for (const { sku, countedStock } of counts) {
      const product = db.prepare('SELECT id, name, stock FROM products WHERE id = ?').get(sku);
      if (!product) continue;

      const counted = Number(countedStock);
      if (!Number.isFinite(counted) || counted < 0) continue;

      const prior = product.stock;

      if (counted < prior) {
        const gap = prior - counted;
        const severity = severityFor(gap);
        db.prepare('UPDATE products SET stock = ? WHERE id = ?').run(counted, sku);
        logActivity({
          user: req.user,
          action: 'Reported Missing',
          item: product.name,
          sku,
          change: `-${gap}`,
          reason: trimmedNote || 'Missing stock found during count',
        });
        if (simDate) {
          const detail = JSON.stringify({ expectedStock: prior, currentStock: counted, gap: -gap });
          const message = `${product.name} is missing ${gap} unit${gap === 1 ? '' : 's'} — confirmed by physical stock count`;
          insertAlert.run(severity, sku, message, detail, simDate);
        }
        resetBaseline.run(baselineDate, counted, sku);
        shortages.push({ sku, name: product.name, priorStock: prior, countedStock: counted, gap, severity });
      } else if (counted > prior) {
        const gap = counted - prior;
        db.prepare('UPDATE products SET stock = ? WHERE id = ?').run(counted, sku);
        logActivity({
          user: req.user,
          action: 'Inventory Update',
          item: product.name,
          sku,
          change: `+${gap}`,
          reason: trimmedNote || 'Extra stock found during count',
        });
        resetBaseline.run(baselineDate, counted, sku);
        overages.push({ sku, name: product.name, priorStock: prior, countedStock: counted, gap });
      } else {
        logActivity({
          user: req.user,
          action: 'Stock Count',
          item: product.name,
          sku,
          change: '0',
          reason: trimmedNote || 'Stock count matched system records',
        });
        resetBaseline.run(baselineDate, counted, sku);
        verified.push({ sku, name: product.name });
      }
    }
  });

  applyCounts();

  res.json({ verified, shortages, overages });
});

export default router;
