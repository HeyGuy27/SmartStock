import db from '../db/connection.js';

// Purchase orders: a real ordered -> received/cancelled lifecycle for replenishment,
// replacing the old cosmetic "generated PO" modal that appeared after an instant restock.
//
// Design decisions (minimal, coherent with the rest of the codebase):
// - Status flow is one-way: 'ordered' can be received or cancelled; 'received' and
//   'cancelled' are terminal. Double-receive / cancel-after-receive are 409 conflicts,
//   never silent no-ops, so stock can never be added twice for one order.
// - Receiving is the only step that touches stock. Each item's quantity is added to
//   products.stock and logged to activity_logs as action 'Restock' with a signed
//   '+qty' change — the exact movement the instant-restock endpoints log — so
//   stockReconstruction.js (MANUAL_DELTA_ACTIONS) treats the delivery as explained
//   replenishment and shrinkage detection does not flag it as an unexplained gain.
// - Duplicate open orders are ALLOWED (a shop may legitimately split an order), but
//   creating an order whose SKUs already appear on another 'ordered' PO returns a
//   `warning: { duplicateOpenSkus: [...] }` field so the UI can surface it instead
//   of silently double-ordering.
// - unit_cost is optional per item; when omitted it snapshots the product's current
//   cost, so order totals stay meaningful even if the product cost changes later.
// - Instant restock endpoints (POST /inventory/:id/restock, /restock-all) are kept
//   for Atlas's trigger_restock tool and the simulator, which expect stock to move
//   immediately; the UI passes { mode: 'purchase-order' } to those same endpoints so
//   the AI-sized quantity becomes a PO instead (see routes/inventory.js).

export const PO_STATUSES = ['ordered', 'received', 'cancelled'];
export const MAX_PO_ITEMS = 100;
export const MAX_PO_QTY = 100_000;
export const MAX_PO_UNIT_COST = 10_000_000;
export const MAX_PO_NOTE_LENGTH = 500;

let ensured = false;

// Startup-ensure (same pattern as lib/alertHandling.js / lib/assistantAudit.js):
// creates the tables on an existing database; schema.sql carries them for fresh
// databases, and db/migrate_add_purchase_orders.js exists for explicit ops runs.
// Guarded so importing this module before the products table exists (empty DB,
// pre-seed) is a no-op instead of a crash; every entry point below re-calls it.
export function ensurePurchaseOrdersSchema() {
  if (ensured) return;
  const productsTable = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'products'")
    .get();
  if (!productsTable) return;

  db.exec(`
    CREATE TABLE IF NOT EXISTS purchase_orders (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      status          TEXT NOT NULL DEFAULT 'ordered'
                        CHECK (status IN ('ordered', 'received', 'cancelled')),
      created_by      INTEGER,
      created_by_name TEXT,
      created_at      TEXT NOT NULL,
      received_at     TEXT,
      note            TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_purchase_orders_status ON purchase_orders(status, id DESC);
    CREATE TABLE IF NOT EXISTS purchase_order_items (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      po_id     INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      sku       TEXT NOT NULL REFERENCES products(id),
      qty       INTEGER NOT NULL CHECK (qty > 0),
      unit_cost REAL,
      UNIQUE(po_id, sku)
    );
    CREATE INDEX IF NOT EXISTS idx_purchase_order_items_po ON purchase_order_items(po_id);
    CREATE INDEX IF NOT EXISTS idx_purchase_order_items_sku ON purchase_order_items(sku);
  `);
  ensured = true;
}
ensurePurchaseOrdersSchema();

function nowIso() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function itemsFor(poId) {
  return db.prepare(`
    SELECT i.sku, i.qty, i.unit_cost, p.name, p.hebrew_name, p.img, p.stock AS current_stock
    FROM purchase_order_items i
    LEFT JOIN products p ON p.id = i.sku
    WHERE i.po_id = ?
    ORDER BY i.id ASC
  `).all(poId);
}

export function serializePurchaseOrder(row) {
  if (!row) return null;
  const items = itemsFor(row.id);
  return {
    ...row,
    items,
    total_units: items.reduce((sum, i) => sum + i.qty, 0),
    total_cost: items.reduce((sum, i) => sum + i.qty * (i.unit_cost ?? 0), 0),
  };
}

export function getPurchaseOrder(id) {
  ensurePurchaseOrdersSchema();
  const row = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id);
  return row ? serializePurchaseOrder(row) : null;
}

export function listPurchaseOrders(status = null, limit = 100) {
  ensurePurchaseOrdersSchema();
  const capped = Math.min(Math.max(1, Number(limit) || 100), 500);
  const rows = status
    ? db.prepare('SELECT * FROM purchase_orders WHERE status = ? ORDER BY id DESC LIMIT ?').all(status, capped)
    : db.prepare('SELECT * FROM purchase_orders ORDER BY id DESC LIMIT ?').all(capped);
  return rows.map(serializePurchaseOrder);
}

// SKUs from `skus` that already appear on some other still-open ('ordered') PO.
function duplicateOpenSkus(skus) {
  if (skus.length === 0) return [];
  const placeholders = skus.map(() => '?').join(', ');
  return db.prepare(`
    SELECT DISTINCT i.sku
    FROM purchase_order_items i
    JOIN purchase_orders o ON o.id = i.po_id
    WHERE o.status = 'ordered' AND i.sku IN (${placeholders})
    ORDER BY i.sku ASC
  `).all(...skus).map((r) => r.sku);
}

function logActivity({ user, action, item, sku, change, reason }) {
  db.prepare(`
    INSERT INTO activity_logs (timestamp, user, emp_id, action, item, sku, change, device_id, reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    nowIso(),
    user?.name ?? 'System',
    user?.id != null ? `EMP-${String(user.id).padStart(3, '0')}` : 'EMP-000',
    action,
    item ?? null,
    sku ?? null,
    change ?? null,
    'WEB-APP',
    reason ?? null,
  );
}

// Creates an 'ordered' PO. Assumes shape/range validation already happened in the
// route; still verifies every SKU exists (400 naming the unknown ones) because the
// restock endpoints call this directly. Duplicate SKUs within one request are merged
// into a single line (UNIQUE(po_id, sku)). Returns { order, warning } where warning
// is null or { duplicateOpenSkus: [...] } — see the header comment.
export function createPurchaseOrder({ items, note = null }, user) {
  ensurePurchaseOrdersSchema();

  const merged = new Map();
  for (const item of items) {
    const existing = merged.get(item.sku);
    if (existing) {
      existing.qty += item.qty;
      if (existing.unitCost == null && item.unitCost != null) existing.unitCost = item.unitCost;
    } else {
      merged.set(item.sku, { sku: item.sku, qty: item.qty, unitCost: item.unitCost ?? null });
    }
  }
  const lines = [...merged.values()];
  for (const line of lines) {
    if (line.qty > MAX_PO_QTY) {
      throw httpError(400, `qty for ${line.sku} must be between 1 and ${MAX_PO_QTY}`);
    }
  }

  const products = new Map(
    db.prepare(`SELECT id, name, cost FROM products WHERE id IN (${lines.map(() => '?').join(', ')})`)
      .all(...lines.map((l) => l.sku))
      .map((p) => [p.id, p]),
  );
  const unknown = lines.filter((l) => !products.has(l.sku)).map((l) => l.sku);
  if (unknown.length > 0) {
    throw httpError(400, `Unknown SKU(s): ${unknown.join(', ')}`);
  }

  // Computed before inserting, so the new order never warns about itself.
  const duplicates = duplicateOpenSkus(lines.map((l) => l.sku));

  const trimmedNote = typeof note === 'string' && note.trim() ? note.trim() : null;
  let poId;
  const apply = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO purchase_orders (status, created_by, created_by_name, created_at, received_at, note)
      VALUES ('ordered', ?, ?, ?, NULL, ?)
    `).run(user?.id ?? null, user?.name ?? null, nowIso(), trimmedNote);
    poId = Number(info.lastInsertRowid);
    const insertItem = db.prepare(
      'INSERT INTO purchase_order_items (po_id, sku, qty, unit_cost) VALUES (?, ?, ?, ?)',
    );
    for (const line of lines) {
      insertItem.run(poId, line.sku, line.qty, line.unitCost ?? products.get(line.sku).cost ?? null);
    }
    logActivity({
      user,
      action: 'Purchase Order',
      item: `Purchase order #${poId}`,
      change: null,
      reason: `Ordered ${lines.reduce((s, l) => s + l.qty, 0)} units across ${lines.length} SKU(s)`,
    });
  });
  apply();

  return {
    order: getPurchaseOrder(poId),
    warning: duplicates.length > 0 ? { duplicateOpenSkus: duplicates } : null,
  };
}

// Marks an 'ordered' PO received and adds every item's qty to stock, logging each
// line as a 'Restock' movement (see header). One transaction: status flip, stock
// adds, and movement logs land together or not at all. 404 unknown id, 409 if the
// order is not still 'ordered' (double-receive / receive-after-cancel).
export function receivePurchaseOrder(id, user) {
  ensurePurchaseOrdersSchema();
  const existing = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id);
  if (!existing) throw httpError(404, `Purchase order ${id} not found`);
  if (existing.status !== 'ordered') {
    throw httpError(409, `Purchase order ${id} is already ${existing.status} and cannot be received`);
  }

  const items = itemsFor(id);
  const apply = db.transaction(() => {
    // Re-check inside the transaction so a concurrent receive/cancel cannot slip
    // between the check above and the stock adds.
    const current = db.prepare('SELECT status FROM purchase_orders WHERE id = ?').get(id);
    if (current.status !== 'ordered') {
      throw httpError(409, `Purchase order ${id} is already ${current.status} and cannot be received`);
    }
    for (const item of items) {
      db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(item.qty, item.sku);
      logActivity({
        user,
        action: 'Restock',
        item: item.name ?? item.sku,
        sku: item.sku,
        change: `+${item.qty}`,
        reason: `Purchase order #${id} received`,
      });
    }
    db.prepare("UPDATE purchase_orders SET status = 'received', received_at = ? WHERE id = ?")
      .run(nowIso(), id);
  });
  apply();

  return getPurchaseOrder(id);
}

// Cancels an 'ordered' PO. Stock is untouched (nothing was added yet). 404 unknown
// id, 409 if already received/cancelled.
export function cancelPurchaseOrder(id, user) {
  ensurePurchaseOrdersSchema();
  const existing = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id);
  if (!existing) throw httpError(404, `Purchase order ${id} not found`);
  if (existing.status !== 'ordered') {
    throw httpError(409, `Purchase order ${id} is already ${existing.status} and cannot be cancelled`);
  }

  const apply = db.transaction(() => {
    const current = db.prepare('SELECT status FROM purchase_orders WHERE id = ?').get(id);
    if (current.status !== 'ordered') {
      throw httpError(409, `Purchase order ${id} is already ${current.status} and cannot be cancelled`);
    }
    db.prepare("UPDATE purchase_orders SET status = 'cancelled' WHERE id = ?").run(id);
    logActivity({
      user,
      action: 'Purchase Order',
      item: `Purchase order #${id}`,
      change: null,
      reason: 'Cancelled',
    });
  });
  apply();

  return getPurchaseOrder(id);
}
