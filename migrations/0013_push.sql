-- Thông báo đẩy (Web Push) tới điện thoại, máy tính kể cả khi ứng dụng đang đóng.

-- Cặp khóa VAPID của hệ thống: máy chủ tự tạo ở lần dùng đầu. Xóa dòng này thì mọi máy phải đăng ký lại.
CREATE TABLE IF NOT EXISTS push_keys (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  public_key TEXT NOT NULL,
  private_jwk TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Mỗi máy (trình duyệt) đã bật thông báo là một dòng, gắn với tài khoản đăng nhập gần nhất trên máy đó.
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  session_hash TEXT,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_tenant ON push_subscriptions (tenant_id, updated_at);

-- Đăng xuất hoặc bị thu hồi phiên khi còn hạn → máy đó ngừng nhận. Phiên tự hết hạn (7 ngày) thì vẫn nhận tiếp.
CREATE TRIGGER IF NOT EXISTS push_drop_on_logout AFTER DELETE ON sessions
WHEN OLD.expires_at > datetime('now')
BEGIN
  DELETE FROM push_subscriptions WHERE session_hash = OLD.token_hash;
END;

-- Đổi mật khẩu hoặc khóa tài khoản → mọi máy của tài khoản ngừng nhận (mở lại ứng dụng sẽ tự đăng ký lại).
CREATE TRIGGER IF NOT EXISTS push_drop_on_account AFTER UPDATE ON accounts
WHEN NEW.pass_hash <> OLD.pass_hash OR NEW.status <> 'Active'
BEGIN
  DELETE FROM push_subscriptions WHERE account_id = NEW.id;
END;
