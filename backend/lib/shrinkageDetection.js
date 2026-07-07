// Theft/shrinkage detection: compares each product's expected stock (reconstructed purely from
// its ledger since baseline) against its actual live stock. A nonzero gap means stock disappeared
// through a path the ledger can't see — see backend/simulation.js's 'Shrinkage' action, which is
// deliberately excluded from stockReconstruction.js's MANUAL_DELTA_ACTIONS so this is genuine
// arithmetic, not a disguised lookup of the same event.
import db from '../db/connection.js';
import { computeShrinkageMap } from './stockReconstruction.js';

export const SHRINKAGE_ALERT_THRESHOLD_UNITS = 3;
export const SHRINKAGE_SEVERITY_HIGH_UNITS = 10;
export const SHRINKAGE_SEVERITY_MEDIUM_UNITS = 5;

function severityFor(absGap) {
  if (absGap >= SHRINKAGE_SEVERITY_HIGH_UNITS) return 'high';
  if (absGap >= SHRINKAGE_SEVERITY_MEDIUM_UNITS) return 'medium';
  return 'low';
}

const insertAlert = db.prepare(`
  INSERT OR IGNORE INTO alerts (type, severity, sku_id, message, detail, created_at, is_read)
  VALUES ('shrinkage', ?, ?, ?, ?, ?, 0)
`);
const updateLastAlertGap = db.prepare('UPDATE stock_baselines SET last_alert_gap = ? WHERE sku_id = ?');
const getProductName = db.prepare('SELECT name FROM products WHERE id = ?');

// Runs the reconciliation for every product and raises/escalates a 'shrinkage' alert for any
// product whose unexplained loss has grown since the last time it was alerted on — gaps here are
// monotonically non-decreasing (nothing in the ledger formula can "heal" a loss), so re-alerting
// only on growth avoids spamming the same discovered loss every single tick.
export function runShrinkageDetection(simDate) {
  const shrinkageMap = computeShrinkageMap();
  let found = 0;

  for (const [skuId, { expectedStock, currentStock, gap }] of shrinkageMap) {
    const absGap = Math.abs(gap);
    if (gap >= 0 || absGap < SHRINKAGE_ALERT_THRESHOLD_UNITS) continue;

    const baseline = db.prepare('SELECT last_alert_gap FROM stock_baselines WHERE sku_id = ?').get(skuId);
    const lastAlertGap = Math.abs(baseline?.last_alert_gap ?? 0);
    if (absGap <= lastAlertGap) continue;

    const product = getProductName.get(skuId);
    const detail = JSON.stringify({
      expectedStock,
      currentStock,
      gap: Math.round(gap * 100) / 100,
    });
    const message = `${product?.name ?? skuId} is missing ${absGap} unit${absGap === 1 ? '' : 's'} unaccounted for by sales, returns, or restocks`;

    insertAlert.run(severityFor(absGap), skuId, message, detail, simDate);
    updateLastAlertGap.run(gap, skuId);
    found += 1;
  }

  return found;
}
