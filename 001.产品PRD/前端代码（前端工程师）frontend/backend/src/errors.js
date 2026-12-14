/**
 * 业务错误：由路由/服务抛出，统一交给 errorHandler 输出 JSON。
 */
export class ApiError extends Error {
  constructor(status, message, code = 'ERROR', details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
