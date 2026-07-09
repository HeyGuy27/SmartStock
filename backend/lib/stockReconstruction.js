// Reconstructs historical stock levels for the Inventory Rotation report. products.stock is a
// pure live snapshot with no history table anywhere, so "average inventory during quarter X" has
// to be derived from the three event sources that are the only ways stock ever changes:
//   - sales.units_sold (out)
//   - activity_logs 'Restock'/'Auto Restock'/'Inventory Update' rows, signed `change` (in/out)
//   - returns.units_returned (in)
//
// Important: matured returns are logged to BOTH the `returns` table and an activity_logs
// action='Return' row for the same event (see simulation.js's return-maturation code) — summing
// both would double-count, so activity_logs deltas here deliberately exclude 'Return'.
import db from '../db/connection.js';

const MANUAL_DELTA_ACTIONS = "('Restock', 'Auto Restock', 'Inventory Update')";

export function getCurrentStockMap() {
  const rows = db.prepare('SELECT id, category, name, img, price, cost, stock FROM products').all();
  return new Map(rows.map((r) => [r.id, r]));
}

// Reconstructs every product's stock as of the end of `cutoffDate` (inclusive): current stock,
// minus every manual/restock delta and return that happened AFTER cutoffDate, plus every unit
// sold after cutoffDate (since those sales are what brought stock down to its current level).
export function reconstructStockAsOfMap(cutoffDate) {
  const current = db.prepare('SELECT id, stock FROM products').all();

  const manualDelta = db.prepare(`
    SELECT sku, COALESCE(SUM(CAST(change AS INTEGER)), 0) as delta
    FROM activity_logs
    WHERE action IN ${MANUAL_DELTA_ACTIONS} AND date(timestamp) > ?
    GROUP BY sku
  `).all(cutoffDate);
  const returnsDelta = db.prepare(`
    SELECT sku_id, COALESCE(SUM(units_returned), 0) as delta
    FROM returns WHERE date > ? AND is_broken = 0
    GROUP BY sku_id
  `).all(cutoffDate);
  const salesDelta = db.prepare(`
    SELECT sku_id, COALESCE(SUM(units_sold), 0) as delta
    FROM sales WHERE date > ?
    GROUP BY sku_id
  `).all(cutoffDate);

  const manualBySku = new Map(manualDelta.map((r) => [r.sku, r.delta]));
  const returnsBySku = new Map(returnsDelta.map((r) => [r.sku_id, r.delta]));
  const salesBySku = new Map(salesDelta.map((r) => [r.sku_id, r.delta]));

  return new Map(current.map((p) => [
    p.id,
    p.stock - (manualBySku.get(p.id) || 0) - (returnsBySku.get(p.id) || 0) + (salesBySku.get(p.id) || 0),
  ]));
}

// Forward-reconciles every product's stock from its recorded baseline (stock_baselines, set once
// when shrinkage detection was deployed) to now: baseline + manual deltas + returns - sales sold
// since baseline. The baseline itself was captured as a live, already-reconciled snapshot, so any
// nonzero gap between this and the CURRENT live products.stock is unexplained by any formula the
// store's own ledger tracks — i.e. genuine shrinkage/theft/miscount (see shrinkageDetection.js).
// Baseline dates differ per product (new products get a baseline at creation time), so each delta
// source is joined per-row against its own baseline_date rather than using one shared cutoff.
export function computeShrinkageMap() {
  const rows = db.prepare(`
    SELECT
      b.sku_id,
      b.baseline_stock,
      p.stock as current_stock,
      COALESCE((
        SELECT SUM(CAST(a.change AS INTEGER)) FROM activity_logs a
        WHERE a.sku = b.sku_id AND a.action IN ${MANUAL_DELTA_ACTIONS} AND date(a.timestamp) > b.baseline_date
      ), 0) as manual_delta,
      COALESCE((
        SELECT SUM(r.units_returned) FROM returns r
        WHERE r.sku_id = b.sku_id AND r.date > b.baseline_date AND r.is_broken = 0
      ), 0) as returns_delta,
      COALESCE((
        SELECT SUM(s.units_sold) FROM sales s
        WHERE s.sku_id = b.sku_id AND s.date > b.baseline_date
      ), 0) as sales_delta
    FROM stock_baselines b
    JOIN products p ON p.id = b.sku_id
  `).all();

  return new Map(rows.map((r) => {
    const expectedStock = r.baseline_stock + r.manual_delta + r.returns_delta - r.sales_delta;
    return [r.sku_id, { expectedStock, currentStock: r.current_stock, gap: r.current_stock - expectedStock }];
  }));
}

// The earliest point any real restock/return activity exists — periods starting before this
// have no way to reconstruct a trustworthy stock level, so the caller must treat them as
// insufficient-data rather than compute a number from an all-zero event history.
export function getEarliestActivityDate() {
  const row = db.prepare(`
    SELECT MIN(d) as earliest FROM (
      SELECT MIN(date(timestamp)) as d FROM activity_logs
      UNION ALL SELECT MIN(date) as d FROM returns
    )
  `).get();
  return row.earliest;
}
