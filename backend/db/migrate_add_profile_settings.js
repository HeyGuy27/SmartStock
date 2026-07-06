// Additive-only migration: adds user profile columns (avatar, notification_prefs) and the
// app_settings table to an EXISTING database without touching products/sales/activity_logs/
// simulation_state/users rows. Safe to run against a live DB that already has real data.
import db from './connection.js';

const userColumns = db.prepare(`PRAGMA table_info(users)`).all().map((c) => c.name);

if (!userColumns.includes('avatar')) {
  db.exec(`ALTER TABLE users ADD COLUMN avatar TEXT`);
  console.log('Added users.avatar column.');
} else {
  console.log('users.avatar already exists, skipping.');
}

if (!userColumns.includes('notification_prefs')) {
  db.exec(`ALTER TABLE users ADD COLUMN notification_prefs TEXT`);
  console.log('Added users.notification_prefs column.');
} else {
  console.log('users.notification_prefs already exists, skipping.');
}

db.exec(`
  CREATE TABLE IF NOT EXISTS app_settings (
    id                 INTEGER PRIMARY KEY CHECK (id = 1),
    dead_stock_days    INTEGER NOT NULL DEFAULT 90,
    default_threshold  INTEGER NOT NULL DEFAULT 20
  );
`);

const settingsColumns = db.prepare(`PRAGMA table_info(app_settings)`).all().map((c) => c.name);
if (!settingsColumns.includes('default_threshold')) {
  db.exec(`ALTER TABLE app_settings ADD COLUMN default_threshold INTEGER NOT NULL DEFAULT 20`);
  console.log('Added app_settings.default_threshold column.');
} else {
  console.log('app_settings.default_threshold already exists, skipping.');
}

const existing = db.prepare(`SELECT id FROM app_settings WHERE id = 1`).get();
if (!existing) {
  db.prepare(`INSERT INTO app_settings (id, dead_stock_days, default_threshold) VALUES (1, 90, 20)`).run();
  console.log('Seeded app_settings row (dead_stock_days=90, default_threshold=20).');
} else {
  console.log('app_settings row already exists, skipping.');
}

console.log('Migration complete: profile columns + app_settings ready.');
