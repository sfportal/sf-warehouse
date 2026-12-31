-- Cổng kế toán, phần 8: mã đơn vị, vai trò của nhân sự, giao khách cho từng người.
-- Chỉ thêm cột vào bảng kt_ và một bảng mới. Tài khoản đang có trở thành chủ đơn vị nên không ai mất quyền.
ALTER TABLE kt_firms ADD COLUMN code TEXT; -- mã đăng nhập, chữ hoa và số
ALTER TABLE kt_firms ADD COLUMN max_staff INTEGER NOT NULL DEFAULT 20;
UPDATE kt_firms SET code = 'KT' || printf('%04d', id) WHERE code IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_kt_firms_code ON kt_firms (code);
ALTER TABLE kt_accounts ADD COLUMN role TEXT NOT NULL DEFAULT 'chu'; -- chu | truong | soat | xem
ALTER TABLE kt_accounts ADD COLUMN perms TEXT; -- JSON quyền đặt riêng; trống là theo vai trò
CREATE TABLE IF NOT EXISTS kt_assign (
  link_id INTEGER NOT NULL, account_id INTEGER NOT NULL,
  main INTEGER NOT NULL DEFAULT 0, -- 1: phụ trách chính, 0: phối hợp
  by TEXT NOT NULL, at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (link_id, account_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_kt_assign_main ON kt_assign (link_id) WHERE main = 1; -- mỗi khách một người phụ trách chính
CREATE INDEX IF NOT EXISTS idx_kt_assign_account ON kt_assign (account_id);
