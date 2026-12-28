-- Người liên hệ của doanh nghiệp, chỉ Superadmin xem và sửa. Mã số thuế, địa chỉ, điện thoại nằm trong dữ liệu kho (settings.printInfo) vì in lên chứng từ.
ALTER TABLE tenants ADD COLUMN contact_name TEXT;
ALTER TABLE tenants ADD COLUMN contact_title TEXT;
ALTER TABLE tenants ADD COLUMN contact_phone TEXT;
ALTER TABLE tenants ADD COLUMN contact_email TEXT;
