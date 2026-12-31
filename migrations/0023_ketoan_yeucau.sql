-- Cổng kế toán, phần 3: yêu cầu hỗ trợ giữa doanh nghiệp và đơn vị kế toán.
CREATE TABLE IF NOT EXISTS kt_tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  link_id INTEGER NOT NULL, tenant_id INTEGER NOT NULL, firm_id INTEGER NOT NULL,
  topic TEXT NOT NULL, title TEXT NOT NULL,
  doc_kind TEXT, doc_id TEXT, doc_no TEXT,
  urgent INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ke_toan', -- ke_toan | doanh_nghiep | xong
  due_at TEXT,        -- hạn kế toán trả lời
  close_at TEXT,      -- tự xong nếu doanh nghiệp không phản hồi
  closed_at TEXT, closed_by TEXT,
  shared_at TEXT, shared_by TEXT, -- một bên nhờ Salefronts xem
  key TEXT UNIQUE,    -- mã do máy gửi tạo, bấm hai lần chỉ ra một yêu cầu
  created_by TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_kt_tickets_tenant ON kt_tickets (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_kt_tickets_firm ON kt_tickets (firm_id, status);
CREATE TABLE IF NOT EXISTS kt_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL, side TEXT NOT NULL, author TEXT NOT NULL, -- side: dn | kt | sf
  body TEXT NOT NULL DEFAULT '', key TEXT UNIQUE,
  file_name TEXT, file_mime TEXT, file_size INTEGER, file_data BLOB,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_kt_messages_ticket ON kt_messages (ticket_id, id);
