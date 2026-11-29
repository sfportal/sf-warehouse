-- Superadmin vào doanh nghiệp: phiên doanh nghiệp ghi lại email Superadmin đã mở phiên.
ALTER TABLE sessions ADD COLUMN via_super TEXT;
