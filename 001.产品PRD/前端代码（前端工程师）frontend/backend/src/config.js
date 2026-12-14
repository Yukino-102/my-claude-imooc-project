import 'dotenv/config';

function intEnv(name, fallback) {
  const value = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export const config = {
  env: process.env.NODE_ENV || 'development',
  isProduction: (process.env.NODE_ENV || 'development') === 'production',
  port: intEnv('PORT', 3000),

  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: intEnv('DB_PORT', 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'daily_ledger',
    connectionLimit: intEnv('DB_CONNECTION_LIMIT', 10),
  },

  session: {
    cookieName: process.env.SESSION_COOKIE_NAME || 'dl_session',
    rememberDays: intEnv('SESSION_REMEMBER_DAYS', 30),
    shortHours: intEnv('SESSION_SHORT_HOURS', 12),
    pbkdf2Iterations: intEnv('PBKDF2_ITERATIONS', 210000),
  },
};
