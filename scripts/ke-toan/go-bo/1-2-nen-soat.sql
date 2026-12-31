-- Gỡ phần 1 và 2, chạy sau cùng: soát chứng từ, đơn vị kế toán, liên kết, công tắc. Không đụng bảng nào khác của phần mềm.
DROP TABLE IF EXISTS kt_sync;
DROP TABLE IF EXISTS kt_notes;
DROP TABLE IF EXISTS kt_reviews;
DROP TABLE IF EXISTS kt_links;
DROP TABLE IF EXISTS kt_sessions;
DROP TABLE IF EXISTS kt_accounts;
DROP TABLE IF EXISTS kt_firms;
DROP TABLE IF EXISTS kt_log;
DELETE FROM tenant_integrations WHERE kind IN ('ketoan', 'ketoan-tat');
