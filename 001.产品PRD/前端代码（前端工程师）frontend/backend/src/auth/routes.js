import { Router } from 'express';
import { config } from '../config.js';
import { toIso } from '../db.js';
import { ApiError } from '../errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import {
  getSessionByToken,
  revokeSession,
  setSessionCookie,
  clearSessionCookie,
} from './session.js';
import {
  getCurrentUser,
  loginUser,
  registerUser,
} from './service.js';

const router = Router();

function bodyOf(req) {
  return req.body && typeof req.body === 'object' ? req.body : {};
}

function clientKey(req, username) {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  const name = String(username || '').trim().toLowerCase();
  return `${ip}|${name}`;
}

/** POST /api/auth/register 注册并自动登录 */
router.post('/register', async (req, res, next) => {
  try {
    const body = bodyOf(req);
    const result = await registerUser({
      username: body.username,
      password: body.password,
      passwordConfirm: body.passwordConfirm,
      agreedToTerms: body.agreedToTerms,
      remember: body.remember,
      clientInfo: req.get('user-agent') || null,
    });

    setSessionCookie(res, result.token, result.remember);
    res.status(201).json({
      ok: true,
      user: result.user,
      session: {
        remember: result.remember,
        expiresAt: toIso(result.expiresAt),
      },
    });
  } catch (error) {
    next(error);
  }
});

/** POST /api/auth/login 登录 */
router.post('/login', async (req, res, next) => {
  try {
    const body = bodyOf(req);
    const result = await loginUser({
      username: body.username,
      password: body.password,
      remember: body.remember,
      clientInfo: req.get('user-agent') || null,
      clientKey: clientKey(req, body.username),
    });

    setSessionCookie(res, result.token, result.remember);
    res.json({
      ok: true,
      user: result.user,
      session: {
        remember: result.remember,
        expiresAt: toIso(result.expiresAt),
      },
    });
  } catch (error) {
    next(error);
  }
});

/** GET /api/auth/me 当前会话 */
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const data = await getCurrentUser(req.session);
    res.json({ ok: true, ...data });
  } catch (error) {
    next(error);
  }
});

/** POST /api/auth/logout 退出登录（会话失效 + 清 Cookie） */
router.post('/logout', async (req, res, next) => {
  try {
    const token = req.cookies?.[config.session.cookieName];
    if (token) {
      const session = await getSessionByToken(token);
      if (session) {
        await revokeSession(session.session_id);
      }
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

/** 已登录但访问不存在接口时，给出统一 401/404 由全局处理 */
router.use((req, res, next) => {
  next(new ApiError(404, '接口不存在', 'NOT_FOUND'));
});

export default router;
