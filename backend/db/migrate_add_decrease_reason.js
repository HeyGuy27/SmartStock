// Additive-only migration: adds activity_logs.reason to an EXISTING database without touching
// any other table. Safe to run against a live DB with real accumulated simulation data.
import db from './connection.js';

const columns = db.prepare(`PRAGMA table_info(activity_logs)`).all().map((c) => c.name);

if (!columns.includes('reason')) {
  db.exec(`ALTER TABLE activity_logs ADD COLUMN reason TEXT`);
  console.log('Added activity_logs.reason column.');
} else {
  console.log('activity_logs.reason already exists, skipping.');
}

console.log('Migration complete: manual stock-decrease reason tracking ready.');
