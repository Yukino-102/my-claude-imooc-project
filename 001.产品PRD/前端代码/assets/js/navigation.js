/**
 * 每日账本 V1.0.1 原型 · 页面目录
 *
 * 每个原型页面都会加载此脚本：
 * - 注入一个浮动的「目录」按钮，可跳到任意页面和原型总览；
 * - 修正可能残留的墨刀工作区链接；
 * - 不依赖 Tailwind / Iconify，离线也能打开目录。
 */
(function () {
  'use strict';

  if (document.querySelector('[data-proto-nav]')) return;

  var GROUPS = [
    {
      label: '账号与启动',
      pages: [
        { file: 'login.html', label: '登录' },
        { file: 'register.html', label: '注册本机账号' },
        { file: 'lock.html', label: '隐私锁' },
        { file: 'account.html', label: '账号与安全' }
      ]
    },
    {
      label: '核心账本',
      pages: [
        { file: 'home.html', label: '首页 / 数据看板' },
        { file: 'bills.html', label: '账单' },
        { file: 'stats.html', label: '统计' }
      ]
    },
    {
      label: '设置与数据',
      pages: [
        { file: 'settings.html', label: '设置' },
        { file: 'budget.html', label: '预算' },
        { file: 'categories.html', label: '分类管理' },
        { file: 'backup.html', label: '备份与恢复' }
      ]
    }
  ];

  var current = document.body.getAttribute('data-page') || '';
  if (!current) {
    var match = location.pathname.match(/([^/]+)\.html$/);
    current = match ? match[1] : '';
  }

  var toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'proto-nav-toggle';
  toggle.setAttribute('data-proto-nav', 'toggle');
  toggle.setAttribute('aria-label', '打开原型页面目录');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.innerHTML = '<span class="proto-nav-toggle-glyph" aria-hidden="true">▦</span><span>目录</span>';

  var layer = document.createElement('div');
  layer.className = 'proto-nav-layer';
  layer.setAttribute('data-proto-nav', 'layer');
  layer.setAttribute('aria-hidden', 'true');

  var groupsHtml = GROUPS.map(function (group) {
    var links = group.pages.map(function (page, index) {
      var active = page.file.replace('.html', '') === current;
      return (
        '<a class="proto-nav-link' + (active ? ' is-current' : '') + '" href="' + page.file + '"' +
        (active ? ' aria-current="page"' : '') + '>' +
        '<span class="proto-nav-index">' + String(index + 1).padStart(2, '0') + '</span>' +
        '<span>' + page.label + '</span>' +
        '</a>'
      );
    }).join('');

    return (
      '<section class="proto-nav-group">' +
      '<p class="proto-nav-group-label">' + group.label + '</p>' +
      '<nav class="proto-nav-list" aria-label="' + group.label + '">' + links + '</nav>' +
      '</section>'
    );
  }).join('');

  layer.innerHTML =
    '<div class="proto-nav-scrim" data-proto-close></div>' +
    '<aside class="proto-nav-panel" role="dialog" aria-modal="true" aria-label="原型页面目录">' +
    '<header class="proto-nav-head">' +
    '<div><p class="proto-nav-eyebrow">DailyLedger · V1.0.1</p><h2 class="proto-nav-title">页面目录</h2></div>' +
    '<button type="button" class="proto-nav-close" data-proto-close aria-label="关闭目录">×</button>' +
    '</header>' +
    '<a class="proto-nav-home" href="../index.html"><span>返回原型总览</span><span aria-hidden="true">↗</span></a>' +
    groupsHtml +
    '<p class="proto-nav-note">点击任意页面可直接跳转，快捷键 Alt + N。数据保存在浏览器 localStorage；演示账号 xiaolin / 123456。</p>' +
    '</aside>';

  document.body.appendChild(toggle);
  document.body.appendChild(layer);

  var closeButton = layer.querySelector('.proto-nav-close');
  var lastFocused = null;

  function openPanel() {
    lastFocused = document.activeElement;
    layer.classList.add('is-open');
    layer.setAttribute('aria-hidden', 'false');
    toggle.setAttribute('aria-expanded', 'true');
    document.body.classList.add('proto-nav-open');
    window.setTimeout(function () {
      if (closeButton) closeButton.focus();
    }, 0);
  }

  function closePanel() {
    layer.classList.remove('is-open');
    layer.setAttribute('aria-hidden', 'true');
    toggle.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('proto-nav-open');
    if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
  }

  function isOpen() {
    return layer.classList.contains('is-open');
  }

  toggle.addEventListener('click', function () {
    if (isOpen()) closePanel();
    else openPanel();
  });

  layer.addEventListener('click', function (event) {
    if (event.target.closest('[data-proto-close]')) closePanel();
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && isOpen()) closePanel();
    if (event.altKey && String(event.key).toLowerCase() === 'n') {
      event.preventDefault();
      if (isOpen()) closePanel();
      else openPanel();
    }
  });

  // 兜底：把可能残留的墨刀工作区链接改成本地页面
  document.querySelectorAll('a[href]').forEach(function (link) {
    var href = link.getAttribute('href') || '';
    var pageMatch = href.match(/daily-ledger\.html\/([A-Za-z0-9_-]+\.html)/);
    if (pageMatch) {
      link.setAttribute('href', pageMatch[1]);
      return;
    }
    if (href.indexOf('daily-ledger.html') !== -1) {
      link.setAttribute('href', '../index.html');
      return;
    }
    if (href.indexOf('?render_html=true') !== -1) {
      link.setAttribute('href', href.replace(/\?render_html=true$/, ''));
    }
  });
})();
