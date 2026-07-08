// Additive-only migration: adds sales.unit_price + the promotions table to an EXISTING database
// without touching existing sales/products rows beyond backfilling unit_price.
import db from './connection.js';

const salesColumns = db.prepare(`PRAGMA table_info(sales)`).all().map((c) => c.name);
if (!salesColumns.includes('unit_price')) {
  db.exec(`ALTER TABLE sales ADD COLUMN unit_price REAL`);
  // Every historical sale happened before this feature existed, i.e. at the product's plain
  // (undiscounted) price — backfilling with today's live products.price is exactly correct.
  db.exec(`
    UPDATE sales SET unit_price = (SELECT price FROM products WHERE products.id = sales.sku_id)
    WHERE unit_price IS NULL
  `);
  console.log('Added sales.unit_price and backfilled from live products.price.');
} else {
  console.log('sales.unit_price already exists, skipping.');
}

db.exec(`
  CREATE TABLE IF NOT EXISTS promotions (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    campaign_name TEXT NOT NULL,
    sku_id        TEXT NOT NULL REFERENCES products(id),
    discount_pct  REAL NOT NULL,
    starts_on     TEXT NOT NULL,
    ends_on       TEXT,
    status        TEXT NOT NULL DEFAULT 'active',
    source        TEXT NOT NULL DEFAULT 'manual',
    created_at    TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_promotions_sku_status ON promotions(sku_id, status);
`);
console.log('promotions table ensured.');

console.log('Migration complete: promotions persistence + unit_price tracking ready.');
