-- Cổng kế toán, phần 9: đơn vị có nhiều khách. Câu trả lời mẫu, số đối soát tính sẵn cho bảng tổng, chỉ mục để lọc và chia trang.
CREATE TABLE IF NOT EXISTS kt_replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT, firm_id INTEGER NOT NULL,
  title TEXT NOT NULL, body TEXT NOT NULL,
  created_by TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_kt_replies_firm ON kt_replies (firm_id);
CREATE TABLE IF NOT EXISTS kt_totals (
  link_id INTEGER NOT NULL, period TEXT NOT NULL,
  mark TEXT NOT NULL, -- dấu dữ liệu lúc tính, khác đi thì tính lại
  data TEXT NOT NULL, PRIMARY KEY (link_id, period)
);
CREATE INDEX IF NOT EXISTS idx_kt_reviews_link ON kt_reviews (link_id, status, due_at);
CREATE INDEX IF NOT EXISTS idx_kt_tickets_link ON kt_tickets (link_id, status, due_at);
