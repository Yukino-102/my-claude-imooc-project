import { config } from '../config.js';
import { ApiError } from '../errors.js';
import {
  clearSessionCookie,
  getSessionByToken,
  touchSession,
} from '../auth/session.js';

/**
 * 从 HttpOnly Cookie 读取会话 token，校验数据库会话。
 * 成功后：
 *   req.session = 会话 + 账号信息
 *   req.user    = { id, username }
 */
export async function requireAuth(req, res, next) {
  const token = req.cookies?.[config.session.cookieName];
  if (!token) {
    next(new ApiError(401, '未登录或登录已过期', 'UNAUTHENTICATED'));
    return;
  }

  try {
    const session = await getSessionByToken(token);
    if (!session) {
      clearSessionCookie(res);
      next(new ApiError(401, '未登录或登录已过期', 'UNAUTHENTICATED'));
      return;
    }

    await touchSession(session.session_id);
    req.session = session;
    req.user = {
      id: session.user_id,
      username: session.username,
    };
    next();
  } catch (error) {
    next(error);
  }
}
