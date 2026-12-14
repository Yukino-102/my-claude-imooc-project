import crypto from 'node:crypto';
import { pool } from '../db.js';
import { config } from '../config.js';

/** 生成随机会话 token，只返回给浏览器 Cookie，不落库。 */
export function createSessionToken() {
  return crypto.randomBytes(32).toString('base64url');
}

/** 数据库只保存 token 的 SHA-256。 */
export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function expiresAtSql(remember) {
  return remember
    ? `DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ${config.session.rememberDays} DAY)`
    : `DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ${config.session.shortHours} HOUR)`;
}

/**
 * 建立会话。传入 executor 可以让注册事务与会话创建保持原子性。
 */
export async function createSession(
  userId,
  { remember = true, clientInfo = null } = {},
  executor = pool,
) {
  const token = createSessionToken();
  const tokenHash = hashToken(token);
  const sessionId = crypto.randomUUID();
  const rememberFlag = remember ? 1 : 0;
  const info = clientInfo ? String(clientInfo).slice(0, 255) : null;

  await executor.execute(
    `INSERT INTO dl_auth_session
       (id, user_id, token_hash, remember, expires_at, created_at, client_info)
     VALUES (?, ?, ?, ?, ${expiresAtSql(remember)}, UTC_TIMESTAMP(3), ?)`,
    [sessionId, userId, tokenHash, rememberFlag, info],
  );

  const [rows] = await executor.execute(
    'SELECT expires_at FROM dl_auth_session WHERE id = ? LIMIT 1',
    [sessionId],
  );

  return {
    token,
    sessionId,
    remember: Boolean(remember),
    expiresAt: rows[0]?.expires_at || null,
  };
}

/**
 * 按 token 查有效会话，并带出账号信息。
 */
export async function getSessionByToken(token) {
  const [rows] = await pool.execute(
    `SELECT
        s.id AS session_id,
        s.user_id,
        s.remember,
        s.expires_at,
        s.created_at AS session_created_at,
        u.username,
        u.created_at AS user_created_at,
        u.last_login_at
     FROM dl_auth_session s
     JOIN dl_user u ON u.id = s.user_id
     WHERE s.token_hash = ?
       AND s.revoked_at IS NULL
       AND s.expires_at > UTC_TIMESTAMP(3)
       AND u.deleted_at IS NULL
       AND u.status = 'active'
     LIMIT 1`,
    [hashToken(token)],
  );
  return rows[0] || null;
}

export async function touchSession(sessionId) {
  await pool.execute(
    'UPDATE dl_auth_session SET last_seen_at = UTC_TIMESTAMP(3) WHERE id = ?',
    [sessionId],
  );
}

export async function revokeSession(sessionId) {
  await pool.execute(
    `UPDATE dl_auth_session
        SET revoked_at = UTC_TIMESTAMP(3)
      WHERE id = ? AND revoked_at IS NULL`,
    [sessionId],
  );
}

/** 使账号除当前会话外的其他会话失效（修改密码等场景可复用）。 */
export async function revokeOtherSessions(userId, keepSessionId = null) {
  if (keepSessionId) {
    await pool.execute(
      `UPDATE dl_auth_session
          SET revoked_at = UTC_TIMESTAMP(3)
        WHERE user_id = ? AND id <> ? AND revoked_at IS NULL`,
      [userId, keepSessionId],
    );
  } else {
    await pool.execute(
      `UPDATE dl_auth_session
          SET revoked_at = UTC_TIMESTAMP(3)
        WHERE user_id = ? AND revoked_at IS NULL`,
      [userId],
    );
  }
}

/** 清理 7 天前过期/已失效的会话，可定时调用。 */
export async function purgeExpiredSessions() {
  const [result] = await pool.execute(
    `DELETE FROM dl_auth_session
      WHERE expires_at < UTC_TIMESTAMP(3) - INTERVAL 7 DAY
         OR (revoked_at IS NOT NULL
             AND revoked_at < UTC_TIMESTAMP(3) - INTERVAL 7 DAY)`,
  );
  return result.affectedRows || 0;
}

export function cookieOptions(remember) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProduction,
    path: '/',
    ...(remember
      ? { maxAge: config.session.rememberDays * 24 * 60 * 60 * 1000 }
      : {}),
  };
}

export function setSessionCookie(res, token, remember) {
  res.cookie(config.session.cookieName, token, cookieOptions(remember));
}

export function clearSessionCookie(res) {
  res.clearCookie(config.session.cookieName, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProduction,
    path: '/',
  });
}
