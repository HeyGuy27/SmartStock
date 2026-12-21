// Additive-only migration: adds the assistant_audit_log table to an EXISTING database.
// (backend/lib/assistantAudit.js also ensures the table at startup, so this is for parity
// with the other migrate_* scripts / explicit ops runs.)
import { ensureAssistantAuditTable } from '../lib/assistantAudit.js';

ensureAssistantAuditTable();
console.log('assistant_audit_log table ensured.');
