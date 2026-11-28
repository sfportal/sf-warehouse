-- Tài khoản Owner: toàn quyền hệ thống, không gắn với hồ sơ nhân sự nào (user_id = 'OWNER').
ALTER TABLE accounts ADD COLUMN is_owner INTEGER NOT NULL DEFAULT 0;
