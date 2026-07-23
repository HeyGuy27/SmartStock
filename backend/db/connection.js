import Database from 'better-sqlite3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// DB_PATH override lets the test suite point at an isolated throwaway database instead of the
// real demo data — unset in normal dev/prod, so behavior there is unchanged.
const dbPath = process.env.DB_PATH || path.join(__dirname, 'smartstock.db');

const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export default db;
