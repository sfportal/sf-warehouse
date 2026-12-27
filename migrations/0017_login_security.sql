-- Đăng nhập: giới hạn nhập sai theo từng mạng, xác thực hai lớp cho Superadmin, phiên trong doanh nghiệp gắn với phiên Superadmin đã mở nó.
-- login_tries: ok = 0 là lần nhập sai trong 15 phút gần nhất, ok = 1 là mạng đã đăng nhập đúng trong 30 ngày. ip là mã băm, không lưu địa chỉ thật.
CREATE TABLE IF NOT EXISTS login_tries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  who TEXT NOT NULL,                    -- t:<mã số doanh nghiệp>:<email> hoặc s:<email Superadmin>
  ip TEXT NOT NULL,
  ok INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_login_tries_who ON login_tries (who, ip, ok);
CREATE INDEX IF NOT EXISTS idx_login_tries_ip ON login_tries (ip, ok);
CREATE INDEX IF NOT EXISTS idx_login_tries_at ON login_tries (ok, at);

ALTER TABLE super_accounts ADD COLUMN totp_secret TEXT;                       -- khóa của ứng dụng xác thực (base32); có mà totp_on = 0 là đang cài dở
ALTER TABLE super_accounts ADD COLUMN totp_on INTEGER NOT NULL DEFAULT 0;
ALTER TABLE super_accounts ADD COLUMN totp_step INTEGER NOT NULL DEFAULT 0;   -- nhịp 30 giây đã dùng gần nhất, để một mã không dùng được hai lần
ALTER TABLE super_accounts ADD COLUMN totp_codes TEXT NOT NULL DEFAULT '[]';  -- mã băm các mã dự phòng còn lại

ALTER TABLE sessions ADD COLUMN super_hash TEXT;                              -- mã băm phiên Superadmin đã mở phiên này
