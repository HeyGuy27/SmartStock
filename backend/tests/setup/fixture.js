import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '../../db/connection.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaSql = fs.readFileSync(path.join(__dirname, '../../db/schema.sql'), 'utf-8');

// Deterministic, minimal fixture — just enough real data to exercise auth, RBAC, sales, and
// restock logic precisely. Deliberately no sales history here (see seedSalesHistory below) so
// getReferenceDate() returns null and restock recommendations take the fully-deterministic
// static-formula fallback path, with no dependency on the (deliberately unreachable) AI service.
export function resetSchema() {
  db.exec(schemaSql);
}

export const FIXTURE = {
  users: {
    admin: { email: 'admin@test.local', password: 'adminpass123', name: 'Test Admin', role: 'admin' },
    worker: { email: 'worker@test.local', password: 'workerpass123', name: 'Test Worker', role: 'worker' },
  },
  products: {
    electronics: { id: 'TEST-E1', name: 'Test Widget', category: 'Electronics', price: 100, cost: 60, stock: 10, threshold: 20 },
    lifestyles: { id: 'TEST-L1', name: 'Test Gadget', category: 'Lifestyles', price: 50, cost: 25, stock: 5, threshold: 10 },
    accessories: { id: 'TEST-A1', name: 'Test Gizmo', category: 'Accessories', price: 20, cost: 8, stock: 50, threshold: 15 },
  },
  restockBufferPct: 10,
  simDate: '2026-01-15',
};

export function seedBase() {
  const insertCategory = db.prepare('INSERT INTO categories (name, icon, color, hebrew_name) VALUES (?, ?, ?, ?)');
  insertCategory.run('Electronics', 'monitor', 'blue', null);
  insertCategory.run('Lifestyles', 'heart-pulse', 'teal', null);
  insertCategory.run('Accessories', 'watch', 'orange', null);

  const insertProduct = db.prepare(`
    INSERT INTO products (id, name, category, price, cost, stock, threshold, img, days_unsold, revenue_potential)
    VALUES (?, ?, ?, ?, ?, ?, ?, '📦', 0, 0)
  `);
  for (const p of Object.values(FIXTURE.products)) {
    insertProduct.run(p.id, p.name, p.category, p.price, p.cost, p.stock, p.threshold);
  }

  const insertUser = db.prepare('INSERT INTO users (email, password_hash, name, role) VALUES (?, ?, ?, ?)');
  for (const u of Object.values(FIXTURE.users)) {
    // Low bcrypt cost factor keeps the suite fast — still a real bcrypt hash, just cheap to compute.
    insertUser.run(u.email, bcrypt.hashSync(u.password, 4), u.name, u.role);
  }

  db.prepare(`
    INSERT INTO app_settings (id, dead_stock_days, default_threshold, restock_buffer_pct, exchange_rate_usd_ils)
    VALUES (1, 90, 20, ?, NULL)
  `).run(FIXTURE.restockBufferPct);

  db.prepare(`
    INSERT INTO simulation_state (id, current_date, is_running, tick_interval_ms)
    VALUES (1, ?, 0, 3000)
  `).run(FIXTURE.simDate);
}

// Adds a small real sales history for TEST-E1 spanning ~45 days, entirely within the current
// quarter — enough for rotation.js's stock reconstruction to have real events to work from
// (dataConfidence: 'reconstructed' instead of 'insufficient').
export function seedSalesHistory() {
  const insertSale = db.prepare(`
    INSERT INTO sales (sku_id, date, units_sold, is_weekend, is_promotion, is_stockout, unit_price)
    VALUES (?, ?, ?, 0, 0, 0, ?)
  `);
  const base = new Date('2025-12-01T00:00:00Z');
  for (let i = 0; i < 45; i += 3) {
    const d = new Date(base);
    d.setUTCDate(d.getUTCDate() + i);
    insertSale.run(FIXTURE.products.electronics.id, d.toISOString().slice(0, 10), 2, 100);
  }
}

export function signToken(role) {
  const user = FIXTURE.users[role === 'admin' ? 'admin' : 'worker'];
  const row = db.prepare('SELECT id, email, name, role FROM users WHERE email = ?').get(user.email);
  return jwt.sign(row, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN });
}
