-- Giám sát tự xây: log yêu cầu và từng lần xảy ra lỗi, cảnh báo đẩy cho Superadmin.
-- app_logs: chỉ ghi yêu cầu đáng chú ý (ghi dữ liệu, bị chặn, chậm, lỗi). Giữ 30 ngày, tối đa 200.000 dòng.
CREATE TABLE IF NOT EXISTS app_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  level TEXT NOT NULL,                  -- info | warn | error
  request_id TEXT,
  method TEXT,
  path TEXT,
  status INTEGER,
  ms INTEGER,
  tenant_code TEXT,
  user_id TEXT,                         -- id tài khoản, key-<id> hoặc super-<id>
  message TEXT,
  fp TEXT,                              -- dấu nhận dạng lỗi, nối với error_logs.fp
  version TEXT
);
CREATE INDEX IF NOT EXISTS idx_app_logs_at ON app_logs (at);
CREATE INDEX IF NOT EXISTS idx_app_logs_req ON app_logs (request_id);
CREATE INDEX IF NOT EXISTS idx_app_logs_fp ON app_logs (fp, id) WHERE fp IS NOT NULL;

-- Máy của Superadmin đã bật cảnh báo.
CREATE TABLE IF NOT EXISTS super_push_subs (
  endpoint TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES super_accounts(id) ON DELETE CASCADE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  session_hash TEXT,                    -- phiên đang dùng trên máy đó, để gỡ khi đăng xuất
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Lịch sử cảnh báo, đồng thời dùng để giới hạn số cảnh báo mỗi giờ.
CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  error_id INTEGER,
  title TEXT NOT NULL,
  body TEXT,
  sent INTEGER NOT NULL DEFAULT 0       -- số máy nhận được
);
CREATE INDEX IF NOT EXISTS idx_alerts_at ON alerts (at);
