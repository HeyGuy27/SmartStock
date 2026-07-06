import { Router } from 'express';
import db from '../db/connection.js';

const router = Router();
const COGS_RATE = 0.65;

function getReferenceDate() {
  const row = db.prepare('SELECT MAX(date) as maxDate FROM sales').get();
  return row.maxDate;
}

function dateOffset(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function periodTotals(startDate, endDate) {
  return db.prepare(`
    SELECT
      COALESCE(SUM(s.units_sold * p.price), 0) as revenue,
      COALESCE(SUM(s.units_sold), 0) as units
    FROM sales s
    JOIN products p ON p.id = s.sku_id
    WHERE s.date BETWEEN ? AND ?
  `).get(startDate, endDate);
}

function periodReturns(startDate, endDate) {
  const row = db.prepare(`
    SELECT COALESCE(SUM(r.units_returned * p.price), 0) as value
    FROM returns r
    JOIN products p ON p.id = r.sku_id
    WHERE r.date BETWEEN ? AND ?
  `).get(startDate, endDate);
  return row.value;
}

function pctChange(current, previous) {
  if (!previous) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

router.get('/summary', (req, res) => {
  const referenceDate = getReferenceDate();
  if (!referenceDate) {
    return res.json({
      totalSales: 0, totalReturns: 0, totalPurchase: 0, profit: 0,
      trends: { sales: 0, returns: 0, purchase: 0, profit: 0 },
      categoryBreakdown: [], topSelling: [], referenceDate: null,
    });
  }

  const recentEnd = referenceDate;
  const recentStart = dateOffset(referenceDate, -29);
  const prevEnd = dateOffset(referenceDate, -30);
  const prevStart = dateOffset(referenceDate, -59);

  const recent = periodTotals(recentStart, recentEnd);
  const previous = periodTotals(prevStart, prevEnd);
  const recentReturns = periodReturns(recentStart, recentEnd);
  const prevReturns = periodReturns(prevStart, prevEnd);

  const totalSales = Math.round(recent.revenue);
  const totalReturns = Math.round(recentReturns);
  const totalPurchase = Math.round(recent.revenue * COGS_RATE);
  const profit = totalSales - totalPurchase;

  const prevSales = previous.revenue;
  const prevPurchase = previous.revenue * COGS_RATE;
  const prevProfit = prevSales - prevPurchase;

  const categoryRows = db.prepare(`
    SELECT p.category as category, COALESCE(SUM(s.units_sold * p.price), 0) as revenue
    FROM sales s
    JOIN products p ON p.id = s.sku_id
    WHERE s.date BETWEEN ? AND ?
    GROUP BY p.category
  `).all(recentStart, recentEnd);

  const totalCategoryRevenue = categoryRows.reduce((sum, r) => sum + r.revenue, 0);
  const categoryBreakdown = categoryRows.map(r => ({
    name: r.category,
    value: totalCategoryRevenue > 0 ? Math.round((r.revenue / totalCategoryRevenue) * 1000) / 10 : 0,
  }));

  const topSellingRows = db.prepare(`
    SELECT p.id as sku, p.name as name, p.img as img, COALESCE(SUM(s.units_sold), 0) as unitsSold
    FROM sales s
    JOIN products p ON p.id = s.sku_id
    WHERE s.date BETWEEN ? AND ?
    GROUP BY p.id
    ORDER BY unitsSold DESC
    LIMIT 10
  `).all(recentStart, recentEnd);

  const prevUnitsBySku = new Map(
    db.prepare(`
      SELECT sku_id, COALESCE(SUM(units_sold), 0) as units
      FROM sales
      WHERE date BETWEEN ? AND ?
      GROUP BY sku_id
    `).all(prevStart, prevEnd).map(r => [r.sku_id, r.units])
  );

  const topSelling = topSellingRows.map(r => ({
    sku: r.sku,
    name: r.name,
    img: r.img,
    unitsSold: r.unitsSold,
    trendPct: pctChange(r.unitsSold, prevUnitsBySku.get(r.sku) || 0),
  }));

  res.json({
    totalSales,
    totalReturns,
    totalPurchase,
    profit,
    trends: {
      sales: pctChange(totalSales, prevSales),
      returns: pctChange(totalReturns, prevReturns),
      purchase: pctChange(totalPurchase, prevPurchase),
      profit: pctChange(profit, prevProfit),
    },
    categoryBreakdown,
    topSelling,
    referenceDate,
  });
});

export default router;
