/* 每日账本 V1.0.1 原型 · 总览页 */
(function () {
  'use strict';

  var resetButton = document.querySelector('[data-reset-demo]');
  if (!resetButton) return;

  resetButton.addEventListener('click', function () {
    var confirmed = window.confirm(
      '确定重置演示数据吗？\n\n这会删除当前浏览器里本原型的账号、会话和账单，然后回到登录页重新生成演示账号。'
    );
    if (!confirmed) return;

    Object.keys(localStorage).forEach(function (key) {
      if (key.indexOf('dl_') === 0) localStorage.removeItem(key);
    });
    Object.keys(sessionStorage).forEach(function (key) {
      if (key.indexOf('dl_') === 0) sessionStorage.removeItem(key);
    });

    location.href = 'pages/login.html';
  });
})();
