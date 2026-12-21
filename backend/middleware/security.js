// Hand-rolled security headers + login rate limiting. No new dependencies: the app is a
// single Express instance serving its own React build, so a small explicit header set is
// easier to audit than a general-purpose package's defaults.
//
// CSP notes: scripts/styles/fonts are same-origin (Vite build); 'unsafe-inline' is needed
// for styles only (React inline style attributes). Images allow data: (avatar uploads are
// stored as data URLs) and api.dicebear.com (default avatar generator used by the UI).
// connect-src 'self' works because the frontend only calls relative /api paths.
export function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https://api.dicebear.com",
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ')
  );
  next();
}

// In-memory failed-login limiter, keyed by IP + username. Single-instance only: counts
// reset on restart and are not shared across replicas — acceptable for this deployment
// (one free-tier instance), and documented as such. A successful login clears the key.
export function createLoginRateLimiter({ maxFailures = 10, windowMs = 15 * 60 * 1000, now = () => Date.now() } = {}) {
  const failures = new Map(); // key -> timestamps[]

  function prune(key) {
    const cutoff = now() - windowMs;
    const kept = (failures.get(key) || []).filter((t) => t > cutoff);
    if (kept.length) failures.set(key, kept);
    else failures.delete(key);
    return kept;
  }

  return {
    // Returns { limited, retryAfterSeconds }.
    check(key) {
      const kept = prune(key);
      if (kept.length < maxFailures) return { limited: false, retryAfterSeconds: 0 };
      const retryAfterSeconds = Math.max(1, Math.ceil((kept[0] + windowMs - now()) / 1000));
      return { limited: true, retryAfterSeconds };
    },
    recordFailure(key) {
      const kept = prune(key);
      kept.push(now());
      failures.set(key, kept);
    },
    recordSuccess(key) {
      failures.delete(key);
    },
    reset() {
      failures.clear();
    },
  };
}

export const loginRateLimiter = createLoginRateLimiter();

export function loginKey(req, email) {
  return `${req.ip || 'unknown'}|${String(email || '').trim().toLowerCase()}`;
}
