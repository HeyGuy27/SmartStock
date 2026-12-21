import db from '../db/connection.js';

// Handling workflow for stored alerts (shrinkage + anomalies; client-only low/dead-stock
// warnings have no server row, so they cannot be handled here).
//
// Identity: alerts are already persisted rows with a stable id and
// UNIQUE(sku_id, type, created_at), so handling state lives on the alert row itself plus an
// append-only alert_handling_history table keyed by alert_id — no synthetic identity needed.
// Re-detection cannot resurrect a resolved alert: detectors INSERT OR IGNORE on that unique
// key, and shrinkage additionally only re-alerts when the unexplained gap grows past
// stock_baselines.last_alert_gap. A genuinely new/grown loss on a later date is a new alert
// row in 'open' state, which is the desired behaviour.

export const HANDLING_STATUSES = ['open', 'acknowledged', 'investigating', 'resolved'];
export const RESOLUTION_REASONS = [
  'damaged',
  'theft_suspected',
  'counting_error',
  'supplier_shortfall',
  'other',
];
export const MAX_NOTE_LENGTH = 500;

const HANDLING_COLUMNS = {
  handling_status: "TEXT NOT NULL DEFAULT 'open'",
  status_updated_by_id: 'INTEGER',
  status_updated_by_name: 'TEXT',
  status_updated_at: 'TEXT',
  resolution_reason: 'TEXT',
  resolution_note: 'TEXT',
  resolved_by_id: 'INTEGER',
  resolved_by_name: 'TEXT',
  resolved_at: 'TEXT',
};

let ensured = false;

// Startup-ensure (same pattern as lib/assistantAudit.js): adds the handling columns/table to
// an existing database; schema.sql carries them for fresh databases, and
// db/migrate_add_alert_handling.js exists for explicit ops runs. Guarded so importing this
// module before the alerts table exists (empty DB, pre-seed) is a no-op instead of a crash;
// the alerts router re-calls it per request until it succeeds.
export function ensureAlertHandlingSchema() {
  if (ensured) return;
  const alertsTable = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'alerts'")
    .get();
  if (!alertsTable) return;

  const existing = new Set(db.prepare('PRAGMA table_info(alerts)').all().map((c) => c.name));
  for (const [column, definition] of Object.entries(HANDLING_COLUMNS)) {
    if (!existing.has(column)) db.exec(`ALTER TABLE alerts ADD COLUMN ${column} ${definition}`);
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS alert_handling_history (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      alert_id    INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
      from_status TEXT NOT NULL,
      to_status   TEXT NOT NULL,
      reason      TEXT,
      note        TEXT,
      user_id     INTEGER,
      user_name   TEXT,
      created_at  TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_alert_handling_history_alert
      ON alert_handling_history(alert_id, id);
    CREATE INDEX IF NOT EXISTS idx_alerts_handling_status ON alerts(handling_status);
  `);
  ensured = true;
}
ensureAlertHandlingSchema();

function nowIso() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

export function handlingHistoryFor(alertId) {
  return db
    .prepare('SELECT * FROM alert_handling_history WHERE alert_id = ? ORDER BY id ASC')
    .all(alertId);
}

export function serializeAlert(row, { withHistory = false } = {}) {
  if (!row) return null;
  const serialized = {
    ...row,
    detail: row.detail ? JSON.parse(row.detail) : null,
    handling_status: row.handling_status ?? 'open',
  };
  if (withHistory) serialized.handling_history = handlingHistoryFor(row.id);
  return serialized;
}

// Applies one status transition and records it in the history table, in one transaction.
// Assumes input was already validated by the route. Throws { status: 404 } for unknown ids.
export function transitionAlertStatus(id, { status, reason = null, note = null }, user) {
  ensureAlertHandlingSchema();
  const existing = db.prepare('SELECT * FROM alerts WHERE id = ?').get(id);
  if (!existing) {
    const err = new Error(`Alert ${id} not found`);
    err.status = 404;
    throw err;
  }

  const at = nowIso();
  const trimmedNote = note?.trim() ? note.trim() : null;
  const apply = db.transaction(() => {
    if (status === 'resolved') {
      db.prepare(`
        UPDATE alerts SET
          handling_status = 'resolved', is_read = 1,
          status_updated_by_id = ?, status_updated_by_name = ?, status_updated_at = ?,
          resolution_reason = ?, resolution_note = ?,
          resolved_by_id = ?, resolved_by_name = ?, resolved_at = ?
        WHERE id = ?
      `).run(user?.id ?? null, user?.name ?? null, at, reason, trimmedNote,
        user?.id ?? null, user?.name ?? null, at, id);
    } else {
      // Moving back out of 'resolved' (reopen / re-acknowledge) clears the resolution fields;
      // the resolution itself remains in alert_handling_history.
      db.prepare(`
        UPDATE alerts SET
          handling_status = ?, is_read = 1,
          status_updated_by_id = ?, status_updated_by_name = ?, status_updated_at = ?,
          resolution_reason = NULL, resolution_note = NULL,
          resolved_by_id = NULL, resolved_by_name = NULL, resolved_at = NULL
        WHERE id = ?
      `).run(status, user?.id ?? null, user?.name ?? null, at, id);
    }
    db.prepare(`
      INSERT INTO alert_handling_history
        (alert_id, from_status, to_status, reason, note, user_id, user_name, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, existing.handling_status ?? 'open', status,
      status === 'resolved' ? reason : null, trimmedNote,
      user?.id ?? null, user?.name ?? null, at);
  });
  apply();

  return serializeAlert(db.prepare('SELECT * FROM alerts WHERE id = ?').get(id), { withHistory: true });
}

export function listResolvedAlerts(limit = 100) {
  ensureAlertHandlingSchema();
  const capped = Math.min(Math.max(1, Number(limit) || 100), 500);
  return db
    .prepare(`
      SELECT * FROM alerts WHERE handling_status = 'resolved'
      ORDER BY resolved_at DESC, id DESC LIMIT ?
    `)
    .all(capped)
    .map((row) => serializeAlert(row, { withHistory: true }));
}
