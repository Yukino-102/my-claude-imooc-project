# 每日账本 · 登录/注册后端

> 技术栈：**Node.js + Express + mysql2 + MySQL 8.0**  
> 会话：**HttpOnly Cookie + `dl_auth_session` 表**（30 天保持登录）  
> 密码：**PBKDF2-SHA256 + 16 字节随机盐 + 210,000 次迭代**

本目录实现 PRD V1.0.1 的「本机账号」升级版服务端登录/注册。现有 `pages/login.html` / `pages/register.html` 已接入本后端 API；账单等业务数据暂时仍保存在浏览器 localStorage，后续再迁移到服务端。

---

## 一、目录结构

```text
backend/
├── package.json
├── .env.example              # 环境变量模板
├── .gitignore
├── README.md
├── public/
│   └── auth-demo.html        # 登录/注册测试页
└── src/
    ├── server.js             # Express 启动、静态页面、健康检查
    ├── config.js             # 环境变量
    ├── db.js                 # MySQL 连接池、事务、时间格式化
    ├── errors.js             # ApiError
    ├── auth/
    │   ├── routes.js         # /api/auth/*
    │   ├── service.js        # 注册/登录/当前用户/退出
    │   ├── password.js       # PBKDF2 哈希与校验
    │   ├── session.js        # 会话创建、校验、失效、Cookie
    │   ├── validation.js     # 用户名/密码规则
    │   └── throttle.js       # 登录失败冷却（内存）
    └── middleware/
        ├── requireAuth.js    # Cookie 会话鉴权
        └── errorHandler.js   # 统一 JSON 错误
```

---

## 二、快速启动

### 1. 确认数据库已建表

在 Navicat 中确认 `daily_ledger` 已存在，且包含：

```text
dl_user
dl_auth_session
dl_category
dl_category_template
dl_user_setting
dl_transaction
dl_budget
dl_export_log
```

如果还没建表，先执行 [../../../004.数据库脚本（数据库管理员DBA）/Navicat版本/00-一键导入-建表版.sql](../../../004.数据库脚本（数据库管理员DBA）/Navicat版本/00-一键导入-建表版.sql)。

> 本后端**不依赖存储过程**，注册事务在 Node.js 中完成，所以 `01-存储过程-可选.sql` 不执行也能跑。

### 2. 安装依赖

```bash
cd 001.产品PRD/前端代码（前端工程师）frontend/backend
npm install
```

### 3. 配置 MySQL

复制环境变量模板：

```bash
copy .env.example .env      # Windows
# 或 cp .env.example .env   # Git Bash / macOS
```

编辑 `.env`，把 `DB_PASSWORD` 改成你 Navicat 连接 `localhost:3306` 时用的 root 密码：

```env
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=你的MySQL密码
DB_NAME=daily_ledger
```

> `.env` 已被 `.gitignore` 忽略，不会被提交。

### 4. 启动

```bash
npm start
# 开发模式（文件变化自动重启）：
npm run dev
```

看到以下输出即成功：

```text
每日账本后端已启动：http://localhost:3000
登录/注册测试页：    http://localhost:3000/auth-demo.html
健康检查：           http://localhost:3000/api/health
```

### 5. 测试

打开：

```text
http://localhost:3000/auth-demo.html
```

可以直接注册、登录、查看当前会话、退出登录。

现有前端页面也已接入：

```text
http://localhost:3000/pages/register.html
http://localhost:3000/pages/login.html
```

注册成功后，在 Navicat 中刷新 `daily_ledger` 数据库并打开 `dl_user` 表，即可看到新增记录（同时会生成 16 条 `dl_category`、1 条 `dl_user_setting`、1 条 `dl_auth_session`）。

> 不要用 VS Code Live Server（5500 端口）打开页面，否则 Cookie 跨端口不生效。请统一使用 `http://localhost:3000`。

---

## 三、API 说明

所有接口返回 JSON。成功：

```json
{ "ok": true, "...": "..." }
```

失败：

```json
{
  "ok": false,
  "error": {
    "code": "INVALID_CREDENTIALS",
    "message": "用户名或密码错误"
  }
}
```

### 3.1 注册

```http
POST /api/auth/register
Content-Type: application/json
```

请求：

```json
{
  "username": "xiaolin",
  "password": "Passw0rd1",
  "passwordConfirm": "Passw0rd1",
  "agreedToTerms": true,
  "remember": true
}
```

成功：`201 Created`，并设置 `dl_session` HttpOnly Cookie。

```json
{
  "ok": true,
  "user": {
    "id": "UUID",
    "username": "xiaolin",
    "createdAt": "2026-12-13T09:30:00.000Z",
    "lastLoginAt": "2026-12-13T09:30:00.000Z"
  },
  "session": {
    "remember": true,
    "expiresAt": "2027-01-12T09:30:00.000Z"
  }
}
```

注册事务内完成：

1. 写入 `dl_user`；
2. 从 `dl_category_template` 复制 16 个默认分类到 `dl_category`；
3. 写入 `dl_user_setting`，默认上次分类为「餐饮 / 工资」；
4. 写入 `dl_auth_session`；
5. 任一步失败整体回滚。

常见错误：

| HTTP | code | 场景 |
| --- | --- | --- |
| 400 | `INVALID_USERNAME` | 用户名格式不合法 |
| 400 | `INVALID_PASSWORD` | 密码格式不合法 |
| 400 | `PASSWORD_MISMATCH` | 两次密码不一致 |
| 400 | `TERMS_REQUIRED` | 未勾选协议 |
| 409 | `USERNAME_TAKEN` | 用户名已存在（不区分大小写） |
| 500 | `CATEGORY_TEMPLATES_MISSING` | 未执行初始化数据脚本 |

### 3.2 登录

```http
POST /api/auth/login
Content-Type: application/json
```

请求：

```json
{
  "username": "xiaolin",
  "password": "Passw0rd1",
  "remember": true
}
```

成功：`200 OK`，并设置 `dl_session` Cookie。

- `remember: true`：会话 30 天，Cookie 带 `Max-Age`；
- `remember: false`：会话 12 小时，Cookie 为浏览器会话 Cookie；
- 登录失败统一返回 `401 用户名或密码错误`，不区分账号不存在与密码错误；
- 连续失败 5 次冷却 60 秒，10 次冷却 5 分钟，返回 `429` 和 `Retry-After`；
- 登录成功后，如果数据库中的哈希迭代次数低于当前标准，会透明升级。

### 3.3 当前会话

```http
GET /api/auth/me
Cookie: dl_session=...
```

成功：

```json
{
  "ok": true,
  "user": {
    "id": "UUID",
    "username": "xiaolin",
    "createdAt": "...",
    "lastLoginAt": "..."
  },
  "session": {
    "id": "UUID",
    "remember": true,
    "expiresAt": "..."
  }
}
```

未登录 / 会话过期：`401 UNAUTHENTICATED`，并清除 Cookie。

### 3.4 退出登录

```http
POST /api/auth/logout
Cookie: dl_session=...
```

将当前会话 `revoked_at` 置为当前时间，并清除 Cookie。即使会话已过期也返回成功。

---

## 四、数据库映射

| 表 | 用途 |
| --- | --- |
| `dl_user` | 账号、PBKDF2 哈希、盐、迭代次数、状态 |
| `dl_auth_session` | 会话；只存 token 的 SHA-256，不存明文 token |
| `dl_user_setting` | 注册时初始化提醒、隐私锁、上次分类/支付方式 |
| `dl_category_template` | 16 个默认分类的来源 |
| `dl_category` | 注册事务中按模板复制到当前账号 |

关键字段：

- `dl_user.password_algo = 'pbkdf2-sha256'`
- `dl_user.password_iterations = 210000`
- `dl_auth_session.token_hash = SHA-256(token)`
- `dl_auth_session.expires_at` 使用 `UTC_TIMESTAMP(3)` 计算
- 账号注销后 `active_username` 变为 `NULL`，用户名可重新注册

---

## 五、安全设计

| 项目 | 实现 |
| --- | --- |
| 密码存储 | PBKDF2-SHA256，16 字节随机盐，210,000 次迭代，Base64 |
| 密码比较 | `crypto.timingSafeEqual` |
| 会话 token | 32 字节随机值（base64url），数据库只存 SHA-256 |
| Cookie | `HttpOnly`、`SameSite=Lax`、生产环境 `Secure`、`Path=/` |
| 登录错误 | 统一「用户名或密码错误」，不泄露账号是否存在 |
| 登录冷却 | 5 次/60 秒，10 次/5 分钟；内存实现，多实例部署需换 Redis |
| 账号隔离 | 所有后续业务接口必须从 `req.user.id`（会话派生）取 `user_id`，禁止客户端传入 |
| 日志 | 不记录密码、哈希、盐、会话 token |
| 密码/会话期限 | 保持登录 30 天；不保持 12 小时 |

---

## 六、用 curl 验证

```bash
# 注册（-c 保存 Cookie）
curl -i -c cookies.txt ^
  -H "Content-Type: application/json" ^
  -d "{\"username\":\"alice_01\",\"password\":\"Passw0rd1\",\"passwordConfirm\":\"Passw0rd1\",\"agreedToTerms\":true,\"remember\":true}" ^
  http://localhost:3000/api/auth/register

# 当前会话
curl -i -b cookies.txt http://localhost:3000/api/auth/me

# 退出
curl -i -b cookies.txt -X POST http://localhost:3000/api/auth/logout

# 登录
curl -i -c cookies2.txt ^
  -H "Content-Type: application/json" ^
  -d "{\"username\":\"alice_01\",\"password\":\"Passw0rd1\",\"remember\":true}" ^
  http://localhost:3000/api/auth/login
```

> Windows `cmd` 使用 `^` 换行；Git Bash 使用 `\`。

---

## 七、与现有前端的边界

- **本后端已完成**：服务端注册、登录、会话、当前用户、退出，数据落 MySQL。
- **步骤一已完成**：现有 `pages/login.html` / `pages/register.html` 已通过 `assets/js/auth-api.js` 调用 `/api/auth/*`：
  - 注册成功会在 MySQL 新增 `dl_user`、`dl_user_setting`、16 条 `dl_category`、`dl_auth_session` 记录；
  - 登录校验走 MySQL；
  - 登录/注册成功后，前端会同步调用 `DLX.setSession()` 建立本地会话，因此首页、账单、统计等仍使用 `DLX` 本地数据层的页面可以继续进入；
  - 本地 `dl_users_v1` 不再保存新注册账号的密码哈希，账号以 MySQL 为准。
- **仍需下一步迁移**：账单、预算、分类编辑等业务数据仍保存在浏览器 `localStorage`，尚未读写 `dl_transaction` / `dl_budget` 等表。
- **建议下一步**：
  1. 把首页、账单、统计的 `DLX` 数据层替换为服务端 `dl_transaction` / `dl_category` / `dl_budget` 接口；
  2. 迁移本地已有账单到服务端（导入接口）；
  3. 补上修改密码、注销账号、备份导入导出（账号页目前仍走本地逻辑）。

---

## 八、常见问题

| 现象 | 处理 |
| --- | --- |
| 启动报 `缺少表` | 先执行 Navicat 的 `00-一键导入-建表版.sql` |
| 启动报 `Access denied` | `.env` 中的 `DB_USER` / `DB_PASSWORD` 与 Navicat 连接不一致 |
| 注册报 `分类模板缺失` | 执行 `03-初始化数据.sql`（或 Navicat 一键导入版已包含） |
| 登录后 `/me` 返回 401 | 确认访问地址是 `http://localhost:3000`，不要用 Live Server；检查浏览器是否禁用 Cookie |
| 端口 3000 被占用 | 修改 `.env` 的 `PORT` |
| `npm install` 很慢 | 可切换 npm 镜像：`npm config set registry https://registry.npmmirror.com` |
