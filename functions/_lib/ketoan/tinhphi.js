// Phép tính tiền của cổng kế toán. Thuần số, có kiểm thử ở test/ke-toan.test.js.
/** Hoa hồng một tháng của một liên kết. fees: [{price}] (đ), t: {com_kind, com_rate, com_min}. Không bao giờ vượt phí soát. */
export function commission(t, fees) {
  const sum = fees.reduce((s, f) => s + f.price, 0), rate = +((t && t.com_rate) || 0), kind = t && t.com_kind;
  if (!t || !sum) return 0;
  if (kind === 'thang') return Math.min(sum, Math.round(rate));
  return fees.reduce((s, f) => s + Math.min(f.price, kind === 'bo' ? Math.round(rate) : Math.max(Math.round((f.price * rate) / 100), t.com_min || 0)), 0);
}
/** Phí phần mềm một tháng. p: {base, docs, doc_price, sku, sku_price}, u: {docs, sku} đã dùng. */
export function software(p, u) {
  const od = Math.max(0, u.docs - p.docs), os = Math.max(0, u.sku - p.sku);
  return { base: p.base, over_docs: od, docs_amount: od * p.doc_price, over_sku: os, sku_amount: os * p.sku_price, total: p.base + od * p.doc_price + os * p.sku_price };
}
