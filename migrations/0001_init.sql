-- Bảng dữ liệu cho Management Inventory trên Cloudflare D1.
-- state: bản JSON toàn bộ hệ thống, nén gzip.
CREATE TABLE IF NOT EXISTS mi_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  state BLOB NOT NULL,
  rev INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS mi_state_backups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  label TEXT,
  state BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
