import crypto from 'node:crypto';
import { pool, withTransaction, toIso } from '../db.js';
import { ApiError } from '../errors.js';
import {
  hashPassword,
  verifyPassword,
  needsRehash,
} from './password.js';
import {
  normalizeUsername,
  validateUsername,
  validatePassword,
} from './validation.js';
import {
  clearFailures,
  blockedSeconds,
  recordFailure,
} from './throttle.js';
import { createSession } from './session.js';

const USER_COLUMNS = 'id, username, status, created_at, last_login_at';

export function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    createdAt: toIso(row.created_at ?? row.user_created_at),
    lastLoginAt: toIso(row.last_login_at),
  };
}

async function getUserById(userId) {
  const [rows] = await pool.execute(
    `SELECT ${USER_COLUMNS}
       FROM dl_user
      WHERE id = ? AND deleted_at IS NULL
      LIMIT 1`,
    [userId],
  );
  return publicUser(rows[0]);
}

/**
 * 注册：
 * 1) 校验用户名/密码/协议；
 * 2) 单事务内创建账号、复制默认分类、写入设置、建立会话；
 * 3) 任一步失败整体回滚。
 */
export async function registerUser({
  username,
  password,
  passwordConfirm,
  agreedToTerms,
  remember = true,
  clientInfo = null,
}) {
  const name = normalizeUsername(username);

  const usernameError = validateUsername(name);
  if (usernameError) {
    throw new ApiError(400, usernameError, 'INVALID_USERNAME');
  }

  const passwordError = validatePassword(password, name);
  if (passwordError) {
    throw new ApiError(400, passwordError, 'INVALID_PASSWORD');
  }

  if (password !== passwordConfirm) {
    throw new ApiError(400, '两次输入的密码不一致', 'PASSWORD_MISMATCH');
  }

  if (agreedToTerms !== true) {
    throw new ApiError(400, '请先阅读并同意用户协议和隐私政策', 'TERMS_REQUIRED');
  }

  const [existing] = await pool.execute(
    'SELECT id FROM dl_user WHERE active_username = ? LIMIT 1',
    [name],
  );
  if (existing.length > 0) {
    throw new ApiError(409, '该用户名已被使用', 'USERNAME_TAKEN');
  }

  const hashed = await hashPassword(password);
  const userId = crypto.randomUUID();
  const rememberFlag = remember !== false;

  let session;
  try {
    session = await withTransaction(async (connection) => {
      await connection.execute(
        `INSERT INTO dl_user
           (id, username, password_hash, password_salt, password_algo, password_iterations,
            created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
        [userId, name, hashed.hash, hashed.salt, hashed.algo, hashed.iterations],
      );

      const [templates] = await connection.execute(
        `SELECT code, name, type, icon, color, sort_order
           FROM dl_category_template
          WHERE is_active = 1
          ORDER BY type, sort_order, code`,
      );
      if (templates.length === 0) {
        throw new ApiError(
          500,
          '系统默认分类模板缺失，请先执行数据库初始化脚本',
          'CATEGORY_TEMPLATES_MISSING',
        );
      }

      let expenseDefaultId = null;
      let incomeDefaultId = null;

      for (const template of templates) {
        const categoryId = crypto.randomUUID();
        await connection.execute(
          `INSERT INTO dl_category
             (id, user_id, code, name, type, icon, color, is_default, hidden, sort_order,
              created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
          [
            categoryId,
            userId,
            template.code,
            template.name,
            template.type,
            template.icon,
            template.color,
            template.sort_order,
          ],
        );
        if (template.code === 'exp-food') expenseDefaultId = categoryId;
        if (template.code === 'inc-salary') incomeDefaultId = categoryId;
      }

      await connection.execute(
        `INSERT INTO dl_user_setting
           (user_id, last_category_expense_id, last_category_income_id,
            created_at, updated_at)
         VALUES (?, ?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
        [userId, expenseDefaultId, incomeDefaultId],
      );

      await connection.execute(
        `UPDATE dl_user
            SET last_login_at = UTC_TIMESTAMP(3),
                updated_at = UTC_TIMESTAMP(3)
          WHERE id = ?`,
        [userId],
      );

      return createSession(
        userId,
        { remember: rememberFlag, clientInfo },
        connection,
      );
    });
  } catch (error) {
    if (error?.code === 'ER_DUP_ENTRY') {
      throw new ApiError(409, '该用户名已被使用', 'USERNAME_TAKEN');
    }
    throw error;
  }

  const user = await getUserById(userId);
  return { user, ...session };
}

/**
 * 登录：
 * - 统一错误文案，避免泄露用户名是否存在；
 * - 5 次失败冷却 60 秒，10 次冷却 5 分钟；
 * - 成功后按需透明升级密码哈希；
 * - 建立 HttpOnly Cookie 对应的数据库会话。
 */
export async function loginUser({
  username,
  password,
  remember = true,
  clientInfo = null,
  clientKey = '',
}) {
  const name = normalizeUsername(username);
  if (!name || !password) {
    throw new ApiError(400, '请填写用户名和密码', 'INVALID_INPUT');
  }

  const waitSeconds = blockedSeconds(clientKey);
  if (waitSeconds > 0) {
    throw new ApiError(
      429,
      `尝试次数过多，请 ${waitSeconds} 秒后再试`,
      'TOO_MANY_ATTEMPTS',
      { retryAfter: waitSeconds },
    );
  }

  const [rows] = await pool.execute(
    `SELECT id, username, password_hash, password_salt, password_algo, password_iterations
       FROM dl_user
      WHERE active_username = ?
        AND deleted_at IS NULL
        AND status = 'active'
      LIMIT 1`,
    [name],
  );
  const account = rows[0];

  // 账号不存在时也做一次同等成本的派生，避免通过响应时间判断用户名是否存在。
  if (!account) {
    await hashPassword(password);
  }

  const passwordOk = account
    ? await verifyPassword(password, account)
    : false;

  if (!passwordOk) {
    const blockedFor = recordFailure(clientKey);
    if (blockedFor > 0) {
      throw new ApiError(
        429,
        `尝试次数过多，请 ${blockedFor} 秒后再试`,
        'TOO_MANY_ATTEMPTS',
        { retryAfter: blockedFor },
      );
    }
    throw new ApiError(401, '用户名或密码错误', 'INVALID_CREDENTIALS');
  }

  clearFailures(clientKey);

  const shouldRehash = needsRehash(account);
  if (shouldRehash) {
    const fresh = await hashPassword(password);
    await pool.execute(
      `UPDATE dl_user
          SET password_hash = ?,
              password_salt = ?,
              password_algo = ?,
              password_iterations = ?,
              updated_at = UTC_TIMESTAMP(3)
        WHERE id = ?`,
      [fresh.hash, fresh.salt, fresh.algo, fresh.iterations, account.id],
    );
  }

  await pool.execute(
    `UPDATE dl_user
        SET last_login_at = UTC_TIMESTAMP(3),
            updated_at = UTC_TIMESTAMP(3)
      WHERE id = ?`,
    [account.id],
  );

  const rememberFlag = remember !== false;
  const session = await createSession(account.id, {
    remember: rememberFlag,
    clientInfo,
  });

  const user = await getUserById(account.id);
  return { user, ...session };
}

export async function getCurrentUser(sessionRow) {
  return {
    user: {
      id: sessionRow.user_id,
      username: sessionRow.username,
      createdAt: toIso(sessionRow.user_created_at),
      lastLoginAt: toIso(sessionRow.last_login_at),
    },
    session: {
      id: sessionRow.session_id,
      remember: Boolean(sessionRow.remember),
      expiresAt: toIso(sessionRow.expires_at),
    },
  };
}
