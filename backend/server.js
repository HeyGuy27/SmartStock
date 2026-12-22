import app from './app.js';
import { startSimulation, getSimulationStatus } from './simulation.js';

if (!process.env.JWT_SECRET) {
  console.error('FATAL: JWT_SECRET environment variable is not set. Copy .env.example to .env and set a secret, then restart.');
  process.exit(1);
}

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`SmartStock backend listening on http://localhost:${PORT}`);

  // Resume the store simulation across dev-server restarts if it was left running
  const status = getSimulationStatus();
  if (status?.is_running) {
    startSimulation(status.tick_interval_ms);
    console.log(`Resumed store simulation at ${status.current_date} (${status.tick_interval_ms}ms/day).`);
  }
});
