-- =============================================================================
-- 每日账本 DailyLedger · Navicat Lite 一键导入版（建库 + 建表 + 初始化 + 视图）
-- 版本   : V1.0.1
-- 兼容   : MySQL 5.7 / 8.0
-- 用法   : 在 Navicat Lite 中打开连接 -> 新建查询 -> 粘贴本文件全部内容 -> 运行
--          执行完成后右键连接 -> 刷新，左侧会出现 daily_ledger 数据库。
-- 说明   : 本文件不包含存储过程，避免部分 Navicat 版本对 DELIMITER 的兼容问题；
--          存储过程请单独运行 01-存储过程-可选.sql。
--          为兼容 MySQL 5.7，排序规则使用 utf8mb4_unicode_ci；
--          CHECK 约束在 5.7 中会被解析但不强制执行，在 8.0.16+ 中正常生效。
-- =============================================================================

SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS `daily_ledger`
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE `daily_ledger`;

-- -----------------------------------------------------------------------------
-- 1. dl_user 账号表
-- -----------------------------------------------------------------------------
CREATE TABLE `dl_user` (
  `id`                   CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
                          COMMENT '用户ID，UUIDv4，应用生成',
  `username`             VARCHAR(20) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL
                          COMMENT '登录名，4-20位，字母开头，仅字母数字下划线，大小写不敏感',
  `password_hash`        VARCHAR(255) NOT NULL
                          COMMENT 'PBKDF2-SHA256 派生结果（Base64/Hex），禁止明文',
  `password_salt`        VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
                          COMMENT '随机盐（16字节，Base64/Hex）',
  `password_algo`        VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'pbkdf2-sha256'
                          COMMENT '密码算法标识，用于登录成功后透明升级',
  `password_iterations`  INT UNSIGNED NOT NULL DEFAULT 100000
                          COMMENT 'PBKDF2 迭代次数，不得低于100000',
  `status`               ENUM('active','disabled','deleted') NOT NULL DEFAULT 'active'
                          COMMENT '账号状态：正常/禁用/已删除（延迟清理）',
  `created_at`           DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                          COMMENT '注册时间',
  `updated_at`           DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
                          COMMENT '更新时间',
  `last_login_at`        DATETIME(3) NULL
                          COMMENT '上次登录时间',
  `deleted_at`           DATETIME(3) NULL
                          COMMENT '软删除时间；非空时释放用户名',
  `active_username`      VARCHAR(20) CHARACTER SET ascii COLLATE ascii_general_ci
                          GENERATED ALWAYS AS (IF(`deleted_at` IS NULL, `username`, NULL)) STORED
                          COMMENT '未删除账号的用户名，用于唯一约束',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_active_username` (`active_username`),
  KEY `idx_user_status` (`status`),
  KEY `idx_user_deleted` (`deleted_at`),
  CONSTRAINT `chk_user_iterations` CHECK (`password_iterations` >= 100000)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='账号表：本机/云端账号、密码哈希、状态';

-- -----------------------------------------------------------------------------
-- 2. dl_auth_session 登录会话表
-- -----------------------------------------------------------------------------
CREATE TABLE `dl_auth_session` (
  `id`          CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
                 COMMENT '会话ID，UUIDv4',
  `user_id`     CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
                 COMMENT '所属账号ID',
  `token_hash`  CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
                 COMMENT '会话token的SHA-256（Hex），不存明文token',
  `remember`    TINYINT(1) NOT NULL DEFAULT 1
                 COMMENT '是否保持登录：1=30天，0=仅当前标签页/短会话',
  `expires_at`  DATETIME(3) NOT NULL
                 COMMENT '过期时间',
  `created_at`  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                 COMMENT '建立时间',
  `last_seen_at` DATETIME(3) NULL
                 COMMENT '最近活跃时间',
  `revoked_at`  DATETIME(3) NULL
                 COMMENT '失效时间；修改密码/注销/退出登录时写入',
  `client_info` VARCHAR(255) NULL
                 COMMENT 'UA摘要，可选，最小化采集',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_session_token_hash` (`token_hash`),
  KEY `idx_session_user_expire` (`user_id`, `expires_at`),
  KEY `idx_session_expire` (`expires_at`),
  CONSTRAINT `fk_session_user` FOREIGN KEY (`user_id`) REFERENCES `dl_user` (`id`)
    ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='登录会话表：30天保持登录、失效控制';

-- -----------------------------------------------------------------------------
-- 3. dl_category_template 分类模板表（全局参考数据）
-- -----------------------------------------------------------------------------
CREATE TABLE `dl_category_template` (
  `code`        VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
                 COMMENT '稳定编码，如 exp-food、inc-other',
  `name`        VARCHAR(8) NOT NULL
                 COMMENT '分类名，如 餐饮',
  `type`        ENUM('expense','income') NOT NULL
                 COMMENT '支出/收入',
  `icon`        VARCHAR(32) NOT NULL DEFAULT 'dots'
                 COMMENT '图标键，如 bowl、train',
  `color`       CHAR(7) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '#7A7F76'
                 COMMENT '十六进制颜色 #RRGGBB',
  `sort_order`  INT NOT NULL DEFAULT 0
                 COMMENT '默认排序，越小越靠前',
  `is_fallback` TINYINT(1) NOT NULL DEFAULT 0
                 COMMENT '是否「其他」兜底分类',
  `is_active`   TINYINT(1) NOT NULL DEFAULT 1
                 COMMENT '是否参与新账号初始化',
  PRIMARY KEY (`code`),
  UNIQUE KEY `uk_tpl_type_name` (`type`, `name`),
  CONSTRAINT `chk_tpl_color` CHECK (`color` REGEXP '^#[0-9A-Fa-f]{6}$')
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='分类模板表：系统默认分类的定义源，注册时复制到 dl_category';

-- -----------------------------------------------------------------------------
-- 4. dl_category 分类表
-- -----------------------------------------------------------------------------
CREATE TABLE `dl_category` (
  `id`          CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
                 COMMENT '分类ID，UUIDv4',
  `user_id`     CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
                 COMMENT '所属账号ID',
  `code`        VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NULL
                 COMMENT '系统默认分类编码（如 exp-other）；自定义分类为NULL',
  `name`        VARCHAR(8) NOT NULL
                 COMMENT '分类名称，≤8字',
  `type`        ENUM('expense','income') NOT NULL
                 COMMENT '支出/收入',
  `icon`        VARCHAR(32) NOT NULL DEFAULT 'dots'
                 COMMENT '图标键或emoji',
  `color`       CHAR(7) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT '#7A7F76'
                 COMMENT '十六进制颜色 #RRGGBB',
  `parent_id`   CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL
                 COMMENT '父分类ID；NULL表示一级分类（二级分类结构预留）',
  `is_default`  TINYINT(1) NOT NULL DEFAULT 0
                 COMMENT '是否系统默认分类',
  `hidden`      TINYINT(1) NOT NULL DEFAULT 0
                 COMMENT '是否隐藏在记账页选择列表',
  `sort_order`  INT NOT NULL DEFAULT 0
                 COMMENT '排序值，越小越靠前',
  `created_at`  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                 COMMENT '创建时间',
  `updated_at`  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
                 COMMENT '更新时间',
  `deleted_at`  DATETIME(3) NULL
                 COMMENT '软删除时间；空表示有效',
  `active_name` VARCHAR(8)
                 GENERATED ALWAYS AS (IF(`deleted_at` IS NULL, `name`, NULL)) STORED
                 COMMENT '未删除分类的名称，用于同类型不重名约束',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_cat_user_id` (`user_id`, `id`),
  UNIQUE KEY `uk_cat_user_code` (`user_id`, `code`),
  UNIQUE KEY `uk_cat_user_type_active_name` (`user_id`, `type`, `active_name`),
  KEY `idx_cat_user_type_sort` (`user_id`, `type`, `hidden`, `sort_order`),
  KEY `idx_cat_parent` (`parent_id`),
  CONSTRAINT `fk_cat_user` FOREIGN KEY (`user_id`) REFERENCES `dl_user` (`id`)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `fk_cat_parent` FOREIGN KEY (`parent_id`) REFERENCES `dl_category` (`id`)
    ON DELETE SET NULL ON UPDATE RESTRICT,
  CONSTRAINT `chk_cat_color` CHECK (`color` REGEXP '^#[0-9A-Fa-f]{6}$')
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='分类表：每账号独立的收支分类';

-- -----------------------------------------------------------------------------
-- 5. dl_transaction 账单表
-- -----------------------------------------------------------------------------
CREATE TABLE `dl_transaction` (
  `id`             CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
                     COMMENT '账单ID，UUIDv4',
  `user_id`        CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
                     COMMENT '所属账号ID；所有查询必须过滤',
  `type`           ENUM('expense','income') NOT NULL
                     COMMENT '支出/收入',
  `amount_cents`   BIGINT UNSIGNED NOT NULL
                     COMMENT '金额（分），恒为正数，方向由type决定',
  `category_id`    CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
                     COMMENT '分类ID，必须属于同一账号',
  `note`           VARCHAR(50) NULL
                     COMMENT '备注，≤50字',
  `txn_date`       DATE NOT NULL
                     COMMENT '账单日期 YYYY-MM-DD，用户本地自然日',
  `payment_method` ENUM('wechat','alipay','bank','cash','none') NOT NULL DEFAULT 'none'
                     COMMENT '支付方式：微信/支付宝/银行卡/现金/未指定',
  `created_at`     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                     COMMENT '创建时间',
  `updated_at`     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
                     COMMENT '更新时间',
  `deleted_at`     DATETIME(3) NULL
                     COMMENT '软删除时间；空表示有效',
  PRIMARY KEY (`id`),
  KEY `idx_tx_user_deleted_date` (`user_id`, `deleted_at`, `txn_date`, `created_at`),
  KEY `idx_tx_user_type_deleted_date` (`user_id`, `type`, `deleted_at`, `txn_date`),
  KEY `idx_tx_user_category_deleted_date` (`user_id`, `category_id`, `deleted_at`, `txn_date`),
  CONSTRAINT `fk_tx_user` FOREIGN KEY (`user_id`) REFERENCES `dl_user` (`id`)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `fk_tx_category` FOREIGN KEY (`user_id`, `category_id`)
    REFERENCES `dl_category` (`user_id`, `id`)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `chk_tx_amount` CHECK (`amount_cents` BETWEEN 1 AND 999999999)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='账单表：收入/支出流水，软删除';

-- -----------------------------------------------------------------------------
-- 6. dl_budget 预算表
-- -----------------------------------------------------------------------------
CREATE TABLE `dl_budget` (
  `id`            CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
                    COMMENT '预算ID，UUIDv4',
  `user_id`       CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
                    COMMENT '所属账号ID',
  `budget_month`  CHAR(7) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
                    COMMENT '月份 YYYY-MM',
  `category_id`   CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL
                    COMMENT '分类预算ID；NULL表示月度总预算',
  `amount_cents`  BIGINT UNSIGNED NOT NULL
                    COMMENT '预算金额（分）',
  `created_at`    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                    COMMENT '创建时间',
  `updated_at`    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
                    COMMENT '更新时间',
  `category_key`  CHAR(36) CHARACTER SET ascii COLLATE ascii_bin
                    GENERATED ALWAYS AS (COALESCE(`category_id`, _ascii'TOTAL')) STORED
                    COMMENT '预算范围键；总预算为TOTAL，用于唯一约束',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_budget_user_month_scope` (`user_id`, `budget_month`, `category_key`),
  KEY `idx_budget_user_month` (`user_id`, `budget_month`),
  KEY `idx_budget_user_category` (`user_id`, `category_id`),
  CONSTRAINT `fk_budget_user` FOREIGN KEY (`user_id`) REFERENCES `dl_user` (`id`)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  -- category_key 生成列依赖 category_id，InnoDB 不允许该列上的级联外键；
  -- 删除分类时由应用事务先删除对应预算，RESTRICT 兜底防止留下孤儿预算。
  CONSTRAINT `fk_budget_category` FOREIGN KEY (`user_id`, `category_id`)
    REFERENCES `dl_category` (`user_id`, `id`)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `chk_budget_month` CHECK (`budget_month` REGEXP '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  CONSTRAINT `chk_budget_amount` CHECK (`amount_cents` BETWEEN 1 AND 999999999)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='预算表：月度总预算与分类预算';

-- -----------------------------------------------------------------------------
-- 7. dl_user_setting 账号设置表
-- -----------------------------------------------------------------------------
CREATE TABLE `dl_user_setting` (
  `user_id`                  CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
                              COMMENT '所属账号ID',
  `budget_enabled`           TINYINT(1) NOT NULL DEFAULT 0
                              COMMENT '是否开启预算功能',
  `reminder_enabled`         TINYINT(1) NOT NULL DEFAULT 0
                              COMMENT '每日记账提醒开关',
  `reminder_time`            TIME NOT NULL DEFAULT '21:00:00'
                              COMMENT '每日提醒时间',
  `pin_hash`                 VARCHAR(255) NULL
                              COMMENT '4位隐私锁PIN的哈希；NULL表示未设置',
  `pin_updated_at`           DATETIME(3) NULL
                              COMMENT 'PIN最近修改时间',
  `last_category_expense_id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL
                              COMMENT '上次使用的支出分类ID；分类删除时由应用置空',
  `last_category_income_id`  CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL
                              COMMENT '上次使用的收入分类ID',
  `last_payment_method`      ENUM('wechat','alipay','bank','cash','none') NOT NULL DEFAULT 'wechat'
                              COMMENT '上次使用的支付方式',
  `currency`                 CHAR(3) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'CNY'
                              COMMENT '币种，MVP固定人民币',
  `week_start`               TINYINT UNSIGNED NOT NULL DEFAULT 1
                              COMMENT '每周开始日：1=周一，7=周日',
  `theme`                    ENUM('light','dark','system') NOT NULL DEFAULT 'system'
                              COMMENT '主题：浅色/深色/跟随系统',
  `extra`                    JSON NULL
                              COMMENT '扩展设置，避免频繁加列',
  `created_at`               DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                              COMMENT '创建时间',
  `updated_at`               DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
                              COMMENT '更新时间',
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_setting_user` FOREIGN KEY (`user_id`) REFERENCES `dl_user` (`id`)
    ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT `chk_setting_week_start` CHECK (`week_start` BETWEEN 1 AND 7)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='账号设置表：提醒、隐私锁、上次分类/支付方式';

-- -----------------------------------------------------------------------------
-- 8. dl_export_log 导出记录表
-- -----------------------------------------------------------------------------
CREATE TABLE `dl_export_log` (
  `id`              CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
                      COMMENT '记录ID，UUIDv4',
  `user_id`         CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
                      COMMENT '所属账号ID',
  `format`          ENUM('json','csv') NOT NULL
                      COMMENT '导出格式',
  `record_count`    INT UNSIGNED NOT NULL DEFAULT 0
                      COMMENT '导出账单条数',
  `file_size_bytes` BIGINT UNSIGNED NULL
                      COMMENT '文件大小（字节），可选',
  `exported_at`     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                      COMMENT '导出时间',
  PRIMARY KEY (`id`),
  KEY `idx_export_user_time` (`user_id`, `exported_at`),
  CONSTRAINT `fk_export_user` FOREIGN KEY (`user_id`) REFERENCES `dl_user` (`id`)
    ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='导出记录表：备份页上次导出时间与审计';

-- -----------------------------------------------------------------------------
-- 9. dl_schema_version 结构版本表
-- -----------------------------------------------------------------------------
CREATE TABLE `dl_schema_version` (
  `version`     VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL
                  COMMENT '结构版本，如 V1.0.1',
  `description` VARCHAR(200) NOT NULL
                  COMMENT '变更说明',
  `applied_at`  DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
                  COMMENT '应用时间',
  PRIMARY KEY (`version`)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci
  COMMENT='数据库结构版本记录';

-- =============================================================================
-- 建表完成
-- 下一步：执行 03-初始化数据.sql
-- =============================================================================

-- 初始化数据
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

-- 统计视图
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
