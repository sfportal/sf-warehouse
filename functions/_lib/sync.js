// Lưu từng phần: trình duyệt chỉ gửi bản ghi vừa đổi, máy chủ ghép vào dữ liệu mới nhất và đối chiếu quyền.
//   applyPatch  ghép bản vá; bản ghi bị người khác sửa trước thì trả về danh sách trùng, không ghi đè.
//   permProblem so dữ liệu cũ với mới, từng thay đổi phải khớp quyền; phiếu đã ghi sổ chỉ được đảo.
//   viewFor     phần dữ liệu mỗi vai trò được nhận.
import { DOC_KINDS } from './store.js';
import { validateDoc, docPairs, replay, errMsg, pk, KIND_INFO, reverseBlockers, prodCalc } from './engine.js';

export const LISTS = ['products', 'warehouses', 'suppliers', 'customers', 'locations', 'users', 'payments', 'counts', 'productions', 'dossiers', 'recipes'];
export const MAPS = ['settings', 'roles', 'bankMarks', 'taxBook'];
export const SETS = ['categories', 'units'];
export const CREATE_PERM = { receipts: 'create_receipt', costs: 'create_cost', outbounds: 'create_outbound', returns: 'create_return', disposals: 'create_disposal', adjustments: 'create_adjust', openings: 'create_opening' };
const LABEL = { products: 'sản phẩm', warehouses: 'kho', suppliers: 'nhà cung cấp', customers: 'khách hàng', locations: 'vị trí kho', users: 'người dùng', payments: 'phiếu thu chi', settings: 'cấu hình', roles: 'phân quyền', bankMarks: 'đối chiếu ngân hàng', counts: 'phiếu kiểm kê', productions: 'phiếu sản xuất', recipes: 'công thức sản xuất', dossiers: 'giấy tờ', taxBook: 'số liệu thuế', categories: 'nhóm sản phẩm', units: 'đơn vị tính' };
const BAD_KEY = /^(__proto__|constructor|prototype)$/;

// So sánh JSON không phụ thuộc thứ tự khóa. public/app/sync.js dùng đúng hai hàm này.
export const canon = (v) => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}'
  : JSON.stringify(v === undefined ? null : v);
export function hash(v) {
  const s = canon(v); let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const same = (a, b) => canon(a) === canon(b);
// Form văn phòng đổi ô trống thành '' và số thành chuỗi: không tính là sửa.
const soft = (v) => Array.isArray(v) ? v.map(soft) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '' && x !== null && x !== undefined).map(([k, x]) => [k, soft(x)])) : typeof v === 'number' ? String(v) : v;
const sameSoft = (a, b) => canon(soft(a === '' ? null : a)) === canon(soft(b === '' ? null : b));
const isDoc = (c) => DOC_KINDS.includes(c);
const listOf = (S, c) => (isDoc(c) ? S.docs[c] : (S[c] = Array.isArray(S[c]) ? S[c] : []));

/* ---------- Phần dữ liệu mỗi vai trò được nhận ---------- */
export function scopeOf(perms) {
  const has = (...p) => p.some((x) => perms.includes(x));
  const wide = has('*', 'settings', 'audit', 'approve', 'post', 'reverse', 'debt'), viewer = !wide && !perms.length;
  const field = !wide && has('field');
  return { wide, viewer, field,
    pay: wide || viewer, audit: has('*', 'audit'), logs: wide,
    buys: wide || has('create_receipt', 'create_cost'), sells: wide || has('create_outbound', 'create_return'), master: wide || has('master'), stock: wide || has('create_adjust', 'create_disposal', 'produce'), recipe: wide || viewer || (!field && has('create_adjust', 'produce', 'create_cost')), users: has('*', 'settings') };
}
const mine = (d, user) => !!user && ((d.fieldUser && d.fieldUser === user.id) || (d.createdBy && d.createdBy === user.name));
const pick = (o, keys) => { const r = {}; for (const k of keys) if (o[k] !== undefined) r[k] = o[k]; return r; };
const LINE_STOCK = ['lineNo', 'productId', 'unit', 'lot', 'qty', 'location', 'mfgDate', 'expDate', 'originalDate', 'receiptDate', 'type', 'newLot', 'newDate', 'pickLot'];
const OUT_READY = ['SUBMITTED', 'APPROVED', 'POSTED'];
const cutDoc = (d) => Object.assign(pick(d, ['id', 'no', 'seq', 'date', 'status', 'warehouseId', 'outboundId', 'outType', 'reversed', 'prodId']),
  { lines: (d.lines || []).map((l) => pick(l, LINE_STOCK)), _cut: 1 });

/** Vai trò xem được số giấy tờ của người bán: cùng điều kiện với danh mục Nhà cung cấp. */
const seesSeller = (s) => s.wide || (!s.viewer && !s.field && (s.master || s.buys));

/** Bản ghi như vai trò này được thấy; null nếu không được nhận. */
export function viewRecord(c, r, scope, user) {
  if (!r || typeof r !== 'object') return r;
  if (isDoc(c)) {
    if (!scope.field || mine(r, user)) return r;
    if (c === 'costs') return null;
    if (c === 'outbounds' && scope.sells && r.outType === 'Sales' && OUT_READY.includes(r.status)) return Object.assign(cutDoc(r), pick(r, ['customerId', 'refNo']), // phiếu chờ giao: thêm khách, tổng tiền phải thu
      { due: Math.round((r.lines || []).reduce((t, l) => t + (+l.qty || 0) * (+l.price || 0), 0)) }, r.delivery ? { delivery: pick(r.delivery, ['by', 'byId', 'at', 'short', 'status', 'planAt']) } : {}, r.collect ? { collect: pick(r.collect, ['amount']) } : {});
    return r.status === 'POSTED' ? cutDoc(r) : null; // phiếu của người khác: chỉ phần cần để tính tồn
  }
  if (c === 'payments' || c === 'bankMarks' || c === 'taxBook') return scope.pay ? r : null;
  if (c === 'counts') return scope.stock || scope.viewer ? r : null;
  if (c === 'productions') return scope.field ? Object.assign(pick(r, ['id', 'no', 'date', 'warehouseId', 'status', 'createdBy']), { outs: (r.outs || []).map((o) => pick(o, ['productId', 'qty'])), _cut: 1 }) : scope.recipe || !r.std ? r : (({ std, plan, extras, ...x }) => Object.assign(x, { _cut: 1 }))(r); // công thức là bí quyết: vai trò không làm sản xuất thì không nhận
  if (c === 'recipes') return scope.recipe ? r : null;
  // Giấy tờ người bán (CCCD, sổ đất): vai trò không xem được giấy tờ ở danh mục Nhà cung cấp thì chỉ biết có giấy, còn hạn hay không.
  if (c === 'dossiers') return scope.field ? null : r.scope === 'supplier' && !seesSeller(scope) ? Object.assign(pick(r, ['id', 'scope', 'refId', 'type', 'issued', 'expires', 'na', 'replaced', 'createdAt']), { _cut: 1 }) : r;
  if (c === 'users') { const u = Object.assign({}, r); delete u.passHash; return scope.wide ? u : pick(u, ['id', 'name', 'title', 'role', 'status', 'virtual']); }
  if (c === 'suppliers' || c === 'customers') {
    if (scope.wide) return r;
    if (scope.field) {
      if (c === 'customers' ? !scope.sells : !scope.buys) return null;
      return Object.assign(pick(r, ['id', 'code', 'name', 'kind', 'phone', 'address', 'status', 'member', 'createdBy']), r.idNo ? { idNo: '•••' + String(r.idNo).slice(-3) } : {}, { _cut: 1 });
    }
    if (!scope.viewer && (scope.master || (c === 'customers' ? scope.sells : scope.buys))) return r;
    const x = Object.assign({}, r, { _cut: 1 }); delete x.idNo; delete x.bank; delete x.landDoc; return x;
  }
  return r;
}

const OPTIONAL = ['payments', 'counts', 'productions', 'dossiers', 'recipes']; // dữ liệu cũ chưa có thì không thêm danh sách rỗng
export function viewFor(state, perms, user) {
  const scope = scopeOf(perms), s = Object.assign({}, state, { docs: {} });
  const cut = (c, list) => (list || []).map((r) => viewRecord(c, r, scope, user)).filter((r) => r !== null);
  for (const k of DOC_KINDS) s.docs[k] = cut(k, state.docs[k]);
  for (const k of LISTS) if (!OPTIONAL.includes(k) || Array.isArray(state[k])) s[k] = cut(k, state[k]);
  if (!scope.pay) { s.bankMarks = {}; s.taxBook = {}; }
  if (!scope.audit) s.audit = [];
  if (!scope.logs) s.recalcLogs = [];
  s.derived = {};
  return s;
}

export const DOSSIER_PERM = ['*', 'settings', 'master', 'approve', 'post', 'debt'];
/** Giấy của lô, của mẻ do kho, xưởng tự nộp (trừ quyết định xuất xưởng). */
const batchPaper = (d, perms) => ['lot', 'batch'].includes(d.scope) && d.type !== 'xuatxuong' && ['*', 'produce', 'create_adjust'].some((p) => perms.includes(p));
/** Phiếu xét nghiệm của container: người lập phiếu xuất ghi được. */
const orderPaper = (d, perms) => d.scope === 'order' && ['*', 'create_outbound'].some((p) => perms.includes(p));
/** Vai trò này có được xem tệp đính kèm của chứng từ không. */
export function seesFiles(kind, doc, perms, user) {
  const s = scopeOf(perms);
  if (s.wide) return true;
  if (kind === 'dossiers') return !s.field && !!doc && (doc.scope !== 'supplier' || seesSeller(s));
  if (s.viewer) return true;
  if (s.field) return !!doc && mine(doc, user);
  if (kind === 'receipts' || kind === 'costs') return s.buys;
  if (kind === 'outbounds' || kind === 'returns') return s.sells;
  return s.master || perms.includes(CREATE_PERM[kind]);
}
export function editsFiles(kind, doc, perms, user) {
  if (kind === 'dossiers') return !!doc && (DOSSIER_PERM.some((p) => perms.includes(p)) || batchPaper(doc, perms) || orderPaper(doc, perms));
  const gave = !!(doc && doc.delivery && user && doc.delivery.byId === user.id); // người giao đính ảnh phiếu giao, không xem được tệp khác của phiếu
  return perms.includes('*') || ((gave || seesFiles(kind, doc, perms, user)) && ['approve', 'post', CREATE_PERM[kind]].some((p) => perms.includes(p)));
}

/* ---------- Ghép bản vá ---------- */
// Trùng số: lấy số kế tiếp cùng tiền tố.
function nextNo(taken, no) {
  const m = /^(.*?)(\d+)$/.exec(String(no)) || [null, String(no) + '-', '1'];
  let n = 0; for (const t of taken) { const x = String(t); if (x.startsWith(m[1]) && /^\d+$/.test(x.slice(m[1].length))) n = Math.max(n, +x.slice(m[1].length)); }
  return m[1] + String(n + 1).padStart(m[2].length, '0');
}
const NUMBERED = ['payments', 'counts', 'productions', 'recipes'];
const okId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 120 && !BAD_KEY.test(id);

/**
 * patch = { up: [{c, id, r, was: [mã băm]}], del: [{c, id, was}], sets: {categories: {add, del}} }
 * was: mã băm của bản ghi mà trình duyệt đã dựa vào để sửa (rỗng = bản ghi mới).
 * Trả { bad } khi dữ liệu sai, { conflicts } khi có người sửa trước, hoặc { next, touched, renamed }.
 */
export function applyPatch(cur, patch, { perms, user }) {
  const scope = scopeOf(perms), next = clone(cur), conflicts = [], touched = [], renamed = [];
  const up = Array.isArray(patch.up) ? patch.up : [], del = Array.isArray(patch.del) ? patch.del : [];
  if (up.length + del.length > 20000) return { bad: 'Quá nhiều thay đổi trong một lần lưu.' };
  next.meta = Object.assign({ seq: 0, counters: {}, idn: 0 }, next.meta);
  const now = (c, id, o) => conflicts.push({ c, id, now: o === undefined ? null : viewRecord(c, o, scope, user) });
  const index = new Map(), at = (c) => { if (!index.has(c)) index.set(c, new Map(listOf(next, c).filter(Boolean).map((x) => [x.id, x]))); return index.get(c); };

  for (const x of up) {
    if (!x || !okId(x.id)) return { bad: 'Dữ liệu gửi lên không hợp lệ.' };
    const { c, id } = x, was = Array.isArray(x.was) ? x.was : [];
    if (MAPS.includes(c)) {
      const m = next[c] = next[c] && typeof next[c] === 'object' ? next[c] : {}, o = Object.hasOwn(m, id) ? m[id] : undefined;
      if (o !== undefined && same(o, x.r)) continue;
      if (o === undefined ? was.length : !was.includes(hash(o))) { now(c, id, o); continue; }
      m[id] = clone(x.r); touched.push([c, id]); continue;
    }
    if (!isDoc(c) && !LISTS.includes(c)) return { bad: 'Không có mục ' + String(c).slice(0, 40) + '.' };
    if (!x.r || typeof x.r !== 'object' || x.r.id !== id || Object.keys(x.r).some((k) => BAD_KEY.test(k))) return { bad: 'Dữ liệu gửi lên không hợp lệ.' };
    if ((isDoc(c) || c === 'counts') && !(Array.isArray(x.r.lines) && x.r.lines.every((l) => l && typeof l === 'object'))) return { bad: 'Chứng từ thiếu dòng chi tiết.' };
    const o = at(c).get(id), r = clone(x.r); delete r._cut;
    if (!o && /[<>"'&\s]/.test(id)) return { bad: 'Dữ liệu gửi lên không hợp lệ.' }; // mã bản ghi được viết thẳng vào liên kết, nút bấm
    if (!o) {
      if (was.length) { now(c, id); continue; } // bản ghi đã bị người khác xóa
      const nk = isDoc(c) || NUMBERED.includes(c) ? 'no' : c === 'users' || c === 'dossiers' ? null : 'code', key = (y) => (c === 'locations' ? y.warehouseId + '|' : '') + String(y[nk] || '').trim().toLowerCase();
      if (nk && r[nk] && listOf(next, c).some((y) => y && key(y) === key(r))) { const old = r[nk]; r[nk] = nextNo(listOf(next, c).map((y) => y[nk] || ''), old); renamed.push({ c, id, from: old, to: r[nk] }); }
      if (isDoc(c)) r.seq = ++next.meta.seq;
      if ((isDoc(c) || NUMBERED.includes(c) || c === 'dossiers') && !perms.includes('*')) r.createdBy = user.name;
      listOf(next, c).push(r); at(c).set(id, r); touched.push([c, id]); continue;
    }
    const v = viewRecord(c, o, scope, user);
    if (!v) return { bad: 'Bạn không có quyền sửa ' + (LABEL[c] || 'chứng từ') + ' này.' };
    const seen = clone(v); delete seen._cut;
    if (same(seen, r)) continue;
    // Gửi lại lần tạo đã tới máy chủ nhưng mất phản hồi: bản ghi do chính người này tạo.
    const resend = !was.length && mine(o, user);
    if (!resend && !was.includes(hash(v))) { now(c, id, o); continue; }
    for (const k of new Set([...Object.keys(seen), ...Object.keys(r)])) {
      if (resend && (k === 'no' || k === 'code' || k === 'seq' || k === 'createdBy')) continue;
      if (!same(seen[k], r[k])) { if (r[k] === undefined) delete o[k]; else o[k] = r[k]; }
    }
    touched.push([c, id]);
  }
  for (const x of del) {
    if (!x || !okId(x.id)) return { bad: 'Dữ liệu gửi lên không hợp lệ.' };
    const { c, id } = x, was = Array.isArray(x.was) ? x.was : [];
    if (MAPS.includes(c)) { const m = next[c] || {}; if (!Object.hasOwn(m, id)) continue; if (!was.includes(hash(m[id]))) { now(c, id, m[id]); continue; } delete m[id]; continue; }
    if (!isDoc(c) && !LISTS.includes(c)) return { bad: 'Không có mục ' + String(c).slice(0, 40) + '.' };
    const o = at(c).get(id); if (!o) continue;
    if (!was.includes(hash(viewRecord(c, o, scope, user)))) { now(c, id, o); continue; }
    const L = listOf(next, c); L.splice(L.indexOf(o), 1); at(c).delete(id);
  }
  for (const c of SETS) {
    const p = (patch.sets || {})[c]; if (!p) continue;
    const str = (a) => (Array.isArray(a) ? a : []).filter((v) => typeof v === 'string' && v.trim() && v.length <= 200), L = Array.isArray(next[c]) ? next[c] : [];
    next[c] = [...new Set(L.filter((v) => !str(p.del).includes(v)).concat(str(p.add)))];
  }
  if (conflicts.length) return { conflicts };
  const idn = +((patch.meta || {}).idn) || 0; if (idn > next.meta.idn && idn < 1e9) next.meta.idn = idn;
  for (const [k, n] of Object.entries((patch.meta || {}).counters || {})) if (isDoc(k) && +n > (+next.meta.counters[k] || 0) && +n < 1e9) next.meta.counters[k] = +n;
  return { next, touched, renamed };
}

/* ---------- Đối chiếu quyền ---------- */
const byId = (a) => new Map((a || []).filter((x) => x && x.id).map((x) => [x.id, x]));
const STATUS_KEYS = ['status', 'history', 'postedAt', 'postedBy', 'reversed', 'reversedAt', 'reversedBy', 'reverseReason', 'returnReason'];
const LOGISTICS = ['delivery', 'exportInfo', 'compliance', 'taxInfo', 'lotCheck']; // cập nhật được cả khi phiếu đã ghi sổ
const AUTO = ['purchaseDoc', 'pdAuto', 'pdFor']; // form tự điền khi mở phiếu
const PAY_LATER = ['status', 'cancelledBy', 'cancelledAt', 'cancelReason'];
const changedKeys = (a, b, eq = same) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !eq(a[k], b[k]));

/* Phiếu kiểm kê: đếm và giải trình (DRAFT) → chờ duyệt (SUBMITTED) → đã duyệt (APPROVED). Duyệt xong mới lập phiếu điều chỉnh, phiếu hủy.
 * Hai loại phiếu đó vẫn đi qua các bước duyệt, ghi sổ như mọi chứng từ, nên phiếu kiểm kê không tự làm đổi tồn kho. */
const COUNT_FLOW = { DRAFT: ['SUBMITTED'], SUBMITTED: ['APPROVED', 'DRAFT'], APPROVED: ['DRAFT'] };
const COUNT_AUTO = ['status', 'submittedBy', 'submittedAt', 'approvedBy', 'approvedAt'], COUNT_LINK = ['adjId', 'dispId'];
// Trình duyệt tự bổ sung ô trọng lượng cho sản phẩm khai kiểu cũ khi mở (ensureProducts): không tính là sửa.
const formKey = (o, x, k) => (k === 'weightUnit' && o[k] === undefined && x[k] === 'Kg') || (['weightKg', 'weightVal'].includes(k) && o[k] === undefined && sameSoft(x[k], o.weightKg ?? o.conversion)) || (k === 'conversion' && x[k] === undefined);
const VAT_KEYS = ['vat', 'vatNext', 'vatFrom', 'vatBy'];
function countProblem(cur, next, can) {
  const A = byId(cur.counts), B = byId(next.counts), make = can('create_adjust', 'create_disposal');
  const no = (t) => 'Bạn không có quyền ' + t + '.', num = (v) => v === null || v === '' || v === undefined || (Number.isFinite(+v) && +v >= 0);
  for (const [id, d] of B) {
    const o = A.get(id), n = d.no || id; if (o && same(o, d)) continue;
    if (!COUNT_FLOW[d.status]) return 'Trạng thái phiếu kiểm kê không hợp lệ.';
    if (!d.lines.every((l) => l.productId && l.lot && num(l.counted) && Number.isFinite(+l.book))) return 'Phiếu kiểm kê ' + n + ' có dòng không hợp lệ.';
    if (!o) { if (!make) return no('lập phiếu kiểm kê'); if (d.status === 'APPROVED') return 'Phiếu kiểm kê mới phải qua bước duyệt.'; continue; }
    const body = changedKeys(o, d, sameSoft).filter((x) => !COUNT_AUTO.includes(x) && !COUNT_LINK.includes(x)), link = COUNT_LINK.some((x) => !same(o[x], d[x]));
    if (body.length && !make) return no('sửa phiếu kiểm kê ' + n);
    if (body.length && o.status !== 'DRAFT') return 'Phiếu kiểm kê ' + n + ' đã gửi duyệt, không sửa được. Hãy trả về bước đếm.';
    if (link && (!make || o.status !== 'APPROVED')) return 'Phiếu kiểm kê ' + n + ' chưa duyệt, chưa lập phiếu xử lý được.';
    if (o.status === d.status) { if (COUNT_AUTO.some((x) => !same(o[x], d[x]))) return 'Không sửa được lịch sử của phiếu kiểm kê ' + n + '.'; continue; }
    if (!COUNT_FLOW[o.status].includes(d.status)) return 'Phiếu kiểm kê ' + n + ' không chuyển được sang bước này.';
    if (d.status === 'APPROVED' && !can('approve')) return no('duyệt phiếu kiểm kê ' + n);
    if (d.status === 'DRAFT') { if (!can('approve') && !(make && o.status === 'SUBMITTED')) return no('trả phiếu kiểm kê ' + n + ' về bước đếm'); if (o.adjId || o.dispId) return 'Phiếu kiểm kê ' + n + ' đã lập phiếu xử lý, không trả về được.'; }
    if (d.status !== 'DRAFT' && d.lines.some((l) => l.counted === '' || l.counted == null || (+l.counted !== +l.book && !l.cause))) return 'Phiếu kiểm kê ' + n + ' còn dòng chưa đếm hoặc chưa giải trình.';
    if (d.status === 'SUBMITTED' && !make) return no('gửi duyệt phiếu kiểm kê');
  }
  for (const [id, o] of A) if (!B.has(id)) { if (o.status !== 'DRAFT') return 'Phiếu kiểm kê ' + (o.no || id) + ' đã gửi duyệt, không xóa được.'; if (!make) return no('xóa phiếu kiểm kê'); }
  return null;
}

/* Phiếu sản xuất: OPEN (đang làm) → DONE (đã hoàn tất, chốt giá thành) hoặc CANCELLED. Phiếu này không tự đổi tồn: nguyên liệu đi bằng phiếu xuất,
 * thành phẩm về bằng phiếu điều chỉnh tăng, cùng mang prodId. Giá thành do máy chủ tính lại, trình duyệt gửi số khác thì không nhận. */
const PROD_AUTO = ['status', 'costed', 'history', 'doneBy', 'doneAt', 'cancelReason'], PROD_COST = ['costs', 'byproducts', 'abnormal', 'abnormalNote', 'method'];
export const moduleOn = (S) => !!((S && S.settings) || {}).production;
/** Phiếu đã hoàn tất được mở lại rồi làm tiếp trong cùng một lần lưu: lịch sử thêm từ hai bước, bước đầu là mở lại. */
const reopened = (o, d) => { const a = (o && o.history) || [], b = (d && d.history) || []; return !!o && o.status === 'DONE' && Array.isArray(b) && b.length > a.length + 1 && !!b[a.length] && b[a.length].to === 'OPEN'; };
const linked = (S, id) => ['outbounds', 'adjustments'].flatMap((k) => S.docs[k].filter((d) => d.prodId === id && d.status !== 'CANCELLED'));
function prodProblem(cur, next, can) {
  const A = byId(cur.productions), B = byId(next.productions), make = can('produce', 'create_adjust'), money = can('post', 'debt', 'create_cost'), fin = can('post');
  const no = (t) => 'Bạn không có quyền ' + t + '.', num = (v) => v === '' || v == null || (Number.isFinite(+v) && +v >= 0), arr = (v) => v === undefined || (Array.isArray(v) && v.length <= 300 && v.every((x) => x && typeof x === 'object'));
  for (const [id, d] of B) {
    const o = A.get(id), n = d.no || id; if (o && same(o, d)) continue;
    if (!moduleOn(next)) return 'Doanh nghiệp chưa bật module Sản xuất.';
    if (!['OPEN', 'DONE', 'CANCELLED'].includes(d.status)) return 'Trạng thái phiếu sản xuất không hợp lệ.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(d.date)) || !(next.warehouses || []).some((w) => w && w.id === d.warehouseId)) return 'Phiếu sản xuất ' + n + ' thiếu ngày hoặc kho.';
    if (![d.outs, d.plan, d.costs, d.byproducts, d.logs].every(arr) || !(d.outs || []).length) return 'Phiếu sản xuất ' + n + ' chưa có thành phẩm dự kiến.';
    if (!(d.outs || []).every((x) => x.productId && num(x.qty) && num(x.price)) || !(d.plan || []).every((x) => x.productId && num(x.qty)) || ![...(d.costs || []), ...(d.byproducts || [])].every((x) => num(x.amount)) || !num(d.abnormal)) return 'Phiếu sản xuất ' + n + ' có số không hợp lệ.';
    if (new Set(d.outs.map((x) => x.productId)).size !== d.outs.length) return 'Phiếu sản xuất ' + n + ' có thành phẩm bị lặp.';
    if (!arr(d.extras) || !(d.extras || []).every((x) => num(x.qty))) return 'Phiếu sản xuất ' + n + ' có số không hợp lệ.';
    if (d.std && (!o || !sameSoft(o.std, d.std)) && !sameNorm(d.std, (next.recipes || []).find((r) => r && r.id === d.recipeId))) return 'Định mức của phiếu ' + n + ' không khớp công thức đang dùng. Có thể công thức vừa được sửa, hãy chọn lại công thức.';
    if (o && o.std && !d.std && !can(...RECIPE_PERM)) return 'Bạn không có quyền bỏ công thức khỏi phiếu ' + n + '.';
    if (!o) { if (!make) return no('lập phiếu sản xuất'); if ([...(d.costs || []), ...(d.byproducts || [])].length && !money) return no('nhập chi phí của ' + n);
      if (d.status === 'OPEN') { if (d.costed) return 'Phiếu sản xuất ' + n + ' đang làm thì chưa có giá thành.'; continue; }
      if (d.status === 'CANCELLED') { if (d.costed || linked(next, id).length) return 'Phiếu sản xuất ' + n + ' còn chứng từ kho. Hãy đảo các chứng từ đó trước khi hủy.'; continue; } }
    // Mạng chậm thì nhiều bước dồn vào một lần lưu (lập rồi hoàn tất, mở lại rồi hủy, mở lại rồi hoàn tất): lịch sử phải có thêm bước, người lưu phải đủ quyền của mọi bước.
    const redo = fin && reopened(o, d);
    if (o) {
    const keys = changedKeys(o, d, sameSoft).filter((k) => !PROD_AUTO.includes(k));
    if (keys.length && o.status !== 'OPEN' && d.status !== 'OPEN' && !redo) return 'Phiếu sản xuất ' + n + ' đã đóng, không sửa được. Hãy mở lại phiếu.';
    if (keys.some((k) => PROD_COST.includes(k)) && !money) return no('nhập chi phí của ' + n);
    if (keys.some((k) => !PROD_COST.includes(k)) && !make && !money) return no('sửa phiếu sản xuất ' + n);
    if (o.status === d.status && same(o.costed, d.costed) && !(redo && d.status === 'DONE')) { if (changedKeys(o, d).some((k) => PROD_AUTO.includes(k))) return 'Không sửa được lịch sử của phiếu sản xuất ' + n + '.'; continue; }
    if (o.status === 'CANCELLED') return 'Phiếu sản xuất ' + n + ' đã hủy.';
    if (d.status === 'CANCELLED') {
      if (!make) return no('hủy phiếu sản xuất'); if (o.status === 'DONE' && !redo) return 'Phiếu sản xuất ' + n + ' đã hoàn tất. Hãy mở lại trước khi hủy.';
      if (d.costed || linked(next, id).length) return 'Phiếu sản xuất ' + n + ' còn chứng từ kho. Hãy đảo các chứng từ đó trước khi hủy.'; continue;
    } }
    if (!fin) return no(d.status === 'DONE' ? 'hoàn tất phiếu sản xuất ' + n : 'mở lại phiếu sản xuất ' + n);
    if (d.status === 'OPEN') { if (d.costed) return 'Phiếu sản xuất ' + n + ' đang làm thì chưa có giá thành.'; continue; }
    if (linked(next, id).some((x) => x.status !== 'POSTED')) return 'Phiếu sản xuất ' + n + ' còn chứng từ kho chưa ghi sổ.';
    const c = prodCalc(Object.assign({}, next, { derived: null }), d), v = d.costed || {};
    if (!c.inputs.length || !c.outs.length) return 'Phiếu sản xuất ' + n + ' chưa đủ nguyên liệu đưa vào và thành phẩm nhập kho.';
    if (c.total < 0) return 'Phiếu sản xuất ' + n + ' có phần giảm trừ lớn hơn chi phí.';
    if (Math.abs(c.total - +v.total) > 1 || Object.keys(c.units).length !== Object.keys(v.units || {}).length || Object.entries(c.units).some(([k, u]) => !(Math.abs(u - +v.units[k]) <= Math.max(0.01, u * 1e-6)))) return 'Giá thành của ' + n + ' vừa thay đổi vì sổ kho có chứng từ mới. Hãy tải lại rồi hoàn tất lại.';
  }
  for (const [id, o] of A) if (!B.has(id)) { if (!make) return no('xóa phiếu sản xuất'); if (o.status !== 'OPEN' || ['outbounds', 'adjustments'].some((k) => cur.docs[k].some((d) => d.prodId === id))) return 'Phiếu sản xuất ' + (o.no || id) + ' đã có chứng từ kho, chỉ hủy chứ không xóa.'; }
  return null;
}
/* Công thức, định mức: người quản lý đặt, xưởng chỉ dùng. Định mức là thước đo nên người bị đo không được tự sửa. */
const NORM_KEYS = ['no', 'name', 'ver', 'allow', 'loss', 'outs', 'lines', 'extras', 'costs'], NORM_BODY = NORM_KEYS.filter((k) => !['no', 'name', 'ver'].includes(k));
export const RECIPE_PERM = ['settings', 'approve', 'post'];
const sameNorm = (std, r) => !!std && !!r && std.id === r.id && NORM_KEYS.every((k) => sameSoft(std[k], r[k]));
function recipeProblem(cur, next, can) {
  if (canon(cur.recipes || []) === canon(next.recipes || [])) return null;
  const A = byId(cur.recipes), B = byId(next.recipes), P = byId(next.products), may = can(...RECIPE_PERM);
  const num = (v, max) => v === '' || v == null || (Number.isFinite(+v) && +v >= 0 && (max === undefined || +v < max)), arr = (v, n) => v === undefined || (Array.isArray(v) && v.length <= n && v.every((x) => x && typeof x === 'object'));
  for (const [id, r] of B) { const o = A.get(id), n = r.no || id; if (o && same(o, r)) continue;
    if (!moduleOn(next)) return 'Doanh nghiệp chưa bật module Sản xuất.'; if (!may) return 'Bạn không có quyền sửa công thức, định mức.';
    if (!String(r.name || '').trim() || !['Active', 'Inactive'].includes(r.status) || !arr(r.outs, 50) || !arr(r.lines, 200) || !arr(r.extras, 50) || !arr(r.costs, 50) || !(r.outs || []).length || !(r.lines || []).length) return 'Công thức ' + n + ' thiếu thông tin.';
    if (!num(r.loss, 100) || !num(r.allow, 100.0001) || !r.outs.every((x) => P.has(x.productId) && +x.qty > 0 && num(x.qty)) || !r.lines.every((x) => P.has(x.productId) && +x.qty > 0 && num(x.qty) && num(x.loss, 100)) || !(r.extras || []).every((x) => num(x.qty)) || !(r.costs || []).every((x) => num(x.amount))) return 'Công thức ' + n + ' có số không hợp lệ.';
    const ids = new Set(r.outs.map((x) => x.productId)); if (ids.size !== r.outs.length || r.lines.some((x) => ids.has(x.productId) || (x.for && !ids.has(x.for)))) return 'Công thức ' + n + ' có hàng bị lặp hoặc vừa là nguyên liệu vừa là thành phẩm.';
    if (o && NORM_BODY.some((k) => !sameSoft(o[k], r[k])) && !(+r.ver > +o.ver)) return 'Công thức ' + n + ' đã đổi định mức nhưng chưa lên phiên bản mới.'; }
  for (const [id, o] of A) if (!B.has(id)) { if (!may) return 'Bạn không có quyền xóa công thức.'; if ((next.productions || []).some((p) => p && p.recipeId === id)) return 'Công thức ' + (o.no || id) + ' đã dùng cho phiếu sản xuất, chỉ ngừng dùng chứ không xóa.'; }
  return null;
}
const SCOPES = ['company', 'product', 'supplier', 'lot', 'batch', 'order'];
const badTests = (t) => t != null && (typeof t !== 'object' || Array.isArray(t) || Object.keys(t).length > 12 || Object.entries(t).some(([k, v]) => !/^[a-z]{1,20}$/.test(k) || !['', 'ok', 'fail', 'na'].includes(v)));
function dossierProblem(cur, next, can) {
  if (canon(cur.dossiers || []) === canon(next.dossiers || [])) return null;
  const A = byId(cur.dossiers), B = byId(next.dossiers), all = can(...DOSSIER_PERM), batch = can('produce', 'create_adjust');
  const day = (v) => v === '' || v == null || /^\d{4}-\d{2}-\d{2}$/.test(String(v)), may = (d) => all || (batch && ['lot', 'batch'].includes(d.scope) && d.type !== 'xuatxuong') || (d.scope === 'order' && can('create_outbound'));
  for (const [id, d] of B) { const o = A.get(id); if (o && same(o, d)) continue;
    if (!SCOPES.includes(d.scope) || !String(d.type || '').trim() || (d.scope !== 'company' && !d.refId) || !day(d.issued) || !day(d.expires) || !day(d.sampled) || badTests(d.tests)) return 'Giấy tờ thiếu thông tin hoặc sai ngày.';
    if (!may(d) || (o && !may(o))) return 'Bạn không có quyền sửa giấy tờ này.';
    if (o && (o.scope !== d.scope || o.refId !== d.refId || o.type !== d.type)) return 'Không chuyển giấy tờ sang chỗ khác được, hãy lập giấy tờ mới.'; }
  for (const [id, o] of A) if (!B.has(id) && !may(o)) return 'Bạn không có quyền xóa giấy tờ này.';
  return null;
}

export function permProblem(cur, next, perms) {
  const full = perms.includes('*'), can = (...p) => full || p.some((x) => perms.includes(x));
  const need = !!(cur.settings || {}).requireApproval;
  const no = (t) => 'Bạn không có quyền ' + t + '.';
  for (const k of DOC_KINDS) {
    const A = byId(cur.docs[k]), B = byId(next.docs[k]), own = can(CREATE_PERM[k]), maker = own || ((k === 'receipts' || k === 'outbounds') && can('import')), name = (KIND_INFO[k] || {}).label || k;
    for (const [id, d] of B) {
      const o = A.get(id), from = o ? o.status : 'NEW', to = d.status, n = d.no || id;
      const edit = own || (!!d.prodId && (!o || o.prodId === d.prodId) && (k === 'outbounds' || k === 'adjustments' || k === 'returns') && can('produce', 'create_adjust')), make = maker || edit;
      if (o && same(o, d)) continue;
      if (!o) {
        if (!make) return no('tạo ' + String(name).toLowerCase());
        if (to === 'CANCELLED' && !full) return 'Không thể tạo chứng từ đã hủy.';
      } else {
        const keys = changedKeys(o, d, sameSoft).filter((x) => !STATUS_KEYS.includes(x)), body = keys.filter((x) => !LOGISTICS.includes(x) && (edit || !AUTO.includes(x)));
        // Trả về nháp, sửa rồi gửi lại trong lúc mất mạng: hai bước dồn vào một lần lưu.
        if (from === 'POSTED' && to === 'POSTED' && k === 'outbounds' && d.outType === 'Internal' && !o.prodId && d.prodId && body.length === 1 && body[0] === 'prodId') { // gắn phiếu xuất xưởng lập trên điện thoại vào phiếu sản xuất
          if (!edit) return no('gắn ' + n + ' vào phiếu sản xuất'); const p = (next.productions || []).find((x) => x && x.id === d.prodId); if (!p || p.status !== 'OPEN' || p.warehouseId !== d.warehouseId) return 'Không gắn được ' + n + ': phiếu sản xuất đã đóng hoặc khác kho.'; continue; }
        const redone = (d.history || []).length > (o.history || []).length && (to === 'DRAFT' || to === 'SUBMITTED');
        if (from === 'POSTED' || from === 'CANCELLED') { if (body.length) return 'Chứng từ ' + n + ' đã ghi sổ, không sửa được. Hãy đảo chứng từ hoặc lập phiếu điều chỉnh.'; }
        else if (body.length && !edit) return no('sửa ' + n);
        else if (body.length && from !== 'DRAFT' && to !== 'DRAFT' && !redone) return 'Chứng từ ' + n + ' đang chờ xử lý. Hãy trả về nháp rồi sửa.';
        const taxOnly = keys.length > body.length && keys.filter((x) => !body.includes(x)).every((x) => x === 'taxInfo');
        if (keys.length > body.length && !can(CREATE_PERM[k], 'post', 'approve') && !(taxOnly && can('debt'))) return no('cập nhật ' + n);
        if (from === to && !redone && changedKeys(o, d).some((x) => STATUS_KEYS.includes(x) && x !== 'returnReason')) return 'Không sửa được lịch sử của chứng từ ' + n + '.';
      }
      if (from === to) continue;
      if (from === 'CANCELLED') return 'Chứng từ ' + n + ' đã hủy, không đổi trạng thái được.';
      if (from === 'POSTED' && to !== 'CANCELLED') return 'Chứng từ ' + n + ' đã ghi sổ, chỉ có thể đảo.';
      if (from === 'POSTED') { if (!can('reverse')) return no('đảo chứng từ ' + n); continue; }
      if (to === 'CANCELLED' && o) return 'Chứng từ ' + n + ' chưa ghi sổ, không đảo được.';
      if (to === 'POSTED') { if (!can('post') || (from !== 'APPROVED' && (need || from === 'SUBMITTED') && !can('approve'))) return no('ghi sổ ' + n + (can('post') ? ' khi chưa được duyệt' : '')); }
      else if (to === 'APPROVED') { if (!can('approve')) return no('duyệt ' + n); }
      else if (to === 'SUBMITTED') { if (!make && !can('approve')) return no('gửi duyệt ' + n); }
      else if (to === 'DRAFT' && o && !edit && !can('approve')) return no('trả ' + n + ' về nháp');
    }
    for (const [id, o] of A) if (!B.has(id)) {
      if (o.status !== 'DRAFT') return 'Chỉ xóa được bản nháp. Chứng từ ' + (o.no || id) + ' phải đảo, không xóa.';
      if (!own && !(o.prodId && can('produce', 'create_adjust'))) return no('xóa ' + (o.no || id));
    }
  }
  const P = byId(cur.payments), Q = byId(next.payments);
  if (canon(cur.payments || []) !== canon(next.payments || [])) {
    if (!can('debt', 'post')) return no('lập hoặc hủy phiếu thu chi');
    for (const [id, o] of P) {
      const p = Q.get(id); if (!p) return 'Phiếu ' + (o.no || id) + ' không xóa được, chỉ được hủy.';
      const keys = changedKeys(o, p); if (!keys.length) continue;
      if (keys.some((k) => !PAY_LATER.includes(k)) || p.status !== 'CANCELLED') return 'Phiếu ' + (o.no || id) + ' đã lập, không sửa được. Hãy hủy rồi lập phiếu mới.';
    }
  }
  if (canon(cur.bankMarks || {}) !== canon(next.bankMarks || {}) && !can('debt', 'post')) return no('đối chiếu ngân hàng');
  if (canon(cur.taxBook || {}) !== canon(next.taxBook || {}) && !can('debt', 'post')) return no('sửa số liệu thuế');
  const wrongProd = recipeProblem(cur, next, can) || prodProblem(cur, next, can) || dossierProblem(cur, next, can); if (wrongProd) return wrongProd;
  const wrongCount = countProblem(cur, next, can); if (wrongCount) return wrongCount;
  for (const k of ['products', 'warehouses', 'suppliers', 'customers', 'locations']) {
    if (can('master')) break;
    const A = byId(cur[k]), B = byId(next[k]);
    for (const [id, x] of B) { const o = A.get(id); if (o ? !same(o, x) && !(k === 'products' && can('post') && changedKeys(o, x, sameSoft).every((y) => VAT_KEYS.includes(y) || formKey(o, x, y))) : !(can('import') && k === 'products')) return no((o ? 'sửa ' : 'thêm ') + LABEL[k]); }
    for (const id of A.keys()) if (!B.has(id)) return no('xóa ' + LABEL[k]);
  }
  for (const k of SETS) if (!same(cur[k] || [], next[k] || []) && !can('master', 'import', 'settings')) return no('sửa ' + LABEL[k]);
  if (!can('settings')) for (const k of ['users', 'roles', 'settings']) {
    const clean = (v) => (k === 'users' ? (v || []).map((u) => Object.assign({}, u, { passHash: undefined })) : v || {});
    if (!same(clean(cur[k]), clean(next[k]))) return no('thay đổi ' + LABEL[k]);
  }
  return null;
}

/** Đóng dấu tên thật của người thao tác vào phần lịch sử và ghi sổ vừa thêm. */
export function stampDocs(cur, next, user) {
  const C = byId(cur.counts);
  for (const d of next.counts || []) { const o = C.get(d.id), at = new Date().toISOString(); if (o ? o.status === d.status : d.status === 'DRAFT') continue;
    if (d.status === 'SUBMITTED') Object.assign(d, { submittedBy: user.name, submittedAt: at }); else if (d.status === 'APPROVED') Object.assign(d, { approvedBy: user.name, approvedAt: at });
    else for (const k of ['submittedBy', 'submittedAt', 'approvedBy', 'approvedAt']) delete d[k]; }
  for (const k of DOC_KINDS) {
    const A = byId(cur.docs[k]);
    for (const d of next.docs[k]) {
      const o = A.get(d.id); if (o && o.status === d.status) continue;
      const n = o && Array.isArray(o.history) ? o.history.length : 0;
      if (Array.isArray(d.history)) d.history = (o && Array.isArray(o.history) ? o.history : []).concat(d.history.slice(n).map((h) => Object.assign({}, h, { by: user.name })));
      if (d.status === 'POSTED') d.postedBy = user.name;
      if (o && d.status === 'CANCELLED') d.reversedBy = user.name;
    }
  }
}

/** Ghi sổ, đảo: kiểm lại trên dữ liệu mới nhất, vì tồn có thể vừa bị người khác thay đổi. */
export function stockProblem(cur, next) {
  const pairs = new Map(), add = (S, k, d) => docPairs(S, k, d).forEach(([p, w]) => pairs.set(pk(p, w), [p, w]));
  const out = [], P0 = byId(cur.productions), openIds = new Set((next.productions || []).filter((p) => { const o = p && P0.get(p.id); return p && (!o || o.status === 'OPEN' || reopened(o, p)); }).map((p) => p.id));
  for (const k of DOC_KINDS) {
    const A = byId(cur.docs[k]);
    for (const d of next.docs[k]) {
      const o = A.get(d.id), was = !!o && o.status === 'POSTED', is = d.status === 'POSTED';
      if (was === is) continue;
      add(next, k, d);
      if (is) out.push(...validateDoc(next, k, d, { forPost: true, openIds }).map((m) => d.no + ': ' + m)); else out.push(...reverseBlockers(next, k, d, openIds));
    }
  }
  if (out.length) return [...new Set(out)].slice(0, 5).join(' ');
  for (const [p, w] of pairs.values()) {
    const old = new Set(replay(cur, p, w).errors.map((e) => errMsg(cur, e)));
    for (const e of replay(next, p, w).errors) { const m = errMsg(next, e); if (!old.has(m)) out.push(m); }
  }
  return out.length ? [...new Set(out)].slice(0, 5).join(' ') : null;
}
