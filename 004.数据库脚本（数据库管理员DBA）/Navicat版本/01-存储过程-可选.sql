-- =============================================================================
-- 每日账本 DailyLedger · Navicat 存储过程（可选）
-- 说明 : 先执行 00-一键导入-建表版.sql，再执行本文件。
--        Navicat 的「运行 SQL 文件」支持 DELIMITER；若粘贴到查询窗口，
--        请确保 Navicat 能识别 DELIMITER $$，否则改用「运行 SQL 文件」。
-- =============================================================================

-- =============================================================================
-- 每日账本 DailyLedger · 存储过程
-- 内容 : 注册、清空数据、注销、预算设置、会话失效/清理
-- 说明 : 可重复执行（先 DROP PROCEDURE IF EXISTS）。
--        MySQL 8.0 客户端执行时需保留 DELIMITER 写法（mysql CLI / Workbench 均可）。
--        注意：sp_register_user / sp_clear_user_data / sp_delete_user / sp_set_budget
--        内部自带事务，请勿在外层再包一层 START TRANSACTION（会隐式提交外层事务）。
-- =============================================================================

SET NAMES utf8mb4;
USE `daily_ledger`;

DELIMITER $$

-- -----------------------------------------------------------------------------
-- 1. sp_register_user 注册账号
--    原子完成：创建账号 + 默认设置 + 复制默认分类 + 初始化上次分类
--    参数中的密码哈希由应用使用 PBKDF2-SHA256 计算后传入，禁止明文。
-- -----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS `sp_register_user`$$
CREATE PROCEDURE `sp_register_user`(
  IN p_user_id             CHAR(36),
  IN p_username            VARCHAR(20),
  IN p_password_hash       VARCHAR(255),
  IN p_password_salt       VARCHAR(64),
  IN p_password_algo       VARCHAR(20),
  IN p_password_iterations INT UNSIGNED
)
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF p_username IS NULL OR p_username NOT REGEXP '^[A-Za-z][A-Za-z0-9_]{3,19}$' THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '用户名格式不合法：4-20位，字母开头，仅字母/数字/下划线';
  END IF;

  IF p_password_hash IS NULL OR p_password_hash = ''
     OR p_password_salt IS NULL OR p_password_salt = '' THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '密码哈希或盐不能为空';
  END IF;

  IF p_password_iterations IS NULL OR p_password_iterations < 100000 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = '密码迭代次数不得低于100000';
  END IF;

  START TRANSACTION;

  INSERT INTO `dl_user`
    (`id`, `username`, `password_hash`, `password_salt`, `password_algo`, `password_iterations`)
  VALUES
    (p_user_id, p_username, p_password_hash, p_password_salt,
     COALESCE(p_password_algo, 'pbkdf2-sha256'), p_password_iterations);

  -- 复制默认分类模板
  INSERT INTO `dl_category`
    (`id`, `user_id`, `code`, `name`, `type`, `icon`, `color`,
     `is_default`, `hidden`, `sort_order`)
  SELECT
    UUID(), p_user_id, t.`code`, t.`name`, t.`type`, t.`icon`, t.`color`,
    1, 0, t.`sort_order`
  FROM `dl_category_template` t
  WHERE t.`is_active` = 1;

  -- 建立默认设置，并把「上次分类」指向餐饮 / 工资
  INSERT INTO `dl_user_setting`
    (`user_id`, `last_category_expense_id`, `last_category_income_id`)
  VALUES
    (p_user_id,
     (SELECT c.`id` FROM `dl_category` c
       WHERE c.`user_id` = p_user_id AND c.`code` = 'exp-food' LIMIT 1),
     (SELECT c.`id` FROM `dl_category` c
       WHERE c.`user_id` = p_user_id AND c.`code` = 'inc-salary' LIMIT 1));

  COMMIT;
END$$

-- -----------------------------------------------------------------------------
-- 2. sp_clear_user_data 清空当前账号业务数据（保留账号与会话）
--    用于「设置 - 数据管理 - 清空数据」；清空后重新初始化默认分类与设置。
-- -----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS `sp_clear_user_data`$$
CREATE PROCEDURE `sp_clear_user_data`(
  IN p_user_id CHAR(36)
)
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF NOT EXISTS (SELECT 1 FROM `dl_user` WHERE `id` = p_user_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = '账号不存在';
  END IF;

  START TRANSACTION;

  DELETE FROM `dl_transaction` WHERE `user_id` = p_user_id;
  DELETE FROM `dl_budget`      WHERE `user_id` = p_user_id;
  DELETE FROM `dl_category`    WHERE `user_id` = p_user_id;
  DELETE FROM `dl_export_log`  WHERE `user_id` = p_user_id;

  UPDATE `dl_user_setting`
     SET `budget_enabled` = 0,
         `reminder_enabled` = 0,
         `reminder_time` = '21:00:00',
         `pin_hash` = NULL,
         `pin_updated_at` = NULL,
         `last_category_expense_id` = NULL,
         `last_category_income_id` = NULL,
         `last_payment_method` = 'wechat',
         `currency` = 'CNY',
         `week_start` = 1,
         `theme` = 'system',
         `extra` = NULL
   WHERE `user_id` = p_user_id;

  INSERT INTO `dl_category`
    (`id`, `user_id`, `code`, `name`, `type`, `icon`, `color`,
     `is_default`, `hidden`, `sort_order`)
  SELECT
    UUID(), p_user_id, t.`code`, t.`name`, t.`type`, t.`icon`, t.`color`,
    1, 0, t.`sort_order`
  FROM `dl_category_template` t
  WHERE t.`is_active` = 1;

  UPDATE `dl_user_setting` s
     SET s.`last_category_expense_id` =
           (SELECT c.`id` FROM `dl_category` c
             WHERE c.`user_id` = p_user_id AND c.`code` = 'exp-food' LIMIT 1),
         s.`last_category_income_id` =
           (SELECT c.`id` FROM `dl_category` c
             WHERE c.`user_id` = p_user_id AND c.`code` = 'inc-salary' LIMIT 1)
   WHERE s.`user_id` = p_user_id;

  COMMIT;
END$$

-- -----------------------------------------------------------------------------
-- 3. sp_delete_user 注销账号（物理删除）
--    按依赖顺序删除账单 → 预算 → 分类 → 账号；
--    会话、设置、导出记录随账号外键级联删除。
-- -----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS `sp_delete_user`$$
CREATE PROCEDURE `sp_delete_user`(
  IN p_user_id CHAR(36)
)
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF NOT EXISTS (SELECT 1 FROM `dl_user` WHERE `id` = p_user_id) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = '账号不存在';
  END IF;

  START TRANSACTION;

  DELETE FROM `dl_transaction` WHERE `user_id` = p_user_id;
  DELETE FROM `dl_budget`      WHERE `user_id` = p_user_id;
  DELETE FROM `dl_category`    WHERE `user_id` = p_user_id;
  DELETE FROM `dl_user`        WHERE `id` = p_user_id;

  COMMIT;
END$$

-- -----------------------------------------------------------------------------
-- 4. sp_set_budget 设置月度总预算 / 分类预算
--    p_amount_cents <= 0 时删除对应预算（与前端 amount<=0 删除一致）。
-- -----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS `sp_set_budget`$$
CREATE PROCEDURE `sp_set_budget`(
  IN p_user_id       CHAR(36),
  IN p_month         CHAR(7),
  IN p_category_id   CHAR(36),
  IN p_amount_cents  BIGINT UNSIGNED
)
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF p_month IS NULL OR p_month NOT REGEXP '^[0-9]{4}-(0[1-9]|1[0-2])$' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = '月份格式应为 YYYY-MM';
  END IF;

  IF p_category_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM `dl_category`
    WHERE `user_id` = p_user_id AND `id` = p_category_id AND `deleted_at` IS NULL
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = '分类不存在或不属于当前账号';
  END IF;

  IF p_amount_cents > 999999999 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = '预算金额超过上限';
  END IF;

  START TRANSACTION;

  IF p_amount_cents = 0 THEN
    DELETE FROM `dl_budget`
     WHERE `user_id` = p_user_id
       AND `budget_month` = p_month
       AND ((p_category_id IS NULL AND `category_id` IS NULL)
            OR `category_id` = p_category_id);
  ELSE
    INSERT INTO `dl_budget`
      (`id`, `user_id`, `budget_month`, `category_id`, `amount_cents`)
    VALUES
      (UUID(), p_user_id, p_month, p_category_id, p_amount_cents)
    ON DUPLICATE KEY UPDATE
      `amount_cents` = p_amount_cents,
      `updated_at` = CURRENT_TIMESTAMP(3);
  END IF;

  COMMIT;
END$$

-- -----------------------------------------------------------------------------
-- 5. sp_revoke_sessions 失效账号会话
--    p_keep_session_id 为当前会话时保留它，其余会话立即失效（修改密码场景）。
--    传 NULL 表示全部失效（注销/强制下线）。
-- -----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS `sp_revoke_sessions`$$
CREATE PROCEDURE `sp_revoke_sessions`(
  IN p_user_id         CHAR(36),
  IN p_keep_session_id CHAR(36)
)
BEGIN
  UPDATE `dl_auth_session`
     SET `revoked_at` = CURRENT_TIMESTAMP(3)
   WHERE `user_id` = p_user_id
     AND `revoked_at` IS NULL
     AND (p_keep_session_id IS NULL OR `id` <> p_keep_session_id);
END$$

-- -----------------------------------------------------------------------------
-- 6. sp_purge_expired_sessions 清理过期/已失效会话（建议每天定时执行）
--    保留最近 7 天记录用于审计，更早的物理删除。
-- -----------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS `sp_purge_expired_sessions`$$
CREATE PROCEDURE `sp_purge_expired_sessions`()
BEGIN
  DELETE FROM `dl_auth_session`
   WHERE `expires_at` < CURRENT_TIMESTAMP(3) - INTERVAL 7 DAY
      OR (`revoked_at` IS NOT NULL
          AND `revoked_at` < CURRENT_TIMESTAMP(3) - INTERVAL 7 DAY);
END$$

DELIMITER ;

-- =============================================================================
-- 调用示例（替换参数后手工执行）
-- =============================================================================
-- 注册：应用先生成 UUID、PBKDF2 哈希与盐
-- CALL sp_register_user(
--   '3f2b8c1e-9a4d-4c7b-8e21-5a6f7c8d9e01',
--   'xiaolin',
--   '<base64-or-hex-hash>',
--   '<base64-or-hex-salt>',
--   'pbkdf2-sha256',
--   100000
-- );
--
-- 设置 2026-12 总预算 5500 元（550000 分）
-- CALL sp_set_budget('<user_id>', '2026-12', NULL, 550000);
--
-- 设置餐饮分类预算 1000 元（100000 分）
-- CALL sp_set_budget('<user_id>', '2026-12', '<category_id>', 100000);
--
-- 修改密码后：保留当前会话，失效其他会话
-- CALL sp_revoke_sessions('<user_id>', '<current_session_id>');
--
-- 清空业务数据
-- CALL sp_clear_user_data('<user_id>');
--
-- 注销账号（不可恢复）
-- CALL sp_delete_user('<user_id>');

SELECT
  ROUTINE_NAME,
  ROUTINE_TYPE
FROM information_schema.ROUTINES
WHERE ROUTINE_SCHEMA = 'daily_ledger'
ORDER BY ROUTINE_NAME;
