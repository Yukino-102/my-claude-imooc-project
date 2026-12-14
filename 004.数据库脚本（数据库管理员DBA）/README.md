# 每日账本 · 数据库脚本（数据库管理员 DBA）

> 依据《每日账本产品需求文档 V1.0.1》第 7 章数据模型，以及 `001.产品PRD/前端代码`、`002.每日账本网站/src` 的实际字段整理。
>
> 数据库：**MySQL 8.0.20+**（InnoDB / utf8mb4），库名：`daily_ledger`。

## 一、这套脚本解决什么问题

当前 V1.0.1 产品是**本地优先**的 PWA：账号、账单、分类、预算、设置全部保存在浏览器 IndexedDB / localStorage，没有服务端数据库。

本目录提供的是**服务端关系型数据库**设计，用于以下场景：

1. 为 V1.5「云端账号 + 跨设备同步」预留正式存储模型；
2. 作为 DBA 交付物 / 课程设计中的表结构设计；
3. 后端实现时直接复用字段、约束、索引与事务边界。

它完整映射了当前本机数据模型（`Tx` / `Category` / `Budget` / `Settings` / 账号 / 会话），并补齐了关系型数据库需要的主外键、唯一约束、检查约束、统计视图与存储过程。

> **使用 Navicat Lite / 图形客户端？**
> 请直接使用 [Navicat版本/00-一键导入-建表版.sql](Navicat版本/00-一键导入-建表版.sql) 单文件版（兼容 MySQL 5.7 / 8.0），
> 按 [Navicat版本/使用说明.md](Navicat版本/使用说明.md) 操作即可在左侧看到 `daily_ledger` 库。
> 下方编号脚本更适合命令行或完整 DBA 交付。

## 二、文件说明与执行顺序

| 顺序 | 文件 | 作用 | 是否必须 |
| --- | --- | --- | --- |
| 1 | [01-数据库设计说明书.md](01-数据库设计说明书.md) | ER 图、表/字段/索引/约束设计、字段映射、设计取舍 | 阅读 |
| 2 | [02-建库建表.sql](02-建库建表.sql) | 创建 `daily_ledger` 库、8 张业务表 + 版本表 | ✅ |
| 3 | [03-初始化数据.sql](03-初始化数据.sql) | 写入 16 个默认分类模板、版本记录 | ✅ |
| 4 | [04-统计视图.sql](04-统计视图.sql) | 日汇总、月汇总、分类月汇总、预算进度 4 个视图 | 推荐 |
| 5 | [05-存储过程.sql](05-存储过程.sql) | 注册、清空数据、注销、预算设置、会话失效/清理 | 推荐 |
| 6 | [06-常用查询示例.sql](06-常用查询示例.sql) | 首页、账单、统计、预算、导入导出等 SQL 示例 | 参考 |

命令行执行：

```bash
mysql -h 127.0.0.1 -u root -p < 02-建库建表.sql
mysql -h 127.0.0.1 -u root -p < 03-初始化数据.sql
mysql -h 127.0.0.1 -u root -p < 04-统计视图.sql
mysql -h 127.0.0.1 -u root -p < 05-存储过程.sql
```

> `02` 是全新安装脚本，重复执行会因表已存在而报错；需要重装请使用 [99-重置数据库-危险.sql](99-重置数据库-危险.sql)（会删库，务必确认）。

## 三、环境要求

- MySQL **8.0.20 及以上**（用到 `CHECK` 约束、生成列、窗口函数、`ON DUPLICATE KEY UPDATE`）；
- 存储引擎 **InnoDB**；
- 字符集 **utf8mb4** / 排序规则 **utf8mb4_0900_ai_ci**；
- 时区建议统一使用 **UTC** 存 `created_at / updated_at / expires_at`；`txn_date` 存用户本地自然日，不受时区换算影响。

## 四、命名与字段约定

| 约定 | 说明 |
| --- | --- |
| 表前缀 | 全部使用 `dl_`，避免与同库其他系统冲突 |
| 主键 | `CHAR(36)` UUID 字符串，`ascii_bin`，由应用生成（UUIDv4） |
| 外键 | 命名 `fk_表名_被引用对象`，全部显式声明 |
| 唯一键 | `uk_*`；普通索引 `idx_*` |
| 布尔 | `TINYINT(1)`，`0/1` |
| 金额 | `BIGINT UNSIGNED`，单位**分**，禁止浮点 |
| 时间 | `DATETIME(3)` 毫秒精度；日期 `DATE`；月份 `CHAR(7)`（`YYYY-MM`） |
| 删除 | 业务数据软删除 `deleted_at`；账号注销走 `sp_delete_user` 物理删除 |
| 注释 | 所有表、字段均带 `COMMENT`，便于 DBA 直接查看 |

## 五、安全提醒

- 脚本**不包含任何演示账号或明文密码**；注册请由应用生成 PBKDF2-SHA256 哈希后调用 `sp_register_user`。
- 会话表只存 `token_hash`（SHA-256），不存明文 token。
- 隐私锁 PIN 只存哈希（`dl_user_setting.pin_hash`），不存明文。
- 业务账号连接数据库时请使用最小权限账号，示例：

```sql
-- 示例，请替换密码后手工执行
CREATE USER 'dl_app'@'%' IDENTIFIED BY '<强密码>';
GRANT SELECT, INSERT, UPDATE, DELETE, EXECUTE ON daily_ledger.* TO 'dl_app'@'%';
```

- 备份：`mysqldump -u root -p --single-transaction --routines --triggers daily_ledger > daily_ledger_backup.sql`
- 清理过期会话（建议每天定时执行）：`CALL sp_purge_expired_sessions();`
- 软删除数据建议保留 30 天后物理清理，清理前先备份。

## 六、与产品版本的对应关系

| 产品能力 | 数据库承载 |
| --- | --- |
| 本机账号注册 / 登录 / 会话 | `dl_user`、`dl_auth_session` |
| 多账号数据隔离 | 所有业务表带 `user_id`；交易/预算使用**复合外键**保证分类同属一个账号 |
| 默认分类 16 个 | `dl_category_template`，注册时由存储过程复制到 `dl_category` |
| 账单软删除 / 撤销 | `dl_transaction.deleted_at` |
| 月度 / 分类预算 | `dl_budget`，`(user_id, month, 分类)` 唯一 |
| 设置 / 隐私锁 / 记住分类 | `dl_user_setting` |
| 备份导出记录 | `dl_export_log` |
| 首页、账单、统计 | `v_dl_*` 统计视图 |
