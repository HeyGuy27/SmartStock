// Additive-only migration: adds the `returns` and `pending_returns` tables to an EXISTING
// database without touching products/sales/activity_logs/simulation_state. Safe to run against
// a live DB that already has real accumulated simulation data.
import db from './connection.js';

db.exec(`
  CREATE TABLE IF NOT EXISTS returns (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    sku_id         TEXT NOT NULL REFERENCES products(id),
    date           TEXT NOT NULL,
    units_returned INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_returns_sku_date ON returns(sku_id, date);
  CREATE INDEX IF NOT EXISTS idx_returns_date ON returns(date);

  CREATE TABLE IF NOT EXISTS pending_returns (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    sku_id      TEXT NOT NULL REFERENCES products(id),
    return_date TEXT NOT NULL,
    units       INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_pending_returns_date ON pending_returns(return_date);
`);

console.log('Migration complete: returns + pending_returns tables ready.');
