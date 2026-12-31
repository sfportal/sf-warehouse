-- Gỡ phần 8: phân công. Tài khoản không phải chủ đơn vị bị khóa để không ai thấy khách không được giao. Cột code, max_staff, role, perms để lại, không ảnh hưởng.
UPDATE kt_accounts SET status = 'Locked' WHERE role <> 'chu';
DROP TABLE IF EXISTS kt_assign;
