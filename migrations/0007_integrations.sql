-- Kết nối bên ngoài của từng doanh nghiệp (VD: SePay thu chi). API key chỉ lưu ở máy chủ, không gửi về trình duyệt.
CREATE TABLE IF NOT EXISTS tenant_integrations (
  tenant_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  base_url TEXT,
  api_key TEXT,
  config TEXT,
  updated_by TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (tenant_id, kind)
);
