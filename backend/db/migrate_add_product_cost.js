// Additive-only migration: adds products.cost, backfilled with realistic category-differentiated
// values, to an EXISTING database without touching sales/returns/activity_logs/simulation_state.
// Safe to run against a live DB that already has real accumulated simulation data.
import db from './connection.js';

const COST_RATIO_RANGE = {
  Electronics: [0.72, 0.82],
  Lifestyles: [0.58, 0.68],
  Accessories: [0.52, 0.62],
};

function costFor(price, category) {
  const [lo, hi] = COST_RATIO_RANGE[category] || [0.65, 0.65];
  const ratio = lo + Math.random() * (hi - lo);
  return Math.round(price * ratio * 100) / 100;
}

const columns = db.prepare(`PRAGMA table_info(products)`).all().map((c) => c.name);

if (!columns.includes('cost')) {
  db.exec(`ALTER TABLE products ADD COLUMN cost REAL NOT NULL DEFAULT 0`);
  console.log('Added products.cost column.');

  const products = db.prepare('SELECT id, price, category FROM products').all();
  const updateCost = db.prepare('UPDATE products SET cost = ? WHERE id = ?');
  const backfill = db.transaction((rows) => {
    for (const p of rows) {
      updateCost.run(costFor(p.price, p.category), p.id);
    }
  });
  backfill(products);
  console.log(`Backfilled cost for ${products.length} products (category-differentiated margins).`);
} else {
  console.log('products.cost already exists, skipping.');
}

console.log('Migration complete: products.cost ready.');
