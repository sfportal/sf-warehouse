-- Nhiều doanh nghiệp (tenant) trên cùng một hệ thống + cấp Superadmin quản lý các doanh nghiệp.
-- Dữ liệu hiện có trở thành doanh nghiệp số 1 (mã SALEFRONTS).
PRAGMA defer_foreign_keys = on;

CREATE TABLE IF NOT EXISTS tenants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,   -- mã doanh nghiệp dùng khi đăng nhập
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active',      -- Active | Suspended
  note TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT OR IGNORE INTO tenants (id, code, name, created_by) VALUES (1, 'SALEFRONTS', 'Salefronts', 'migration');

-- mi_state: mỗi doanh nghiệp một dòng (id = tenant id).
CREATE TABLE mi_state_new (
  id INTEGER PRIMARY KEY,
  state BLOB NOT NULL,
  rev INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
INSERT INTO mi_state_new (id, state, rev, updated_at) SELECT id, state, rev, updated_at FROM mi_state;
DROP TABLE mi_state;
ALTER TABLE mi_state_new RENAME TO mi_state;

ALTER TABLE mi_state_backups ADD COLUMN tenant_id INTEGER NOT NULL DEFAULT 1;
CREATE INDEX IF NOT EXISTS backups_tenant ON mi_state_backups(tenant_id, kind, id);
ALTER TABLE account_log ADD COLUMN tenant_id INTEGER;

-- accounts: email chỉ cần duy nhất trong một doanh nghiệp.
DROP TABLE IF EXISTS sessions;
CREATE TABLE accounts_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL DEFAULT 1 REFERENCES tenants(id),
  email TEXT NOT NULL COLLATE NOCASE,
  pass_hash TEXT NOT NULL,
  user_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active',
  must_change INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  last_login_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  is_owner INTEGER NOT NULL DEFAULT 0,
  UNIQUE (tenant_id, email)
);
INSERT INTO accounts_new (id, tenant_id, email, pass_hash, user_id, status, must_change, failed_count, locked_until, last_login_at, created_by, created_at, updated_at, is_owner)
  SELECT id, 1, email, pass_hash, user_id, status, must_change, failed_count, locked_until, last_login_at, created_by, created_at, updated_at, is_owner FROM accounts;
DROP TABLE accounts;
ALTER TABLE accounts_new RENAME TO accounts;
CREATE INDEX IF NOT EXISTS accounts_user ON accounts(tenant_id, user_id);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  user_agent TEXT
);
CREATE INDEX IF NOT EXISTS sessions_account ON sessions(account_id);

-- Superadmin: tài khoản riêng, đăng nhập ở /super.
CREATE TABLE IF NOT EXISTS super_accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pass_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Active',
  must_change INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT,
  last_login_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS super_sessions (
  token_hash TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES super_accounts(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL,
  user_agent TEXT
);
-- Owner đầu tiên của hệ thống trở thành Superadmin (cùng email, cùng mật khẩu).
INSERT OR IGNORE INTO super_accounts (email, pass_hash, created_by)
  SELECT email, pass_hash, 'migration' FROM accounts WHERE is_owner = 1 ORDER BY id LIMIT 1;
