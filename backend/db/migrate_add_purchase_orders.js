// Additive-only migration: creates purchase_orders + purchase_order_items on an
// EXISTING database. (backend/lib/purchaseOrders.js also ensures them at startup, so
// this is for parity with the other migrate_* scripts / explicit ops runs.)
import { ensurePurchaseOrdersSchema } from '../lib/purchaseOrders.js';

ensurePurchaseOrdersSchema();
console.log('purchase_orders / purchase_order_items tables ensured.');
