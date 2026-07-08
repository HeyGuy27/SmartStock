// Shared date-range/period helpers, used by both the Dashboard's 30-day trend comparison
// (routes/dashboard.js) and the Quarterly/Yearly Reports page (routes/periodReports.js).
// Every function here is a pure, generic date-range operation — none of it assumes any
// particular period length, so the same helpers serve a 30-day window just as well as a
// calendar quarter or year.
import db from '../db/connection.js';

export function getReferenceDate() {
  const row = db.prepare('SELECT MAX(date) as maxDate FROM sales').get();
  return row.maxDate;
}

export function dateOffset(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Profit is derived from each product's real `cost` column (category-differentiated, seeded with
// realistic margin variation) rather than a single flat COGS rate applied to every product —
// margin now genuinely differs by product/category instead of being a constant 35% for everything.
export function periodTotals(startDate, endDate) {
  return db.prepare(`
    SELECT
      COALESCE(SUM(s.units_sold * COALESCE(s.unit_price, p.price)), 0) as revenue,
      COALESCE(SUM(s.units_sold * p.cost), 0) as cost,
      COALESCE(SUM(s.units_sold), 0) as units
    FROM sales s
    JOIN products p ON p.id = s.sku_id
    WHERE s.date BETWEEN ? AND ?
  `).get(startDate, endDate);
}

export function periodReturns(startDate, endDate) {
  const row = db.prepare(`
    SELECT COALESCE(SUM(r.units_returned * p.price), 0) as value
    FROM returns r
    JOIN products p ON p.id = r.sku_id
    WHERE r.date BETWEEN ? AND ?
  `).get(startDate, endDate);
  return row.value;
}

export function pctChange(current, previous) {
  if (!previous) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

// periodKey groups rows into real calendar quarters/years directly in SQL (e.g. "2038-Q1", "2038"),
// not rolling windows — used by both the all-products Quarterly/Yearly report and the per-product
// sales-history modal, so real calendar boundaries read naturally ("Q3 vs Q2") either way.
export function periodKeyExpr(column, isQuarterly) {
  return isQuarterly
    ? `strftime('%Y', ${column}) || '-Q' || ((CAST(strftime('%m', ${column}) AS INTEGER) - 1) / 3 + 1)`
    : `strftime('%Y', ${column})`;
}

export function labelFor(periodKey, isQuarterly) {
  if (!isQuarterly) return periodKey;
  const [year, q] = periodKey.split('-Q');
  return `Q${q} ${year}`;
}

export function boundsFor(periodKey, isQuarterly) {
  if (!isQuarterly) {
    return { start: `${periodKey}-01-01`, end: `${periodKey}-12-31` };
  }
  const [year, q] = periodKey.split('-Q').map((v, i) => (i === 0 ? v : Number(v)));
  const startMonth = (q - 1) * 3 + 1;
  const endMonth = startMonth + 2;
  const lastDay = new Date(Date.UTC(Number(year), endMonth, 0)).getUTCDate();
  return {
    start: `${year}-${String(startMonth).padStart(2, '0')}-01`,
    end: `${year}-${String(endMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
  };
}
