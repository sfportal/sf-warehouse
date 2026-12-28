-- Nhật ký vào nhanh doanh nghiệp từ Superadmin: ai vào, vào đâu, hiệu lực tới lúc nào, kết thúc ra sao, đã lưu gì.
CREATE TABLE IF NOT EXISTS super_visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL,                      -- mã băm của phiên trong doanh nghiệp (sessions.token_hash)
  at TEXT NOT NULL DEFAULT (datetime('now')),
  email TEXT NOT NULL,                           -- tài khoản Superadmin
  tenant_id INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  ended_at TEXT,                                 -- trống mà phiên không còn: hết giờ hoặc bị đóng
  end_reason TEXT,
  user_agent TEXT,
  saves INTEGER NOT NULL DEFAULT 0,              -- số lần ghi dữ liệu
  work TEXT NOT NULL DEFAULT ''                  -- tóm tắt các lần ghi
);
CREATE INDEX IF NOT EXISTS idx_super_visits_token ON super_visits (token_hash);

-- Phiên vào nhanh cũ (8 giờ) còn mở: rút về tối đa 3 giờ kể từ lúc cập nhật.
UPDATE sessions SET expires_at = datetime('now', '+3 hours') WHERE via_super IS NOT NULL AND expires_at > datetime('now', '+3 hours');
