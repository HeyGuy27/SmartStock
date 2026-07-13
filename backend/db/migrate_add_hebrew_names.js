// Additive-only migration: adds categories.hebrew_name and products.hebrew_name to an EXISTING
// database, without touching sales/returns/activity_logs/simulation_state. Safe to run against a
// live DB that already has real accumulated simulation data.
//
// Both columns are optional (nullable, no default) — feed Atlas's Hebrew SKU/category matching in
// backend/routes/assistant.js's resolveSku/resolveSkuMatches. Going forward, AddCategoryModal.jsx
// and the Inventory.jsx Add/Edit Product modals let a user fill this in directly; this migration
// also backfills the 4 real categories (translations are unambiguous, safe to hardcode) and the
// handful of products that showed up as Hebrew SKU-matching failures in this session's 19-query
// test suite (see Atlas_Instructions.md's "Hebrew query understanding" section) — not the full
// 75-product catalog, which is a much bigger manual-translation task left for real usage of the new
// UI fields to fill in over time.
import db from './connection.js';

const categoryColumns = db.prepare(`PRAGMA table_info(categories)`).all().map((c) => c.name);
if (!categoryColumns.includes('hebrew_name')) {
  db.exec(`ALTER TABLE categories ADD COLUMN hebrew_name TEXT`);
  console.log('Added categories.hebrew_name column.');

  const CATEGORY_HEBREW_NAMES = {
    Electronics: 'אלקטרוניקה',
    Lifestyles: 'סגנון חיים',
    Accessories: 'אקססוריז',
    Uncategorized: 'ללא קטגוריה',
  };
  const updateCategory = db.prepare('UPDATE categories SET hebrew_name = ? WHERE name = ?');
  const backfillCategories = db.transaction((rows) => {
    for (const [name, hebrewName] of rows) updateCategory.run(hebrewName, name);
  });
  backfillCategories(Object.entries(CATEGORY_HEBREW_NAMES));
  console.log(`Backfilled hebrew_name for ${Object.keys(CATEGORY_HEBREW_NAMES).length} categories.`);
} else {
  console.log('categories.hebrew_name already exists, skipping.');
}

const productColumns = db.prepare(`PRAGMA table_info(products)`).all().map((c) => c.name);
if (!productColumns.includes('hebrew_name')) {
  db.exec(`ALTER TABLE products ADD COLUMN hebrew_name TEXT`);
  console.log('Added products.hebrew_name column.');

  const PRODUCT_HEBREW_NAMES = {
    'Mechanical Keyboard RGB': 'מקלדת מכנית',
    'Wireless Earbuds': 'אוזניות אלחוטיות',
    'Mini Projector': 'מקרן קטן', // model naturally says "small" (קטן), not "mini" (מיני), when asked in Hebrew
    'Bluetooth Speaker Z': 'רמקול בלוטות\'',
    'Canvas Backpack': 'תיק קנבס',
    'Aviator Sunglasses': 'משקפי שמש אביאטור',
    'Classic Sunglasses': 'משקפי שמש קלאסיים',
  };
  const updateProduct = db.prepare('UPDATE products SET hebrew_name = ? WHERE name = ?');
  const backfillProducts = db.transaction((rows) => {
    for (const [name, hebrewName] of rows) updateProduct.run(hebrewName, name);
  });
  backfillProducts(Object.entries(PRODUCT_HEBREW_NAMES));
  console.log(`Backfilled hebrew_name for ${Object.keys(PRODUCT_HEBREW_NAMES).length} products.`);
} else {
  console.log('products.hebrew_name already exists, skipping.');
}

console.log('Migration complete: hebrew_name columns ready.');
