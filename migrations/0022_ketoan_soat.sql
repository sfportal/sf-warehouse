-- Cổng kế toán, phần 2: soát chứng từ.
CREATE TABLE IF NOT EXISTS kt_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  link_id INTEGER NOT NULL, tenant_id INTEGER NOT NULL, firm_id INTEGER NOT NULL,
  doc_kind TEXT NOT NULL, doc_id TEXT NOT NULL,
  doc_no TEXT, doc_date TEXT, party TEXT, amount REAL NOT NULL DEFAULT 0,
  is_export INTEGER NOT NULL DEFAULT 0,
  flow TEXT NOT NULL DEFAULT 'sau',       -- truoc: trước giờ xe chạy | sau: sau khi ghi sổ
  status TEXT NOT NULL DEFAULT 'ke_toan', -- ke_toan | doanh_nghiep | da_soat | huy
  redo TEXT NOT NULL DEFAULT '',          -- vì sao soát lại: sua | sau | tra_loi
  depart_at TEXT, due_at TEXT,
  sent_by TEXT, sent_at TEXT NOT NULL DEFAULT (datetime('now')),
  hash TEXT, approved_by TEXT, approved_at TEXT, first_at TEXT,
  gone INTEGER NOT NULL DEFAULT 0,        -- phiếu bị hủy sau khi đã soát
  v INTEGER NOT NULL DEFAULT 1, op TEXT,  -- chống hai người cùng bấm
  UNIQUE (link_id, doc_kind, doc_id)
);
CREATE INDEX IF NOT EXISTS idx_kt_reviews_firm ON kt_reviews (firm_id, status, due_at);
CREATE INDEX IF NOT EXISTS idx_kt_reviews_tenant ON kt_reviews (tenant_id, status);
CREATE TABLE IF NOT EXISTS kt_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  review_id INTEGER NOT NULL, tenant_id INTEGER NOT NULL,
  level TEXT NOT NULL DEFAULT 'phai',     -- phai | nen
  rule TEXT, cat TEXT, body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'mo',      -- mo | xong
  due_at TEXT, reply TEXT, done_by TEXT, done_at TEXT,
  created_by TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_kt_notes_review ON kt_notes (review_id);
CREATE INDEX IF NOT EXISTS idx_kt_notes_open ON kt_notes (tenant_id, status);
CREATE TABLE IF NOT EXISTS kt_sync (link_id INTEGER PRIMARY KEY, mark TEXT NOT NULL); -- bản dữ liệu kho đã đối chiếu
