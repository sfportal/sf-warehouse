-- Mở API cho hệ thống khác và MCP cho AI: API key theo doanh nghiệp, phạm vi quyền, giới hạn kho, nhật ký gọi API.
-- Chỉ lưu mã băm SHA-256 của key; key đầy đủ chỉ hiện một lần khi tạo.
CREATE TABLE IF NOT EXISTS api_keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL REFERENCES tenants(id),
  name TEXT NOT NULL,
  prefix TEXT NOT NULL,                 -- phần đầu của key để nhận diện (vd sfw_a1b2c3d4)
  key_hash TEXT NOT NULL UNIQUE,        -- SHA-256 của key đầy đủ
  scopes TEXT NOT NULL,                 -- JSON: ["read","finance:read","docs:write","master:write"]
  warehouses TEXT,                      -- JSON: danh sách id kho được phép; NULL = tất cả kho
  status TEXT NOT NULL DEFAULT 'Active',-- Active | Revoked
  expires_at TEXT,
  rate_limit INTEGER NOT NULL DEFAULT 120, -- số yêu cầu tối đa mỗi phút
  note TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_used_at TEXT,
  last_ip TEXT,
  use_count INTEGER NOT NULL DEFAULT 0,
  revoked_at TEXT,
  revoked_by TEXT
);
CREATE INDEX IF NOT EXISTS api_keys_tenant ON api_keys(tenant_id, status);

-- Đếm yêu cầu theo phút để giới hạn tốc độ.
CREATE TABLE IF NOT EXISTS api_rate (
  key_id INTEGER NOT NULL,
  win TEXT NOT NULL,                    -- YYYY-MM-DDTHH:MM (UTC)
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key_id, win)
);

-- Nhật ký gọi API / MCP (giữ khoảng 5.000 dòng gần nhất mỗi doanh nghiệp).
CREATE TABLE IF NOT EXISTS api_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  key_id INTEGER,
  at TEXT NOT NULL DEFAULT (datetime('now')),
  channel TEXT NOT NULL,                -- rest | mcp
  method TEXT,
  path TEXT,                            -- đường dẫn REST hoặc tên tool MCP
  status INTEGER,
  ms INTEGER,
  ip TEXT,
  error TEXT
);
CREATE INDEX IF NOT EXISTS api_log_tenant ON api_log(tenant_id, id);
CREATE INDEX IF NOT EXISTS api_log_key ON api_log(key_id, id);
