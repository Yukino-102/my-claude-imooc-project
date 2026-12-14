-- =============================================================================
-- 每日账本 DailyLedger · 统计视图
-- 说明 : 所有视图统一排除软删除数据，保证首页/账单/统计/预算口径一致。
--        可重复执行（CREATE OR REPLACE VIEW）。
-- =============================================================================

SET NAMES utf8mb4;
USE `daily_ledger`;

-- -----------------------------------------------------------------------------
-- 1. v_dl_daily_summary 账号 × 日 收支汇总
--    用途：首页今日概览、账单日历打点、趋势图
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW `v_dl_daily_summary` AS
SELECT
  `user_id`,
  `txn_date`,
  SUM(CASE WHEN `type` = 'income'  THEN `amount_cents` ELSE 0 END) AS `income_cents`,
  SUM(CASE WHEN `type` = 'expense' THEN `amount_cents` ELSE 0 END) AS `expense_cents`,
  COUNT(*) AS `txn_count`
FROM `dl_transaction`
WHERE `deleted_at` IS NULL
GROUP BY `user_id`, `txn_date`;

-- -----------------------------------------------------------------------------
-- 2. v_dl_monthly_summary 账号 × 月 收支汇总
--    用途：首页本月支出、账单月合计、统计页收支概览
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW `v_dl_monthly_summary` AS
SELECT
  `user_id`,
  DATE_FORMAT(`txn_date`, '%Y-%m') AS `txn_month`,
  SUM(CASE WHEN `type` = 'income'  THEN `amount_cents` ELSE 0 END) AS `income_cents`,
  SUM(CASE WHEN `type` = 'expense' THEN `amount_cents` ELSE 0 END) AS `expense_cents`,
  SUM(CASE WHEN `type` = 'income' THEN `amount_cents`
           ELSE -CAST(`amount_cents` AS SIGNED) END) AS `balance_cents`,
  COUNT(*) AS `txn_count`
FROM `dl_transaction`
WHERE `deleted_at` IS NULL
GROUP BY `user_id`, DATE_FORMAT(`txn_date`, '%Y-%m');

-- -----------------------------------------------------------------------------
-- 3. v_dl_category_monthly 账号 × 月 × 类型 × 分类 汇总
--    用途：分类占比、分类排行、分类下钻
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW `v_dl_category_monthly` AS
SELECT
  t.`user_id`,
  DATE_FORMAT(t.`txn_date`, '%Y-%m') AS `txn_month`,
  t.`type`,
  c.`id`    AS `category_id`,
  c.`name`  AS `category_name`,
  c.`icon`  AS `category_icon`,
  c.`color` AS `category_color`,
  SUM(t.`amount_cents`) AS `amount_cents`,
  COUNT(*) AS `tx_count`
FROM `dl_transaction` t
JOIN `dl_category` c
  ON c.`user_id` = t.`user_id`
 AND c.`id` = t.`category_id`
WHERE t.`deleted_at` IS NULL
GROUP BY
  t.`user_id`,
  DATE_FORMAT(t.`txn_date`, '%Y-%m'),
  t.`type`,
  c.`id`,
  c.`name`,
  c.`icon`,
  c.`color`;

-- -----------------------------------------------------------------------------
-- 4. v_dl_budget_progress 预算执行进度
--    用途：预算页进度条、剩余额度、超支提示
--    说明：总预算取当月全部支出；分类预算取当月该分类支出。
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW `v_dl_budget_progress` AS
SELECT
  b.`user_id`,
  b.`budget_month`,
  b.`category_id`,
  CASE WHEN b.`category_id` IS NULL THEN 'total' ELSE 'category' END AS `budget_scope`,
  COALESCE(c.`name`, '总预算') AS `category_name`,
  b.`amount_cents` AS `budget_cents`,
  COALESCE(
    CASE WHEN b.`category_id` IS NULL THEN ms.`expense_cents` ELSE cm.`amount_cents` END,
    0
  ) AS `spent_cents`,
  b.`amount_cents` - COALESCE(
    CASE WHEN b.`category_id` IS NULL THEN ms.`expense_cents` ELSE cm.`amount_cents` END,
    0
  ) AS `remaining_cents`,
  CASE
    WHEN b.`amount_cents` = 0 THEN 0
    ELSE ROUND(
      COALESCE(
        CASE WHEN b.`category_id` IS NULL THEN ms.`expense_cents` ELSE cm.`amount_cents` END,
        0
      ) / b.`amount_cents` * 100,
      2
    )
  END AS `used_pct`
FROM `dl_budget` b
LEFT JOIN `dl_category` c
  ON c.`user_id` = b.`user_id`
 AND c.`id` = b.`category_id`
LEFT JOIN `v_dl_monthly_summary` ms
  ON ms.`user_id` = b.`user_id`
 AND ms.`txn_month` = b.`budget_month`
 AND b.`category_id` IS NULL
LEFT JOIN `v_dl_category_monthly` cm
  ON cm.`user_id` = b.`user_id`
 AND cm.`txn_month` = b.`budget_month`
 AND cm.`category_id` = b.`category_id`
 AND cm.`type` = 'expense';

-- -----------------------------------------------------------------------------
-- 校验视图
-- -----------------------------------------------------------------------------
SELECT 'v_dl_daily_summary'    AS view_name, COUNT(*) AS row_count FROM `v_dl_daily_summary`
UNION ALL
SELECT 'v_dl_monthly_summary'  AS view_name, COUNT(*) FROM `v_dl_monthly_summary`
UNION ALL
SELECT 'v_dl_category_monthly' AS view_name, COUNT(*) FROM `v_dl_category_monthly`
UNION ALL
SELECT 'v_dl_budget_progress'  AS view_name, COUNT(*) FROM `v_dl_budget_progress`;
