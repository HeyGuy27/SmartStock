// Additive-only migration: adds app_settings.restock_buffer_pct to an EXISTING database without
// touching any other table. Safe to run against a live DB that already has real accumulated
// simulation data.
import db from './connection.js';

const columns = db.prepare(`PRAGMA table_info(app_settings)`).all().map((c) => c.name);

if (!columns.includes('restock_buffer_pct')) {
  db.exec(`ALTER TABLE app_settings ADD COLUMN restock_buffer_pct INTEGER NOT NULL DEFAULT 10`);
  console.log('Added app_settings.restock_buffer_pct column.');
} else {
  console.log('app_settings.restock_buffer_pct already exists, skipping.');
}

console.log('Migration complete: restock buffer setting ready.');
