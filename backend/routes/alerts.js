import { Router } from 'express';
import db from '../db/connection.js';
import { detectAnomaliesForDate } from '../lib/anomalyDetection.js';
import { runShrinkageDetection } from '../lib/shrinkageDetection.js';

const router = Router();

router.get('/', (req, res) => {
  const unreadOnly = req.query.unread !== 'false';
  const limit = Number(req.query.limit) || 50;

  const rows = unreadOnly
    ? db.prepare('SELECT * FROM alerts WHERE is_read = 0 ORDER BY id DESC LIMIT ?').all(limit)
    : db.prepare('SELECT * FROM alerts ORDER BY id DESC LIMIT ?').all(limit);

  res.json(rows.map((r) => ({ ...r, detail: r.detail ? JSON.parse(r.detail) : null })));
});

router.patch('/:id/read', (req, res) => {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM alerts WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: `Alert ${id} not found` });

  db.prepare('UPDATE alerts SET is_read = 1 WHERE id = ?').run(id);
  const updated = db.prepare('SELECT * FROM alerts WHERE id = ?').get(id);
  res.json({ ...updated, detail: updated.detail ? JSON.parse(updated.detail) : null });
});

router.delete('/', (req, res) => {
  db.prepare('DELETE FROM alerts').run();
  res.status(204).send();
});

router.patch('/read-all', (req, res) => {
  db.prepare('UPDATE alerts SET is_read = 1 WHERE is_read = 0').run();
  res.status(204).send();
});

// Manual trigger for testing/demo without waiting on live simulation ticks.
router.post('/run-detection', (req, res) => {
  // Must use SELECT *, not "SELECT current_date FROM ..." — SQLite treats a bare, unquoted
  // current_date in a SELECT as the CURRENT_DATE keyword (today's real date), not this column.
  const state = db.prepare('SELECT * FROM simulation_state WHERE id = 1').get();
  const simDate = state?.current_date;
  if (!simDate) return res.status(400).json({ error: 'Simulation clock not initialized' });

  const anomaliesFound = detectAnomaliesForDate(simDate);
  const shrinkageFound = runShrinkageDetection(simDate);
  res.json({ anomaliesFound, shrinkageFound, simDate });
});

export default router;
