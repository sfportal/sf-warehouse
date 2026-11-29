-- Ký số hồ sơ (mục "Ký số hồ sơ"): chứng thư công khai, mẫu chữ ký/con dấu, hồ sơ PDF, phiên ký, nhật ký.
-- Tệp PDF và ảnh lưu ở R2 (binding KYSO_FILES). Khóa bí mật của chữ ký số KHÔNG bao giờ lưu trên máy chủ.
-- Xóa các bảng kyso_* thử nghiệm ban đầu (chưa có dữ liệu, chưa tách theo doanh nghiệp).
DROP TABLE IF EXISTS kyso_sign_jobs;
DROP TABLE IF EXISTS kyso_audit_log;
DROP TABLE IF EXISTS kyso_documents;
DROP TABLE IF EXISTS kyso_appearances;
DROP TABLE IF EXISTS kyso_certificates;
DROP TABLE IF EXISTS kyso_sessions;
DROP TABLE IF EXISTS kyso_users;
DROP TABLE IF EXISTS kyso_settings;
DROP TABLE IF EXISTS kyso_migrations;

CREATE TABLE IF NOT EXISTS kyso_certificates (
  id TEXT PRIMARY KEY,
  tenant_id INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  user_name TEXT,
  label TEXT,
  source TEXT NOT NULL,            -- demo | p12 | smartca | mysign
  subject_cn TEXT,
  subject_o TEXT,
  mst TEXT,
  issuer_cn TEXT,
  serial TEXT NOT NULL,
  not_before TEXT,
  not_after TEXT,
  cert_b64 TEXT NOT NULL,
  chain_b64 TEXT,
  revoked INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_kyso_certs_tenant ON kyso_certificates (tenant_id, user_id);

CREATE TABLE IF NOT EXISTS kyso_appearances (
  id TEXT PRIMARY KEY,
  tenant_id INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  user_name TEXT,
  kind TEXT NOT NULL,              -- signature | stamp
  label TEXT,
  r2_key TEXT NOT NULL,
  shared INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_kyso_app_tenant ON kyso_appearances (tenant_id);

CREATE TABLE IF NOT EXISTS kyso_documents (
  id TEXT PRIMARY KEY,
  tenant_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  category TEXT,
  note TEXT,
  owner_id TEXT NOT NULL,
  owner_name TEXT,
  status TEXT NOT NULL DEFAULT 'draft', -- draft | signed
  verify_code TEXT NOT NULL UNIQUE,
  original_key TEXT NOT NULL,
  original_name TEXT,
  original_sha256 TEXT NOT NULL,
  original_size INTEGER,
  pages INTEGER,
  layout_json TEXT,
  signed_key TEXT,
  signed_sha256 TEXT,
  signed_size INTEGER,
  signed_at TEXT,
  signed_by TEXT,
  signed_by_name TEXT,
  cert_id TEXT,
  signer_cn TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_kyso_docs_tenant ON kyso_documents (tenant_id, status, updated_at);
CREATE INDEX IF NOT EXISTS idx_kyso_docs_sha ON kyso_documents (signed_sha256);

CREATE TABLE IF NOT EXISTS kyso_sign_jobs (
  id TEXT PRIMARY KEY,
  tenant_id INTEGER NOT NULL,
  doc_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  cert_id TEXT,
  provider TEXT NOT NULL DEFAULT 'browser',
  status TEXT NOT NULL DEFAULT 'pending', -- pending | done | failed
  prepared_key TEXT NOT NULL,
  byte_range TEXT NOT NULL,
  signed_attrs_b64 TEXT NOT NULL,
  error TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS kyso_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  doc_id TEXT,
  user_id TEXT,
  user_name TEXT,
  action TEXT NOT NULL,
  detail TEXT,
  ip TEXT,
  ua TEXT,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_kyso_audit_doc ON kyso_audit (tenant_id, doc_id, at);
