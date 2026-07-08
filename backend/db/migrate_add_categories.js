// Additive-only migration: introduces the categories table (name/icon/color) for the live DB
// without touching products/sales/activity_logs/simulation_state rows. Safe to run against a
// live DB that already has real data. SQLite can't add a FOREIGN KEY to an existing column
// without rebuilding the table, so products.category isn't given DB-level FK enforcement here —
// only a fresh `npm run seed` (via schema.sql) gets that. The categories routes validate against
// this table at the application layer regardless.
import db from './connection.js';

db.exec(`
  CREATE TABLE IF NOT EXISTS categories (
    name  TEXT PRIMARY KEY,
    icon  TEXT NOT NULL DEFAULT 'tag',
    color TEXT NOT NULL DEFAULT 'slate'
  )
`);
console.log('categories table ensured.');

const existing = new Set(db.prepare('SELECT name FROM categories').all().map((r) => r.name));
const insertCategory = db.prepare('INSERT INTO categories (name, icon, color) VALUES (?, ?, ?)');

const defaults = [
  { name: 'Electronics', icon: 'monitor', color: 'blue' },
  { name: 'Lifestyles', icon: 'heart-pulse', color: 'teal' },
  { name: 'Accessories', icon: 'watch', color: 'orange' },
  { name: 'Uncategorized', icon: 'package', color: 'slate' },
];

for (const row of defaults) {
  if (existing.has(row.name)) {
    console.log(`${row.name} already exists, skipping.`);
  } else {
    insertCategory.run(row.name, row.icon, row.color);
    console.log(`Inserted category: ${row.name}`);
  }
}

// Also cover any category already in use by a live product that isn't one of the 4 defaults
// above (e.g. a category added via a bulk data import outside the app) — without this, the new
// application-layer existence check in inventory.js would reject edits to those products.
const usedCategories = db.prepare('SELECT DISTINCT category FROM products').all().map((r) => r.category);
for (const name of usedCategories) {
  if (!existing.has(name) && !defaults.some((d) => d.name === name)) {
    insertCategory.run(name, 'tag', 'slate');
    console.log(`Inserted category found in existing products: ${name}`);
  }
}

console.log('Migration complete.');
