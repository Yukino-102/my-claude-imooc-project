import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { pool } from './db.js';
import authRoutes from './auth/routes.js';
import { apiNotFound, errorHandler } from './middleware/errorHandler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendRoot = path.resolve(__dirname, '..');
const frontendRoot = path.resolve(backendRoot, '..');

const app = express();
app.disable('x-powered-by');

if (process.env.TRUST_PROXY === '1') {
  app.set('trust proxy', 1);
}

app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('Referrer-Policy', 'no-referrer');
  next();
});

app.use(express.json({ limit: '32kb' }));
app.use(cookieParser());

// -----------------------------------------------------------------------------
// API
// -----------------------------------------------------------------------------
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, service: 'daily-ledger-backend', db: 'up' });
  } catch {
    res.status(503).json({ ok: false, service: 'daily-ledger-backend', db: 'down' });
  }
});

app.use('/api/auth', authRoutes);
app.use(apiNotFound);

// -----------------------------------------------------------------------------
// 现有前端静态页面（只暴露 pages/assets/index.html，不暴露 backend 源码）
// -----------------------------------------------------------------------------
app.use('/assets', express.static(path.join(frontendRoot, 'assets')));
app.use('/pages', express.static(path.join(frontendRoot, 'pages')));

app.get('/', (req, res) => {
  res.sendFile(path.join(frontendRoot, 'index.html'));
});
app.get('/index.html', (req, res) => {
  res.sendFile(path.join(frontendRoot, 'index.html'));
});

// 后端自带的登录/注册测试页（不依赖现有前端页面）
app.get('/auth-demo.html', (req, res) => {
  res.sendFile(path.join(backendRoot, 'public', 'auth-demo.html'));
});
app.get('/auth-demo', (req, res) => {
  res.redirect(302, '/auth-demo.html');
});

app.use(errorHandler);

// -----------------------------------------------------------------------------
// 启动：先检查数据库与核心表，再监听端口
// -----------------------------------------------------------------------------
const REQUIRED_TABLES = [
  'dl_user',
  'dl_auth_session',
  'dl_category',
  'dl_category_template',
  'dl_user_setting',
];

async function assertDatabaseReady() {
  await pool.query('SELECT 1');

  const [rows] = await pool.query(
    `SELECT TABLE_NAME
       FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = ?
        AND TABLE_NAME IN (?, ?, ?, ?, ?)`,
    [config.db.database, ...REQUIRED_TABLES],
  );
  const found = new Set(rows.map((row) => row.TABLE_NAME));
  const missing = REQUIRED_TABLES.filter((name) => !found.has(name));
  if (missing.length > 0) {
    throw new Error(
      `数据库 ${config.db.database} 缺少表：${missing.join(', ')}。` +
        '请先在 Navicat 执行 004.数据库脚本/Navicat版本/00-一键导入-建表版.sql',
    );
  }
}

async function start() {
  try {
    await assertDatabaseReady();
  } catch (error) {
    console.error('\n[启动失败] 无法连接或数据库结构不完整：');
    console.error(`  ${error.message}\n`);
    console.error('请检查 backend/.env 中的 DB_* 配置，并确认 daily_ledger 已建表。\n');
    process.exit(1);
  }

  const server = app.listen(config.port, () => {
    console.log('');
    console.log(`每日账本后端已启动：http://localhost:${config.port}`);
    console.log(`注册页面：           http://localhost:${config.port}/pages/register.html`);
    console.log(`登录页面：           http://localhost:${config.port}/pages/login.html`);
    console.log(`登录/注册测试页：    http://localhost:${config.port}/auth-demo.html`);
    console.log(`健康检查：           http://localhost:${config.port}/api/health`);
    console.log('');
  });

  const shutdown = async (signal) => {
    console.log(`\n收到 ${signal}，正在关闭...`);
    server.close();
    try {
      await pool.end();
    } finally {
      process.exit(0);
    }
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
