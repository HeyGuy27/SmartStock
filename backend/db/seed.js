import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import db from './connection.js';
import { initialInventory } from '../../vite-app/src/data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf-8');
const csvPath = path.join(__dirname, '../../ai_traning/smartstock_historical_data.csv');

console.log('--- Seeding SmartStock database ---');

db.exec(schemaSql);
console.log('Schema created.');

const insertProduct = db.prepare(`
  INSERT INTO products (id, name, category, price, stock, threshold, img, last_sold_date, days_unsold, revenue_potential)
  VALUES (@id, @name, @category, @price, @stock, @threshold, @img, @lastSoldDate, @daysUnsold, @revenuePotential)
`);

const seedProducts = db.transaction((items) => {
  for (const item of items) {
    insertProduct.run({
      ...item,
      price: Number(String(item.price).replace(/[^0-9.-]+/g, '')),
    });
  }
});

seedProducts(initialInventory);
console.log(`Seeded ${initialInventory.length} products.`);

const csvText = fs.readFileSync(csvPath, 'utf-8');
const lines = csvText.split(/\r?\n/).filter(Boolean);
const header = lines[0].split(',');
const col = Object.fromEntries(header.map((name, i) => [name, i]));

const insertSale = db.prepare(`
  INSERT INTO sales (sku_id, date, units_sold, is_weekend, is_promotion, is_stockout)
  VALUES (?, ?, ?, ?, ?, ?)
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
      Number(cols[col.is_stockout])
    );
  }
});

seedSales(lines);
console.log(`Seeded ${lines.length - 1} sales records.`);

const passwordHash = bcrypt.hashSync('smartstock123', 10);
db.prepare(`
  INSERT INTO users (email, password_hash, name, role)
  VALUES (?, ?, ?, ?)
`).run('admin@smartstock.com', passwordHash, 'Admin', 'admin');

console.log('Seeded default user: admin@smartstock.com / smartstock123');

const maxDateRow = db.prepare('SELECT MAX(date) as maxDate FROM sales').get();
const simStartDate = new Date(`${maxDateRow.maxDate}T00:00:00Z`);
simStartDate.setUTCDate(simStartDate.getUTCDate() + 1);
db.prepare(`
  INSERT INTO simulation_state (id, current_date, is_running, tick_interval_ms)
  VALUES (1, ?, 0, 3000)
`).run(simStartDate.toISOString().slice(0, 10));
console.log(`Simulation clock initialized at ${simStartDate.toISOString().slice(0, 10)} (stopped).`);

db.prepare(`INSERT INTO app_settings (id, dead_stock_days, default_threshold) VALUES (1, 90, 20)`).run();
console.log('App settings initialized (dead_stock_days=90, default_threshold=20).');

console.log('--- Seed complete ---');
