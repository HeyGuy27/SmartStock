import { Router } from 'express';
import { startSimulation, stopSimulation, setTickInterval, getSimulationStatus } from '../simulation.js';

const router = Router();

router.get('/status', (req, res) => {
  res.json(getSimulationStatus());
});

router.post('/start', (req, res) => {
  const tickIntervalMs = Number(req.body.tickIntervalMs) || 3000;
  startSimulation(tickIntervalMs);
  res.json(getSimulationStatus());
});

router.post('/stop', (req, res) => {
  stopSimulation();
  res.json(getSimulationStatus());
});

router.post('/speed', (req, res) => {
  const tickIntervalMs = Number(req.body.tickIntervalMs) || 3000;
  setTickInterval(tickIntervalMs);
  res.json(getSimulationStatus());
});

export default router;
