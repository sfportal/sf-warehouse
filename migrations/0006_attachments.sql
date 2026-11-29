-- Tệp đính kèm chứng từ (ảnh, PDF): tối đa 3 tệp/chứng từ, mỗi tệp tối đa 1 MB.
CREATE TABLE IF NOT EXISTS attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  doc_kind TEXT NOT NULL,
  doc_id TEXT NOT NULL,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  data BLOB NOT NULL,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS attachments_doc ON attachments(tenant_id, doc_kind, doc_id);
