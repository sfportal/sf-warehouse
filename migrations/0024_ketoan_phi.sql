-- Cổng kế toán, phần 4: giá soát, hoa hồng, bảng kê, khoản đã thu, gói phần mềm.
CREATE TABLE IF NOT EXISTS kt_prices (firm_id INTEGER PRIMARY KEY, config TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL DEFAULT (datetime('now'))); -- biểu phí chung do đơn vị kế toán tự đặt
CREATE TABLE IF NOT EXISTS kt_terms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  link_id INTEGER NOT NULL, from_period TEXT NOT NULL, -- áp dụng từ tháng YYYY-MM
  price_dom INTEGER NOT NULL DEFAULT 0, price_exp INTEGER NOT NULL DEFAULT 0,
  cap INTEGER,                                          -- trần phí mỗi tháng
  com_kind TEXT NOT NULL DEFAULT 'pt',                  -- pt | bo | thang
  com_rate REAL NOT NULL DEFAULT 0, com_min INTEGER NOT NULL DEFAULT 0,
  note TEXT, created_by TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (link_id, from_period)
);
CREATE TABLE IF NOT EXISTS kt_fees (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  link_id INTEGER NOT NULL, tenant_id INTEGER NOT NULL, firm_id INTEGER NOT NULL,
  review_id INTEGER NOT NULL UNIQUE,                    -- mỗi bộ một lần phí
  doc_no TEXT, is_export INTEGER NOT NULL DEFAULT 0,
  mode TEXT NOT NULL,                                   -- tinh: tính thử | thu: thu thật
  period TEXT NOT NULL, full_price INTEGER NOT NULL, price INTEGER NOT NULL, -- price: sau khi áp trần
  void INTEGER NOT NULL DEFAULT 0, void_note TEXT,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_kt_fees_link ON kt_fees (link_id, period);
CREATE INDEX IF NOT EXISTS idx_kt_fees_period ON kt_fees (period, firm_id);
CREATE TABLE IF NOT EXISTS kt_statements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL, payer_id INTEGER NOT NULL,        -- hoahong: đơn vị kế toán trả | phanmem: doanh nghiệp trả
  period TEXT NOT NULL, amount INTEGER NOT NULL, lines TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE, due_on TEXT NOT NULL,
  created_by TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (kind, payer_id, period)
);
CREATE TABLE IF NOT EXISTS kt_payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  statement_id INTEGER NOT NULL, amount INTEGER NOT NULL, paid_on TEXT NOT NULL,
  ref TEXT NOT NULL UNIQUE,                             -- mã giao dịch ngân hàng, ghi trùng bị từ chối
  created_by TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_kt_payments_st ON kt_payments (statement_id);
CREATE TABLE IF NOT EXISTS kt_plans (tenant_id INTEGER PRIMARY KEY, config TEXT NOT NULL, updated_by TEXT, updated_at TEXT NOT NULL DEFAULT (datetime('now')));
