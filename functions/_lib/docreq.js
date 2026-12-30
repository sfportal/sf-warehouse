// Quy tắc hồ sơ bắt buộc và thông tin xuất khẩu, dùng cho REST API và MCP.
// Giữ đồng bộ với public/app/attach.js (reqCats, needCash) và public/app/ops.js (isExport, EXF).

export const CAT_LABEL = {
  contract: 'Hợp đồng mua bán', cash: 'Chứng từ thanh toán tiền mặt', delivery: 'Biên bản giao nhận', invoice: 'Hóa đơn / bảng kê',
  photo: 'Ảnh hàng hóa, phiếu cân', bol: 'Vận đơn', vat: 'Hóa đơn giá trị gia tăng', commercial: 'Hóa đơn thương mại',
  customs: 'Tờ khai hải quan', phyto: 'Giấy kiểm dịch thực vật', co: 'Giấy chứng nhận xuất xứ (C/O)', lab: 'Phiếu kiểm nghiệm', cert: 'Chứng nhận chất lượng, hợp quy',
  count: 'Biên bản kiểm kê', value: 'Biên bản xác định giá trị', decision: 'Quyết định hủy', record: 'Biên bản hủy', other: 'Khác',
};

const CAT_LABEL_INPUT = { contract: 'Hợp đồng / đơn đặt hàng', delivery: 'Phiếu giao hàng / biên bản giao nhận', invoice: 'Hóa đơn GTGT đầu vào',
  vat: 'Hóa đơn GTGT bán ra', photo: 'Ảnh hàng hóa, nhãn mác', bol: 'Phiếu gửi hàng, vận chuyển' };
const CAT_LABEL_FMCG = { ...CAT_LABEL_INPUT, cert: 'Chứng nhận chất lượng, công bố sản phẩm' };
/** Nhãn nhóm tệp theo ngành của doanh nghiệp. */
export const catLabel = (S, c) => (isTrade(S) && (bizType(S) === 'fmcg' ? CAT_LABEL_FMCG : CAT_LABEL_INPUT)[c]) || CAT_LABEL[c] || c;

// [khóa, nhãn, bắt buộc]
export const EXPORT_FIELDS = [
  ['msvt', 'Mã số vùng trồng (MSVT)', 1], ['packCode', 'Mã cơ sở đóng gói (CSĐG)', 1], ['destCountry', 'Nước nhập khẩu', 0],
  ['contractNo', 'Số hợp đồng ngoại thương', 1], ['incoterms', 'Điều kiện giao hàng (Incoterms)', 0], ['borderGate', 'Cửa khẩu / cảng xuất', 0],
  ['customsNo', 'Số tờ khai hải quan', 1], ['customsDate', 'Ngày thông quan', 0], ['bolNo', 'Số vận đơn / booking', 1], ['phytoNo', 'Số giấy kiểm dịch thực vật', 1],
  ['coNo', 'Số C/O', 0], ['invoiceNo', 'Số hóa đơn thương mại', 1], ['vatNo', 'Số hóa đơn GTGT (thuế 0%)', 1], ['vatDate', 'Ngày lập hóa đơn GTGT', 0], ['labNo', 'Số phiếu kiểm nghiệm', 0],
];
export const INCOTERMS = ['EXW', 'FCA', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'];

const NO_INVOICE_KINDS = ['Nhà vườn', 'Lái cá nhân', 'Thành viên HTX'];
const LEGAL_RE = /^(c[oô]ng\s*ty|cty|htx|h[ợo]p\s*t[áa]c\s*x[ãa]|dntn|doanh\s*nghi[ệe]p|chi\s*nh[áa]nh|t[ổo]ng\s*c[ôo]ng\s*ty)(?=\s|$)/i;
export function supIsPerson(s) {
  if (!s) return false; if (s.kind) return NO_INVOICE_KINDS.includes(s.kind);
  if (LEGAL_RE.test(String(s.name || '').trim())) return false; if (/^\d{10}(-\d{3})?$/.test(String(s.tax || '').trim())) return false; return !!s.idNo;
}
const sup = (S, id) => (S.suppliers || []).find((x) => x.id === id);
const cus = (S, id) => (S.customers || []).find((x) => x.id === id);
export const isBk = (S, d) => (d.purchaseDoc ? d.purchaseDoc === 'bk02' : supIsPerson(sup(S, d.supplierId)));
/** Ngành của doanh nghiệp (S.settings.bizType): 'input' vật tư nông nghiệp, 'fmcg' hàng tiêu dùng nhanh, mặc định 'fresh' nông sản tươi. */
export const bizType = (S) => { const t = ((S && S.settings) || {}).bizType; return t === 'input' || t === 'fmcg' ? t : 'fresh'; };
/** Ngành mua bán có hóa đơn GTGT (input, fmcg): không Bảng kê 02, không xuất khẩu. */
export const isTrade = (S) => bizType(S) !== 'fresh';
export const isExport = (S, o) => !isTrade(S) && !!o && o.outType === 'Sales' && ((cus(S, o.customerId) || {}).kind === 'Xuất khẩu' || !!o.containerNo);

function needCash(S, d) {
  const ps = (S.payments || []).filter((p) => p.type === 'PAY' && p.status !== 'CANCELLED' && (p.docIds || []).includes(d.id));
  if (ps.length) return ps.some((p) => p.method === 'Tiền mặt');
  return isBk(S, d);
}
const DISPOSAL_FROM = '2026-12-28'; // phiếu hủy lập trước ngày này không bị nhắc thiếu giấy tờ
/** Nhóm tệp bắt buộc của một chứng từ. */
export function reqCats(S, kind, d) {
  if (!d || d.status === 'CANCELLED') return [];
  if (kind === 'disposals') return String(d.createdAt || '') < DISPOSAL_FROM ? [] : ['count', 'value', 'decision', 'record'];
  if (isTrade(S)) {
    if (kind === 'receipts') { const r = ['invoice', 'delivery']; if (needCash(S, d)) r.push('cash'); return r; }
    if (kind === 'outbounds') return d.outType === 'Sales' ? ['delivery', 'vat'] : [];
    return [];
  }
  if (kind === 'receipts') { const r = ['contract', 'delivery', 'invoice']; if (needCash(S, d)) r.splice(1, 0, 'cash'); return r; }
  if (kind === 'outbounds') { if (d.outType !== 'Sales') return []; const r = ['contract', 'bol', 'delivery', 'vat']; if (isExport(S, d)) r.push('commercial', 'customs', 'phyto'); return r; }
  return [];
}

/** Nhà cung cấp của các LOT nguồn (theo phân bổ FIFO) của phiếu xuất, dò qua cả lô chuyển mã và mẻ sản xuất; cần S đã rebuild (allocs). */
export function sourceSuppliers(S, o, allocs) {
  const ids = new Set(), seen = new Set(), all = allocs || [];
  const walk = (src, key, layerId) => {
    const r = S.docs.receipts.find((x) => x.id === src); if (r) { if (r.supplierId) ids.add(r.supplierId); return; }
    const L = (((S.derived || {})[key] || {}).layers || []).find((x) => x.id === layerId); if (!L || seen.has(key + '|' + layerId)) return;
    seen.add(key + '|' + layerId);
    if (L.fromLayer) { const F = S.derived[key].layers.find((x) => x.id === L.fromLayer); if (F) walk(F.docId, key, F.id); }
    else if (L.prodId && !seen.has(L.prodId)) { seen.add(L.prodId); all.filter((a) => a.prodId === L.prodId && a.qty - (+a.returnedQty || 0) > 1e-9).forEach(from); }
  }, from = (a) => walk(a.srcId, a.productId + '|' + a.warehouseId, a.layerId);
  all.filter((a) => a.outboundId === o.id).forEach(from);
  return [...ids].map((id) => sup(S, id)).filter(Boolean);
}
/** Thông tin xuất khẩu đã ghi, bổ sung gợi ý MSVT / CSĐG như ứng dụng web. */
export function exportInfo(S, o, allocs) {
  const v = { ...(o.exportInfo || {}) }; delete v.by; delete v.at;
  const ss = sourceSuppliers(S, o, allocs), auto = [];
  if (!String(v.msvt || '').trim()) { const m = [...new Set(ss.flatMap((s) => String(s.msvt || '').split(',').map((x) => x.trim()).filter(Boolean)))].join(', '); if (m) { v.msvt = m; auto.push('msvt'); } }
  if (!String(v.packCode || '').trim()) { const p = String((S.settings || {}).csdgCode || '').trim() || [...new Set(ss.map((s) => String(s.csdg || '').trim()).filter(Boolean))].join(', '); if (p) { v.packCode = p; auto.push('packCode'); } }
  return { values: v, autoFilled: auto, missing: EXPORT_FIELDS.filter((f) => f[2] && !String(v[f[0]] || '').trim()).map((f) => f[0]),
    updatedBy: (o.exportInfo || {}).by, updatedAt: (o.exportInfo || {}).at };
}
