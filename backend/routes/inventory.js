import { Router } from 'express';
import db from '../db/connection.js';

const router = Router();

function logActivity({ user, action, item, sku, change }) {
  db.prepare(`
    INSERT INTO activity_logs (timestamp, user, emp_id, action, item, sku, change, device_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    new Date().toISOString().replace('T', ' ').slice(0, 19),
    user.name,
    `EMP-${String(user.id).padStart(3, '0')}`,
    action,
    item,
    sku,
    change,
    'WEB-APP'
  );
}

router.get('/', (req, res) => {
  const products = db.prepare('SELECT * FROM products ORDER BY id').all();
  res.json(products);
});

router.post('/', (req, res) => {
  const { id, name, category, price, stock, threshold, img } = req.body;

  if (!id || !name || !category) {
    return res.status(400).json({ error: 'id, name, and category are required' });
  }

  const existing = db.prepare('SELECT id FROM products WHERE id = ?').get(id);
  if (existing) {
    return res.status(409).json({ error: `Product ${id} already exists` });
  }

  db.prepare(`
    INSERT INTO products (id, name, category, price, stock, threshold, img, last_sold_date, days_unsold, revenue_potential)
    VALUES (@id, @name, @category, @price, @stock, @threshold, @img, NULL, 0, 0)
  `).run({
    id,
    name,
    category,
    price: Number(price) || 0,
    stock: Number(stock) || 0,
    threshold: Number(threshold) || 0,
    img: img || '📦',
  });

  logActivity({
    user: req.user,
    action: 'Product Added',
    item: name,
    sku: id,
    change: `+${Number(stock) || 0}`,
  });

  const created = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  res.status(201).json(created);
});

router.patch('/:id', (req, res) => {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);

  if (!existing) {
    return res.status(404).json({ error: `Product ${id} not found` });
  }

  const updated = {
    ...existing,
    ...req.body,
  };

  db.prepare(`
    UPDATE products
    SET name = @name, category = @category, price = @price, stock = @stock,
        threshold = @threshold, img = @img, last_sold_date = @last_sold_date,
        days_unsold = @days_unsold, revenue_potential = @revenue_potential
    WHERE id = @id
  `).run(updated);

  if (typeof req.body.stock === 'number' && req.body.stock !== existing.stock) {
    const delta = req.body.stock - existing.stock;
    logActivity({
      user: req.user,
      action: delta > 0 ? 'Restock' : 'Inventory Update',
      item: existing.name,
      sku: id,
      change: delta > 0 ? `+${delta}` : `${delta}`,
    });
  }

  const result = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  res.json(result);
});

router.delete('/:id', (req, res) => {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);

  if (!existing) {
    return res.status(404).json({ error: `Product ${id} not found` });
  }

  db.prepare('DELETE FROM products WHERE id = ?').run(id);

  logActivity({
    user: req.user,
    action: 'Product Removed',
    item: existing.name,
    sku: id,
    change: `-${existing.stock}`,
  });

  res.status(204).send();
});

export default router;
