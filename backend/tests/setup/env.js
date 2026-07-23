import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// Runs before any test file's own imports (Vitest guarantee for `setupFiles`), so every module
// that reads process.env at import time — db/connection.js, middleware/auth.js, lib/demandForecast.js —
// picks these up. A fresh temp file per test run means tests never touch the real demo
// smartstock.db and always start from a clean slate.
const testDbDir = mkdtempSync(path.join(tmpdir(), 'smartstock-test-db-'));
process.env.DB_PATH = path.join(testDbDir, 'test.db');
process.env.JWT_SECRET = 'test-secret-not-for-production';
process.env.JWT_EXPIRES_IN = '1h';
// Deliberately unreachable — forces every AI-forecast-dependent code path to exercise its
// documented fallback behavior instead of depending on the real Python service being up.
process.env.AI_SERVICE_URL = 'http://localhost:1';

// Some modules (e.g. lib/anomalyDetection.js) call db.prepare(...) at import time, not inside a
// function — meaning the schema must exist before ANYTHING imports app.js, not just before each
// test body runs. Creating it here, in the setup file that Vitest guarantees runs before a test
// file's own imports are evaluated, covers that. Per-test files still call resetSchema() again in
// beforeEach to wipe/reseed between tests — re-running schema.sql's DROP+CREATE is idempotent.
const fs = await import('node:fs');
const path = await import('node:path');
const { fileURLToPath } = await import('node:url');
const { default: db } = await import('../../db/connection.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaSql = fs.readFileSync(path.join(__dirname, '../../db/schema.sql'), 'utf-8');
db.exec(schemaSql);
