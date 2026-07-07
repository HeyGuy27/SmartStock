import db from './connection.js';

db.exec(`
  CREATE TABLE IF NOT EXISTS alerts (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    type         TEXT NOT NULL,
    severity     TEXT NOT NULL DEFAULT 'medium',
    sku_id       TEXT NOT NULL REFERENCES products(id),
    message      TEXT NOT NULL,
    detail       TEXT,
    created_at   TEXT NOT NULL,
    is_read      INTEGER NOT NULL DEFAULT 0,
    UNIQUE(sku_id, type, created_at)
  );
  CREATE INDEX IF NOT EXISTS idx_alerts_created_at ON alerts(created_at);
  CREATE INDEX IF NOT EXISTS idx_alerts_unread ON alerts(is_read);

  CREATE TABLE IF NOT EXISTS stock_baselines (
    sku_id         TEXT PRIMARY KEY REFERENCES products(id),
    baseline_date  TEXT NOT NULL,
    baseline_stock INTEGER NOT NULL,
    last_alert_gap INTEGER NOT NULL DEFAULT 0
  );
`);
console.log('alerts / stock_baselines tables ensured.');

// NOTE: must use SELECT * here, not "SELECT current_date FROM ..." — SQLite treats a bare,
// unquoted `current_date` in a SELECT as the CURRENT_DATE keyword (today's real wall-clock date),
// not this table's column, silently returning the wrong value.
const simState = db.prepare('SELECT * FROM simulation_state WHERE id = 1').get();
const simDate = simState?.current_date || new Date().toISOString().slice(0, 10);
const products = db.prepare('SELECT id, stock FROM products').all();

const insertBaseline = db.prepare(`
  INSERT OR IGNORE INTO stock_baselines (sku_id, baseline_date, baseline_stock, last_alert_gap)
  VALUES (?, ?, ?, 0)
`);
const backfill = db.transaction((rows) => {
  for (const p of rows) insertBaseline.run(p.id, simDate, p.stock);
});
backfill(products);

console.log(`Backfilled stock_baselines for ${products.length} products at baseline_date=${simDate}.`);
