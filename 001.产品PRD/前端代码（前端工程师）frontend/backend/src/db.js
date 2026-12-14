import mysql from 'mysql2/promise';
import { config } from './config.js';

/**
 * 连接池。
 * - dateStrings: true：DATETIME 以字符串返回，避免浏览器/服务器时区二次换算。
 * - 所有时间字段写入时使用 UTC_TIMESTAMP(3)，比较时也用 UTC_TIMESTAMP(3)。
 */
export const pool = mysql.createPool({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  database: config.db.database,
  waitForConnections: true,
  connectionLimit: config.db.connectionLimit,
  queueLimit: 0,
  charset: 'utf8mb4',
  dateStrings: true,
});

/**
 * 每个新连接统一使用 UTC。
 * 否则 CURRENT_TIMESTAMP(3) 默认值会跟随 MySQL 服务器本地时区，
 * 而 UTC_TIMESTAMP(3) 是 UTC，导致 created_at 与 last_login_at 不一致。
 */
pool.on('connection', (connection) => {
  // 注意：这里收到的是回调式连接，不是 Promise 连接。
  connection.query("SET time_zone = '+00:00'", (error) => {
    if (error) {
      console.error('[db] 设置会话时区失败:', error.message);
    }
  });
});

/**
 * 在一个事务里执行回调；回调使用传入的 connection。
 */
export async function withTransaction(callback) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch {
      // 回滚失败时保留原始错误
    }
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * 把 MySQL DATETIME 字符串转成前端可读的 ISO 字符串。
 * 数据库统一存 UTC，因此补一个 Z。
 */
export function toIso(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) return text;
  return `${text.replace(' ', 'T')}Z`;
}
