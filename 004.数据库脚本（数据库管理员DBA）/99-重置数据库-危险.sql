-- =============================================================================
-- ⚠️ 危险操作：删除整个 daily_ledger 数据库
-- 执行后将丢失库内全部账号、账单、分类、预算与会话，且不可恢复。
-- 仅在开发/测试环境重装时使用；执行前请先备份：
--   mysqldump -u root -p --single-transaction --routines --triggers \
--     --default-character-set=utf8mb4 daily_ledger > daily_ledger_backup.sql
-- =============================================================================

-- 请确认库名无误后再取消下面一行注释
-- DROP DATABASE IF EXISTS `daily_ledger`;

SELECT '已注释 DROP 语句，确认无误后手动取消注释再执行。' AS `warning`;
