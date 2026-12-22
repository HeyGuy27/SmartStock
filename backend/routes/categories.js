import { Router } from 'express';
import { validateBodyObject, validateString, validateStringArray, firstError } from '../lib/validate.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import db from '../db/connection.js';
import { requireRole } from '../middleware/auth.js';

const router = Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const encodersPath = path.join(__dirname, '../../ai_training/encoders.json');

function logActivity({ user, action, item, sku, change, reason }) {
  db.prepare(`
    INSERT INTO activity_logs (timestamp, user, emp_id, action, item, sku, change, device_id, reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    new Date().toISOString().replace('T', ' ').slice(0, 19),
    user.name,
    `EMP-${String(user.id).padStart(3, '0')}`,
    action,
    item,
    sku,
    change,
    'WEB-APP',
    reason || null
  );
}

// The AI model's LabelEncoder classes are frozen at whatever categories existed the last time
// train_model.py was run — a category not in this list will silently fall back to a wrong
// prediction at inference time (see ai-service/main.py). Read once and cache; if the file is
// missing/unreadable, fail safe by treating every category as "trained" rather than
// false-alarming the UI.
let cachedCatClasses = null;
function getTrainedCategorySet() {
  if (cachedCatClasses) return cachedCatClasses;
  try {
    const raw = fs.readFileSync(encodersPath, 'utf-8');
    cachedCatClasses = new Set(JSON.parse(raw).cat_classes || []);
  } catch {
    cachedCatClasses = null;
  }
  return cachedCatClasses;
}

// Called by routes/ai.js after a successful retrain — without this, trainedForForecast badges
// would stay stale until the whole Node backend restarts, since the cache above has no TTL.
export function invalidateTrainedCategoryCache() {
  cachedCatClasses = null;
}

router.get('/', (req, res) => {
  const categories = db.prepare('SELECT name, icon, color, hebrew_name as hebrewName FROM categories ORDER BY name').all();
  const trained = getTrainedCategorySet();
  res.json(categories.map((c) => ({
    ...c,
    trainedForForecast: trained ? trained.has(c.name) : true,
  })));
});

router.post('/', requireRole('admin'), (req, res) => {
  const err = firstError(
    validateBodyObject(req.body),
    validateString(req.body?.name, 'name', { required: true, maxLength: 100 }),
    validateString(req.body?.icon, 'icon', { maxLength: 50 }),
    validateString(req.body?.color, 'color', { maxLength: 50 }),
    validateString(req.body?.hebrewName, 'hebrewName', { maxLength: 100 }),
    validateStringArray(req.body?.productIds, 'productIds', { maxItems: 500, maxLength: 64 })
  );
  if (err) return res.status(400).json({ error: err });
  const { name, icon, color, productIds, hebrewName } = req.body;
  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (!trimmedName) {
    return res.status(400).json({ error: 'name is required' });
  }

  const existing = db.prepare('SELECT name FROM categories WHERE name = ?').get(trimmedName);
  if (existing) {
    return res.status(409).json({ error: `Category "${trimmedName}" already exists` });
  }

  const ids = Array.isArray(productIds) ? productIds : [];
  const trimmedHebrewName = typeof hebrewName === 'string' ? hebrewName.trim() : '';

  const create = db.transaction(() => {
    db.prepare('INSERT INTO categories (name, icon, color, hebrew_name) VALUES (?, ?, ?, ?)').run(
      trimmedName,
      icon || 'tag',
      color || 'slate',
      trimmedHebrewName || null
    );
    if (ids.length > 0) {
      const reassign = db.prepare('UPDATE products SET category = ? WHERE id = ?');
      for (const id of ids) reassign.run(trimmedName, id);
    }
  });
  create();

  logActivity({
    user: req.user,
    action: 'Category Added',
    item: trimmedName,
    sku: null,
    change: ids.length > 0 ? `+${ids.length} products` : null,
    reason: ids.length > 0 ? `${ids.length} product(s) assigned on creation` : null,
  });

  res.status(201).json({ name: trimmedName, icon: icon || 'tag', color: color || 'slate', hebrewName: trimmedHebrewName || null });
});

// Distinct from PATCH /:name/products below — this updates the category's own icon/color, not
// its product membership. Name is intentionally not editable here: renaming would mean cascading
// every product row plus the AI encoder's frozen class list, which is a bigger, riskier operation
// than this feature currently needs (add/remove covers the requested scope).
router.patch('/:name', requireRole('admin'), (req, res) => {
  const { name } = req.params;
  const err = firstError(
    validateBodyObject(req.body),
    validateString(req.body?.icon, 'icon', { maxLength: 50 }),
    validateString(req.body?.color, 'color', { maxLength: 50 }),
    validateString(req.body?.hebrewName, 'hebrewName', { maxLength: 100 })
  );
  if (err) return res.status(400).json({ error: err });
  const { icon, color, hebrewName } = req.body;

  const category = db.prepare('SELECT * FROM categories WHERE name = ?').get(name);
  if (!category) {
    return res.status(404).json({ error: `Category "${name}" not found` });
  }

  const nextHebrewName = hebrewName !== undefined
    ? (typeof hebrewName === 'string' ? hebrewName.trim() : '') || null
    : category.hebrew_name;

  db.prepare('UPDATE categories SET icon = ?, color = ?, hebrew_name = ? WHERE name = ?').run(
    icon || category.icon,
    color || category.color,
    nextHebrewName,
    name
  );

  res.json({ name, icon: icon || category.icon, color: color || category.color, hebrewName: nextHebrewName });
});

router.patch('/:name/products', requireRole('admin'), (req, res) => {
  const { name } = req.params;
  const { productIds } = req.body;

  const category = db.prepare('SELECT name FROM categories WHERE name = ?').get(name);
  if (!category) {
    return res.status(404).json({ error: `Category "${name}" not found` });
  }
  const err = validateStringArray(productIds, 'productIds', { required: true, maxItems: 500, maxLength: 64 });
  if (err) return res.status(400).json({ error: err });

  const reassign = db.prepare('UPDATE products SET category = ? WHERE id = ?');
  const applyMove = db.transaction((ids) => {
    for (const id of ids) reassign.run(name, id);
  });
  applyMove(productIds);

  logActivity({
    user: req.user,
    action: 'Category Reassigned',
    item: name,
    sku: null,
    change: `+${productIds.length} products`,
    reason: `${productIds.length} product(s) moved into ${name}`,
  });

  res.json({ moved: productIds.length });
});

router.delete('/:name', requireRole('admin'), (req, res) => {
  const { name } = req.params;

  if (name === 'Uncategorized') {
    return res.status(400).json({ error: '"Uncategorized" is a permanent fallback category and cannot be deleted' });
  }

  const category = db.prepare('SELECT name FROM categories WHERE name = ?').get(name);
  if (!category) {
    return res.status(404).json({ error: `Category "${name}" not found` });
  }

  const affected = db.prepare('SELECT COUNT(*) as count FROM products WHERE category = ?').get(name).count;

  const remove = db.transaction(() => {
    if (affected > 0) {
      db.prepare('UPDATE products SET category = ? WHERE category = ?').run('Uncategorized', name);
    }
    db.prepare('DELETE FROM categories WHERE name = ?').run(name);
  });
  remove();

  logActivity({
    user: req.user,
    action: 'Category Removed',
    item: name,
    sku: null,
    change: affected > 0 ? `${affected} products -> Uncategorized` : null,
    reason: affected > 0
      ? `${affected} product(s) moved to Uncategorized when this category was deleted`
      : 'Category had no products',
  });

  res.status(204).send();
});

export default router;
