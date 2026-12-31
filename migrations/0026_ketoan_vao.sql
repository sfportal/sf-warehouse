-- Cổng kế toán, phần 6: Superadmin vào nhanh đơn vị kế toán, chỉ xem, hết hạn sau 3 giờ. Dòng cũ giữ lại làm nhật ký.
CREATE TABLE IF NOT EXISTS kt_visits (
  token_hash TEXT PRIMARY KEY,
  firm_id INTEGER NOT NULL, email TEXT NOT NULL,
  super_hash TEXT NOT NULL, -- phiên Superadmin đã mở: đăng xuất ở đó thì lần vào này cũng hết
  at TEXT NOT NULL DEFAULT (datetime('now')), expires_at TEXT NOT NULL, ended_at TEXT
);
