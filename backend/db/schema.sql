DROP TABLE IF EXISTS activity_logs;
DROP TABLE IF EXISTS sales;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS simulation_state;

CREATE TABLE products (
  id                TEXT PRIMARY KEY,
  name              TEXT NOT NULL,
  category          TEXT NOT NULL,
  price             REAL NOT NULL,
  stock             INTEGER NOT NULL,
  threshold         INTEGER NOT NULL,
  img               TEXT,
  last_sold_date    TEXT,
  days_unsold       INTEGER NOT NULL DEFAULT 0,
  revenue_potential REAL NOT NULL DEFAULT 0
);

CREATE TABLE sales (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  sku_id        TEXT NOT NULL REFERENCES products(id),
  date          TEXT NOT NULL,
  units_sold    INTEGER NOT NULL,
  is_weekend    INTEGER NOT NULL DEFAULT 0,
  is_promotion  INTEGER NOT NULL DEFAULT 0,
  is_stockout   INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_sales_sku_date ON sales(sku_id, date);
CREATE INDEX idx_sales_date ON sales(date);

CREATE TABLE activity_logs (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  timestamp  TEXT NOT NULL,
  user       TEXT NOT NULL,
  emp_id     TEXT NOT NULL,
  action     TEXT NOT NULL,
  item       TEXT,
  sku        TEXT,
  change     TEXT,
  device_id  TEXT
);

CREATE TABLE users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'admin'
);

-- Single-row table tracking the store simulation's in-game clock and run state
CREATE TABLE simulation_state (
  id               INTEGER PRIMARY KEY CHECK (id = 1),
  current_date     TEXT NOT NULL,
  is_running       INTEGER NOT NULL DEFAULT 0,
  tick_interval_ms INTEGER NOT NULL DEFAULT 3000
);
