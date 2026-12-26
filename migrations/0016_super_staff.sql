-- Nhân sự Superadmin: một Owner toàn quyền, các tài khoản khác có quyền theo việc và theo doanh nghiệp được giao.
ALTER TABLE super_accounts ADD COLUMN name TEXT;
ALTER TABLE super_accounts ADD COLUMN is_owner INTEGER NOT NULL DEFAULT 0;
ALTER TABLE super_accounts ADD COLUMN perms TEXT NOT NULL DEFAULT '[]';          -- JSON, danh sách quyền xem functions/_lib/super.js
ALTER TABLE super_accounts ADD COLUMN all_tenants INTEGER NOT NULL DEFAULT 0;   -- 1: mọi doanh nghiệp, kể cả doanh nghiệp tạo sau này
CREATE TABLE IF NOT EXISTS super_tenants (
  account_id INTEGER NOT NULL REFERENCES super_accounts(id) ON DELETE CASCADE,
  tenant_id INTEGER NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  PRIMARY KEY (account_id, tenant_id)
);
-- Tài khoản Superadmin đầu tiên là Owner. Chỉ có một Owner.
UPDATE super_accounts SET is_owner = 1 WHERE id = (SELECT MIN(id) FROM super_accounts);
CREATE UNIQUE INDEX IF NOT EXISTS super_one_owner ON super_accounts(is_owner) WHERE is_owner = 1;
