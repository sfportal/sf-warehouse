// Đọc một bộ chứng từ từ dữ liệu kho: tóm tắt cho kế toán xem, dấu nhận biết nội dung, và các mục máy tự kiểm. Thuần phép tính, không đụng database.
import { CAT_LABEL, isBk, isExport as docExport } from '../docreq.js';
export { CAT_LABEL };
export const LOAI = { receipts: 'Mua hàng', costs: 'Chi phí mua vào', outbounds: 'Bán hàng' };
export const SOFT = ['photo', 'delivery']; // thêm ảnh hàng, biên bản giao nhận sau khi đã soát thì không phải soát lại
const CASH = 5000000; // cùng ngưỡng CASH_LIMIT ở public/app/taxrule.js
const has = (v) => String(v ?? '').trim() !== '';
const byId = (list, id) => (id && (list || []).find((x) => x && x.id === id)) || {};
export const lineAmount = (kind, l) => (kind === 'costs' ? (+l.amount || 0) * (l.sign === -1 ? -1 : 1) : Math.round((+l.qty || 0) * (+l.price || 0)));
export const total = (kind, d) => (d.lines || []).reduce((s, l) => s + lineAmount(kind, l), 0);
export function partyOf(state, kind, d) {
  if (kind === 'outbounds') return byId(state.customers, d.customerId);
  if (kind === 'receipts') return byId(state.suppliers, d.supplierId);
  const id = d.supplierId || ((d.lines || []).find((l) => l.supplierId) || {}).supplierId;
  return byId(state.suppliers, id);
}
export const vatNoOf = (d) => d.vatNo || (d.taxInfo || {}).vatNo || (d.exportInfo || {}).vatNo || '';
export const isExport = (state, kind, d) => kind === 'outbounds' && docExport(state, d);
export const findDoc = (state, kind, id) => (Object.hasOwn(LOAI, kind) && ((state.docs || {})[kind] || []).find((d) => d && d.id === id)) || null;
/** Chứng từ gửi soát được: phiếu nhập, chi phí, phiếu xuất bán; không phải phiếu do mẻ sản xuất tự sinh. */
export const canSend = (kind, d) => !!d && !d.prodId && d.status !== 'CANCELLED' && (kind !== 'outbounds' || d.outType === 'Sales') && Object.hasOwn(LOAI, kind);

export function facts(state, kind, d) {
  return { doc_no: d.no || d.id, doc_date: d.date || '', party: partyOf(state, kind, d).name || '', amount: total(kind, d), is_export: isExport(state, kind, d) ? 1 : 0 };
}
/** Mã ngắn của một chuỗi, chỉ để so sánh có đổi hay không (cyrb53). */
export function dau(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
/** Dấu nội dung: đổi hàng, tiền, đối tác, số hóa đơn hoặc giấy tờ thì dấu đổi, bộ đã soát phải soát lại. */
export function fingerprint(kind, d, files) {
  const s = JSON.stringify([d.date, d.supplierId, d.customerId, d.invoiceNo, d.bkNo, d.containerNo, d.refNo, vatNoOf(d), (d.lines || []).map((l) => [l.productId, +l.qty || 0, +l.price || 0, l.type, +l.amount || 0, l.sign]),
    files.filter((f) => !SOFT.includes(f.category)).map((f) => f.id).sort((a, b) => a - b)]);
  return dau(s);
}
export const mask = (v, keep = 4) => { const s = String(v || ''); let n = (s.match(/\d/g) || []).length - keep; return s.replace(/\d/g, (x) => (n-- > 0 ? '•' : x)); };

const paysOf = (state, kind, d) => {
  const type = kind === 'outbounds' ? 'IN' : 'PAY';
  return (state.payments || []).filter((p) => p && p.status !== 'CANCELLED' && (type === 'PAY') === (p.type === 'PAY') && (p.docIds || []).includes(d.id));
};
/** Phần kế toán được xem. Không có giá vốn, lãi, mã nhân sự; CCCD và số tài khoản chỉ còn 4 số cuối. */
export function view(state, kind, d) {
  const p = partyOf(state, kind, d), F = facts(state, kind, d);
  return {
    kind, label: LOAI[kind], no: F.doc_no, date: F.doc_date, amount: F.amount, isExport: !!F.is_export, posted: d.status === 'POSTED',
    party: { name: p.name || '', kind: p.kind || '', tax: p.tax || '', address: p.address || '', idNo: mask(p.idNo), idLen: String(p.idNo || '').replace(/\D/g, '').length, bank: mask(p.bank), area: p.area || '', msvt: p.msvt || '' },
    nums: Object.entries({ 'Hóa đơn': kind === 'outbounds' ? vatNoOf(d) : d.invoiceNo, 'Bảng kê': d.bkNo, 'Hợp đồng': d.refNo, 'Container': d.containerNo, 'Kho': byId(state.warehouses, d.warehouseId).name }).filter(([, v]) => has(v)),
    lines: (d.lines || []).map((l) => { const x = byId(state.products, l.productId); return { name: kind === 'costs' ? l.desc || l.type || '' : x.name || l.productId, unit: l.unit || x.unit || '', vat: x.vat || '', qty: kind === 'costs' ? null : +l.qty || 0, price: kind === 'costs' ? null : +l.price || 0, amount: lineAmount(kind, l) }; }),
    pays: paysOf(state, kind, d).map((x) => ({ no: x.no, date: x.date, amount: +x.amount || 0, method: x.method || '', shared: (x.docIds || []).length > 1 })), note: d.note || '',
  };
}

/** Các mục máy tự kiểm: {k, ok, t: câu hiện cho kế toán, ask: câu nhắc soạn sẵn, cat: nhóm giấy cần bổ sung}. */
export function checks(state, kind, d, files, pre) {
  const out = [], add = (k, ok, t, ask, cat) => out.push({ k, ok: !!ok, t, ...(ok ? {} : { ask, cat: cat || null }) }), p = partyOf(state, kind, d), cats = new Set(files.map((f) => f.category));
  const digits = String(p.idNo || '').replace(/\D/g, '');
  add('gia', !(d.lines || []).some((l) => !(lineAmount(kind, l) > 0) && kind !== 'costs'), 'Mọi dòng hàng có số lượng và đơn giá', 'Có dòng hàng chưa có đơn giá hoặc số lượng. Nhờ bổ sung.');
  if (kind === 'receipts') {
    const bk = isBk(state, d);
    if (bk) {
      add('cccd', digits.length === 12, 'Số căn cước người bán đủ 12 số', digits.length ? `Số căn cước của ${p.name} đang có ${digits.length} số, cần đủ 12 số. Nhờ xem lại bản chụp căn cước rồi sửa ở Nhà cung cấp và bảng kê.` : `Chưa có số căn cước của ${p.name}. Nhờ bổ sung.`);
      add('bk', has(d.bkNo), 'Có số bảng kê mua hàng', 'Phiếu chưa có số bảng kê mua hàng. Nhờ lập bảng kê.', 'invoice');
    } else add('hd', has(d.invoiceNo), 'Có số hóa đơn của bên bán', 'Phiếu chưa có số hóa đơn đầu vào. Nhờ xin hóa đơn của bên bán.', 'invoice');
    add('giay', cats.has('invoice'), bk ? 'Có bản bảng kê hoặc hóa đơn đính kèm' : 'Có bản hóa đơn đính kèm', bk ? 'Chưa thấy bảng kê có chữ ký. Nhờ đính kèm.' : 'Chưa thấy bản hóa đơn. Nhờ đính kèm.', 'invoice');
  }
  if (kind !== 'outbounds') {
    const pays = paysOf(state, kind, d), sum = pays.reduce((s, x) => s + (+x.amount || 0), 0), all = total(kind, d);
    if (kind === 'receipts' && p.id) {
      const day = (state.docs.receipts || []).filter((x) => x && x.supplierId === p.id && x.date === d.date && x.status !== 'CANCELLED').reduce((s, x) => s + total('receipts', x), 0);
      const cash = (state.payments || []).filter((x) => x && x.type === 'PAY' && x.party === 'supplier' && x.partyId === p.id && x.date === d.date && x.status !== 'CANCELLED' && x.method === 'Tiền mặt').reduce((s, x) => s + (+x.amount || 0), 0);
      add('tienmat', !(day >= CASH && cash > 0), 'Mua từ 5 triệu đồng một ngày không trả tiền mặt', `Ngày này mua của ${p.name} ${day.toLocaleString('vi-VN')} đồng nhưng có ${cash.toLocaleString('vi-VN')} đồng trả tiền mặt. Phần tiền mặt có thể không được tính vào chi phí. Nhờ cho biết lý do; lần sau chuyển khoản toàn bộ.`);
    }
    if (pays.length && !pays.some((x) => (x.docIds || []).length > 1)) add('tradu', sum <= all + 1, 'Tiền đã trả không vượt tiền hàng', `Đã trả ${sum.toLocaleString('vi-VN')} đồng, nhiều hơn tiền hàng ${all.toLocaleString('vi-VN')} đồng. Nhờ kiểm tra lại phiếu chi.`);
    if (pays.length) add('unc', cats.has('cash'), 'Có giấy chuyển tiền hoặc phiếu chi đính kèm', 'Chưa thấy giấy chuyển tiền hoặc phiếu chi. Nhờ đính kèm.', 'cash');
    if (kind === 'costs') { add('hd', has(d.invoiceNo), 'Có số hóa đơn', 'Khoản chi chưa có số hóa đơn. Nhờ bổ sung.', 'invoice'); add('giay', cats.has('invoice'), 'Có bản hóa đơn đính kèm', 'Chưa thấy bản hóa đơn. Nhờ đính kèm.', 'invoice'); }
  }
  if (kind === 'outbounds') {
    const ex = isExport(state, kind, d);
    if (ex) {
      add('cont', has(d.containerNo), 'Có số container', 'Phiếu chưa có số container. Nhờ bổ sung.');
      for (const c of ['commercial', 'customs', 'bol', 'phyto']) { const l = CAT_LABEL[c].toLowerCase(); add(c, cats.has(c), 'Có ' + l, `Chưa thấy ${l}. Nhờ đính kèm.`, c); }
    } else add('mst', has(p.tax) || has(p.idNo), 'Khách có mã số thuế hoặc số căn cước', `Khách ${p.name || ''} chưa có mã số thuế hoặc số căn cước. Nhờ bổ sung ở Khách hàng.`);
    if (!pre) { // trước giờ xe chạy chưa cần hóa đơn GTGT của hàng xuất khẩu
      add('hd', has(vatNoOf(d)), 'Có số hóa đơn GTGT bán ra', 'Phiếu chưa có số hóa đơn GTGT. Nhờ lập hóa đơn và ghi số.', 'vat');
      add('giay', cats.has('vat'), 'Có bản hóa đơn GTGT đính kèm', 'Chưa thấy bản hóa đơn GTGT. Nhờ đính kèm.', 'vat');
    }
  }
  return out;
}
