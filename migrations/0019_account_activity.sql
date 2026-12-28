-- Lần thao tác gần nhất của từng tài khoản doanh nghiệp (lưu dữ liệu, lập phiếu, tải tệp…), không tính lúc Superadmin vào nhanh.
ALTER TABLE accounts ADD COLUMN last_action_at TEXT;
ALTER TABLE accounts ADD COLUMN last_action TEXT;

-- Lấy lại phần đã có trong nhật ký tài khoản.
UPDATE accounts SET
  last_action_at = (SELECT l.at FROM account_log l WHERE l.tenant_id = accounts.tenant_id AND l.actor = accounts.email COLLATE NOCASE AND l.action NOT IN ('Đăng nhập', 'Đăng xuất') ORDER BY l.id DESC LIMIT 1),
  last_action = (SELECT l.action FROM account_log l WHERE l.tenant_id = accounts.tenant_id AND l.actor = accounts.email COLLATE NOCASE AND l.action NOT IN ('Đăng nhập', 'Đăng xuất') ORDER BY l.id DESC LIMIT 1);
