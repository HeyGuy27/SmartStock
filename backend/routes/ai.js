import { Router } from 'express';
import { requireRole } from '../middleware/auth.js';
import { invalidateTrainedCategoryCache } from './categories.js';
import { AI_SERVICE_URL, aiHeaders } from '../lib/aiClient.js';

const router = Router();

// Real reachability for UI badges (QA 2026-12-22): Categories claimed
// "AI Forecasting Active" even with the AI service down. Cached briefly.
let statusCache = { at: 0, available: false };
router.get('/status', async (req, res) => {
  if (Date.now() - statusCache.at < 15000) {
    return res.json({ available: statusCache.available });
  }
  let available = false;
  try {
    const health = await fetch(`${AI_SERVICE_URL}/health`, {
      headers: aiHeaders(),
      signal: AbortSignal.timeout(2500),
    });
    available = health.ok;
  } catch {
    available = false;
  }
  statusCache = { at: Date.now(), available };
  res.json({ available });
});

// Turns the previously fully-manual retrain process (run train_model.py, then manually restart
// the AI service) into one click. The training + hot-swap of the in-memory model both happen
// inside ai-service itself (see its POST /retrain) — this route is just an admin-gated proxy to
// it, plus busting the categories.js trainedForForecast cache so that badge reflects the fresh
// model immediately instead of waiting for a Node backend restart.
router.post('/retrain', requireRole('admin'), async (req, res) => {
  try {
    const aiRes = await fetch(`${AI_SERVICE_URL}/retrain`, { method: 'POST', headers: aiHeaders() });
    if (!aiRes.ok) {
      return res.status(502).json({ error: `AI service returned ${aiRes.status}` });
    }
    const stats = await aiRes.json();
    invalidateTrainedCategoryCache();
    res.json(stats);
  } catch (err) {
    res.status(502).json({ error: `Could not reach AI service: ${err.message}` });
  }
});

export default router;
