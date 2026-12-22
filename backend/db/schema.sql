DROP TABLE IF EXISTS purchase_order_items;
DROP TABLE IF EXISTS purchase_orders;
DROP TABLE IF EXISTS assistant_audit_log;
DROP TABLE IF EXISTS alert_handling_history;
DROP TABLE IF EXISTS alerts;
DROP TABLE IF EXISTS stock_baselines;
DROP TABLE IF EXISTS activity_logs;
DROP TABLE IF EXISTS promotions;
DROP TABLE IF EXISTS returns;
DROP TABLE IF EXISTS pending_returns;
DROP TABLE IF EXISTS pending_refund_decisions;
DROP TABLE IF EXISTS sales;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS simulation_state;
DROP TABLE IF EXISTS app_settings;

CREATE TABLE categories (
  name         TEXT PRIMARY KEY,
  icon         TEXT NOT NULL DEFAULT 'tag',
  color        TEXT NOT NULL DEFAULT 'slate',
  hebrew_name  TEXT
);

CREATE TABLE products (
  id                TEXT PRIMARY KEY,
  name              TEXT NOT NULL,
  category          TEXT NOT NULL REFERENCES categories(name),
  price             REAL NOT NULL,
  cost              REAL NOT NULL DEFAULT 0,
  stock             INTEGER NOT NULL,
  threshold         INTEGER NOT NULL,
  img               TEXT,
  last_sold_date    TEXT,
  days_unsold       INTEGER NOT NULL DEFAULT 0,
  revenue_potential REAL NOT NULL DEFAULT 0,
  hebrew_name       TEXT
);

CREATE TABLE sales (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  sku_id        TEXT NOT NULL REFERENCES products(id),
  date          TEXT NOT NULL,
  units_sold    INTEGER NOT NULL,
  is_weekend    INTEGER NOT NULL DEFAULT 0,
  is_promotion  INTEGER NOT NULL DEFAULT 0,
  is_stockout   INTEGER NOT NULL DEFAULT 0,
  unit_price    REAL
);
CREATE INDEX idx_sales_sku_date ON sales(sku_id, date);
CREATE INDEX idx_sales_date ON sales(date);

-- Returns that have actually happened (a customer brought something back on this date).
-- is_broken=0 returns are resellable (added straight back to products.stock). is_broken=1
-- returns are never restocked — instead a supplier refund is requested (see
-- pending_refund_decisions below), and refund_status/refund_pct/refund_amount/
-- refund_resolved_date record how that was eventually resolved ('none' for resellable returns).
CREATE TABLE returns (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  sku_id              TEXT NOT NULL REFERENCES products(id),
  date                TEXT NOT NULL,
  units_returned      INTEGER NOT NULL,
  is_broken           INTEGER NOT NULL DEFAULT 0,
  refund_status       TEXT NOT NULL DEFAULT 'none',
  refund_pct          REAL,
  refund_amount       REAL,
  refund_resolved_date TEXT
);
CREATE INDEX idx_returns_sku_date ON returns(sku_id, date);
CREATE INDEX idx_returns_date ON returns(date);

-- Returns that have been "decided" (a sale triggered one) but whose date hasn't arrived yet —
-- real returns happen days after purchase, not instantly, so these mature over time as the
-- simulation's clock advances past return_date.
CREATE TABLE pending_returns (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  sku_id      TEXT NOT NULL REFERENCES products(id),
  return_date TEXT NOT NULL,
  units       INTEGER NOT NULL
);
CREATE INDEX idx_pending_returns_date ON pending_returns(return_date);

-- A broken return's supplier refund decision (decline/full/partial), maturing a few simulated
-- days after the return itself — mirrors pending_returns' own deferred-maturity pattern.
CREATE TABLE pending_refund_decisions (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  return_id     INTEGER NOT NULL REFERENCES returns(id),
  decision_date TEXT NOT NULL
);
CREATE INDEX idx_pending_refund_decisions_date ON pending_refund_decisions(decision_date);

CREATE TABLE activity_logs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  timestamp  TEXT NOT NULL,
  user       TEXT NOT NULL,
  emp_id     TEXT NOT NULL,
  action     TEXT NOT NULL,
  item       TEXT,
  sku        TEXT,
  change     TEXT,
  device_id  TEXT,
  reason     TEXT
);

CREATE TABLE users (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  email             TEXT NOT NULL UNIQUE,
  password_hash     TEXT NOT NULL,
  name              TEXT NOT NULL,
  role              TEXT NOT NULL DEFAULT 'admin',
  avatar            TEXT,
  notification_prefs TEXT
);

-- Single-row table for app-wide settings that used to be hardcoded (e.g. the dead-stock
-- inactivity threshold), so the Admin page's controls have something real to read/write.
CREATE TABLE app_settings (
  id                        INTEGER PRIMARY KEY CHECK (id = 1),
  dead_stock_days           INTEGER NOT NULL DEFAULT 90,
  default_threshold         INTEGER NOT NULL DEFAULT 20,
  restock_buffer_pct        INTEGER NOT NULL DEFAULT 10,
  exchange_rate_usd_ils     REAL,
  exchange_rate_updated_at  TEXT
);

-- Single-row table tracking the store simulation's in-game clock and run state
CREATE TABLE simulation_state (
  id               INTEGER PRIMARY KEY CHECK (id = 1),
  current_date     TEXT NOT NULL,
  is_running       INTEGER NOT NULL DEFAULT 0,
  tick_interval_ms INTEGER NOT NULL DEFAULT 3000
);

-- Anomaly (unusual sales spike/drop) and shrinkage (unexplained stock loss) alerts.
-- UNIQUE(sku_id, type, created_at) makes detector re-runs (e.g. the manual debug endpoint) idempotent.
CREATE TABLE alerts (
  id                     INTEGER PRIMARY KEY AUTOINCREMENT,
  type                   TEXT NOT NULL,
  severity               TEXT NOT NULL DEFAULT 'medium',
  sku_id                 TEXT NOT NULL REFERENCES products(id),
  message                TEXT NOT NULL,
  detail                 TEXT,
  created_at             TEXT NOT NULL,
  is_read                INTEGER NOT NULL DEFAULT 0,
  -- Handling workflow (see backend/lib/alertHandling.js): open -> acknowledged /
  -- investigating -> resolved (with a resolution reason). Resolved alerts leave the
  -- active list but stay queryable via GET /api/alerts/history.
  handling_status        TEXT NOT NULL DEFAULT 'open'
                           CHECK (handling_status IN ('open', 'acknowledged', 'investigating', 'resolved')),
  status_updated_by_id   INTEGER,
  status_updated_by_name TEXT,
  status_updated_at      TEXT,
  resolution_reason      TEXT
                           CHECK (resolution_reason IS NULL OR resolution_reason IN
                             ('damaged', 'theft_suspected', 'counting_error', 'supplier_shortfall', 'other')),
  resolution_note        TEXT,
  resolved_by_id         INTEGER,
  resolved_by_name       TEXT,
  resolved_at            TEXT,
  UNIQUE(sku_id, type, created_at)
);
CREATE INDEX idx_alerts_created_at ON alerts(created_at);
CREATE INDEX idx_alerts_unread ON alerts(is_read);
CREATE INDEX idx_alerts_handling_status ON alerts(handling_status);

-- Append-only audit trail of every alert handling transition (who/when/reason/note).
CREATE TABLE alert_handling_history (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  alert_id    INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  from_status TEXT NOT NULL,
  to_status   TEXT NOT NULL,
  reason      TEXT,
  note        TEXT,
  user_id     INTEGER,
  user_name   TEXT,
  created_at  TEXT NOT NULL
);
CREATE INDEX idx_alert_handling_history_alert ON alert_handling_history(alert_id, id);

-- Per-product ground-truth stock snapshot used to reconcile expected vs. actual stock going
-- forward, so shrinkage detection has a non-circular baseline (see backend/lib/shrinkageDetection.js).
CREATE TABLE stock_baselines (
  sku_id         TEXT PRIMARY KEY REFERENCES products(id),
  baseline_date  TEXT NOT NULL,
  baseline_stock INTEGER NOT NULL,
  last_alert_gap INTEGER NOT NULL DEFAULT 0
);

-- Persisted discount campaigns (Promotions page). One row per SKU per campaign so a single
-- "campaign" can span multiple SKUs (grouped by campaign_name/created_at) while each SKU can
-- still be reconciled/ended independently.
CREATE TABLE promotions (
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
CREATE INDEX idx_promotions_sku_status ON promotions(sku_id, status);

-- Audit log for Atlas-initiated mutations, with before/after snapshots for undo
-- (see backend/lib/assistantAudit.js).
CREATE TABLE assistant_audit_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at  TEXT NOT NULL,
  user_id     INTEGER,
  user_name   TEXT,
  action      TEXT NOT NULL,
  target      TEXT,
  summary     TEXT,
  before_json TEXT,
  after_json  TEXT,
  status      TEXT NOT NULL DEFAULT 'applied',
  undone_at   TEXT,
  undone_by   TEXT
);
CREATE INDEX idx_assistant_audit_created ON assistant_audit_log(created_at DESC);

-- Purchase orders: ordered -> received/cancelled replenishment lifecycle
-- (see backend/lib/purchaseOrders.js). Receiving adds stock and logs a 'Restock'
-- activity movement per item, so shrinkage reconstruction treats the delivery as
-- explained. unit_cost snapshots the product cost at order time when not supplied.
CREATE TABLE purchase_orders (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  status          TEXT NOT NULL DEFAULT 'ordered'
                    CHECK (status IN ('ordered', 'received', 'cancelled')),
  created_by      INTEGER,
  created_by_name TEXT,
  created_at      TEXT NOT NULL,
  received_at     TEXT,
  note            TEXT
);
CREATE INDEX idx_purchase_orders_status ON purchase_orders(status, id DESC);

CREATE TABLE purchase_order_items (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  po_id     INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  sku       TEXT NOT NULL REFERENCES products(id),
  qty       INTEGER NOT NULL CHECK (qty > 0),
  unit_cost REAL,
  UNIQUE(po_id, sku)
);
CREATE INDEX idx_purchase_order_items_po ON purchase_order_items(po_id);
CREATE INDEX idx_purchase_order_items_sku ON purchase_order_items(sku);
