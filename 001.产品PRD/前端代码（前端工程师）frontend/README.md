# 每日账本 V1.0.1 · 前端原型

按 [每日账本 PRD V1.0.1](../每日账本-产品需求文档-V1.0.1.md) 整理的可交互前端原型。

本原型由墨刀导出的 11 个页面拆分整理而来，已重构为独立的多页面静态项目；所有页面使用本地相对链接，可直接互相跳转，不再依赖墨刀工作区。

## 快速开始（登录/注册已接入后端）

登录、注册已经改为调用 `backend` 的 Express API，账号写入 MySQL 的 `daily_ledger.dl_user`。**必须通过后端同源访问**，Cookie 会话才能生效：

```bash
# 1. 启动后端（首次需要先配置 backend/.env，详见 backend/README.md）
cd 前端代码（前端工程师）frontend/backend
npm install
npm start

# 2. 浏览器打开
# http://localhost:3000/pages/register.html  注册（新增 dl_user 记录）
# http://localhost:3000/pages/login.html     登录
```

注册成功后可在 Navicat 中刷新 `daily_ledger` → `dl_user`，看到新记录；`dl_category` 会有 16 个默认分类，`dl_auth_session` 会有会话记录。

> 不要用 `python -m http.server 8080`、VS Code Live Server 或直接双击 `file://` 打开登录/注册页，这些方式无法访问后端 API。
> 纯静态服务器仍可查看页面样式，但注册/登录会提示无法连接登录服务。

> Tailwind CSS、Iconify、ECharts 已放在 `assets/vendor/` 本地目录；Iconify 图标数据仍会按需从 Iconify API 加载，首次打开图标需要联网。
>
> 首页、账单、统计、设置、预算、分类、备份和账号页会自动校验本地会话；未登录时会跳转 `pages/login.html`，登录后再返回对应流程。账单数据目前仍保存在浏览器 `localStorage`，下一步再迁移到服务端。

## 演示账号

```text
用户名：xiaolin
密码：123456
```

登录页的「体验本机演示账号」仍使用 `assets/js/dlx.js` 的 `ensureDemo()`，**只写浏览器本地、不写入 MySQL**，用于快速查看页面的本地演示。需要写入数据库的账号请走注册页或使用 `/backend` 的测试页。

## 页面与跳转

| 分组 | 页面 | 主要入口 |
| --- | --- | --- |
| 账号与启动 | [登录](pages/login.html) | 启动、退出登录、切换账号 |
| 账号与启动 | [注册账号](pages/register.html) | 登录页「注册新账号 / 去注册」 |
| 账号与启动 | [隐私锁](pages/lock.html) | 开启隐私锁后进入首页前 |
| 账号与启动 | [账号与安全](pages/account.html) | 首页头像、设置页账号卡片 |
| 核心账本 | [首页 / 数据看板](pages/home.html) | 登录成功、底部「首页」 |
| 核心账本 | [账单](pages/bills.html) | 底部「账单」、首页账单入口 |
| 核心账本 | [统计](pages/stats.html) | 底部「统计」、首页洞察入口 |
| 设置与数据 | [设置](pages/settings.html) | 底部「我的 / 设置」 |
| 设置与数据 | [预算](pages/budget.html) | 首页预算卡、设置页预算行 |
| 设置与数据 | [分类管理](pages/categories.html) | 设置页「分类管理」 |
| 设置与数据 | [备份与恢复](pages/backup.html) | 设置页「备份与恢复」、首页备份入口 |

典型路径：

```text
登录 / 注册 → 首页 → 账单 → 统计
首页 ⇄ 账单 ⇄ 统计
首页 → 账号与安全 → 设置 → 预算 / 分类 / 备份
任意页面左下角「目录」→ 全部页面 / 原型总览
```

任意页面左下角都有浮动「目录」按钮，快捷键 `Alt + N` 可打开；目录里可以跳到全部 11 个页面，也可以返回 `index.html` 总览。

## 项目结构

```text
前端代码/
├── index.html                  # 原型总览 / 入口
├── README.md
├── .editorconfig               # 统一缩进 / 换行 / 编码
├── .gitignore
├── pages/                      # 11 个独立页面
│   ├── login.html
│   ├── register.html
│   ├── lock.html
│   ├── account.html
│   ├── home.html
│   ├── bills.html
│   ├── stats.html
│   ├── settings.html
│   ├── budget.html
│   ├── categories.html
│   └── backup.html
└── assets/
    ├── css/
    │   ├── base.css            # 页面壳、浮动目录样式
    │   └── index.css           # 总览页样式
    ├── vendor/
    │   ├── tailwindcss.js      # 本地 Tailwind 浏览器构建
    │   ├── iconify-icon.min.js # 图标 Web Component
    │   └── echarts.min.js      # 统计图表
    └── js/
        ├── dlx.js              # 共享本地数据 / 账号 / 会话 / 演示数据
        ├── navigation.js       # 浮动页面目录、墨刀链接兜底修正
        ├── index.js            # 总览页重置演示数据
        └── pages/              # 每页一个控制器
            ├── login.js
            ├── register.js
            ├── lock.js
            ├── account.js
            ├── home.js
            ├── bills.js
            ├── stats.js
            ├── settings.js
            ├── budget.js
            ├── categories.js
            └── backup.js
```

### 各层职责

- `pages/*.html`：页面结构与 Tailwind 类名，保持墨刀视觉。
- `assets/js/dlx.js`：唯一的数据层，负责账号、登录会话、密码哈希、按用户名隔离的账本数据、演示数据生成与展示辅助函数。
- `assets/js/pages/*.js`：页面控制器，只处理本页 DOM、事件和渲染；通过 `DLX` 读写数据。
- `assets/js/navigation.js`：所有页面共享的原型目录，保证任意页面都能跳到其他页面。
- `assets/css/base.css`：所有页面共享的页面壳和目录样式；页面主体仍使用 Tailwind。
- `assets/vendor/*`：本地化的 Tailwind、Iconify、ECharts，避免 Live Server 下依赖外部 CDN 导致样式或图表不出现。
- `pages/*.html`：由墨刀原型拆分整理而来；当前项目只保留可运行的拆分版本，原始单文件不再随项目分发。

## 数据与账号说明

本原型是纯前端演示，不连接服务器：

- 数据保存在 `localStorage`，按用户名隔离，键名形如 `dl_data_v1_<username>`。
- 账号列表保存在 `dl_users_v1`，会话保存在 `dl_session_v1`。
- 密码使用 PBKDF2-SHA256（Web Crypto，100,000 次迭代，随机盐）存储；不支持 Web Crypto 的演示环境会降级为本地哈希并记录算法。旧版明文账号在登录成功后会自动升级为哈希。
- 演示账号 `xiaolin` 的密码哈希已预置，登录页「体验演示账号」不校验密码，直接建立演示会话。
- 隐私锁 PIN 保存在当前账号数据的 `settings.pin` 中，属于原型级本地校验。

> 这是一个原型，不是生产实现。真实项目中的账号与账单存储、密码安全、多标签页会话、注销清理等逻辑，以 `002.每日账本网站` 的实现和 PRD 为准。清理浏览器站点数据会同时删除账号和账单。

## 与 PRD 的对应关系

- 账号：注册、登录、30 天保持登录、修改密码、退出 / 切换账号、注销账号。
- 多账号：账本数据按用户名隔离，账号之间不共享账单、分类、预算和设置。
- 隐私锁：登录后的二次锁，与账号密码独立。
- 记账主流程：首页快捷记账、账单编辑 / 删除、撤销式 Toast。
- 复盘：统计、预算、分类管理、备份与恢复。
- 数据边界：所有页面都提示「账号与账单仅存本机、不上传、不支持跨设备」。

## 维护建议

1. 修改共享数据逻辑时优先改 `assets/js/dlx.js`，不要在页面脚本里重复实现。
2. 新增页面时：
   - 在 `pages/` 放 HTML；
   - 在 `assets/js/pages/` 放控制器；
   - 在 `assets/js/navigation.js` 的 `GROUPS` 中登记；
   - 在 `index.html` 增加总览卡片。
3. 页面内跳转统一使用相对文件名（如 `bills.html`、`../index.html`），不要写回墨刀工作区 URL。
4. 如果重新从墨刀导出，将新页面放入 `pages/`，保留本项目的 `assets/` 共享层与导航，并重新检查页面内的相对链接。
