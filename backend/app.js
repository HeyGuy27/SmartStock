import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
import purchaseOrdersRouter from './routes/purchaseOrders.js';
import { requireAuth, requireRole } from './middleware/auth.js';
import { securityHeaders } from './middleware/security.js';

// Express app assembly, split out from server.js so tests (and anything else) can import the app
// and drive it with supertest without binding a real port or starting the store simulation.
const app = express();
app.use(securityHeaders);
app.use(cors());
// 2mb: avatar uploads are data URLs capped at 1MB client-side; everything else is small JSON.
app.use(express.json({ limit: '2mb' }));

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
app.use('/api/purchase-orders', requireAuth, purchaseOrdersRouter);

// Serves the built frontend (vite-app/dist) from this same Express process/origin — the frontend's
// api.js only ever calls relative `/api/...` paths, so production needs frontend+backend co-located
// behind one origin rather than a separate static host. Placed after every /api/* registration above
// so a static file (or the SPA fallback below) never shadows a real API route.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendDist = path.join(__dirname, '../vite-app/dist');
app.use(express.static(frontendDist));
app.get(/^\/(?!api\/).*/, (req, res) => {
  res.sendFile(path.join(frontendDist, 'index.html'));
});

// Last-resort error handler: clean JSON, never a stack trace to the client.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return;
  res.status(err.status || 500).json({ error: 'Internal server error' });
});

export default app;
