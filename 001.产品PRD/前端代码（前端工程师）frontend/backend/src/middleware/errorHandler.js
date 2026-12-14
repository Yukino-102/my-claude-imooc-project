import { ApiError } from '../errors.js';

export function apiNotFound(req, res, next) {
  if (req.path.startsWith('/api/')) {
    res.status(404).json({
      ok: false,
      error: { code: 'NOT_FOUND', message: '接口不存在' },
    });
    return;
  }
  next();
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }

  // express.json() 的请求体解析错误单独处理
  if (error?.type === 'entity.parse.failed') {
    res.status(400).json({
      ok: false,
      error: { code: 'INVALID_JSON', message: '请求体不是合法的 JSON' },
    });
    return;
  }
  if (error?.type === 'entity.too.large') {
    res.status(413).json({
      ok: false,
      error: { code: 'PAYLOAD_TOO_LARGE', message: '请求体过大' },
    });
    return;
  }

  const known = error instanceof ApiError;
  const status = known ? error.status : 500;
  const message = known ? error.message : '服务器内部错误';

  if (!known) {
    console.error('[api] 未处理错误:', error);
  }

  const body = {
    ok: false,
    error: {
      code: known ? error.code : 'INTERNAL_ERROR',
      message,
    },
  };

  if (known && error.details) {
    body.error.details = error.details;
    if (Number.isFinite(error.details.retryAfter)) {
      res.set('Retry-After', String(error.details.retryAfter));
    }
  }

  res.status(status).json(body);
}
