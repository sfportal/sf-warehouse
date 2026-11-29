-- Nhật ký lỗi hệ thống (trình duyệt + máy chủ) và lịch sử triển khai. Chỉ Superadmin xem.
CREATE TABLE IF NOT EXISTS error_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fp TEXT NOT NULL,
  source TEXT NOT NULL,
  message TEXT NOT NULL,
  stack TEXT,
  url TEXT,
  method TEXT,
  status INTEGER,
  tenant_id INTEGER,
  tenant_code TEXT,
  user_email TEXT,
  ua TEXT,
  app_version TEXT,
  commit_sha TEXT,
  count INTEGER NOT NULL DEFAULT 1,
  first_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT,
  resolved_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_error_logs_fp ON error_logs (fp, resolved_at);
CREATE INDEX IF NOT EXISTS idx_error_logs_last ON error_logs (last_at);

CREATE TABLE IF NOT EXISTS deployments (
  commit_sha TEXT PRIMARY KEY,
  branch TEXT,
  version TEXT,
  first_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now'))
);
