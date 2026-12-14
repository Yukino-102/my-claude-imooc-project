-- =============================================================================
-- 每日账本 DailyLedger · 常用业务查询示例
-- 说明 : 供后端开发 / DBA 排查使用；请先替换 @user_id 等变量。
--        所有业务查询都必须带 user_id，禁止跨账号查询。
-- =============================================================================

SET NAMES utf8mb4;
USE `daily_ledger`;

-- 公共变量（示例值，请替换）
SET @user_id   = '00000000-0000-0000-0000-000000000001';
SET @month     = DATE_FORMAT(CURDATE(), '%Y-%m');
SET @month_start = STR_TO_DATE(CONCAT(@month, '-01'), '%Y-%m-%d');
SET @month_end   = DATE_ADD(@month_start, INTERVAL 1 MONTH);

-- -----------------------------------------------------------------------------
-- 1. 注册账号（密码哈希由应用计算，禁止明文）
-- -----------------------------------------------------------------------------
-- CALL sp_register_user(
--   UUID(), 'xiaolin', '<base64-or-hex-hash>', '<base64-or-hex-salt>',
--   'pbkdf2-sha256', 100000
-- );

-- -----------------------------------------------------------------------------
-- 2. 登录：按用户名查账号（应用侧校验哈希）
-- -----------------------------------------------------------------------------
SELECT `id`, `username`, `password_hash`, `password_salt`,
       `password_algo`, `password_iterations`, `status`, `created_at`, `last_login_at`
FROM `dl_user`
WHERE `active_username` = 'xiaolin'
  AND `status` = 'active';

-- 登录成功后：记录登录时间、按需透明升级哈希
-- UPDATE dl_user
--    SET last_login_at = CURRENT_TIMESTAMP(3),
--        password_hash = '<new-hash>',
--        password_salt = '<new-salt>',
--        password_iterations = 210000
--  WHERE id = @user_id;

-- -----------------------------------------------------------------------------
-- 3. 建立会话（数据库只存 token 的 SHA-256）
-- -----------------------------------------------------------------------------
-- INSERT INTO dl_auth_session
--   (id, user_id, token_hash, remember, expires_at, client_info)
-- VALUES
--   (UUID(), @user_id, SHA2('<random-token>', 256), 1,
--    CURRENT_TIMESTAMP(3) + INTERVAL 30 DAY, 'Mozilla/5.0 ...');

-- 校验会话（返回 1 行表示有效）
SELECT `id`, `user_id`, `remember`, `expires_at`
FROM `dl_auth_session`
WHERE `token_hash` = SHA2('<random-token>', 256)
  AND `revoked_at` IS NULL
  AND `expires_at` > CURRENT_TIMESTAMP(3);

-- -----------------------------------------------------------------------------
-- 4. 首页今日概览
-- -----------------------------------------------------------------------------
SELECT
  COALESCE(SUM(CASE WHEN `type` = 'expense' THEN `amount_cents` END), 0) AS `today_expense_cents`,
  COALESCE(SUM(CASE WHEN `type` = 'income'  THEN `amount_cents` END), 0) AS `today_income_cents`,
  COUNT(*) AS `today_txn_count`
FROM `dl_transaction`
WHERE `user_id` = @user_id
  AND `deleted_at` IS NULL
  AND `txn_date` = CURDATE();

-- 首页本月支出 / 收入 / 结余
SELECT `txn_month`, `income_cents`, `expense_cents`, `balance_cents`, `txn_count`
FROM `v_dl_monthly_summary`
WHERE `user_id` = @user_id
  AND `txn_month` = @month;

-- 首页今日账单列表（最多 5 条）
SELECT
  t.`id`, t.`type`, t.`amount_cents`, t.`note`, t.`txn_date`, t.`payment_method`,
  c.`name` AS `category_name`, c.`icon`, c.`color`
FROM `dl_transaction` t
JOIN `dl_category` c
  ON c.`user_id` = t.`user_id`
 AND c.`id` = t.`category_id`
WHERE t.`user_id` = @user_id
  AND t.`deleted_at` IS NULL
  AND t.`txn_date` = CURDATE()
ORDER BY t.`created_at` DESC
LIMIT 5;

-- -----------------------------------------------------------------------------
-- 5. 账单页：按月分页列表
-- -----------------------------------------------------------------------------
SELECT
  t.`id`, t.`txn_date`, t.`type`, t.`amount_cents`, t.`note`, t.`payment_method`,
  c.`name` AS `category_name`, c.`icon`, c.`color`
FROM `dl_transaction` t
JOIN `dl_category` c
  ON c.`user_id` = t.`user_id`
 AND c.`id` = t.`category_id`
WHERE t.`user_id` = @user_id
  AND t.`deleted_at` IS NULL
  AND t.`txn_date` >= @month_start
  AND t.`txn_date` <  @month_end
ORDER BY t.`txn_date` DESC, t.`created_at` DESC, t.`id` DESC
LIMIT 50 OFFSET 0;

-- 账单页月度合计（与统计页同口径）
SELECT
  COALESCE(SUM(CASE WHEN `type` = 'expense' THEN `amount_cents` END), 0) AS `expense_cents`,
  COALESCE(SUM(CASE WHEN `type` = 'income'  THEN `amount_cents` END), 0) AS `income_cents`,
  COALESCE(SUM(CASE WHEN `type` = 'income' THEN `amount_cents`
                    ELSE -CAST(`amount_cents` AS SIGNED) END), 0) AS `balance_cents`,
  COUNT(*) AS `txn_count`
FROM `dl_transaction`
WHERE `user_id` = @user_id
  AND `deleted_at` IS NULL
  AND `txn_date` >= @month_start
  AND `txn_date` <  @month_end;

-- -----------------------------------------------------------------------------
-- 6. 统计页：分类占比 / 分类排行（占比之和约 100%）
-- -----------------------------------------------------------------------------
SELECT
  `category_id`,
  `category_name`,
  `category_icon`,
  `category_color`,
  `amount_cents`,
  ROUND(`amount_cents` / SUM(`amount_cents`) OVER () * 100, 2) AS `pct`
FROM `v_dl_category_monthly`
WHERE `user_id` = @user_id
  AND `txn_month` = @month
  AND `type` = 'expense'
ORDER BY `amount_cents` DESC;

-- 分类下钻：某分类当月账单
SELECT t.`id`, t.`txn_date`, t.`amount_cents`, t.`note`, t.`payment_method`
FROM `dl_transaction` t
WHERE t.`user_id` = @user_id
  AND t.`category_id` = '<category_id>'
  AND t.`deleted_at` IS NULL
  AND t.`txn_date` >= @month_start
  AND t.`txn_date` <  @month_end
ORDER BY t.`txn_date` DESC, t.`created_at` DESC;

-- 趋势图：补齐当月每一天（无数据补 0）
WITH RECURSIVE `days` (`d`) AS (
  SELECT @month_start
  UNION ALL
  SELECT DATE_ADD(`d`, INTERVAL 1 DAY)
  FROM `days`
  WHERE `d` < DATE_SUB(@month_end, INTERVAL 1 DAY)
)
SELECT
  d.`d` AS `txn_date`,
  COALESCE(s.`expense_cents`, 0) AS `expense_cents`,
  COALESCE(s.`income_cents`, 0)  AS `income_cents`,
  COALESCE(s.`txn_count`, 0)     AS `txn_count`
FROM `days` d
LEFT JOIN `v_dl_daily_summary` s
  ON s.`user_id` = @user_id
 AND s.`txn_date` = d.`d`
ORDER BY d.`d`;

-- 环比：本月 vs 上月
SELECT
  m.`txn_month`, m.`expense_cents`,
  LAG(m.`expense_cents`) OVER (ORDER BY m.`txn_month`) AS `prev_expense_cents`,
  CASE
    WHEN LAG(m.`expense_cents`) OVER (ORDER BY m.`txn_month`) IS NULL
      OR LAG(m.`expense_cents`) OVER (ORDER BY m.`txn_month`) = 0 THEN NULL
    ELSE ROUND(
      (m.`expense_cents` - LAG(m.`expense_cents`) OVER (ORDER BY m.`txn_month`))
      / LAG(m.`expense_cents`) OVER (ORDER BY m.`txn_month`) * 100, 2)
  END AS `mom_pct`
FROM `v_dl_monthly_summary` m
WHERE m.`user_id` = @user_id
ORDER BY m.`txn_month` DESC
LIMIT 2;

-- -----------------------------------------------------------------------------
-- 7. 预算页：当月预算进度
-- -----------------------------------------------------------------------------
SELECT
  `budget_scope`, `category_id`, `category_name`,
  `budget_cents`, `spent_cents`, `remaining_cents`, `used_pct`
FROM `v_dl_budget_progress`
WHERE `user_id` = @user_id
  AND `budget_month` = @month
ORDER BY `budget_scope` DESC, `used_pct` DESC;

-- 预算历史（近 6 个月）
SELECT `budget_month`, `budget_scope`, `category_name`,
       `budget_cents`, `spent_cents`, `remaining_cents`, `used_pct`
FROM `v_dl_budget_progress`
WHERE `user_id` = @user_id
ORDER BY `budget_month` DESC, `budget_scope` DESC
LIMIT 60;

-- -----------------------------------------------------------------------------
-- 8. 搜索与筛选（条件按需拼接；以下为「且」关系示例）
-- -----------------------------------------------------------------------------
SET @kw = '%奶茶%';
SELECT
  t.`id`, t.`txn_date`, t.`type`, t.`amount_cents`, t.`note`, t.`payment_method`,
  c.`name` AS `category_name`
FROM `dl_transaction` t
JOIN `dl_category` c
  ON c.`user_id` = t.`user_id`
 AND c.`id` = t.`category_id`
WHERE t.`user_id` = @user_id
  AND t.`deleted_at` IS NULL
  AND (
    t.`note` LIKE @kw
    OR t.`category_id` IN (
      SELECT cc.`id` FROM `dl_category` cc
      WHERE cc.`user_id` = @user_id AND cc.`name` LIKE @kw
    )
  )
  -- AND t.`type` = 'expense'
  -- AND t.`category_id` = '<category_id>'
  -- AND t.`amount_cents` BETWEEN 1000 AND 5000
  -- AND t.`payment_method` = 'wechat'
  -- AND t.`txn_date` BETWEEN '2026-11-01' AND '2026-11-30'
ORDER BY t.`txn_date` DESC, t.`created_at` DESC
LIMIT 50;

-- -----------------------------------------------------------------------------
-- 9. 新增账单（应用生成 UUIDv4；此处 UUID() 仅作示例）
-- -----------------------------------------------------------------------------
-- INSERT INTO dl_transaction
--   (id, user_id, type, amount_cents, category_id, note, txn_date, payment_method)
-- VALUES
--   (UUID(), @user_id, 'expense', 2800, '<category_id>', '午餐', CURDATE(), 'wechat');

-- -----------------------------------------------------------------------------
-- 10. 删除 / 撤销（软删除）
-- -----------------------------------------------------------------------------
-- 删除（3 秒撤销窗口）
-- UPDATE dl_transaction
--    SET deleted_at = CURRENT_TIMESTAMP(3)
--  WHERE id = '<txn_id>' AND user_id = @user_id AND deleted_at IS NULL;

-- 撤销
-- UPDATE dl_transaction
--    SET deleted_at = NULL
--  WHERE id = '<txn_id>' AND user_id = @user_id;

-- -----------------------------------------------------------------------------
-- 11. 编辑账单（只允许改当前账号的记录）
-- -----------------------------------------------------------------------------
-- UPDATE dl_transaction
--    SET amount_cents = 3200,
--        category_id = '<category_id>',
--        note = '午餐加饮料',
--        txn_date = '2026-12-07',
--        payment_method = 'alipay'
--  WHERE id = '<txn_id>' AND user_id = @user_id AND deleted_at IS NULL;

-- -----------------------------------------------------------------------------
-- 12. 删除自定义分类：账单迁移到「其他」（事务示例）
--     注意：本流程是「软删除分类」，先迁移有效账单，再删预算、置空设置、标记分类。
-- -----------------------------------------------------------------------------
-- SET @cat_id = '<category_id>';
-- SET @fallback_id = (
--   SELECT id FROM dl_category
--   WHERE user_id = @user_id AND code = 'exp-other' AND deleted_at IS NULL
-- );
--
-- START TRANSACTION;
-- UPDATE dl_transaction
--    SET category_id = @fallback_id,
--        updated_at = CURRENT_TIMESTAMP(3)
--  WHERE user_id = @user_id
--    AND category_id = @cat_id
--    AND deleted_at IS NULL;
--
-- DELETE FROM dl_budget
--  WHERE user_id = @user_id AND category_id = @cat_id;
--
-- UPDATE dl_user_setting
--    SET last_category_expense_id = NULL
--  WHERE user_id = @user_id AND last_category_expense_id = @cat_id;
--
-- UPDATE dl_category
--    SET deleted_at = CURRENT_TIMESTAMP(3)
--  WHERE id = @cat_id AND user_id = @user_id AND is_default = 0;
-- COMMIT;

-- -----------------------------------------------------------------------------
-- 13. 修改密码：更新哈希 + 其余会话失效
-- -----------------------------------------------------------------------------
-- START TRANSACTION;
-- UPDATE dl_user
--    SET password_hash = '<new-hash>',
--        password_salt = '<new-salt>',
--        password_algo = 'pbkdf2-sha256',
--        password_iterations = 210000
--  WHERE id = @user_id;
-- CALL sp_revoke_sessions(@user_id, '<current_session_id>');
-- COMMIT;

-- -----------------------------------------------------------------------------
-- 14. 备份导入（合并模式：按 id 去重，已存在则覆盖）
--     注意：分类 ID 必须已存在且属于当前账号，否则复合外键会拒绝。
-- -----------------------------------------------------------------------------
-- INSERT INTO dl_transaction
--   (id, user_id, type, amount_cents, category_id, note, txn_date,
--    payment_method, created_at, updated_at, deleted_at)
-- VALUES
--   ('<txn_id>', @user_id, 'expense', 2800, '<category_id>', '午餐',
--    '2026-12-07', 'wechat', CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3), NULL)
-- AS new
-- ON DUPLICATE KEY UPDATE
--   type = new.type,
--   amount_cents = new.amount_cents,
--   category_id = new.category_id,
--   note = new.note,
--   txn_date = new.txn_date,
--   payment_method = new.payment_method,
--   updated_at = new.updated_at,
--   deleted_at = new.deleted_at;

-- -----------------------------------------------------------------------------
-- 15. 导出：账单 / 分类 / 预算 / 设置（不含密码、会话、PIN）
-- -----------------------------------------------------------------------------
-- 账单（JSON/CSV 由应用组装）
SELECT t.`id`, t.`type`, t.`amount_cents`, t.`category_id`, c.`name` AS `category_name`,
       t.`note`, t.`txn_date`, t.`payment_method`, t.`created_at`, t.`updated_at`
FROM `dl_transaction` t
JOIN `dl_category` c
  ON c.`user_id` = t.`user_id`
 AND c.`id` = t.`category_id`
WHERE t.`user_id` = @user_id
  AND t.`deleted_at` IS NULL
ORDER BY t.`txn_date`, t.`created_at`;

-- 分类
SELECT `id`, `code`, `name`, `type`, `icon`, `color`, `parent_id`,
       `is_default`, `hidden`, `sort_order`
FROM `dl_category`
WHERE `user_id` = @user_id
  AND `deleted_at` IS NULL
ORDER BY `type`, `sort_order`;

-- 预算
SELECT `budget_month`, `category_id`, `amount_cents`
FROM `dl_budget`
WHERE `user_id` = @user_id
ORDER BY `budget_month`, `category_id`;

-- 设置（刻意排除 pin_hash）
SELECT `budget_enabled`, `reminder_enabled`, `reminder_time`,
       `last_category_expense_id`, `last_category_income_id`,
       `last_payment_method`, `currency`, `week_start`, `theme`, `extra`
FROM `dl_user_setting`
WHERE `user_id` = @user_id;

-- 记录导出日志
-- INSERT INTO dl_export_log (id, user_id, format, record_count)
-- VALUES (UUID(), @user_id, 'json', 123);

-- -----------------------------------------------------------------------------
-- 16. 账号页数据量统计
-- -----------------------------------------------------------------------------
SELECT
  (SELECT COUNT(*) FROM `dl_transaction`
    WHERE `user_id` = @user_id AND `deleted_at` IS NULL) AS `bill_count`,
  (SELECT COUNT(DISTINCT `txn_date`) FROM `dl_transaction`
    WHERE `user_id` = @user_id AND `deleted_at` IS NULL) AS `active_days`,
  (SELECT COUNT(*) FROM `dl_category`
    WHERE `user_id` = @user_id AND `deleted_at` IS NULL) AS `category_count`,
  (SELECT COUNT(*) FROM `dl_budget`
    WHERE `user_id` = @user_id) AS `budget_count`;

-- -----------------------------------------------------------------------------
-- 17. 数据巡检
-- -----------------------------------------------------------------------------
-- 跨账号分类引用（复合外键下应为 0）
SELECT COUNT(*) AS `cross_account_refs`
FROM `dl_transaction` t
JOIN `dl_category` c ON c.`id` = t.`category_id`
WHERE c.`user_id` <> t.`user_id`;

-- 软删除账单占比
SELECT
  COUNT(*) AS `total_rows`,
  SUM(`deleted_at` IS NOT NULL) AS `deleted_rows`,
  ROUND(SUM(`deleted_at` IS NOT NULL) / COUNT(*) * 100, 2) AS `deleted_pct`
FROM `dl_transaction`;

-- 过期但未清理的会话
SELECT COUNT(*) AS `expired_sessions`
FROM `dl_auth_session`
WHERE `expires_at` < CURRENT_TIMESTAMP(3);
