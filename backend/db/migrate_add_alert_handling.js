// Additive-only migration: adds alert handling columns + alert_handling_history to an
// EXISTING database. (backend/lib/alertHandling.js also ensures them at startup, so this is
// for parity with the other migrate_* scripts / explicit ops runs.)
import { ensureAlertHandlingSchema } from '../lib/alertHandling.js';

ensureAlertHandlingSchema();
console.log('alert handling columns / alert_handling_history table ensured.');
