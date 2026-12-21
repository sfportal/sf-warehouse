-- Thông báo trong ứng dụng: máy chủ tự sinh khi chứng từ được tạo hoặc đổi trạng thái (gửi duyệt, duyệt, ghi sổ, trả về, đảo).
-- Người nhận: theo quyền (perm, vd 'approve', 'post') hoặc đích danh người lập phiếu (to_name). Người thao tác không nhận thông báo của chính mình.
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  actor_id TEXT,
  actor_name TEXT,
  actor_role TEXT,
  event TEXT NOT NULL,
  doc_kind TEXT,
  doc_id TEXT,
  doc_no TEXT,
  title TEXT NOT NULL,
  body TEXT,
  perm TEXT,
  to_name TEXT
);
CREATE INDEX IF NOT EXISTS idx_notifications_tenant ON notifications (tenant_id, id);
