import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import authRouter from './routes/auth.js';
import inventoryRouter from './routes/inventory.js';
import activityLogsRouter from './routes/activityLogs.js';
import dashboardRouter from './routes/dashboard.js';
import reportsRouter from './routes/reports.js';
import periodReportsRouter from './routes/periodReports.js';
import rotationRouter from './routes/rotation.js';
import forecastRouter from './routes/forecast.js';
import simulationRouter from './routes/simulation.js';
import salesRouter from './routes/sales.js';
import returnsRouter from './routes/returns.js';
import settingsRouter from './routes/settings.js';
import alertsRouter from './routes/alerts.js';
import promotionsRouter from './routes/promotions.js';
import stockCountsRouter from './routes/stockCounts.js';
import categoriesRouter from './routes/categories.js';
import assistantRouter from './routes/assistant.js';
import usersRouter from './routes/users.js';
import aiRouter from './routes/ai.js';
import { requireAuth, requireRole } from './middleware/auth.js';
import { startSimulation, getSimulationStatus } from './simulation.js';

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRouter);
app.use('/api/inventory', requireAuth, inventoryRouter);
app.use('/api/activity-logs', requireAuth, activityLogsRouter);
app.use('/api/dashboard', requireAuth, dashboardRouter);
app.use('/api/reports', requireAuth, reportsRouter);
app.use('/api/reports', requireAuth, periodReportsRouter);
app.use('/api/reports', requireAuth, rotationRouter);
app.use('/api/forecast', requireAuth, forecastRouter);
app.use('/api/simulation', requireAuth, simulationRouter);
app.use('/api/sales', requireAuth, salesRouter);
app.use('/api/returns', requireAuth, returnsRouter);
app.use('/api/settings', requireAuth, settingsRouter);
app.use('/api/alerts', requireAuth, alertsRouter);
app.use('/api/promotions', requireAuth, promotionsRouter);
app.use('/api/stock-counts', requireAuth, stockCountsRouter);
app.use('/api/categories', requireAuth, categoriesRouter);
app.use('/api/assistant', requireAuth, assistantRouter);
app.use('/api/users', requireAuth, requireRole('admin'), usersRouter);
app.use('/api/ai', requireAuth, aiRouter);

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
