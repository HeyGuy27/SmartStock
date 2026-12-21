import { Router } from 'express';
import db from '../db/connection.js';
import { detectAnomaliesForDate } from '../lib/anomalyDetection.js';
import { runShrinkageDetection } from '../lib/shrinkageDetection.js';
import {
  HANDLING_STATUSES,
  RESOLUTION_REASONS,
  MAX_NOTE_LENGTH,
  ensureAlertHandlingSchema,
  serializeAlert,
  transitionAlertStatus,
  listResolvedAlerts,
} from '../lib/alertHandling.js';
import { validateBodyObject, validateEnum, validateString, firstError } from '../lib/validate.js';

const router = Router();

// Auth is applied at mount time in app.js (requireAuth, no role restriction — same as the
// pre-existing alert endpoints, so workers can handle alerts too).
router.use((req, res, next) => {
  ensureAlertHandlingSchema();
  next();
});

// Active alerts by default: resolved alerts leave this list (see GET /history).
// ?status=open|acknowledged|investigating|resolved|all selects explicitly;
// ?includeResolved=true is shorthand for status=all. ?unread=false includes read alerts.
router.get('/', (req, res) => {
  const unreadOnly = req.query.unread !== 'false';
  const limit = Math.min(Math.max(1, Number(req.query.limit) || 50), 1000);

  let status = req.query.status;
  if (status === undefined && req.query.includeResolved === 'true') status = 'all';
  if (status !== undefined && status !== 'all' && !HANDLING_STATUSES.includes(status)) {
    return res.status(400).json({
      error: `status must be one of: ${[...HANDLING_STATUSES, 'all'].join(', ')}`,
    });
  }

  const conditions = [];
  const params = [];
  if (unreadOnly) conditions.push('is_read = 0');
  if (status === undefined) conditions.push("handling_status != 'resolved'");
  else if (status !== 'all') {
    conditions.push('handling_status = ?');
    params.push(status);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db
    .prepare(`SELECT * FROM alerts ${where} ORDER BY id DESC LIMIT ?`)
    .all(...params, limit);

  res.json(rows.map((r) => serializeAlert(r)));
});

// Resolved alerts with resolution reason/note, who resolved them and when, plus the full
// handling transition history for each.
router.get('/history', (req, res) => {
  res.json(listResolvedAlerts(req.query.limit));
});

// Handling workflow transition: { status, reason?, note? }
// status: open | acknowledged | investigating | resolved. Resolving requires a reason
// (damaged | theft_suspected | counting_error | supplier_shortfall | other); reason 'other'
// additionally requires a note. A note (max 500 chars) may accompany any transition and is
// kept in the handling history.
router.patch('/:id/status', (req, res) => {
  const bodyErr = validateBodyObject(req.body);
  if (bodyErr) return res.status(400).json({ error: bodyErr });
  const { status, reason, note } = req.body;

  const err = firstError(
    validateEnum(status, 'status', HANDLING_STATUSES, { required: true }),
    validateEnum(reason, 'reason', RESOLUTION_REASONS, { required: status === 'resolved' }),
    validateString(note, 'note', { maxLength: MAX_NOTE_LENGTH }),
    status !== 'resolved' && reason !== undefined && reason !== null && reason !== ''
      ? 'reason is only allowed when resolving an alert'
      : null,
    status === 'resolved' && reason === 'other' && !(typeof note === 'string' && note.trim())
      ? 'note is required when reason is other'
      : null,
  );
  if (err) return res.status(400).json({ error: err });

  try {
    const updated = transitionAlertStatus(req.params.id, { status, reason, note }, req.user);
    res.json(updated);
  } catch (e) {
    if (e.status === 404) return res.status(404).json({ error: e.message });
    throw e;
  }
});

router.patch('/:id/read', (req, res) => {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM alerts WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: `Alert ${id} not found` });

  db.prepare('UPDATE alerts SET is_read = 1 WHERE id = ?').run(id);
  const updated = db.prepare('SELECT * FROM alerts WHERE id = ?').get(id);
  res.json(serializeAlert(updated));
});

// Clears active alerts only — resolved alerts (and their handling history) are the audit
// trail and survive a clear.
router.delete('/', (req, res) => {
  db.prepare("DELETE FROM alerts WHERE handling_status != 'resolved'").run();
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
