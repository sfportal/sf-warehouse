-- Cổng kế toán, phần 1: đơn vị kế toán, tài khoản của họ, liên kết với doanh nghiệp, nhật ký.
-- Chỉ thêm bảng mới, không sửa bảng cũ. Gỡ bỏ: xem docs/CONG-KE-TOAN.md.
CREATE TABLE IF NOT EXISTS kt_firms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  tax TEXT, phone TEXT, email TEXT,
  status TEXT NOT NULL DEFAULT 'Active',
  created_by TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS kt_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  firm_id INTEGER NOT NULL REFERENCES kt_firms(id),
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  pass_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active',
  must_change INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT,
  created_by TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_kt_accounts_firm ON kt_accounts (firm_id);
CREATE TABLE IF NOT EXISTS kt_sessions (
  token_hash TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS kt_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  firm_id INTEGER NOT NULL REFERENCES kt_firms(id),
  tenant_id INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active', -- Active | Paused | Ended
  auto_send INTEGER NOT NULL DEFAULT 0,  -- 1: phiếu nhập, phiếu xuất bán tự gửi soát khi ghi sổ
  from_date TEXT NOT NULL,               -- chỉ soát chứng từ từ ngày này
  sla_h INTEGER NOT NULL DEFAULT 8,      -- giờ làm việc để trả lời yêu cầu thường
  urgent_h INTEGER NOT NULL DEFAULT 4,   -- và yêu cầu gấp
  created_by TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')),
  ended_at TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_kt_links_one ON kt_links (tenant_id) WHERE status <> 'Ended'; -- mỗi doanh nghiệp một liên kết
CREATE INDEX IF NOT EXISTS idx_kt_links_firm ON kt_links (firm_id, status);
CREATE TABLE IF NOT EXISTS kt_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  firm_id INTEGER, tenant_id INTEGER,
  actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT
);
CREATE INDEX IF NOT EXISTS idx_kt_log_tenant ON kt_log (tenant_id, id);
