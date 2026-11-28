-- Đăng nhập bằng email + mật khẩu, phiên đăng nhập, và lịch sử phiên bản dữ liệu.

CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pass_hash TEXT NOT NULL,
  user_id TEXT NOT NULL,              -- id nhân sự trong dữ liệu kho (state.users[].id)
  status TEXT NOT NULL DEFAULT 'Active', -- Active | Locked
  must_change INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  last_login_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS accounts_user ON accounts(user_id);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  user_agent TEXT
);
CREATE INDEX IF NOT EXISTS sessions_account ON sessions(account_id);

ALTER TABLE mi_state_backups ADD COLUMN rev INTEGER;
ALTER TABLE mi_state_backups ADD COLUMN kind TEXT NOT NULL DEFAULT 'auto'; -- auto | manual | before-restore
ALTER TABLE mi_state_backups ADD COLUMN created_by TEXT;

-- Nhật ký thao tác với tài khoản đăng nhập (không ghi vào dữ liệu kho để tránh làm người khác bị xung đột khi lưu).
CREATE TABLE IF NOT EXISTS account_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  actor TEXT,
  target TEXT,
  action TEXT NOT NULL,
  detail TEXT
);
