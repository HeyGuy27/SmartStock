import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import db from './connection.js';
import { initialInventory } from '../../vite-app/src/data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf-8');
const csvPath = path.join(__dirname, '../../ai_training/smartstock_historical_data.csv');

console.log('--- Seeding SmartStock database ---');

db.exec(schemaSql);
console.log('Schema created.');

const insertCategory = db.prepare(`INSERT INTO categories (name, icon, color, hebrew_name) VALUES (?, ?, ?, ?)`);
const seedCategories = db.transaction((rows) => {
  for (const row of rows) insertCategory.run(row.name, row.icon, row.color, row.hebrewName ?? null);
});
seedCategories([
  { name: 'Electronics', icon: 'monitor', color: 'blue', hebrewName: 'אלקטרוניקה' },
  { name: 'Lifestyles', icon: 'heart-pulse', color: 'teal', hebrewName: 'סגנון חיים' },
  { name: 'Accessories', icon: 'watch', color: 'orange', hebrewName: 'אקססוריז' },
  { name: 'Uncategorized', icon: 'package', color: 'slate', hebrewName: 'ללא קטגוריה' },
]);
console.log('Seeded categories: Electronics, Lifestyles, Accessories, Uncategorized.');

// Realistic, category-differentiated cost-as-fraction-of-price ranges, so margin actually varies
// by category and product instead of being a single flat rate for all 75 SKUs. Electronics run
// thinner margins (competitive, commoditized); Lifestyles/Accessories carry more markup — matches
// typical real-world retail margin bands for these kinds of goods.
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

const insertProduct = db.prepare(`
  INSERT INTO products (id, name, category, price, cost, stock, threshold, img, last_sold_date, days_unsold, revenue_potential, hebrew_name)
  VALUES (@id, @name, @category, @price, @cost, @stock, @threshold, @img, @lastSoldDate, @daysUnsold, @revenuePotential, @hebrewName)
`);

const seedProducts = db.transaction((items) => {
  for (const item of items) {
    const price = Number(String(item.price).replace(/[^0-9.-]+/g, ''));
    insertProduct.run({
      ...item,
      price,
      cost: costFor(price, item.category),
      hebrewName: item.hebrewName ?? null,
    });
  }
});

seedProducts(initialInventory);
console.log(`Seeded ${initialInventory.length} products.`);

const csvText = fs.readFileSync(csvPath, 'utf-8');
const lines = csvText.split(/\r?\n/).filter(Boolean);
const header = lines[0].split(',');
const col = Object.fromEntries(header.map((name, i) => [name, i]));

// Every historical row predates the promotions feature, i.e. sold at plain (undiscounted) price —
// so backfilling unit_price from each product's seeded price is exactly correct.
const priceBySku = new Map(
  initialInventory.map((item) => [item.id, Number(String(item.price).replace(/[^0-9.-]+/g, ''))])
);

const insertSale = db.prepare(`
  INSERT INTO sales (sku_id, date, units_sold, is_weekend, is_promotion, is_stockout, unit_price)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);

const seedSales = db.transaction((rows) => {
  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i].split(',');
    insertSale.run(
      cols[col.sku_id],
      cols[col.date],
      Number(cols[col.units_sold]),
      Number(cols[col.is_weekend]),
      Number(cols[col.is_promotion]),
      Number(cols[col.is_stockout]),
      priceBySku.get(cols[col.sku_id]) ?? null
    );
  }
});

seedSales(lines);
console.log(`Seeded ${lines.length - 1} sales records.`);

// Demo admin password: override with DEMO_ADMIN_PASSWORD in any real deployment.
// The built-in default exists only so the public demo and one-command quickstart
// work out of the box; it is intentionally not documented in the README/RUN docs.
const demoAdminPassword = process.env.DEMO_ADMIN_PASSWORD || 'smartstock123';
const passwordHash = bcrypt.hashSync(demoAdminPassword, 10);
db.prepare(`
  INSERT INTO users (email, password_hash, name, role)
  VALUES (?, ?, ?, ?)
`).run('admin@smartstock.com', passwordHash, 'Admin', 'admin');

console.log('Seeded default admin user: admin@smartstock.com (password from DEMO_ADMIN_PASSWORD or the built-in demo default)');

const maxDateRow = db.prepare('SELECT MAX(date) as maxDate FROM sales').get();
const simStartDate = new Date(`${maxDateRow.maxDate}T00:00:00Z`);
simStartDate.setUTCDate(simStartDate.getUTCDate() + 1);
const simStartDateStr = simStartDate.toISOString().slice(0, 10);
db.prepare(`
  INSERT INTO simulation_state (id, current_date, is_running, tick_interval_ms)
  VALUES (1, ?, 0, 3000)
`).run(simStartDateStr);
console.log(`Simulation clock initialized at ${simStartDateStr} (stopped).`);

const insertBaseline = db.prepare(`
  INSERT INTO stock_baselines (sku_id, baseline_date, baseline_stock, last_alert_gap)
  VALUES (?, ?, ?, 0)
`);
const seedBaselines = db.transaction((items) => {
  for (const item of items) insertBaseline.run(item.id, simStartDateStr, item.stock);
});
seedBaselines(initialInventory);
console.log(`Seeded stock_baselines for ${initialInventory.length} products.`);

db.prepare(`INSERT INTO app_settings (id, dead_stock_days, default_threshold) VALUES (1, 90, 20)`).run();
console.log('App settings initialized (dead_stock_days=90, default_threshold=20).');

console.log('--- Seed complete ---');
