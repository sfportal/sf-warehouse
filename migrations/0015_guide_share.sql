-- Trang quy trình công khai (/quy-trinh), khóa bằng mã PIN do Superadmin đặt.
CREATE TABLE IF NOT EXISTS guide_share (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled INTEGER NOT NULL DEFAULT 0,
  pin_hash TEXT NOT NULL,
  secret TEXT NOT NULL,                 -- khóa ký cookie người xem; đổi PIN thì đổi khóa, cookie cũ hết hiệu lực
  opens INTEGER NOT NULL DEFAULT 0,     -- số lần nhập đúng PIN
  last_open_at TEXT,
  updated_by TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
-- Các lần nhập PIN gần đây, dùng để chặn dò PIN. Không lưu địa chỉ IP, chỉ lưu mã băm.
CREATE TABLE IF NOT EXISTS guide_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip_hash TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_guide_attempts ON guide_attempts (at, ip_hash);
-- Góp ý của người xem trang quy trình. Chỉ Superadmin đọc và xóa được.
CREATE TABLE IF NOT EXISTS guide_feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  name TEXT NOT NULL,
  company TEXT NOT NULL,
  phone TEXT NOT NULL,
  content TEXT NOT NULL,
  page TEXT,                            -- đang xem trang nào khi góp ý
  ip_hash TEXT,                         -- chỉ để giới hạn số lần gửi
  done_at TEXT,
  done_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_guide_feedback_at ON guide_feedback (at);
