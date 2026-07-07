// Additive-only migration: adds app_settings.exchange_rate_usd_ils + exchange_rate_updated_at to
// an EXISTING database without touching sales/returns/activity_logs/simulation_state. Safe to run
// against a live DB that already has real accumulated simulation data.
import db from './connection.js';

const columns = db.prepare(`PRAGMA table_info(app_settings)`).all().map((c) => c.name);

if (!columns.includes('exchange_rate_usd_ils')) {
  db.exec(`ALTER TABLE app_settings ADD COLUMN exchange_rate_usd_ils REAL`);
  db.exec(`ALTER TABLE app_settings ADD COLUMN exchange_rate_updated_at TEXT`);
  console.log('Added app_settings.exchange_rate_usd_ils and exchange_rate_updated_at columns.');
} else {
  console.log('app_settings.exchange_rate_usd_ils already exists, skipping.');
}

console.log('Migration complete: live exchange rate columns ready.');
