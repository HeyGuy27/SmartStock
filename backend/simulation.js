import db from './db/connection.js';

let intervalHandle = null;
let baselineDemandCache = null;

function isWeekend(dateStr) {
  const day = new Date(`${dateStr}T00:00:00Z`).getUTCDay(); // 0=Sun..6=Sat
  return day === 0 || day === 6;
}

function isHolidaySeason(dateStr) {
  const month = new Date(`${dateStr}T00:00:00Z`).getUTCMonth() + 1;
  return month === 11 || month === 12;
}

function dateOffset(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Knuth's algorithm — fine for the small lambdas (a few units/day) this store deals in
function poissonRandom(lambda) {
  if (lambda <= 0) return 0;
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= Math.random();
  } while (p > L);
  return k - 1;
}

function logActivity({ action, item, sku, change }) {
  db.prepare(`
    INSERT INTO activity_logs (timestamp, user, emp_id, action, item, sku, change, device_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    new Date().toISOString().replace('T', ' ').slice(0, 19),
    'Store Simulator',
    'SYS-SIM',
    action,
    item,
    sku,
    change,
    'SIMULATION'
  );
}

// Each SKU's implied daily demand rate, estimated from its own real (non-stockout) sales history —
// keeps simulated activity consistent with how that product has actually been selling.
function getBaselineDemand() {
  if (!baselineDemandCache) {
    const rows = db.prepare(`
      SELECT sku_id, AVG(units_sold) as avg_units
      FROM sales WHERE is_stockout = 0
      GROUP BY sku_id
    `).all();
    baselineDemandCache = new Map(rows.map(r => [r.sku_id, Math.max(0.5, r.avg_units)]));
  }
  return baselineDemandCache;
}

function advanceOneDay() {
  const state = db.prepare('SELECT * FROM simulation_state WHERE id = 1').get();
  const simDate = state.current_date;
  const weekend = isWeekend(simDate) ? 1 : 0;
  const holidaySeason = isHolidaySeason(simDate);

  const products = db.prepare('SELECT * FROM products').all();
  const demand = getBaselineDemand();

  const insertSale = db.prepare(`
    INSERT INTO sales (sku_id, date, units_sold, is_weekend, is_promotion, is_stockout)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const updateProduct = db.prepare(`
    UPDATE products SET stock = ?, last_sold_date = ?, days_unsold = ? WHERE id = ?
  `);

  const restocked = [];

  const runDay = db.transaction(() => {
    for (const p of products) {
      let expected = demand.get(p.id) ?? 2;
      if (weekend) expected *= 1.3;
      if (holidaySeason) expected *= 1.5;
      const isPromo = Math.random() < 0.05 ? 1 : 0;
      if (isPromo) expected *= 2.0;

      const startStock = p.stock;
      const desired = poissonRandom(expected);
      const unitsSold = Math.min(desired, startStock);
      const isStockout = desired > startStock ? 1 : 0;
      let newStock = startStock - unitsSold;

      insertSale.run(p.id, simDate, unitsSold, weekend, isPromo, isStockout);

      const newLastSoldDate = unitsSold > 0 ? simDate : p.last_sold_date;
      const newDaysUnsold = unitsSold > 0 ? 0 : (p.days_unsold || 0) + 1;

      if (newStock < p.threshold) {
        const restockedTo = p.threshold + 5 + Math.ceil(0.1 * p.threshold);
        const restockAmount = restockedTo - newStock;
        restocked.push({ id: p.id, name: p.name, amount: restockAmount });
        newStock = restockedTo;
      }

      updateProduct.run(newStock, newLastSoldDate, newDaysUnsold, p.id);
    }

    db.prepare('UPDATE simulation_state SET current_date = ? WHERE id = 1').run(dateOffset(simDate, 1));
  });

  runDay();

  restocked.forEach(r => {
    logActivity({ action: 'Auto Restock', item: r.name, sku: r.id, change: `+${r.amount}` });
  });

  return { simDate, restockedCount: restocked.length };
}

export function startSimulation(tickIntervalMs) {
  stopSimulation();
  db.prepare('UPDATE simulation_state SET is_running = 1, tick_interval_ms = ? WHERE id = 1').run(tickIntervalMs);
  intervalHandle = setInterval(() => {
    try {
      advanceOneDay();
    } catch (err) {
      console.error('Simulation tick failed:', err);
    }
  }, tickIntervalMs);
}

export function setTickInterval(tickIntervalMs) {
  db.prepare('UPDATE simulation_state SET tick_interval_ms = ? WHERE id = 1').run(tickIntervalMs);
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = setInterval(() => {
      try {
        advanceOneDay();
      } catch (err) {
        console.error('Simulation tick failed:', err);
      }
    }, tickIntervalMs);
  }
}

export function stopSimulation() {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
  db.prepare('UPDATE simulation_state SET is_running = 0 WHERE id = 1').run();
}

export function getSimulationStatus() {
  return db.prepare('SELECT * FROM simulation_state WHERE id = 1').get();
}
