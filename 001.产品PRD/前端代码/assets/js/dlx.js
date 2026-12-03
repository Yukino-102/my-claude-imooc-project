/**
 * 每日账本 V1.0.1 原型 · 本地数据与账号模块
 *
 * 说明：
 * - 这是纯前端原型的本地 mock 数据层，所有数据保存在浏览器 localStorage。
 * - 账号与账本按用户名隔离；不连接服务器，不支持跨设备同步。
 * - 密码使用 PBKDF2-SHA256（Web Crypto）加盐哈希；无 Web Crypto 时
 *   使用内置降级哈希并记录算法，仅用于原型演示，不作为生产安全实现。
 */
(function (global) {
  'use strict';

  var DLX = (function () {
    var UK = 'dl_users_v1';
    var SK = 'dl_session_v1';
    var DEMO = 'dl_seed_demo_v1';
    var DK = function (username) { return 'dl_data_v1_' + username; };

    var PASSWORD_ITERATIONS = 100000;
    var DEMO_HASH = 'd65e1002c745350939c138868407c984635eace44e2b7fceaaa70b18f0656a86';

    var pad = function (n) { return String(n).padStart(2, '0'); };
    var monthKey = function (d) {
      d = d || new Date();
      return d.getFullYear() + '-' + pad(d.getMonth() + 1);
    };
    var dateKey = function (d) {
      d = d || new Date();
      return monthKey(d) + '-' + pad(d.getDate());
    };

    var BASE_CATS = {
      expense: [
        { id: 'food', name: '餐饮', emoji: '🍜', color: '#FF6B5A' },
        { id: 'transport', name: '交通', emoji: '🚇', color: '#2F80ED' },
        { id: 'shopping', name: '购物', emoji: '🛍️', color: '#7B61FF' },
        { id: 'fun', name: '娱乐', emoji: '🎮', color: '#FF7AA2' },
        { id: 'home', name: '居住', emoji: '🏠', color: '#1DC9A0' },
        { id: 'coffee', name: '咖啡', emoji: '☕', color: '#C98A3C' },
        { id: 'study', name: '学习', emoji: '📚', color: '#0EA5A5' },
        { id: 'health', name: '医疗', emoji: '💊', color: '#FF4D6D' },
        { id: 'other', name: '其他', emoji: '✨', color: '#8B8398' }
      ],
      income: [
        { id: 'salary', name: '工资', emoji: '💼', color: '#1DC9A0' },
        { id: 'parttime', name: '兼职', emoji: '🧩', color: '#FFC93C' },
        { id: 'gift', name: '红包', emoji: '🧧', color: '#FF5B4D' },
        { id: 'invest', name: '理财', emoji: '📈', color: '#2F80ED' }
      ]
    };

    var EMOJIS = ['🍜', '🍔', '🍰', '☕', '🛒', '🚇', '🏠', '🎮', '🎬', '📚', '💊', '👕', '✈️', '🎁', '🐱', '💡', '🧾', '🏋️', '💅', '🧴', '🎧', '🍻', '💼', '🧩', '🧧', '📈', '💰', '✨'];
    var COLORS = ['#FF6B5A', '#FF7AA2', '#FFC93C', '#C98A3C', '#1DC9A0', '#0EA5A5', '#2F80ED', '#7B61FF', '#8B8398'];

    function getUsers() {
      try {
        var users = JSON.parse(localStorage.getItem(UK) || '[]');
        return Array.isArray(users) ? users : [];
      } catch (error) {
        return [];
      }
    }

    function setUsers(users) {
      localStorage.setItem(UK, JSON.stringify(users));
    }

    /* ---------- 密码哈希 ---------- */

    function hex(bytes) {
      return Array.prototype.map.call(new Uint8Array(bytes), function (b) {
        return b.toString(16).padStart(2, '0');
      }).join('');
    }

    function hasWebCrypto() {
      return typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.importKey === 'function';
    }

    function randomSalt() {
      var bytes = new Uint8Array(16);
      if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
        crypto.getRandomValues(bytes);
      } else {
        for (var i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
      }
      return hex(bytes);
    }

    function fallbackHash(password, salt, iterations) {
      // 仅用于没有 Web Crypto 的演示环境；生产实现请使用 002.每日账本网站 的 PBKDF2。
      var source = String(salt) + ':' + String(password);
      var a = 0x811c9dc5;
      var b = 0x1000193;
      var rounds = Math.min(Number(iterations) || 0, 20000);
      for (var round = 0; round < rounds; round += 1) {
        for (var i = 0; i < source.length; i += 1) {
          var code = source.charCodeAt(i) + round;
          a = Math.imul(a ^ code, 0x01000193);
          b = Math.imul(b ^ code, 0x85ebca6b);
        }
      }
      return ('fallback' + (a >>> 0).toString(16) + (b >>> 0).toString(16)).padEnd(64, '0');
    }

    async function hashPassword(password, salt, iterations) {
      var rounds = Number(iterations) || PASSWORD_ITERATIONS;
      if (hasWebCrypto()) {
        var encoder = new TextEncoder();
        var key = await crypto.subtle.importKey(
          'raw',
          encoder.encode(password),
          'PBKDF2',
          false,
          ['deriveBits']
        );
        var bits = await crypto.subtle.deriveBits(
          { name: 'PBKDF2', salt: encoder.encode(String(salt)), iterations: rounds, hash: 'SHA-256' },
          key,
          256
        );
        return { hash: hex(bits), algo: 'pbkdf2' };
      }
      return { hash: fallbackHash(password, salt, rounds), algo: 'fnv' };
    }

    async function verifyPassword(password, user) {
      if (!user || !user.passwordHash) return false;
      var salt = user.passwordSalt || user.username;
      var iterations = Number(user.passwordIterations) || PASSWORD_ITERATIONS;
      if (user.passwordAlgo === 'fnv') {
        return timingSafeEqual(fallbackHash(password, salt, iterations), user.passwordHash);
      }
      if (!hasWebCrypto()) return false;
      var result = await hashPassword(password, salt, iterations);
      return timingSafeEqual(result.hash, user.passwordHash);
    }

    function timingSafeEqual(a, b) {
      a = String(a || '');
      b = String(b || '');
      if (a.length !== b.length) return false;
      var diff = 0;
      for (var i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
      return diff === 0;
    }

    /* ---------- 演示数据 ---------- */

    function makeSeed() {
      var now = new Date();
      var cats = JSON.parse(JSON.stringify(BASE_CATS));
      var bills = [];
      var id = 1;
      var pools = [
        ['food', [['楼下牛肉面', 22, 32], ['轻食沙拉', 32, 45], ['和室友吃火锅', 88, 150], ['早餐豆浆油条', 8, 15], ['便利店饭团', 12, 22], ['周末早茶', 55, 88], ['奶茶一杯', 15, 24], ['深夜烧烤', 58, 96], ['食堂两荤一素', 18, 28]], 11],
        ['transport', [['地铁通勤', 4, 8], ['打车回家', 26, 45], ['共享单车月卡', 16, 16], ['高铁去杭州', 73, 120], ['公交充值', 20, 50]], 5],
        ['coffee', [['冰美式', 18, 24], ['燕麦拿铁', 26, 32], ['手冲咖啡豆', 48, 68], ['下午续命拿铁', 26, 32], ['冷萃美式', 22, 28]], 6],
        ['shopping', [['冬季针织衫', 159, 299], ['耳机保护壳', 29, 49], ['洗衣液和纸巾', 45, 68], ['香薰蜡烛', 69, 99], ['淘宝小物', 19, 39]], 4],
        ['fun', [['电影票《好东西》', 45, 68], ['剧本杀', 88, 128], ['游戏月卡', 30, 30], ['livehouse 门票', 120, 180]], 3],
        ['study', [['设计课订阅', 68, 128], ['一本小说', 39, 59], ['英语网课', 99, 199]], 2],
        ['health', [['感冒药', 25, 45], ['牙科检查', 120, 180]], 1],
        ['other', [['朋友生日礼物', 88, 128], ['快递费', 12, 20], ['公益捐款', 50, 50]], 2]
      ];

      for (var back = 5; back >= 0; back -= 1) {
        var base = new Date(now.getFullYear(), now.getMonth() - back, 1);
        var y = base.getFullYear();
        var m = base.getMonth() + 1;
        var lastDay = back === 0 ? now.getDate() : new Date(y, m, 0).getDate();
        var seed = (back + 1) * 97 + 13;
        var random = function () {
          seed = (seed * 9301 + 49297) % 233280;
          return seed / 233280;
        };
        var push = function (type, cat, note, amount, day) {
          if (day < 1 || day > lastDay) return;
          bills.push({
            id: 'b' + (id++),
            type: type,
            categoryId: cat,
            amount: Math.round(amount * 100) / 100,
            date: y + '-' + pad(m) + '-' + pad(day),
            note: note,
            createdAt: new Date(y, m - 1, day, 9, 30).toISOString()
          });
        };

        push('expense', 'home', '房租', 2500, 5);
        push('income', 'salary', '月度工资', 12000, 10);
        if (random() > 0.3) push('income', 'parttime', '周末兼职', 600 + Math.round(random() * 6) * 100, 18);
        if (random() > 0.55) push('income', 'gift', '家人红包', 200, 1);
        pools.forEach(function (pool) {
          var cat = pool[0];
          var list = pool[1];
          var count = pool[2];
          for (var i = 0; i < count; i += 1) {
            var item = list[Math.floor(random() * list.length)];
            var day = 1 + Math.floor(random() * lastDay);
            push('expense', cat, item[0], item[1] + random() * (item[2] - item[1]), day);
          }
        });
      }

      bills.sort(function (a, b) {
        return b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id));
      });

      return {
        version: '1.0.1',
        profile: { nickname: '小林' },
        categories: cats,
        bills: bills,
        budgets: { total: 5500, cats: { food: 1000, transport: 300, shopping: 700, fun: 400, coffee: 150, home: 2500, study: 200, health: 150, other: 100 } },
        settings: { privacyLock: false, pin: '', remind: true },
        createdAt: new Date().toISOString()
      };
    }

    function emptyData(username) {
      return {
        version: '1.0.1',
        profile: { nickname: username },
        categories: JSON.parse(JSON.stringify(BASE_CATS)),
        bills: [],
        budgets: { total: 0, cats: {} },
        settings: { privacyLock: false, pin: '', remind: true },
        createdAt: new Date().toISOString()
      };
    }

    function ensureDemo() {
      try {
        var users = getUsers();
        if (!users.some(function (user) { return user.username === 'xiaolin'; })) {
          var created = new Date(Date.now() - 86 * 864e5).toISOString();
          users.push({
            username: 'xiaolin',
            passwordHash: DEMO_HASH,
            passwordSalt: 'xiaolin',
            passwordIterations: PASSWORD_ITERATIONS,
            passwordAlgo: 'pbkdf2',
            createdAt: created,
            demo: true
          });
          setUsers(users);
        }
        if (!localStorage.getItem(DK('xiaolin'))) {
          localStorage.setItem(DK('xiaolin'), JSON.stringify(makeSeed()));
        }
        localStorage.setItem(DEMO, '1');
      } catch (error) {
        // 原型在隐私模式下可能限制 localStorage，失败时不影响登录页展示
      }
    }

    /* ---------- 会话 ---------- */

    function setSession(username, remember) {
      var now = Date.now();
      var session = {
        username: username,
        loginAt: now,
        expireAt: now + (remember ? 30 * 864e5 : 12 * 36e5),
        remember: Boolean(remember)
      };
      var raw = JSON.stringify(session);
      localStorage.removeItem(SK);
      sessionStorage.removeItem(SK);
      (remember ? localStorage : sessionStorage).setItem(SK, raw);
      // 不在这里设置 dl_unlocked：如果账号开启隐私锁，首页会按规则跳转 lock.html
    }

    function getSession() {
      var stores = [sessionStorage, localStorage];
      for (var i = 0; i < stores.length; i += 1) {
        var store = stores[i];
        var raw = store.getItem(SK);
        if (!raw) continue;
        try {
          var session = JSON.parse(raw);
          if (!session.expireAt || Date.now() > session.expireAt) {
            store.removeItem(SK);
            localStorage.setItem('dl_expired_v1', '1');
            continue;
          }
          return session;
        } catch (error) {
          store.removeItem(SK);
        }
      }
      return null;
    }

    function logout() {
      localStorage.removeItem(SK);
      sessionStorage.removeItem(SK);
      sessionStorage.removeItem('dl_unlocked');
    }

    /* ---------- 账本数据 ---------- */

    function loadData(session) {
      var current = session || getSession();
      if (!current) return null;
      var data = null;
      try {
        data = JSON.parse(localStorage.getItem(DK(current.username)) || 'null');
      } catch (error) {
        data = null;
      }
      if (!data || !Array.isArray(data.bills)) {
        data = emptyData(current.username);
        localStorage.setItem(DK(current.username), JSON.stringify(data));
      }
      data.categories = data.categories || JSON.parse(JSON.stringify(BASE_CATS));
      data.categories.expense = data.categories.expense || [];
      data.categories.income = data.categories.income || [];
      data.budgets = data.budgets || { total: 0, cats: {} };
      data.budgets.cats = data.budgets.cats || {};
      data.settings = data.settings || { privacyLock: false, pin: '', remind: true };
      data.profile = data.profile || { nickname: current.username };
      return data;
    }

    function saveData(data) {
      var session = getSession();
      if (!session) return false;
      localStorage.setItem(DK(session.username), JSON.stringify(data));
      return true;
    }

    var PAGE_NAMES = ['home.html', 'bills.html', 'stats.html', 'settings.html', 'budget.html', 'categories.html', 'backup.html', 'account.html'];

    function isPage(value) {
      return PAGE_NAMES.indexOf(value) !== -1;
    }

    function nextPage(fallback) {
      try {
        var value = new URLSearchParams(location.search).get('next');
        if (isPage(value)) return value;
      } catch (error) {
        // 忽略不支持 URLSearchParams 的环境
      }
      return fallback || 'home.html';
    }

    function requireAuth() {
      var session = getSession();
      var current = (location.pathname.split('/').pop() || 'home.html');
      var next = nextPage(current);
      if (!session) {
        location.replace('login.html?next=' + encodeURIComponent(next));
        return null;
      }
      var data = loadData(session);
      if (data.settings.privacyLock && sessionStorage.getItem('dl_unlocked') !== '1') {
        location.replace('lock.html?next=' + encodeURIComponent(next));
        return null;
      }
      return { session: session, data: data };
    }

    /* ---------- 展示辅助 ---------- */

    function catOf(data, id) {
      var all = (data.categories.expense || []).concat(data.categories.income || []);
      return all.find(function (cat) { return cat.id === id; }) || {
        id: 'other', name: '其他', emoji: '✨', color: '#8B8398'
      };
    }

    function fmt(n) {
      var value = Number(n) || 0;
      return value.toLocaleString('zh-CN', {
        minimumFractionDigits: value % 1 === 0 ? 0 : 2,
        maximumFractionDigits: 2
      });
    }

    function monthBills(data, mk) {
      return data.bills.filter(function (bill) { return bill.date.slice(0, 7) === mk; });
    }

    function totalOf(list, type) {
      return list.filter(function (bill) { return bill.type === type; })
        .reduce(function (sum, bill) { return sum + Number(bill.amount || 0); }, 0);
    }

    function esc(value) {
      return String(value == null ? '' : value).replace(/[&<>"']/g, function (char) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
      });
    }

    return {
      BASE_CATS: BASE_CATS,
      EMOJIS: EMOJIS,
      COLORS: COLORS,
      PASSWORD_ITERATIONS: PASSWORD_ITERATIONS,
      DK: DK,
      pad: pad,
      monthKey: monthKey,
      dateKey: dateKey,
      getUsers: getUsers,
      setUsers: setUsers,
      randomSalt: randomSalt,
      hashPassword: hashPassword,
      verifyPassword: verifyPassword,
      makeSeed: makeSeed,
      emptyData: emptyData,
      ensureDemo: ensureDemo,
      setSession: setSession,
      getSession: getSession,
      logout: logout,
      loadData: loadData,
      saveData: saveData,
      requireAuth: requireAuth,
      nextPage: nextPage,
      isPage: isPage,
      catOf: catOf,
      fmt: fmt,
      monthBills: monthBills,
      totalOf: totalOf,
      esc: esc
    };
  })();

  global.DLX = DLX;
})(window);
