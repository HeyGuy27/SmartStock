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

// Fisher-Yates shuffle — used so each simulated day processes products in a different order,
// otherwise every "recent" list (sales feed, restocks) would forever show the same handful of
// SKUs (whichever happen to be last in the DB's natural row order), never anything else.
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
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

// timestamp defaults to real wall-clock time, but simulation events pass the in-game simDate instead —
// otherwise this log would show 2026 (today) sitting next to a Live Sales Feed showing year 2031+.
function logActivity({ action, item, sku, change, timestamp }) {
  db.prepare(`
    INSERT INTO activity_logs (timestamp, user, emp_id, action, item, sku, change, device_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    timestamp || new Date().toISOString().replace('T', ' ').slice(0, 19),
    'Store Simulator',
    'SYS-SIM',
    action,
    item,
    sku,
    change,
    'SIMULATION'
  );
}

// Simulates an imperfect restock decision: most of the time the order is close to ideal, but
// sometimes (imagine a planner misreading a demand spike, or a supplier minimum order quantity)
// it badly over- or under-shoots. Overshooting creates real dead stock (ordered too much, it just
// sits). Undershooting means the next batch of sales gets capped by low stock, artificially
// suppressing realized demand in the training data — exactly like the original historical data
// before restocking kept things healthy. This is what lets the model see (and eventually learn to
// avoid) both failure modes, not just a world where every restock happens to be exactly right.
function pickOrderAccuracy() {
  const roll = Math.random();
  if (roll < 0.08) return 0.25 + Math.random() * 0.3;  // ~8%: badly under-order (0.25x-0.55x ideal)
  if (roll < 0.16) return 1.6 + Math.random() * 0.8;   // ~8%: badly over-order (1.6x-2.4x ideal)
  return 0.85 + Math.random() * 0.3;                    // otherwise: roughly on target (0.85x-1.15x)
}

// Real-world return-rate benchmarks by category (NRF 2025 Retail Returns Landscape / industry
// e-commerce studies): apparel/accessories run highest (13-20%, driven by fit/style fit), home
// goods average ~19%, electronics lowest of the three at 8-15% (spec-driven, less subjective).
// Sources: richpanel.com/learn/ecommerce-return-rates, capitaloneshopping.com/research/average-retail-return-rate,
// branvas.com/blogs/news/ecommerce-return-rate-by-category, statista.com (most-returned categories chart).
const CATEGORY_RETURN_RATES = {
  Electronics: 0.11,
  Lifestyles: 0.14,
  Accessories: 0.15,
};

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

  // Apply any returns whose delay has matured as of today, BEFORE today's sales are computed,
  // so returned stock is genuinely available to sell again the same day.
  const dueReturns = db.prepare(`
    SELECT pr.*, p.name as product_name
    FROM pending_returns pr
    JOIN products p ON p.id = pr.sku_id
    WHERE pr.return_date = ?
  `).all(simDate);

  const applyReturns = db.transaction(() => {
    for (const ret of dueReturns) {
      db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(ret.units, ret.sku_id);
      db.prepare('INSERT INTO returns (sku_id, date, units_returned) VALUES (?, ?, ?)').run(ret.sku_id, simDate, ret.units);
    }
    db.prepare('DELETE FROM pending_returns WHERE return_date = ?').run(simDate);
  });
  applyReturns();

  dueReturns.forEach(ret => {
    logActivity({ action: 'Return', item: ret.product_name, sku: ret.sku_id, change: `+${ret.units}`, timestamp: `${simDate} 00:00:00` });
  });

  const products = shuffle(db.prepare('SELECT * FROM products').all());
  const demand = getBaselineDemand();

  const insertSale = db.prepare(`
    INSERT INTO sales (sku_id, date, units_sold, is_weekend, is_promotion, is_stockout)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const updateProduct = db.prepare(`
    UPDATE products SET stock = ?, last_sold_date = ?, days_unsold = ? WHERE id = ?
  `);
  const insertPendingReturn = db.prepare(`
    INSERT INTO pending_returns (sku_id, return_date, units) VALUES (?, ?, ?)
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

      // Some of today's sale may come back as a return in a few days — not instant, since real
      // customers take time to decide/ship something back.
      if (unitsSold > 0) {
        const returnRate = CATEGORY_RETURN_RATES[p.category] ?? 0.12;
        if (Math.random() < returnRate) {
          const unitsToReturn = 1 + Math.floor(Math.random() * unitsSold);
          const delayDays = 3 + Math.floor(Math.random() * 12); // arrives 3-14 days later
          insertPendingReturn.run(p.id, dateOffset(simDate, delayDays), unitsToReturn);
        }
      }

      const newLastSoldDate = unitsSold > 0 ? simDate : p.last_sold_date;
      const newDaysUnsold = unitsSold > 0 ? 0 : (p.days_unsold || 0) + 1;

      if (newStock < p.threshold) {
        const idealTarget = p.threshold + 5 + Math.ceil(0.1 * p.threshold);
        const idealAmount = idealTarget - newStock;
        const restockAmount = Math.max(1, Math.round(idealAmount * pickOrderAccuracy()));
        restocked.push({ id: p.id, name: p.name, amount: restockAmount });
        newStock += restockAmount;
      }

      updateProduct.run(newStock, newLastSoldDate, newDaysUnsold, p.id);
    }

    db.prepare('UPDATE simulation_state SET current_date = ? WHERE id = 1').run(dateOffset(simDate, 1));
  });

  runDay();

  restocked.forEach(r => {
    logActivity({ action: 'Auto Restock', item: r.name, sku: r.id, change: `+${r.amount}`, timestamp: `${simDate} 00:00:00` });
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
