import { Router } from 'express';
import { startSimulation, stopSimulationAndWait, setTickInterval, getSimulationStatus } from '../simulation.js';
import { requireRole } from '../middleware/auth.js';

const router = Router();

// GET /status stays open to every role — it's polled from multiple worker-visible pages, purely a
// read, and the accelerated-clock date it reports is ambient context, not a control.
router.get('/status', (req, res) => {
  res.json(getSimulationStatus());
});

router.post('/start', requireRole('admin'), (req, res) => {
  const tickIntervalMs = Number(req.body.tickIntervalMs) || 3000;
  startSimulation(tickIntervalMs);
  res.json(getSimulationStatus());
});

router.post('/stop', requireRole('admin'), async (req, res) => {
  await stopSimulationAndWait();
  res.json(getSimulationStatus());
});

router.post('/speed', requireRole('admin'), (req, res) => {
  const tickIntervalMs = Number(req.body.tickIntervalMs) || 3000;
  setTickInterval(tickIntervalMs);
  res.json(getSimulationStatus());
});

export default router;
