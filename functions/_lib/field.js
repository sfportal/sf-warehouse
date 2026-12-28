// Nhận từng phiếu từ màn hiện trường. Điện thoại chỉ gửi phiếu vừa lập nên không đụng dữ liệu người khác,
// gửi lại nhiều lần (mạng yếu, mất phản hồi) vẫn chỉ ra một phiếu nhờ mã uid do điện thoại đặt.
import * as E from './engine.js';
import { pushAudit } from './auth.js';
import { HttpErr } from './admin.js';
import { hash } from './sync.js';

// Việc hiện trường → [loại chứng từ, quyền cần có]. dlv: xác nhận giao phiếu văn phòng đã lập, không tạo phiếu mới.
export const FLOWS = { buy: ['receipts', 'create_receipt'], recv: ['receipts', 'create_receipt'], sell: ['outbounds', 'create_outbound'], use: ['outbounds', 'create_outbound'],
  dlv: ['outbounds', 'create_outbound'], ret: ['returns', 'create_return'], bad: ['disposals', 'create_disposal'] };
const PAY = ['Tiền mặt', 'Chuyển khoản'];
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

/** Tiền đã thu của khách hoặc đã trả người bán tại chỗ: chờ kế toán xác nhận rồi mới thành phiếu thu, phiếu chi. */
function collectOf(c, who) {
  const amount = Math.round(num((c || {}).amount, 'Số tiền') || 0); if (!amount) return null;
  return { amount, method: PAY.includes(c.method) ? c.method : PAY[0], by: who.name, byId: who.id, at: new Date().toISOString() };
}
const fieldTime = (v) => new Date(v && !Number.isNaN(Date.parse(v)) ? v : Date.now()).toISOString();
const list = (v) => { if (!Array.isArray(v) || !v.length || v.length > MAX_LINES) throw new HttpErr(400, 'Phiếu cần từ 1 đến ' + MAX_LINES + ' dòng hàng.'); return v; };
const uidOf = (b) => { const uid = str(b.uid, 60); if (!/^[\w-]{16,60}$/.test(uid)) throw new HttpErr(400, 'Thiếu mã phiếu.'); return uid; };

/** Đọc dòng hàng theo từng việc, chỉ nhận trường đã biết. */
function readLines(flow, src) {
  return list(src.lines).map((l, i) => {
    const n = 'Dòng ' + (i + 1) + ': ', x = { productId: str(l.productId, 60), qty: num(l.qty, n + 'số lượng') };
    if (flow === 'use') return x;
    if (flow === 'ret' || flow === 'bad') return Object.assign(x, { lot: str(l.lot, 80) });
    x.price = num(l.price, n + 'đơn giá');
    if (flow === 'sell') { // LOT in trên bao bì của hàng thật sự giao, để đối chiếu với LOT phần mềm chọn
      const lot = str(l.realLot, 80), exp = date(l.realExp, n + 'hạn dùng');
      if (exp && exp < src.date) throw new HttpErr(400, n + 'lô ' + lot + ' đã hết hạn, không giao cho khách.');
      if (lot) x.realLot = lot; if (exp) x.realExp = exp;
      return x;
    }
    Object.assign(x, { lot: str(l.lot, 80), location: str(l.location, 80), mfgDate: date(l.mfgDate, n + 'ngày sản xuất'), expDate: date(l.expDate, n + 'hạn dùng') });
    if (flow === 'buy') { x.weighs = (Array.isArray(l.weighs) ? l.weighs.slice(0, 500) : []).map((w) => num(w, n + 'số cân') || 0); x.tare = num(l.tare, n + 'trừ bì') || 0; }
    return x;
  });
}

function readDoc(S, b, who) {
  const flow = b.flow, src = b.doc || {};
  if (!isDate(src.date)) throw new HttpErr(400, 'Ngày chứng từ không hợp lệ.');
  const data = { date: src.date, warehouseId: str(src.warehouseId, 60), note: str(src.note, 4000), lines: readLines(flow, src), fieldBy: who.name, fieldAt: fieldTime(src.fieldAt), fieldUser: who.id, fieldFlow: flow, fieldNote: str(src.fieldNote, 2000) };
  if (flow === 'use') {
    const batchNo = str(src.batchNo, 80), receiver = str(src.receiver, 120);
    return Object.assign(data, { customerId: '', outType: 'Internal', refNo: batchNo, batchNo, receiver });
  }
  if (flow === 'bad') return Object.assign(data, { reason: str(src.reason, 500), approver: '' });
  if (flow === 'ret') {
    const o = S.docs.outbounds.find((x) => x.id === src.outboundId);
    if (!o || o.status !== 'POSTED') throw new HttpErr(400, 'Phiếu xuất gốc chưa ghi sổ hoặc không còn. Chọn lại phiếu xuất gốc.');
    return Object.assign(data, { outboundId: o.id, outboundNo: o.no, warehouseId: o.warehouseId, reason: str(src.reason, 500) });
  }
  const sell = flow === 'sell', partyId = b.party ? newParty(S, sell, b.party, who) : str(sell ? src.customerId : src.supplierId, 60);
  data.payMethod = str(src.payMethod, 40);
  const c = flow === 'recv' ? null : collectOf(src.collect, who); if (c) data.collect = c;
  if (sell) return Object.assign(data, { customerId: partyId, outType: 'Sales', refNo: '' });
  Object.assign(data, { supplierId: partyId, invoiceNo: str(src.invoiceNo, 60), invoiceDate: date(src.invoiceDate, 'Ngày hóa đơn'), deliverer: '' });
  if (flow === 'recv') { data.purchaseDoc = 'invoice'; delete data.payMethod; }
  fillLots(S, data);
  return data;
}

/** Bổ sung phiếu nháp do chính mình lập ở hiện trường (giá, hóa đơn…). Văn phòng đã sửa hoặc đã xử lý thì không đè lên. */
function editDraft(S, kind, b, who, uid) {
  const d = S.docs[kind].find((x) => x.id === b.edit);
  if (!d || d.fieldUser !== who.id) throw new HttpErr(400, 'Không tìm thấy phiếu cần bổ sung.');
  if (d.fieldEdit === uid) return { d, duplicate: true };
  if (d.status !== 'DRAFT') throw new HttpErr(400, 'Phiếu ' + d.no + ' đã được gửi duyệt hoặc xử lý, không bổ sung trên điện thoại được nữa.');
  if (b.base && b.base !== hash(d)) throw new HttpErr(400, 'Văn phòng vừa sửa phiếu ' + d.no + '. Bỏ phiếu này rồi mở lại để xem bản mới.');
  const data = readDoc(S, b, who), first = d.fieldAt; delete d.collect; delete d.todo;
  Object.assign(d, data, { fieldEdit: uid, fieldAt: first || data.fieldAt, lines: data.lines.map((l, i) => Object.assign(l, { lineNo: i + 1 })) });
  pushAudit(S, who, 'Bổ sung phiếu', d.no, '', 'Hiện trường · ' + d.lines.length + ' dòng');
  return { d };
}

/** Xác nhận đã giao một phiếu xuất văn phòng lập sẵn. Không đổi số liệu phiếu, chỉ ghi người giao, giờ giao, phần giao thiếu, tiền thu. */
function deliver(S, b, who) {
  const uid = uidOf(b), src = b.doc || {}, d = S.docs.outbounds.find((x) => x.id === src.id);
  if (!d || d.outType !== 'Sales') throw new HttpErr(400, 'Không tìm thấy phiếu xuất cần giao.');
  const out = { id: d.id, no: d.no, kind: 'outbounds', status: d.status };
  const plan = d.delivery || {}; // văn phòng có thể đã ghi xe, tài xế, giờ dự kiến ở mục theo dõi giao hàng
  if (plan.uid === uid) return { ...out, duplicate: true };
  if (plan.at || plan.status === 'done') throw new HttpErr(400, 'Phiếu ' + d.no + ' đã được ' + (plan.by || plan.updatedBy || 'văn phòng') + ' xác nhận giao.');
  if (!['SUBMITTED', 'APPROVED', 'POSTED'].includes(d.status)) throw new HttpErr(400, 'Phiếu ' + d.no + ' đang ở trạng thái không giao được.');
  const lines = [], short = [];
  for (const x of Array.isArray(src.lines) ? src.lines.slice(0, MAX_LINES) : []) {
    const l = d.lines.find((y, i) => (y.lineNo || i + 1) === x.lineNo); if (!l) continue;
    const n = 'Dòng ' + x.lineNo + ': ', qty = num(x.qty, n + 'số lượng giao'), lot = str(x.realLot, 80), exp = date(x.realExp, n + 'hạn dùng');
    if (qty === '' || qty > +l.qty) throw new HttpErr(400, n + 'số lượng giao phải từ 0 đến ' + l.qty + '.');
    if (exp && qty > 0 && exp < String(src.date || '')) throw new HttpErr(400, n + 'lô ' + lot + ' đã hết hạn, không giao cho khách.');
    lines.push(Object.assign({ lineNo: x.lineNo, qty }, lot ? { realLot: lot } : {}));
    if (qty < +l.qty) short.push(x.lineNo);
  }
  const at = fieldTime(src.fieldAt), now = new Date().toISOString();
  d.delivery = { ...plan, uid, by: who.name, byId: who.id, at, savedAt: now, receiver: str(src.receiver, 120), lines, short: short.length,
    status: short.length ? 'issue' : 'done', doneAt: new Date(Date.parse(at) + 7 * 3600e3).toISOString().slice(0, 16), // ô "Thực tế giao" dùng giờ Việt Nam
    note: [plan.note, str(src.note, 1000), short.length ? 'Giao thiếu ' + short.length + ' dòng' : ''].filter(Boolean).join('. '), updatedBy: who.name, updatedAt: now };
  const c = collectOf(src.collect, who); if (c && !d.collect) d.collect = c;
  pushAudit(S, who, 'Xác nhận giao hàng', d.no, '', (short.length ? 'Giao thiếu ' + short.length + ' dòng' : 'Giao đủ') + (c ? ' · thu ' + c.amount.toLocaleString('vi-VN') + ' đ' : ''));
  return { ...out, delivered: true, short: short.length, collected: c ? c.amount : 0 };
}

/** Nhận một việc hiện trường vào S. who = {id, name, role}. Trả về {id, no, kind, status, warn, duplicate}. */
export function addFieldDoc(S, b, who) {
  const F = Object.hasOwn(FLOWS, b.flow) ? FLOWS[b.flow] : null; if (!F) throw new HttpErr(400, 'Loại phiếu không hợp lệ.');
  const kind = F[0], uid = uidOf(b);
  for (const k of Object.keys(E.KIND_INFO)) S.docs[k] = Array.isArray(S.docs[k]) ? S.docs[k] : [];
  for (const k of ['suppliers', 'customers', 'products', 'warehouses']) S[k] = Array.isArray(S[k]) ? S[k] : [];
  if (b.flow === 'dlv') return deliver(S, b, who);
  let d;
  if (b.edit) {
    const r = editDraft(S, kind, b, who, uid); d = r.d;
    if (r.duplicate) return { id: d.id, no: d.no, kind, status: d.status, duplicate: true };
  } else {
    const dup = S.docs[kind].find((x) => x.fieldUid === uid && x.fieldUser === who.id);
    if (dup) return { id: dup.id, no: dup.no, kind, status: dup.status, duplicate: true };
    d = E.createDoc(S, kind, Object.assign(readDoc(S, b, who), { fieldUid: uid }), who.name);
    pushAudit(S, who, 'Tạo chứng từ', d.no, '', 'Hiện trường · ' + d.lines.length + ' dòng');
  }
  let warn = '';
  if (b.quick) d.todo = true; // nhập nhanh tại hiện trường: giữ nháp chờ bổ sung giá, hóa đơn
  else if (b.submit && (S.settings || {}).requireApproval) {
    const errs = E.validateDoc(S, kind, d);
    if (errs.length) warn = 'Phiếu đã lưu nháp nhưng chưa gửi duyệt được: ' + errs[0];
    else {
      d.status = 'SUBMITTED'; d.history.push({ from: 'DRAFT', to: 'SUBMITTED', by: who.name, at: new Date().toISOString(), reason: '' });
      pushAudit(S, who, 'Gửi duyệt', d.no, 'Nháp', 'Chờ duyệt');
    }
  }
  return { id: d.id, no: d.no, kind, status: d.status, warn };
}
