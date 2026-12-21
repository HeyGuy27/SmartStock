import db from '../db/connection.js';

// Audit log for Atlas-initiated mutations. Write tools execute through this server's own HTTP
// routes (see routes/assistant.js), so the mutation and the audit insert cannot share one DB
// transaction — instead we snapshot before/after around the call and record both. Undo is
// deliberately conservative: it only reverses when current state still equals the recorded
// after-state, otherwise 409 (someone/something changed it since; a blind reversal could
// clobber that newer change).

export function ensureAssistantAuditTable() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS assistant_audit_log (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at  TEXT NOT NULL,
      user_id     INTEGER,
      user_name   TEXT,
      action      TEXT NOT NULL,
      target      TEXT,
      summary     TEXT,
      before_json TEXT,
      after_json  TEXT,
      status      TEXT NOT NULL DEFAULT 'applied',
      undone_at   TEXT,
      undone_by   TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_assistant_audit_created ON assistant_audit_log(created_at DESC);
  `);
}
ensureAssistantAuditTable();

function nowIso() {
  return new Date().toISOString().replace('T', ' ').slice(0, 19);
}

export function recordAssistantAction({ user, action, target, summary, before, after }) {
  const info = db.prepare(`
    INSERT INTO assistant_audit_log (created_at, user_id, user_name, action, target, summary, before_json, after_json, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'applied')
  `).run(nowIso(), user?.id ?? null, user?.name ?? null, action, target ?? null, summary ?? null,
    before === undefined ? null : JSON.stringify(before),
    after === undefined ? null : JSON.stringify(after));
  return info.lastInsertRowid;
}

export function listAssistantActions(limit = 20) {
  const capped = Math.min(Math.max(1, Number(limit) || 20), 100);
  return db.prepare('SELECT * FROM assistant_audit_log ORDER BY id DESC LIMIT ?').all(capped)
    .map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      userName: r.user_name,
      action: r.action,
      target: r.target,
      summary: r.summary,
      status: r.status,
      undoneAt: r.undone_at,
      undoneBy: r.undone_by,
      undoable: r.status === 'applied' && r.action !== 'undo',
    }));
}

class UndoConflict extends Error {
  constructor(message) { super(message); this.status = 409; }
}

function promoRow(id) {
  return db.prepare('SELECT * FROM promotions WHERE id = ?').get(id) ?? null;
}

function samePromo(a, b) {
  if (!a || !b) return a === b;
  return ['id', 'campaign_name', 'sku_id', 'discount_pct', 'starts_on', 'ends_on', 'status', 'source', 'created_at']
    .every((f) => String(a[f] ?? '') === String(b[f] ?? ''));
}

function restorePromo(row) {
  db.prepare('UPDATE promotions SET status = ?, ends_on = ? WHERE id = ?').run(row.status, row.ends_on, row.id);
}

// Reverses one audit entry. Throws UndoConflict (409) on double-undo or diverged state.
export function undoAssistantAction(id, user) {
  const entry = db.prepare('SELECT * FROM assistant_audit_log WHERE id = ?').get(id);
  if (!entry) {
    const err = new Error(`Audit entry ${id} not found`);
    err.status = 404;
    throw err;
  }
  if (entry.action === 'undo') throw new UndoConflict('An undo entry cannot itself be undone');
  if (entry.status !== 'applied') throw new UndoConflict('This action has already been undone');

  const before = entry.before_json ? JSON.parse(entry.before_json) : null;
  const after = entry.after_json ? JSON.parse(entry.after_json) : null;

  const applyUndo = db.transaction(() => {
    switch (entry.action) {
      case 'apply_promotion': {
        for (const created of after?.created ?? []) {
          if (!samePromo(promoRow(created.id), created)) {
            throw new UndoConflict('The created promotion has changed since Atlas applied it');
          }
        }
        for (const prior of after?.prior ?? []) {
          if (!samePromo(promoRow(prior.id), prior)) {
            throw new UndoConflict('A superseded promotion has changed since Atlas applied this one');
          }
        }
        for (const created of after?.created ?? []) {
          db.prepare('DELETE FROM promotions WHERE id = ?').run(created.id);
        }
        for (const prior of before?.prior ?? []) restorePromo(prior);
        break;
      }
      case 'end_promotion':
      case 'reactivate_promotion': {
        if (!samePromo(promoRow(after.row.id), after.row)) {
          throw new UndoConflict('This promotion has changed since Atlas modified it');
        }
        restorePromo(before.row);
        break;
      }
      case 'delete_promotion': {
        if (promoRow(before.row.id)) {
          throw new UndoConflict('A promotion with this id exists again; cannot restore the deleted one');
        }
        const r = before.row;
        db.prepare(`
          INSERT INTO promotions (id, campaign_name, sku_id, discount_pct, starts_on, ends_on, status, source, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(r.id, r.campaign_name, r.sku_id, r.discount_pct, r.starts_on, r.ends_on, r.status, r.source, r.created_at);
        break;
      }
      case 'trigger_restock': {
        for (const item of after?.items ?? []) {
          const product = db.prepare('SELECT stock FROM products WHERE id = ?').get(item.sku);
          if (!product || product.stock !== item.stock) {
            throw new UndoConflict(`Stock for ${item.sku} has changed since Atlas restocked it`);
          }
        }
        for (const item of before?.items ?? []) {
          db.prepare('UPDATE products SET stock = ? WHERE id = ?').run(item.stock, item.sku);
        }
        break;
      }
      default:
        throw new UndoConflict(`Action ${entry.action} is not undoable`);
    }

    db.prepare(`UPDATE assistant_audit_log SET status = 'undone', undone_at = ?, undone_by = ? WHERE id = ?`)
      .run(nowIso(), user?.name ?? null, entry.id);
    recordAssistantAction({
      user,
      action: 'undo',
      target: String(entry.id),
      summary: `Undid Atlas action #${entry.id} (${entry.action})`,
      before: { status: 'applied' },
      after: { status: 'undone' },
    });
  });
  applyUndo();

  return { id: entry.id, action: entry.action, status: 'undone' };
}
