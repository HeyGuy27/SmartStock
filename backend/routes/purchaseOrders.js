import { Router } from 'express';
import {
  PO_STATUSES,
  MAX_PO_ITEMS,
  MAX_PO_QTY,
  MAX_PO_UNIT_COST,
  MAX_PO_NOTE_LENGTH,
  createPurchaseOrder,
  listPurchaseOrders,
  getPurchaseOrder,
  receivePurchaseOrder,
  cancelPurchaseOrder,
} from '../lib/purchaseOrders.js';
import {
  isPlainObject,
  validateBodyObject,
  validateString,
  validateNumber,
  validateEnum,
  firstError,
} from '../lib/validate.js';

// Purchase orders API. Auth matches the rest of the inventory surface: any
// authenticated user (admin or worker) may create/receive/cancel — the same level
// as single-product restock and alert handling. requireAuth is applied in app.js.
//
//   POST /api/purchase-orders            { items: [{ sku, qty, unitCost? }], note? }
//                                        -> 201 { ...order, warning }
//                                        warning is null, or { duplicateOpenSkus: [...] }
//                                        when a SKU is already on another open PO
//                                        (allowed, but surfaced — see lib/purchaseOrders.js)
//   GET  /api/purchase-orders?status=ordered|received|cancelled&limit=
//   GET  /api/purchase-orders/:id
//   POST /api/purchase-orders/:id/receive  adds stock, logs 'Restock' movements
//   POST /api/purchase-orders/:id/cancel
// Receive/cancel on a non-'ordered' order -> 409; unknown id -> 404.

const router = Router();

function parseId(req, res) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(404).json({ error: `Purchase order ${req.params.id} not found` });
    return null;
  }
  return id;
}

function sendLibError(res, err) {
  if (err?.status) return res.status(err.status).json({ error: err.message });
  throw err;
}

router.post('/', (req, res) => {
  const err = firstError(
    validateBodyObject(req.body),
    validateString(req.body?.note, 'note', { maxLength: MAX_PO_NOTE_LENGTH }),
  );
  if (err) return res.status(400).json({ error: err });

  const { items, note } = req.body;
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'items (non-empty array) is required' });
  }
  if (items.length > MAX_PO_ITEMS) {
    return res.status(400).json({ error: `items must contain at most ${MAX_PO_ITEMS} entries` });
  }

  const lines = [];
  for (const [index, item] of items.entries()) {
    if (!isPlainObject(item)) {
      return res.status(400).json({ error: `items[${index}] must be an object` });
    }
    const itemErr = firstError(
      validateString(item.sku, `items[${index}].sku`, { required: true, maxLength: 64 }),
      validateNumber(item.qty, `items[${index}].qty`, {
        required: true, min: 1, max: MAX_PO_QTY, integer: true,
      }),
      validateNumber(item.unitCost, `items[${index}].unitCost`, {
        min: 0, max: MAX_PO_UNIT_COST,
      }),
    );
    if (itemErr) return res.status(400).json({ error: itemErr });
    lines.push({
      sku: item.sku.trim(),
      qty: Number(item.qty),
      unitCost: item.unitCost === undefined || item.unitCost === null || item.unitCost === ''
        ? null
        : Number(item.unitCost),
    });
  }

  try {
    const { order, warning } = createPurchaseOrder({ items: lines, note }, req.user);
    return res.status(201).json({ ...order, warning });
  } catch (e) {
    return sendLibError(res, e);
  }
});

router.get('/', (req, res) => {
  const err = firstError(
    validateEnum(req.query.status, 'status', PO_STATUSES),
    validateNumber(req.query.limit, 'limit', { min: 1, max: 500, integer: true }),
  );
  if (err) return res.status(400).json({ error: err });
  res.json(listPurchaseOrders(req.query.status || null, req.query.limit));
});

router.get('/:id', (req, res) => {
  const id = parseId(req, res);
  if (id === null) return;
  const order = getPurchaseOrder(id);
  if (!order) return res.status(404).json({ error: `Purchase order ${id} not found` });
  res.json(order);
});

router.post('/:id/receive', (req, res) => {
  const id = parseId(req, res);
  if (id === null) return;
  try {
    res.json(receivePurchaseOrder(id, req.user));
  } catch (e) {
    sendLibError(res, e);
  }
});

router.post('/:id/cancel', (req, res) => {
  const id = parseId(req, res);
  if (id === null) return;
  try {
    res.json(cancelPurchaseOrder(id, req.user));
  } catch (e) {
    sendLibError(res, e);
  }
});

export default router;
