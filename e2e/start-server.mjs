// Boots the production stack for E2E tests: seeds a throwaway SQLite DB, then starts the
// Express backend, which serves the built frontend (vite-app/dist) from the same origin.
// Playwright's webServer runs this and waits on /api/health; killing this process kills the child.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'smartstock-e2e-'));

const env = {
  ...process.env,
  PORT: process.env.E2E_PORT || '4100',
  DB_PATH: path.join(tmpDir, 'smartstock-e2e.db'),
  JWT_SECRET: 'e2e-test-secret',
  DEMO_ADMIN_PASSWORD: 'e2e-demo-password',
  // No AI/Ollama services in E2E: point them at a dead port so the app exercises its
  // documented fallbacks instead of depending on external processes.
  AI_SERVICE_URL: 'http://127.0.0.1:9',
  ASSISTANT_SERVICE_URL: 'disabled', // same as the public demo: keyword fallback + demo note
};

execFileSync(process.execPath, [path.join(root, 'backend/db/seed.js')], { env, stdio: 'inherit' });

const server = spawn(process.execPath, [path.join(root, 'backend/server.js')], {
  env,
  stdio: 'inherit',
});

const shutdown = () => {
  server.kill('SIGTERM');
  fs.rmSync(tmpDir, { recursive: true, force: true });
};
process.on('SIGTERM', () => { shutdown(); process.exit(0); });
process.on('SIGINT', () => { shutdown(); process.exit(0); });
server.on('exit', (code) => process.exit(code ?? 0));
