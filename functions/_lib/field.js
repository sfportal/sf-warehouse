// Nhận từng phiếu từ màn hiện trường. Điện thoại chỉ gửi phiếu vừa lập nên không đụng dữ liệu người khác,
// gửi lại nhiều lần (mạng yếu, mất phản hồi) vẫn chỉ ra một phiếu nhờ mã uid do điện thoại đặt.
import * as E from './engine.js';
import { pushAudit } from './auth.js';
import { HttpErr } from './admin.js';

export const FLOWS = { buy: ['receipts', 'create_receipt'], recv: ['receipts', 'create_receipt'], sell: ['outbounds', 'create_outbound'] };
const MAX_LINES = 200;
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !Number.isNaN(Date.parse(s));
const date = (v, label) => { if (v == null || v === '') return ''; if (!isDate(v)) throw new HttpErr(400, label + ' không hợp lệ.'); return v; };
const num = (v, label) => { if (v == null || v === '') return ''; const n = +v; if (!Number.isFinite(n) || n < 0 || n > 1e13) throw new HttpErr(400, label + ' không hợp lệ.'); return n; };

function newParty(S, sell, p, who) {
  const name = str(p.name, 200); if (!name) throw new HttpErr(400, 'Nhập họ tên người bán hoặc khách hàng.');
  const list = sell ? S.customers : S.suppliers, pre = sell ? 'C' : 'S';
  let mx = 0; for (const x of list) { const m = new RegExp('^' + pre + '(\\d+)$').exec(String(x.code || '')); if (m) mx = Math.max(mx, +m[1]); }
  let code; do { mx++; code = pre + String(mx).padStart(3, '0'); } while (list.some((x) => x.code === code));
  const o = { id: E.nextId(S, pre), code, name, phone: str(p.phone, 30), kind: str(p.kind, 60), address: str(p.address, 300), status: 'Active', createdBy: who.name, createdAt: new Date().toISOString() };
  if (!sell) o.idNo = str(p.idNo, 30);
  list.push(o);
  pushAudit(S, who, 'Tạo ' + (sell ? 'khách hàng' : 'nhà cung cấp') + ' (hiện trường)', code, '', name);
  return o.id;
}

/** LOT để trống thì tự sinh theo mã người bán và ngày, không trùng LOT đã có. */
function fillLots(S, d) {
  const used = new Set(['receipts', 'openings'].flatMap((k) => (S.docs[k] || []).flatMap((r) => (r.lines || []).map((l) => l.lot))));
  const sup = S.suppliers.find((x) => x.id === d.supplierId) || {};
  const pre = String(sup.code || 'LOT').replace(/[^\w-]/g, '') + '-' + d.date.slice(2).replace(/-/g, '');
  let n = 1;
  for (const l of d.lines) { if (l.lot) continue; let c; do { c = pre + '-' + String(n++).padStart(2, '0'); } while (used.has(c)); used.add(c); l.lot = c; }
}

/** Thêm một phiếu hiện trường vào S. who = {id, name, role}. Trả về {id, no, kind, status, warn, duplicate}. */
export function addFieldDoc(S, b, who) {
  const F = FLOWS[b.flow]; if (!F) throw new HttpErr(400, 'Loại phiếu không hợp lệ.');
  const [kind] = F, sell = kind === 'outbounds', src = b.doc || {};
  const uid = str(b.uid, 60); if (!/^[\w-]{16,60}$/.test(uid)) throw new HttpErr(400, 'Thiếu mã phiếu.');
  for (const k of Object.keys(E.KIND_INFO)) S.docs[k] = Array.isArray(S.docs[k]) ? S.docs[k] : [];
  for (const k of ['suppliers', 'customers', 'products', 'warehouses']) S[k] = Array.isArray(S[k]) ? S[k] : [];
  const dup = S.docs[kind].find((d) => d.fieldUid === uid && d.fieldUser === who.id);
  if (dup) return { id: dup.id, no: dup.no, kind, status: dup.status, duplicate: true };
  if (!isDate(src.date)) throw new HttpErr(400, 'Ngày chứng từ không hợp lệ.');
  if (!Array.isArray(src.lines) || !src.lines.length || src.lines.length > MAX_LINES) throw new HttpErr(400, 'Phiếu cần từ 1 đến ' + MAX_LINES + ' dòng hàng.');
  const lines = src.lines.map((l, i) => {
    const n = 'Dòng ' + (i + 1) + ': ', x = { productId: str(l.productId, 60), qty: num(l.qty, n + 'số lượng'), price: num(l.price, n + 'đơn giá') };
    if (sell) return x;
    Object.assign(x, { lot: str(l.lot, 80), location: str(l.location, 80), mfgDate: date(l.mfgDate, n + 'ngày sản xuất'), expDate: date(l.expDate, n + 'hạn dùng') });
    if (b.flow === 'buy') { x.weighs = (Array.isArray(l.weighs) ? l.weighs.slice(0, 500) : []).map((w) => num(w, n + 'số cân') || 0); x.tare = num(l.tare, n + 'trừ bì') || 0; }
    return x;
  });
  const data = { date: src.date, warehouseId: str(src.warehouseId, 60), note: str(src.note, 4000), lines, fieldBy: who.name, fieldAt: src.fieldAt && !Number.isNaN(Date.parse(src.fieldAt)) ? new Date(src.fieldAt).toISOString() : new Date().toISOString(), fieldUid: uid, fieldUser: who.id };
  const partyId = b.party ? newParty(S, sell, b.party, who) : str(sell ? src.customerId : src.supplierId, 60);
  if (sell) Object.assign(data, { customerId: partyId, outType: 'Sales', refNo: '' });
  else {
    Object.assign(data, { supplierId: partyId, invoiceNo: str(src.invoiceNo, 60), invoiceDate: date(src.invoiceDate, 'Ngày hóa đơn'), deliverer: '' });
    if (b.flow === 'recv') data.purchaseDoc = 'invoice'; else data.payMethod = str(src.payMethod, 40);
    fillLots(S, data);
  }
  const d = E.createDoc(S, kind, data, who.name);
  pushAudit(S, who, 'Tạo chứng từ', d.no, '', 'Hiện trường · ' + lines.length + ' dòng');
  let warn = '';
  if (b.submit && (S.settings || {}).requireApproval) {
    const errs = E.validateDoc(S, kind, d);
    if (errs.length) warn = 'Phiếu đã lưu nháp nhưng chưa gửi duyệt được: ' + errs[0];
    else {
      d.status = 'SUBMITTED'; d.history.push({ from: 'DRAFT', to: 'SUBMITTED', by: who.name, at: new Date().toISOString(), reason: '' });
      pushAudit(S, who, 'Gửi duyệt', d.no, 'Nháp', 'Chờ duyệt');
    }
  }
  return { id: d.id, no: d.no, kind, status: d.status, warn };
}
