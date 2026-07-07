import { Router } from 'express';
import db from '../db/connection.js';
import { getUsdToIlsRate } from '../lib/exchangeRate.js';

const router = Router();

router.get('/', async (req, res) => {
  const row = db.prepare('SELECT dead_stock_days, default_threshold FROM app_settings WHERE id = 1').get();
  const exchangeRateUsdToIls = await getUsdToIlsRate();
  res.json({
    deadStockDays: row?.dead_stock_days ?? 90,
    defaultThreshold: row?.default_threshold ?? 20,
    exchangeRateUsdToIls,
  });
});

router.patch('/', (req, res) => {
  const current = db.prepare('SELECT dead_stock_days, default_threshold FROM app_settings WHERE id = 1').get();

  let deadStockDays = current?.dead_stock_days ?? 90;
  if (req.body.deadStockDays !== undefined) {
    const days = Number(req.body.deadStockDays);
    if (!Number.isInteger(days) || days < 1 || days > 365) {
      return res.status(400).json({ error: 'deadStockDays must be an integer between 1 and 365' });
    }
    deadStockDays = days;
  }

  let defaultThreshold = current?.default_threshold ?? 20;
  if (req.body.defaultThreshold !== undefined) {
    const threshold = Number(req.body.defaultThreshold);
    if (!Number.isInteger(threshold) || threshold < 0 || threshold > 10000) {
      return res.status(400).json({ error: 'defaultThreshold must be an integer between 0 and 10000' });
    }
    defaultThreshold = threshold;
  }

  db.prepare('UPDATE app_settings SET dead_stock_days = ?, default_threshold = ? WHERE id = 1').run(deadStockDays, defaultThreshold);
  res.json({ deadStockDays, defaultThreshold });
});

export default router;
