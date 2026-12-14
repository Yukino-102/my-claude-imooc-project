/**
 * 每日账本 · 登录/注册后端 API 客户端
 *
 * 说明：
 * - 需要页面通过 Express 后端同源访问（http://localhost:3000/pages/...）。
 * - Cookie 使用 HttpOnly，前端 JS 读不到 token，只依赖同源 fetch 自动携带。
 * - 成功后由 login.js / register.js 调用 DLX.setSession，兼容现有本地页面。
 */
(function (global) {
  'use strict';

  function buildNetworkError(cause) {
    var message = '无法连接登录服务，请先启动 backend（npm start），并通过 http://localhost:3000 访问本页面';
    if (location.protocol === 'file:') {
      message = '当前是直接打开的本地文件，无法连接登录服务。请启动 backend 后访问 http://localhost:3000/pages/login.html';
    }
    var error = new Error(message);
    error.code = 'NETWORK_ERROR';
    error.cause = cause;
    return error;
  }

  async function request(path, options) {
    var response;
    try {
      response = await fetch(path, Object.assign({
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' }
      }, options || {}));
    } catch (cause) {
      throw buildNetworkError(cause);
    }

    var text = await response.text();
    var data = null;
    try {
      data = text ? JSON.parse(text) : {};
    } catch (error) {
      data = null;
    }

    if (!response.ok) {
      var message = (data && data.error && data.error.message) || ('请求失败（HTTP ' + response.status + '）');
      if (response.status === 404 && !(data && data.error)) {
        message = '未找到后端接口，请确认已启动 backend，并通过 http://localhost:3000 访问';
      }
      var apiError = new Error(message);
      apiError.status = response.status;
      apiError.code = data && data.error && data.error.code;
      apiError.details = data && data.error && data.error.details;
      throw apiError;
    }

    if (!data) {
      var formatError = new Error('后端返回了无法识别的内容');
      formatError.code = 'INVALID_RESPONSE';
      throw formatError;
    }
    return data;
  }

  function post(path, body) {
    return request(path, {
      method: 'POST',
      body: JSON.stringify(body || {})
    });
  }

  global.DLAuth = {
    register: function (payload) {
      return post('/api/auth/register', payload);
    },
    login: function (payload) {
      return post('/api/auth/login', payload);
    },
    me: function () {
      return request('/api/auth/me', { method: 'GET' });
    },
    logout: function () {
      return post('/api/auth/logout', {});
    }
  };
})(window);
