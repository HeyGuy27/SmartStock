// Additive-only migration: adds broken/refund tracking columns to `returns` and a new
// `pending_refund_decisions` table to an EXISTING database, without touching any other table.
// Safe to run against a live DB that already has real accumulated simulation data.
import db from './connection.js';

const returnsColumns = db.prepare(`PRAGMA table_info(returns)`).all().map((c) => c.name);

if (!returnsColumns.includes('is_broken')) {
  db.exec(`
    ALTER TABLE returns ADD COLUMN is_broken INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE returns ADD COLUMN refund_status TEXT NOT NULL DEFAULT 'none';
    ALTER TABLE returns ADD COLUMN refund_pct REAL;
    ALTER TABLE returns ADD COLUMN refund_amount REAL;
    ALTER TABLE returns ADD COLUMN refund_resolved_date TEXT;
  `);
  console.log('Added returns.is_broken/refund_status/refund_pct/refund_amount/refund_resolved_date columns.');
} else {
  console.log('returns broken/refund columns already exist, skipping.');
}

db.exec(`
  CREATE TABLE IF NOT EXISTS pending_refund_decisions (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    return_id     INTEGER NOT NULL REFERENCES returns(id),
    decision_date TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_pending_refund_decisions_date ON pending_refund_decisions(decision_date);
`);

console.log('Migration complete: broken-return + supplier-refund tracking ready.');
