-- Cổng kế toán, phần 7: đối soát theo tháng và giấy tờ chung của công ty chia cho kế toán xem.
CREATE TABLE IF NOT EXISTS kt_checks (
  link_id INTEGER NOT NULL, period TEXT NOT NULL, part TEXT NOT NULL, -- mua | chi | ban | xk | thue | cty
  status TEXT NOT NULL, note TEXT, -- khop | lech
  mark TEXT NOT NULL, -- dấu số liệu lúc đối chiếu, khác đi thì báo số liệu đã đổi
  done_by TEXT NOT NULL, done_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (link_id, period, part)
);
CREATE TABLE IF NOT EXISTS kt_papers (
  link_id INTEGER NOT NULL, paper_id TEXT NOT NULL, shared_by TEXT NOT NULL, shared_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (link_id, paper_id)
);
