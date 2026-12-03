# CLAUDE.md

本文件为 Claude Code（claude.ai/code）在此代码库中工作时提供指导。

## 项目

每日账本（DailyLedger）—— 一款本地优先的个人收支记录 PWA，技术栈为 React 19 + Vite 7 + TypeScript。界面文案与产品术语使用简体中文（账单 / 分类 / 预算 / 记一笔），代码标识符使用英文。

权威产品需求文档见 [../001.产品PRD/每日账本-产品需求文档.md](../001.产品PRD/每日账本-产品需求文档.md)——行为不明确时以其为准。

## 常用命令

```bash
npm install
npm run dev          # 启动 Vite 开发服务器
npm run build        # tsc --noEmit && vite build  -> dist/
npm run preview      # 预览 dist/
npm run build:single # 构建后把 JS/CSS/图标内联成 每日账本.html
```

- 没有 lint 脚本，也没有测试套件。唯一的自动化检查是 `tsc --noEmit`，由 `npm run build` 执行；已开启 strict 模式以及 `noUnusedLocals`/`noUnusedParameters`，因此存在未使用的代码会导致构建失败。仅做类型检查：`npx tsc --noEmit`。
- [scripts/inline.mjs](scripts/inline.mjs) 会在构建后处理 `dist/index.html`：内联样式表和模块脚本，把图标转成 data URI，并移除 manifest 链接和 modulepreload 标签。单文件 HTML 用于直接双击打开（`file://`），因此有意不包含 service worker/manifest。
- 工作区根目录下还有一份完全相同的单文件构建副本（`../每日账本.html`）。`build:single` 只会写入本目录内的副本——根目录副本需手动同步。

## 架构

刻意保持极简的技术栈：React、TypeScript、Vite，以及一个全局样式表。没有路由库、状态管理库、CSS 框架或图标库。

**导航**全部是 [src/App.tsx](src/App.tsx) 中的本地状态：`tab`（`home | bills | stats | mine`）对应 TabBar 的四个主页面，`sub` 对应全屏二级页面（budget/categories/data/about），`entry` 对应记账/编辑弹层，`locked` 对应密码锁。没有 URL/路由——页面直接原地切换。Provider 嵌套顺序为 `LedgerProvider` → `ToastProvider`，见 [src/main.tsx](src/main.tsx)。

**数据层**——[src/db.ts](src/db.ts) 是刻意设计的双模式：
- 在 `file://` 协议下直接跳过 IndexedDB，改用 localStorage（部分浏览器打开本地文件时 IDB 会挂起）。
- 否则先尝试 IndexedDB（2.5 秒超时），失败后静默降级到 localStorage；localStorage 模式下四个 store 合并为一个 JSON，存储键为 `daily-ledger-store-v1`。
- 所有持久化都必须通过导出的 API（`getAll`、`put`、`putMany`、`remove`、`clearStore`、`getMeta`、`setMeta`）。不要在组件或 store 中直接调用 IndexedDB/localStorage，否则会破坏降级路径。

**状态层**——[src/store.tsx](src/store.tsx) 是单一的 `LedgerProvider` context，持有 `txns`、`categories`、`budgets`、`settings`。所有变更都先写入 `db.ts`，再更新内存数组。其中编码的业务规则：
- 交易采用**软删除**（`deletedAt`）；所有界面读取都会过滤 `!tx.deletedAt`。保存提示中的“撤销”会调用 `setDeleted(id, true)`。
- 删除分类会将该分类下的交易重新归入同类型的“其他”兜底分类（`exp-other` / `inc-other`），并删除该分类的预算。默认分类不可删除。
- 预算 id 为 `${month}:${categoryId ?? 'total'}`——每月每个分类（或整体）只有一条预算；金额 ≤ 0 即删除。
- 备份导入/导出使用 [src/types.ts](src/types.ts) 中的 `Backup` 类型；导入支持 merge 与 replace 两种模式。
- 默认数据在 [src/seed.ts](src/seed.ts)，首次加载和“清空数据”后会重新写入；其 id 稳定，且被兜底逻辑引用。

**领域约定**：
- 金额一律为**分**的整数。只通过 [src/utils.ts](src/utils.ts) 中的 `parseYuan` / `fmtMoney` 等函数转换；组件内绝不做浮点金额运算。
- 日期格式为 `YYYY-MM-DD`，月份为 `YYYY-MM`。请使用辅助函数（`todayStr`、`monthOf`、`addMonths`、`parseDate` 等）而不是原始 `Date` 运算，以避免时区偏差。

**核心流程**——[src/screens/EntryScreen.tsx](src/screens/EntryScreen.tsx)：自定义数字键盘，默认今天以及上次使用的分类/支付方式（持久化在 `settings` 中），保存时附带撤销操作。修改时请遵循 PRD 的“5 秒记一笔、≤3 次点击”原则。

**UI**：
- 所有样式都在 [src/styles.css](src/styles.css)（约 2900 行），由 CSS 自定义属性驱动（`--jade`、`--seal`、`--brass`、纸张色调）。新增样式请写在该文件中；唯一的行内样式是通过 CSS 变量注入分类颜色（`style={{ '--cat': color }}`）。
- 共享基础组件：[src/components/ui.tsx](src/components/ui.tsx)（`Switch`、`PageHeader`、`EmptyState`、`Segmented`），[Sheet.tsx](src/components/Sheet.tsx) 用于底部弹层，[Toast.tsx](src/components/Toast.tsx) 用于轻提示（支持撤销操作），[Icon.tsx](src/components/Icon.tsx) 是手写的 SVG 图标集，[charts.tsx](src/components/charts.tsx) 是手写的 SVG 环形/柱状图。新增前请优先复用这些组件。
- 页面：首页 / 账单 / 统计 / 我的（Tab 页），预算 / 分类 / 数据 / 关于（二级页），EntryScreen（新增/编辑），LockScreen（密码锁）。

**PWA / 离线**：[public/sw.js](public/sw.js) 采用网络优先、缓存兜底的策略；仅在 production 且 `http(s)` 协议下注册（开发环境和 `file://` 下均不注册）。

**每日提醒**：`src/App.tsx` 中每 30 秒轮询一次，将 `settings.reminderTime` 与当前时间比对，每天最多触发一次（localStorage 键 `dl-reminded`），且仅在当天没有任何交易时触发。浏览器通知为可选项，失败时降级为 toast 提示。

## 注意事项

- `debug.html`、`dom.txt`、`shot-mobile.png` 是调试用的临时产物，不是应用源码。
- 存储、通知、`crypto.subtle`、`sessionStorage` 周围的大量 `try/catch` 和能力检测，是因为应用必须在作为普通本地 HTML 文件打开时也能正常工作。请保留这些降级处理，不要为了简化而删除。
- `dist/` 和 `node_modules/` 已被 gitignore；撰写本文时工作区尚未初始化 git 仓库。
