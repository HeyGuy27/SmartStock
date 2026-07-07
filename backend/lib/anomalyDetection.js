// Statistical anomaly detection for unusual sales spikes/drops (spec: "identification of unusual
// (anomalous) positive or negative sales trends"). Deliberately pure-SQL/statistical rather than
// AI-forecast based — this runs unconditionally every simulated day for every product, so adding a
// per-tick AI-service call here would introduce a new failure surface for a background feature
// nobody explicitly asked to depend on the AI service. Compares each product's actual units_sold
// today to its own trailing rolling mean/stdev (z-score) over the preceding window.
import db from '../db/connection.js';

export const ANOMALY_Z_THRESHOLD = 2.5;
export const ANOMALY_ROLLING_WINDOW_DAYS = 28;
export const ANOMALY_MIN_VOLUME_FLOOR = 3;
export const ANOMALY_MIN_HISTORY_DAYS = 14;

function severityFor(absZ) {
  if (absZ >= 4) return 'high';
  if (absZ >= 3) return 'medium';
  return 'low';
}

const insertAlert = db.prepare(`
  INSERT OR IGNORE INTO alerts (type, severity, sku_id, message, detail, created_at, is_read)
  VALUES (?, ?, ?, ?, ?, ?, 0)
`);
const getProductName = db.prepare('SELECT name FROM products WHERE id = ?');

// SQLite has no STDDEV aggregate, so pull SUM/SUM-of-squares/COUNT per sku in one grouped query
// and derive mean/variance in JS. variance is clamped to >= 0 to guard against float error.
export function detectAnomaliesForDate(simDate) {
  const trailing = db.prepare(`
    SELECT sku_id,
           COUNT(*) as n,
           SUM(units_sold) as sum1,
           SUM(units_sold * units_sold) as sum2
    FROM sales
    WHERE date >= date(?, '-${ANOMALY_ROLLING_WINDOW_DAYS} day') AND date < ?
    GROUP BY sku_id
  `).all(simDate, simDate);
  const trailingBySku = new Map(trailing.map((r) => [r.sku_id, r]));

  const todayRows = db.prepare(`
    SELECT sku_id, units_sold, is_promotion, is_stockout
    FROM sales WHERE date = ?
  `).all(simDate);

  let found = 0;

  for (const row of todayRows) {
    if (row.is_promotion || row.is_stockout) continue;

    const stats = trailingBySku.get(row.sku_id);
    if (!stats || stats.n < ANOMALY_MIN_HISTORY_DAYS) continue;

    const mean = stats.sum1 / stats.n;
    if (mean < ANOMALY_MIN_VOLUME_FLOOR) continue;

    const variance = Math.max(0, stats.sum2 / stats.n - mean * mean);
    const stdev = Math.sqrt(variance);
    if (stdev === 0) continue;

    const z = (row.units_sold - mean) / stdev;
    if (Math.abs(z) < ANOMALY_Z_THRESHOLD) continue;

    const type = z > 0 ? 'anomaly_spike' : 'anomaly_drop';
    const product = getProductName.get(row.sku_id);
    const roundedZ = Math.round(z * 100) / 100;
    const roundedMean = Math.round(mean * 100) / 100;
    const roundedStdev = Math.round(stdev * 100) / 100;
    const message = z > 0
      ? `${product?.name ?? row.sku_id} sold ${row.units_sold} units today, well above its usual ${roundedMean}/day average`
      : `${product?.name ?? row.sku_id} sold only ${row.units_sold} units today, well below its usual ${roundedMean}/day average`;
    const detail = JSON.stringify({ actual: row.units_sold, mean: roundedMean, stdev: roundedStdev, z: roundedZ });

    insertAlert.run(type, severityFor(Math.abs(z)), row.sku_id, message, detail, simDate);
    found += 1;
  }

  return found;
}
