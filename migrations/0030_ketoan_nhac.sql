-- Cổng kế toán, phần 10: máy của kế toán nhận tin tóm tắt việc mỗi sáng.
CREATE TABLE IF NOT EXISTS kt_devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT, account_id INTEGER NOT NULL,
  endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
  sent_on TEXT, -- ngày đã gửi gần nhất, mỗi máy một tin mỗi ngày
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_kt_devices_account ON kt_devices (account_id);
