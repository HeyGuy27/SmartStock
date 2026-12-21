// Small shared input validators for write endpoints. Each returns an error string or null,
// so routes stay: const err = validateX(...); if (err) return res.status(400).json({ error: err });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isPlainObject(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function validateBodyObject(body) {
  return isPlainObject(body) ? null : 'Request body must be a JSON object';
}

export function validateString(value, field, { required = false, maxLength = 200, minLength = 0 } = {}) {
  if (value === undefined || value === null || value === '') {
    return required ? `${field} is required` : null;
  }
  if (typeof value !== 'string') return `${field} must be a string`;
  if (value.trim().length < minLength) return `${field} must be at least ${minLength} characters`;
  if (value.length > maxLength) return `${field} must be at most ${maxLength} characters`;
  return null;
}

export function validateEmail(value, field = 'email', { required = false } = {}) {
  const err = validateString(value, field, { required, maxLength: 254 });
  if (err) return err;
  if (value && !EMAIL_RE.test(value.trim())) return `${field} must be a valid email address`;
  return null;
}

// Numbers may arrive as JSON numbers or numeric strings (existing clients send both);
// anything else, NaN, or out of range is rejected.
export function validateNumber(value, field, { required = false, min = -Infinity, max = Infinity, integer = false } = {}) {
  if (value === undefined || value === null || value === '') {
    return required ? `${field} is required` : null;
  }
  if (typeof value !== 'number' && typeof value !== 'string') return `${field} must be a number`;
  const n = Number(value);
  if (!Number.isFinite(n)) return `${field} must be a number`;
  if (integer && !Number.isInteger(n)) return `${field} must be an integer`;
  if (n < min || n > max) return `${field} must be between ${min} and ${max}`;
  return null;
}

export function validateStringArray(value, field, { required = false, maxItems = 500, maxLength = 100 } = {}) {
  if (value === undefined || value === null) return required ? `${field} is required` : null;
  if (!Array.isArray(value)) return `${field} must be an array`;
  if (required && value.length === 0) return `${field} (non-empty array) is required`;
  if (value.length > maxItems) return `${field} must contain at most ${maxItems} items`;
  for (const item of value) {
    if (typeof item !== 'string' || item.length === 0 || item.length > maxLength) {
      return `${field} must contain only non-empty strings up to ${maxLength} characters`;
    }
  }
  return null;
}

export function validateEnum(value, field, allowed, { required = false } = {}) {
  if (value === undefined || value === null || value === '') {
    return required ? `${field} is required` : null;
  }
  if (typeof value !== 'string' || !allowed.includes(value)) {
    return `${field} must be one of: ${allowed.join(', ')}`;
  }
  return null;
}

// Runs validators in order, returns first error.
export function firstError(...errors) {
  return errors.find(Boolean) || null;
}
