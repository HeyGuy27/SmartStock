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

export function severityFor(absGap) {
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

const resetBaseline = db.prepare(`
  UPDATE stock_baselines SET baseline_date = ?, baseline_stock = ?, last_alert_gap = 0 WHERE sku_id = ?
`);

// A real physical/RFID cycle count doesn't just detect loss — it settles accounts. Unlike
// runShrinkageDetection() (which runs every tick but never resets stock_baselines, so the
// reconciliation window grows forever), this resets every product's baseline to its now-confirmed
// live stock, and has no minimum-gap noise gate: a confirmed count is confirmed regardless of size,
// so small losses get caught immediately instead of waiting to compound past
// SHRINKAGE_ALERT_THRESHOLD_UNITS.
export function runAutomatedCycleCount(simDate) {
  const shrinkageMap = computeShrinkageMap();
  const shortages = [];
  const overages = [];

  for (const [skuId, { expectedStock, currentStock, gap }] of shrinkageMap) {
    if (gap === 0) continue;
    const absGap = Math.abs(gap);
    const product = getProductName.get(skuId);
    const name = product?.name ?? skuId;

    if (gap < 0) {
      // Shares the passive job's last_alert_gap dedup so it doesn't double-alert something
      // runShrinkageDetection() already caught earlier the same tick.
      const baseline = db.prepare('SELECT last_alert_gap FROM stock_baselines WHERE sku_id = ?').get(skuId);
      const lastAlertGap = Math.abs(baseline?.last_alert_gap ?? 0);
      if (absGap > lastAlertGap) {
        const severity = severityFor(absGap);
        const detail = JSON.stringify({ expectedStock, currentStock, gap: Math.round(gap * 100) / 100 });
        const message = `${name} is missing ${absGap} unit${absGap === 1 ? '' : 's'} — confirmed by this week's automated cycle count`;
        insertAlert.run(severity, skuId, message, detail, simDate);
        updateLastAlertGap.run(gap, skuId);
      }
      shortages.push({ sku: skuId, name, gap: absGap });
    } else {
      overages.push({ sku: skuId, name, gap: absGap });
    }

    resetBaseline.run(simDate, currentStock, skuId);
  }

  return { shortages, overages };
}
