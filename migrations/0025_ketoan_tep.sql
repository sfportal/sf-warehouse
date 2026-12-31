-- Cổng kế toán, phần 5: tệp chứng từ chỉ xem, nhật ký xem, xin bàn giao hồ sơ.
CREATE TABLE IF NOT EXISTS kt_views (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  tenant_id INTEGER NOT NULL, side TEXT NOT NULL, who TEXT NOT NULL, file_id INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_kt_views ON kt_views (tenant_id, who, at);
CREATE TABLE IF NOT EXISTS kt_handovers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL, reason TEXT NOT NULL, note TEXT,
  status TEXT NOT NULL DEFAULT 'cho', -- cho | duyet | tu_choi
  asked_by TEXT, asked_at TEXT NOT NULL DEFAULT (datetime('now')),
  done_by TEXT, done_at TEXT, expires_at TEXT, answer TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_kt_handovers_one ON kt_handovers (tenant_id) WHERE status = 'cho';
