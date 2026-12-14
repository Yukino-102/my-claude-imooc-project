-- =============================================================================
-- 每日账本 DailyLedger · 初始化数据
-- 内容   : 16 个系统默认分类模板 + 结构版本记录
-- 说明   : 可重复执行；模板使用 REPLACE，保持与脚本定义一致。
-- =============================================================================

SET NAMES utf8mb4;
USE `daily_ledger`;

-- -----------------------------------------------------------------------------
-- 默认分类模板（与 002.每日账本网站/src/seed.ts 的 DEFAULT_CATEGORIES 一致）
-- -----------------------------------------------------------------------------
REPLACE INTO `dl_category_template`
  (`code`, `name`, `type`, `icon`, `color`, `sort_order`, `is_fallback`, `is_active`)
VALUES
  -- 支出 10 个
  ('exp-food',      '餐饮', 'expense', 'bowl',      '#B4552F',  1, 0, 1),
  ('exp-transport', '交通', 'expense', 'train',     '#3E6B57',  2, 0, 1),
  ('exp-shopping',  '购物', 'expense', 'bag',       '#8A5A83',  3, 0, 1),
  ('exp-home',      '居住', 'expense', 'home',      '#4C657A',  4, 0, 1),
  ('exp-fun',       '娱乐', 'expense', 'game',      '#A07C3F',  5, 0, 1),
  ('exp-medical',   '医疗', 'expense', 'medical',   '#B1472F',  6, 0, 1),
  ('exp-edu',       '教育', 'expense', 'book',      '#4F6B4A',  7, 0, 1),
  ('exp-social',    '人情', 'expense', 'gift',      '#9A5B4F',  8, 0, 1),
  ('exp-comm',      '通讯', 'expense', 'phone',     '#55727E',  9, 0, 1),
  ('exp-other',     '其他', 'expense', 'dots',      '#7A7F76', 99, 1, 1),
  -- 收入 6 个
  ('inc-salary',    '工资', 'income',  'briefcase', '#2F6B4F',  1, 0, 1),
  ('inc-bonus',     '奖金', 'income',  'star',      '#A07C3F',  2, 0, 1),
  ('inc-invest',    '理财', 'income',  'trend',     '#3E6B57',  3, 0, 1),
  ('inc-parttime',  '兼职', 'income',  'clock',     '#4C657A',  4, 0, 1),
  ('inc-redpacket', '红包', 'income',  'envelope',  '#B1472F',  5, 0, 1),
  ('inc-other',     '其他', 'income',  'dots',      '#7A7F76', 99, 1, 1);

-- -----------------------------------------------------------------------------
-- 结构版本
-- -----------------------------------------------------------------------------
REPLACE INTO `dl_schema_version` (`version`, `description`)
VALUES ('V1.0.1', '初始版本：账号、会话、分类模板/分类、账单、预算、设置、导出记录');

-- -----------------------------------------------------------------------------
-- 校验
-- -----------------------------------------------------------------------------
SELECT `type`, COUNT(*) AS `template_count`
FROM `dl_category_template`
GROUP BY `type`
ORDER BY `type`;

SELECT * FROM `dl_schema_version`;
