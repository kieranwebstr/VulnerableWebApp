const path = require('path');

const LOOPBACK_HOSTS = new Set(['127.0.0.1', '::1', 'localhost']);

function loadConfig(env = process.env) {
  return {
    // SECURE_MODE=true swaps every vulnerable implementation for its fixed version.
    // It is read once at startup and cannot be changed from inside the app.
    secureMode: env.SECURE_MODE === 'true',
    host: env.HOST || '127.0.0.1',
    port: Number(env.PORT) || 3000,
    dbPath: env.DB_PATH || path.join(process.cwd(), 'data', 'shop.db'),
    sessionSecret: env.SESSION_SECRET || 'training-only-session-secret',
    // Only the provided Docker setup sets this. See Dockerfile.
    allowNonLoopback: env.ALLOW_NON_LOOPBACK === '1',
  };
}

// Refuse to listen on a network-reachable address unless explicitly overridden.
function assertSafeBind(config) {
  if (!LOOPBACK_HOSTS.has(config.host) && !config.allowNonLoopback) {
    throw new Error(
      `Refusing to bind to "${config.host}". This is an intentionally vulnerable ` +
        'training app and must only listen on loopback. Use the provided Docker ' +
        'setup, or set ALLOW_NON_LOOPBACK=1 if you understand the risk.'
    );
  }
}

module.exports = { loadConfig, assertSafeBind };
