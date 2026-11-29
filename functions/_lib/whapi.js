// Lớp dữ liệu dùng chung cho REST API (/api/v1) và MCP (/mcp).
// Đọc dữ liệu kho của doanh nghiệp, tính tồn kho, LOT, sổ kho bằng đúng engine FIFO của ứng dụng web,
// lọc theo kho được phép của API key, và tạo chứng từ nháp / danh mục khi key có quyền ghi.
import { readState, mutateState, SKIP } from './store.js';
import { pushAudit } from './auth.js';
import * as E from './engine.js';

export class ApiErr extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra || {}; }
}
const bad = (m, extra) => new ApiErr(400, m, extra);
const notFound = (m) => new ApiErr(404, m);

export const DOC_KINDS = Object.keys(E.KIND_INFO);
export const KIND_LABEL = Object.fromEntries(DOC_KINDS.map((k) => [k, E.KIND_INFO[k].label]));
export const STATUS_LABEL = { DRAFT: 'Nháp', SUBMITTED: 'Chờ duyệt', APPROVED: 'Đã duyệt', POSTED: 'Đã ghi sổ', CANCELLED: 'Đã hủy / đảo' };
const KIND_ALIAS = { receipt: 'receipts', receipts: 'receipts', nk: 'receipts', inbound: 'receipts', outbound: 'outbounds', outbounds: 'outbounds', xk: 'outbounds',
  opening: 'openings', openings: 'openings', cost: 'costs', costs: 'costs', return: 'returns', returns: 'returns', disposal: 'disposals', disposals: 'disposals',
  adjustment: 'adjustments', adjustments: 'adjustments' };
export function normKind(k, required) {
  if (k == null || k === '') { if (required) throw bad('Thiếu loại chứng từ (kind): ' + DOC_KINDS.join(', ') + '.'); return null; }
  const v = KIND_ALIAS[String(k).trim().toLowerCase()];
  if (!v) throw bad('Loại chứng từ không hợp lệ: ' + k + '. Dùng một trong: ' + DOC_KINDS.join(', ') + '.');
  return v;
}

const r2 = (x) => Math.round((+x || 0) * 100) / 100;
const r0 = (x) => Math.round(+x || 0);
const r6 = (x) => Math.round((+x || 0) * 1e6) / 1e6;
export const fold = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
function page(arr, a) {
  const limit = Math.max(1, Math.min(500, parseInt(a.limit, 10) || 50));
  const offset = Math.max(0, parseInt(a.offset, 10) || 0);
  return { total: arr.length, offset, limit, items: arr.slice(offset, offset + limit), hasMore: offset + limit < arr.length };
}
const bool = (v, def) => (v == null || v === '' ? def : v === true || v === 1 || /^(1|true|yes|co|có)$/i.test(String(v)));

/** Ngữ cảnh một lần gọi: nạp dữ liệu một lần, tính FIFO khi cần. */
export class Ctx {
  constructor(env, auth) { this.env = env; this.auth = auth; this._cur = null; this._derived = false; }
  async state() {
    if (!this._cur) {
      this._cur = await readState(this.env.DB, this.auth.tid);
      if (!this._cur) throw notFound('Doanh nghiệp chưa có dữ liệu kho.');
      const S = this._cur.state;
      for (const k of DOC_KINDS) S.docs[k] = Array.isArray(S.docs[k]) ? S.docs[k] : [];
      for (const k of ['products', 'warehouses', 'suppliers', 'customers', 'locations', 'payments', 'categories']) S[k] = Array.isArray(S[k]) ? S[k] : [];
    }
    return this._cur.state;
  }
  async derived() { const S = await this.state(); if (!this._derived) { E.rebuildAll(S); this._derived = true; } return S; }
  whOk(wid) { return !this.auth.warehouses || this.auth.warehouses.includes(String(wid)); }
}

// ---------- Tra cứu theo id hoặc mã ----------
function findBy(list, ref, label) {
  if (ref == null || ref === '') return null;
  const v = String(ref).trim(), f = v.toLowerCase();
  const x = list.find((o) => o.id === v) || list.find((o) => String(o.code || '').toLowerCase() === f);
  if (!x) throw notFound(label + ' "' + v + '" không tồn tại (tìm theo id hoặc mã).');
  return x;
}
const prodOut = (p) => p && ({ id: p.id, code: p.code, name: p.name, unit: p.unit, altUnit: p.altUnit || undefined, altFactor: +p.altFactor || undefined,
  category: p.category || '', spec: p.spec || '', kind: p.kind || '', vat: p.vat || '', status: p.status, minStock: +p.minStock || 0, trackLot: !!p.trackLot, weightKg: +p.weightKg || undefined });
const whOut = (w) => w && ({ id: w.id, code: w.code, name: w.name, status: w.status, manager: w.manager || '', location: w.location || '' });
const partyOut = (x) => x && Object.fromEntries(Object.entries({ id: x.id, code: x.code, name: x.name, kind: x.kind, tax: x.tax, phone: x.phone, email: x.email,
  contact: x.contact, address: x.address, country: x.country, bank: x.bank, idNo: x.idNo, status: x.status, note: x.note }).filter(([, v]) => v !== undefined && v !== ''));

function names(S) {
  const P = new Map(S.products.map((p) => [p.id, p])), W = new Map(S.warehouses.map((w) => [w.id, w]));
  const C = new Map(S.customers.map((c) => [c.id, c])), SU = new Map(S.suppliers.map((c) => [c.id, c]));
  return { P, W, C, SU,
    pc: (id) => (P.get(id) || {}).code || id, pn: (id) => (P.get(id) || {}).name || '',
    wc: (id) => (W.get(id) || {}).code || id };
}
function docWarehouse(S, kind, d) {
  if (kind !== 'costs') return [d.warehouseId];
  return E.costReceiptIds(d).map((id) => (S.docs.receipts.find((r) => r.id === id) || {}).warehouseId).filter(Boolean);
}
function docVisible(ctx, S, kind, d) { return !ctx.auth.warehouses || docWarehouse(S, kind, d).some((w) => ctx.whOk(w)); }
function docValue(kind, d) {
  const L = d.lines || [];
  if (kind === 'receipts' || kind === 'outbounds') return r0(L.reduce((s, l) => s + (+l.qty || 0) * (+l.price || 0), 0));
  if (kind === 'openings') return r0(L.reduce((s, l) => s + (+l.qty || 0) * (+l.price || 0) + (+l.allocCost || 0), 0));
  if (kind === 'costs') return r0(L.reduce((s, l) => s + (+l.amount || 0), 0));
  return null;
}
function docPartner(S, kind, d, N) {
  if (kind === 'receipts' && d.supplierId) { const x = N.SU.get(d.supplierId); return { type: 'supplier', id: d.supplierId, code: x && x.code, name: x && x.name }; }
  if ((kind === 'outbounds') && d.customerId) { const x = N.C.get(d.customerId); return { type: 'customer', id: d.customerId, code: x && x.code, name: x && x.name }; }
  if (kind === 'returns' && d.outboundId) { const o = S.docs.outbounds.find((z) => z.id === d.outboundId); if (o && o.customerId) { const x = N.C.get(o.customerId); return { type: 'customer', id: o.customerId, code: x && x.code, name: x && x.name }; } }
  return null;
}
function docSummary(S, kind, d, N) {
  const L = d.lines || [];
  const out = { kind, kindLabel: KIND_LABEL[kind], id: d.id, no: d.no, date: d.date, status: d.status, statusLabel: STATUS_LABEL[d.status] || d.status,
    warehouse: kind === 'costs' ? undefined : N.wc(d.warehouseId), partner: docPartner(S, kind, d, N) || undefined,
    lines: L.length, totalQty: kind === 'costs' ? undefined : r6(L.reduce((s, l) => s + (+l.qty || 0), 0)), value: docValue(kind, d) ?? undefined,
    outType: d.outType, invoiceNo: d.invoiceNo || undefined, refNo: d.refNo || undefined, containerNo: d.containerNo || undefined, bkNo: d.bkNo || undefined,
    dueDate: d.dueDate || undefined, createdBy: d.createdBy, postedBy: d.postedBy || undefined, apiRef: d.apiRef || undefined };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined && v !== ''));
}

// ---------- Đọc ----------
export async function me(ctx) {
  const S = await ctx.state();
  return { tenant: ctx.auth.tenant, company: (S.settings || {}).company || ctx.auth.tenant.name, key: { name: ctx.auth.name, prefix: ctx.auth.prefix, scopes: ctx.auth.scopes,
    warehouses: ctx.auth.warehouses ? S.warehouses.filter((w) => ctx.whOk(w.id)).map((w) => w.code) : 'Tất cả kho', rateLimitPerMinute: ctx.auth.rateLimit } };
}

export async function overview(ctx, a = {}) {
  const S = await ctx.derived(), N = names(S);
  const days = Math.max(1, Math.min(365, parseInt(a.expiringDays, 10) || 30));
  const aging = +(S.settings || {}).agingDays || 90;
  const t = today(), lim = addDays(t, days);
  const layers = E.allLayers(S).filter((L) => ctx.whOk(L.warehouseId));
  const open = layers.filter((L) => L.remaining > 1e-9);
  const byWh = new Map();
  for (const L of open) { const x = byWh.get(L.warehouseId) || { warehouse: N.wc(L.warehouseId), name: (N.W.get(L.warehouseId) || {}).name, qty: 0, value: 0, lots: 0 }; x.qty += L.remaining; x.value += L.remainingValue; x.lots++; byWh.set(L.warehouseId, x); }
  const pending = {};
  for (const k of DOC_KINDS) for (const d of S.docs[k]) {
    if (!['DRAFT', 'SUBMITTED', 'APPROVED'].includes(d.status) || !docVisible(ctx, S, k, d)) continue;
    pending[k] = pending[k] || { label: KIND_LABEL[k], DRAFT: 0, SUBMITTED: 0, APPROVED: 0 }; pending[k][d.status]++;
  }
  const low = S.products.filter((p) => p.status === 'Active' && +p.minStock > 0).map((p) => ({ product: p.code, name: p.name, unit: p.unit, qty: r6(open.filter((L) => L.productId === p.id).reduce((s, L) => s + L.remaining, 0)), minStock: +p.minStock }))
    .filter((x) => x.qty <= x.minStock);
  const expiring = open.filter((L) => L.expDate && L.expDate <= lim).sort((x, y) => (x.expDate < y.expDate ? -1 : 1)).slice(0, 50)
    .map((L) => ({ product: N.pc(L.productId), lot: L.lot, warehouse: N.wc(L.warehouseId), qty: r6(L.remaining), expDate: L.expDate, expired: L.expDate < t }));
  const old = open.filter((L) => L.receiptDate && L.receiptDate <= addDays(t, -aging)).length;
  const errors = Object.values(S.derived).flatMap((r) => r.errors).filter((e) => ctx.whOk(e.warehouseId)).map((e) => E.errMsg(S, e));
  return {
    company: (S.settings || {}).company, tenant: ctx.auth.tenant.code, asOf: t, dataUpdatedAt: ctx._cur.updatedAt,
    counts: { products: S.products.length, warehouses: S.warehouses.filter((w) => ctx.whOk(w.id)).length, suppliers: S.suppliers.length, customers: S.customers.length, openLots: open.length },
    stockByWarehouse: [...byWh.values()].map((x) => ({ ...x, qty: r6(x.qty), value: r0(x.value) })),
    totalStockValue: r0(open.reduce((s, L) => s + L.remainingValue, 0)),
    pendingDocuments: pending,
    alerts: { lowStock: low, expiringWithinDays: days, expiringLots: expiring, lotsOlderThanAgingDays: { agingDays: aging, count: old }, fifoErrors: errors.slice(0, 20) },
  };
}

export async function listProducts(ctx, a = {}) {
  const S = a.withStock ? await ctx.derived() : await ctx.state();
  const q = fold(a.q), cat = fold(a.category);
  let rows = S.products.filter((p) => (!q || fold(p.code + ' ' + p.name + ' ' + (p.alias || '') + ' ' + (p.spec || '')).includes(q))
    && (!cat || fold(p.category) === cat) && (!a.status || p.status === a.status));
  const out = page(rows, a);
  if (bool(a.withStock, false)) {
    const open = E.allLayers(S).filter((L) => L.remaining > 1e-9 && ctx.whOk(L.warehouseId));
    out.items = out.items.map((p) => { const ls = open.filter((L) => L.productId === p.id); return { ...prodOut(p), stockQty: r6(ls.reduce((s, L) => s + L.remaining, 0)), stockValue: r0(ls.reduce((s, L) => s + L.remainingValue, 0)) }; });
  } else out.items = out.items.map(prodOut);
  out.categories = S.categories;
  return out;
}

export async function getProduct(ctx, ref) {
  const S = await ctx.derived(), N = names(S);
  const p = findBy(S.products, ref, 'Sản phẩm');
  const open = E.allLayers(S).filter((L) => L.productId === p.id && L.remaining > 1e-9 && ctx.whOk(L.warehouseId)).sort((x, y) => (x.receiptDate < y.receiptDate ? -1 : x.receiptDate > y.receiptDate ? 1 : x.seq - y.seq));
  const byWh = {};
  for (const L of open) { const k = N.wc(L.warehouseId); byWh[k] = byWh[k] || { qty: 0, value: 0 }; byWh[k].qty += L.remaining; byWh[k].value += L.remainingValue; }
  return { ...prodOut(p), stock: { qty: r6(open.reduce((s, L) => s + L.remaining, 0)), value: r0(open.reduce((s, L) => s + L.remainingValue, 0)),
    byWarehouse: Object.entries(byWh).map(([w, x]) => ({ warehouse: w, qty: r6(x.qty), value: r0(x.value) })) },
    openLots: open.slice(0, 100).map((L) => lotOut(L, N)) };
}

export async function listWarehouses(ctx) {
  const S = await ctx.state();
  return { items: S.warehouses.filter((w) => ctx.whOk(w.id)).map((w) => ({ ...whOut(w),
    locations: S.locations.filter((l) => l.warehouseId === w.id).map((l) => ({ code: l.code, name: l.name, zone: l.zone || '', status: l.status })) })) };
}

export async function listPartners(ctx, type, a = {}) {
  const S = await ctx.state();
  const list = type === 'supplier' ? S.suppliers : S.customers;
  const q = fold(a.q);
  const rows = list.filter((x) => (!q || fold([x.code, x.name, x.phone, x.tax, x.contact, x.idNo, x.email].join(' ')).includes(q))
    && (!a.kind || fold(x.kind) === fold(a.kind)) && (!a.status || x.status === a.status));
  const out = page(rows, a); out.items = out.items.map(partyOut); return out;
}
export async function getPartner(ctx, type, ref) {
  const S = await ctx.state();
  return partyOut(findBy(type === 'supplier' ? S.suppliers : S.customers, ref, type === 'supplier' ? 'Nhà cung cấp' : 'Khách hàng'));
}

function lotOut(L, N) {
  return Object.fromEntries(Object.entries({ layerId: L.id, product: N.pc(L.productId), productName: N.pn(L.productId), warehouse: N.wc(L.warehouseId), lot: L.lot,
    location: L.location || undefined, receiptDate: L.receiptDate, source: L.source, docNo: L.docNo, origQty: r6(L.origQty), remaining: r6(L.remaining),
    unitCost: r2(L.unitCost), remainingValue: r0(L.remainingValue), mfgDate: L.mfgDate || undefined, expDate: L.expDate || undefined,
    supplier: L.supplierId ? ((N.SU.get(L.supplierId) || {}).code || L.supplierId) : undefined, status: L.status }).filter(([, v]) => v !== undefined && v !== ''));
}

/** Tồn kho: theo sản phẩm (mặc định), sản phẩm + kho, LOT hoặc vị trí. asOf = tồn tại cuối ngày đó. */
export async function getStock(ctx, a = {}) {
  const S = a.asOf ? await ctx.state() : await ctx.derived(), N = names(S);
  if (a.asOf && !isDate(a.asOf)) throw bad('asOf phải có dạng YYYY-MM-DD.');
  const p = a.product ? findBy(S.products, a.product, 'Sản phẩm') : null;
  const w = a.warehouse ? findBy(S.warehouses, a.warehouse, 'Kho') : null;
  if (w && !ctx.whOk(w.id)) throw new ApiErr(403, 'API key không được xem kho ' + w.code + '.');
  const cat = fold(a.category);
  let layers;
  if (a.asOf) { layers = []; for (const [pid, wid] of E.allPairs(S)) { if ((p && pid !== p.id) || (w && wid !== w.id) || !ctx.whOk(wid)) continue; layers.push(...E.replay(S, pid, wid, { asOf: a.asOf }).layers); } }
  else layers = E.allLayers(S);
  layers = layers.filter((L) => L.remaining > 1e-9 && ctx.whOk(L.warehouseId) && (!p || L.productId === p.id) && (!w || L.warehouseId === w.id)
    && (!cat || fold((N.P.get(L.productId) || {}).category) === cat));
  const g = a.groupBy || 'product';
  const keyOf = { product: (L) => L.productId, warehouse: (L) => L.productId + '|' + L.warehouseId, lot: (L) => L.productId + '|' + L.warehouseId + '|' + L.lot, location: (L) => L.productId + '|' + L.warehouseId + '|' + (L.location || '') }[g];
  if (!keyOf) throw bad('groupBy phải là product, warehouse, lot hoặc location.');
  const m = new Map();
  for (const L of layers) {
    const k = keyOf(L); const P = N.P.get(L.productId) || {};
    const x = m.get(k) || { product: P.code || L.productId, name: P.name, unit: P.unit, ...(g !== 'product' ? { warehouse: N.wc(L.warehouseId) } : {}),
      ...(g === 'lot' ? { lot: L.lot, receiptDate: L.receiptDate, expDate: L.expDate || undefined } : {}), ...(g === 'location' ? { location: L.location || '(chưa có vị trí)' } : {}), qty: 0, value: 0, layers: 0 };
    x.qty += L.remaining; x.value += L.remainingValue; x.layers++; m.set(k, x);
  }
  let rows = [...m.values()].map((x) => ({ ...x, qty: r6(x.qty), value: r0(x.value), avgUnitCost: x.qty ? r2(x.value / x.qty) : 0 }));
  if (bool(a.includeZero, false) && g === 'product') for (const P of S.products) if (!rows.some((r) => r.product === P.code) && (!p || P.id === p.id) && (!cat || fold(P.category) === cat)) rows.push({ product: P.code, name: P.name, unit: P.unit, qty: 0, value: 0, layers: 0, avgUnitCost: 0 });
  rows.sort((x, y) => String(x.product).localeCompare(String(y.product)) || String(x.warehouse || '').localeCompare(String(y.warehouse || '')));
  const out = page(rows, a);
  out.asOf = a.asOf || today(); out.groupBy = g;
  out.totals = { qty: r6(rows.reduce((s, r) => s + r.qty, 0)), value: r0(rows.reduce((s, r) => s + r.value, 0)) };
  return out;
}

export async function listLots(ctx, a = {}) {
  const S = await ctx.derived(), N = names(S);
  const p = a.product ? findBy(S.products, a.product, 'Sản phẩm') : null;
  const w = a.warehouse ? findBy(S.warehouses, a.warehouse, 'Kho') : null;
  const lot = fold(a.lot); const t = today();
  let L = E.allLayers(S).filter((x) => ctx.whOk(x.warehouseId) && (!p || x.productId === p.id) && (!w || x.warehouseId === w.id) && (!lot || fold(x.lot).includes(lot)));
  if (bool(a.openOnly, true)) L = L.filter((x) => x.remaining > 1e-9);
  if (a.expiringWithinDays != null && a.expiringWithinDays !== '') { const lim = addDays(t, +a.expiringWithinDays || 0); L = L.filter((x) => x.expDate && x.expDate <= lim); }
  if (a.olderThanDays != null && a.olderThanDays !== '') { const lim = addDays(t, -(+a.olderThanDays || 0)); L = L.filter((x) => x.receiptDate <= lim); }
  const sort = a.sort || 'fifo';
  L.sort(sort === 'expiry' ? (x, y) => String(x.expDate || '9999').localeCompare(String(y.expDate || '9999'))
    : sort === 'value' ? (x, y) => y.remainingValue - x.remainingValue
      : (x, y) => (x.receiptDate < y.receiptDate ? -1 : x.receiptDate > y.receiptDate ? 1 : x.seq - y.seq));
  const out = page(L, a); out.items = out.items.map((x) => lotOut(x, N)); return out;
}

export async function listDocuments(ctx, a = {}) {
  const S = await ctx.state(), N = names(S);
  const kinds = a.kind ? [normKind(a.kind)] : DOC_KINDS;
  const st = a.status ? String(a.status).toUpperCase().split(',') : null;
  const q = fold(a.q);
  let partner = null;
  if (a.partner) { const v = fold(a.partner); partner = [...S.customers, ...S.suppliers].filter((x) => x.id === a.partner || fold(x.code) === v || fold(x.name).includes(v)).map((x) => x.id); }
  const w = a.warehouse ? findBy(S.warehouses, a.warehouse, 'Kho') : null;
  const p = a.product ? findBy(S.products, a.product, 'Sản phẩm') : null;
  const rows = [];
  for (const k of kinds) for (const d of S.docs[k]) {
    if (!docVisible(ctx, S, k, d)) continue;
    if (st && !st.includes(d.status)) continue;
    if (a.from && d.date < a.from) continue;
    if (a.to && d.date > a.to) continue;
    if (w && !docWarehouse(S, k, d).includes(w.id)) continue;
    if (p && !(d.lines || []).some((l) => l.productId === p.id)) continue;
    if (partner) { const pp = docPartner(S, k, d, N); if (!pp || !partner.includes(pp.id)) continue; }
    if (q && !fold([d.no, d.invoiceNo, d.refNo, d.containerNo, d.sealNo, d.bkNo, d.note, d.apiRef, ...(d.lines || []).map((l) => l.lot)].join(' ')).includes(q)) continue;
    rows.push([k, d]);
  }
  rows.sort((x, y) => (x[1].date < y[1].date ? 1 : x[1].date > y[1].date ? -1 : (y[1].seq || 0) - (x[1].seq || 0)));
  const out = page(rows, a); out.items = out.items.map(([k, d]) => docSummary(S, k, d, N)); return out;
}

function findDoc(S, kind, ref) {
  const v = String(ref || '').trim(); if (!v) throw bad('Thiếu id hoặc số chứng từ.');
  const kinds = kind ? [kind] : DOC_KINDS;
  for (const k of kinds) { const d = S.docs[k].find((x) => x.id === v) || S.docs[k].find((x) => String(x.no).toLowerCase() === v.toLowerCase()); if (d) return [k, d]; }
  throw notFound('Không tìm thấy chứng từ "' + v + '"' + (kind ? ' trong ' + KIND_LABEL[kind] : '') + '.');
}

export async function getDocument(ctx, a = {}) {
  const S = await ctx.derived(), N = names(S);
  const [k, d] = findDoc(S, normKind(a.kind), a.id || a.no || a.ref);
  if (!docVisible(ctx, S, k, d)) throw new ApiErr(403, 'API key không được xem chứng từ của kho này.');
  const lines = (d.lines || []).map((l) => Object.fromEntries(Object.entries({ ...l, product: l.productId ? N.pc(l.productId) : undefined, productName: l.productId ? N.pn(l.productId) : undefined,
    amount: l.qty != null && l.price != null ? r0((+l.qty || 0) * (+l.price || 0)) : undefined }).filter(([, v]) => v !== undefined && v !== '')));
  const out = { ...docSummary(S, k, d, N), ...Object.fromEntries(['deliverer', 'receiver', 'note', 'reason', 'outReason', 'sealNo', 'weighDiff', 'purchaseDoc', 'createdAt', 'postedAt', 'delivery']
    .filter((f) => d[f] !== undefined && d[f] !== '').map((f) => [f, d[f]])), lines, history: d.history || [] };
  if (k === 'outbounds' && d.status === 'POSTED') {
    const al = E.allAllocs(S).filter((x) => x.outboundId === d.id);
    out.fifoAllocations = al.map((x) => ({ line: x.lineNo, product: N.pc(x.productId), lot: x.lot, layerId: x.layerId, sourceDoc: x.srcNo, receiptDate: x.receiptDate, qty: r6(x.qty), returnedQty: r6(x.returnedQty), unitCost: r2(x.unitCost), totalCost: r0(x.totalCost) }));
    out.cogs = r0(al.reduce((s, x) => s + (x.qty - x.returnedQty) * x.unitCost, 0));
    if (out.value != null) out.grossProfit = r0(out.value - out.cogs);
  }
  if (k === 'returns' && d.outboundId) out.outbound = (S.docs.outbounds.find((o) => o.id === d.outboundId) || {}).no;
  if (k === 'costs') out.receipts = E.costReceiptIds(d).map((id) => (S.docs.receipts.find((r) => r.id === id) || {}).no).filter(Boolean);
  return out;
}

export async function getLedger(ctx, a = {}) {
  const S = await ctx.derived(), N = names(S);
  const p = a.product ? findBy(S.products, a.product, 'Sản phẩm') : null;
  const w = a.warehouse ? findBy(S.warehouses, a.warehouse, 'Kho') : null;
  if (w && !ctx.whOk(w.id)) throw new ApiErr(403, 'API key không được xem kho ' + w.code + '.');
  const lot = fold(a.lot);
  let rows = E.allLedger(S).filter((x) => ctx.whOk(x.warehouseId) && (!p || x.productId === p.id) && (!w || x.warehouseId === w.id)
    && (!a.from || x.date >= a.from) && (!a.to || x.date <= a.to) && (!lot || fold(x.lot).includes(lot)));
  rows.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : (x.order || 0) - (y.order || 0)));
  const sum = { in: 0, out: 0, returned: 0, disposed: 0, value: 0 };
  for (const x of rows) { sum.in += x.qin; sum.out += x.qout; sum.returned += x.qret; sum.disposed += x.qdis; sum.value += x.value; }
  if (a.order !== 'asc') rows = rows.reverse();
  const out = page(rows, a);
  out.items = out.items.map((x) => ({ date: x.date, docNo: x.docNo, type: x.type, product: N.pc(x.productId), warehouse: N.wc(x.warehouseId), lot: x.lot, in: r6(x.qin), out: r6(x.qout),
    returned: r6(x.qret) || undefined, disposed: r6(x.qdis) || undefined, balanceInPair: r6(x.balance), unitCost: r2(x.unitCost), value: r0(x.value), ref: x.ref || undefined }));
  out.totals = { in: r6(sum.in), out: r6(sum.out), returned: r6(sum.returned), disposed: r6(sum.disposed), netValue: r0(sum.value) };
  return out;
}

export async function search(ctx, a = {}) {
  const S = await ctx.derived(), N = names(S);
  const q = fold(a.q); if (q.length < 2) throw bad('Từ khóa tìm kiếm cần tối thiểu 2 ký tự.');
  const lim = Math.max(1, Math.min(50, parseInt(a.limit, 10) || 10));
  const hit = (s) => fold(s).includes(q);
  const products = S.products.filter((p) => hit([p.code, p.name, p.alias, p.spec].join(' '))).slice(0, lim).map((p) => ({ id: p.id, code: p.code, name: p.name, unit: p.unit }));
  const customers = S.customers.filter((x) => hit([x.code, x.name, x.phone, x.tax, x.contact].join(' '))).slice(0, lim).map((x) => ({ id: x.id, code: x.code, name: x.name }));
  const suppliers = S.suppliers.filter((x) => hit([x.code, x.name, x.phone, x.tax, x.contact, x.idNo].join(' '))).slice(0, lim).map((x) => ({ id: x.id, code: x.code, name: x.name, kind: x.kind }));
  const documents = [];
  for (const k of DOC_KINDS) for (const d of S.docs[k]) { if (documents.length >= lim) break; if (docVisible(ctx, S, k, d) && hit([d.no, d.invoiceNo, d.refNo, d.containerNo, d.sealNo, d.bkNo, d.apiRef].join(' '))) documents.push(docSummary(S, k, d, N)); }
  const seen = new Set(), lots = [];
  for (const L of E.allLayers(S)) { if (lots.length >= lim) break; const key = L.productId + '|' + L.warehouseId + '|' + L.lot; if (seen.has(key) || !ctx.whOk(L.warehouseId) || !hit(L.lot)) continue; seen.add(key); lots.push({ lot: L.lot, product: N.pc(L.productId), warehouse: N.wc(L.warehouseId) }); }
  return { q: a.q, products, customers, suppliers, documents, lots };
}

// ---------- Công nợ (cùng cách tính với phân hệ Công nợ của ứng dụng) ----------
function ledgerOf(S, party, id, docOk) {
  const amt = (d) => r0((d.lines || []).reduce((s, l) => s + (+l.qty || 0) * (+l.price || 0), 0));
  const docs = (party === 'supplier'
    ? S.docs.receipts.filter((d) => d.status === 'POSTED' && d.supplierId === id).map((d) => ({ kind: 'receipts', d, amt: amt(d), due: d.dueDate || d.date }))
    : S.docs.outbounds.filter((d) => d.status === 'POSTED' && d.outType === 'Sales' && d.customerId === id).map((d) => ({ kind: 'outbounds', d, amt: amt(d), due: d.dueDate || addDays(d.date, 7) })))
    .filter((x) => docOk(x.kind, x.d));
  docs.sort((x, y) => (x.d.date < y.d.date ? -1 : x.d.date > y.d.date ? 1 : x.d.seq - y.d.seq));
  docs.forEach((x) => { x.paid = 0; });
  const ids = new Set(docs.map((x) => x.d.id));
  const ps = S.payments.filter((p) => p.status !== 'CANCELLED' && p.party === party && p.partyId === id && (docOk.all || (p.docIds || []).some((d) => ids.has(d))))
    .sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
  let credit = 0;
  for (const p of ps) {
    let left = +p.amount || 0;
    for (const did of p.docIds || []) { const x = docs.find((z) => z.d.id === did); if (!x || left <= 0) continue; const t = Math.min(left, x.amt - x.paid); x.paid += t; left -= t; }
    for (const x of docs) { if (left <= 0) break; const t = Math.min(left, x.amt - x.paid); if (t > 0) { x.paid += t; left -= t; } }
    credit += left;
  }
  const t = today();
  docs.forEach((x) => { x.rem = x.amt - x.paid; x.overdue = x.rem > 0.5 && x.due < t; });
  const total = docs.reduce((s, x) => s + x.amt, 0), paid = ps.reduce((s, p) => s + (+p.amount || 0), 0);
  return { docs, ps, total, paid, balance: total - paid, overdue: docs.filter((x) => x.overdue).reduce((s, x) => s + x.rem, 0), credit };
}

export async function debts(ctx, a = {}) {
  const S = await ctx.state();
  const party = a.party === 'supplier' || a.party === 'payable' ? 'supplier' : 'customer';
  const list = party === 'supplier' ? S.suppliers : S.customers;
  const docOk = (k, d) => docVisible(ctx, S, k, d); docOk.all = !ctx.auth.warehouses;
  if (a.partner) {
    const x = findBy(list, a.partner, party === 'supplier' ? 'Nhà cung cấp' : 'Khách hàng');
    const L = ledgerOf(S, party, x.id, docOk);
    return { party, partner: partyOut(x), total: r0(L.total), paid: r0(L.paid), balance: r0(L.balance), overdue: r0(L.overdue), credit: r0(L.credit),
      documents: L.docs.map((z) => ({ no: z.d.no, date: z.d.date, due: z.due, amount: z.amt, paid: r0(z.paid), remaining: r0(z.rem), overdue: z.overdue })),
      payments: L.ps.map((p) => ({ no: p.no, date: p.date, amount: +p.amount || 0, method: p.method, note: p.note || undefined })) };
  }
  let rows = list.map((x) => { const L = ledgerOf(S, party, x.id, docOk); return { partner: x.code, name: x.name, kind: x.kind || undefined, total: r0(L.total), paid: r0(L.paid), balance: r0(L.balance), overdue: r0(L.overdue), openDocs: L.docs.filter((z) => z.rem > 0.5).length }; });
  if (bool(a.outstandingOnly, true)) rows = rows.filter((r) => Math.abs(r.balance) > 0.5);
  rows.sort((x, y) => y.balance - x.balance);
  const out = page(rows, a);
  out.party = party; out.totals = { balance: r0(rows.reduce((s, r) => s + r.balance, 0)), overdue: r0(rows.reduce((s, r) => s + r.overdue, 0)) };
  return out;
}

export async function listPayments(ctx, a = {}) {
  const S = await ctx.state(), N = names(S);
  const visibleDocs = new Set(); for (const k of ['receipts', 'outbounds']) for (const d of S.docs[k]) if (docVisible(ctx, S, k, d)) visibleDocs.add(d.id);
  const type = a.type ? String(a.type).toUpperCase() : null; // REC (thu) | PAY (chi)
  const q = fold(a.q);
  let rows = S.payments.filter((p) => (!ctx.auth.warehouses || (p.docIds || []).some((d) => visibleDocs.has(d)))
    && (!type || p.type === type) && (!a.party || p.party === a.party) && (!a.from || p.date >= a.from) && (!a.to || p.date <= a.to)
    && (!a.status || p.status === a.status) && (!q || fold([p.no, p.note, p.account].join(' ')).includes(q)));
  if (a.partner) { const v = fold(a.partner); rows = rows.filter((p) => { const x = (p.party === 'supplier' ? N.SU : N.C).get(p.partyId); return p.partyId === a.partner || (x && (fold(x.code) === v || fold(x.name).includes(v))); }); }
  rows.sort((x, y) => (x.date < y.date ? 1 : -1));
  const out = page(rows, a);
  out.items = out.items.map((p) => { const x = (p.party === 'supplier' ? N.SU : N.C).get(p.partyId) || {}; return { no: p.no, type: p.type, typeLabel: p.type === 'PAY' ? 'Phiếu chi' : 'Phiếu thu', date: p.date, party: p.party, partner: x.code || p.partyId, partnerName: x.name, amount: +p.amount || 0, method: p.method, status: p.status, note: p.note || undefined,
    documents: (p.docIds || []).map((id) => (S.docs.receipts.find((d) => d.id === id) || S.docs.outbounds.find((d) => d.id === id) || {}).no).filter(Boolean), bankTxnId: p.bankTxnId || undefined }; });
  out.totals = { amount: r0(rows.reduce((s, p) => s + (+p.amount || 0), 0)) };
  return out;
}

// ---------- Ghi (luôn qua đọc - sửa - ghi có kiểm tra phiên bản, ghi nhật ký) ----------
const by = (auth) => ({ name: 'API · ' + auth.name, role: 'API key ' + auth.prefix });
const str = (v, max = 300) => (v == null ? '' : String(v).trim().slice(0, max));
const num = (v, label) => { if (v === '' || v == null) return undefined; const n = +v; if (!Number.isFinite(n)) throw bad(label + ' phải là số.'); return n; };

/** Tạo phiếu nhập hoặc phiếu xuất ở trạng thái Nháp (hoặc Chờ duyệt nếu submit=true). Không bao giờ tự ghi sổ. */
export async function createDocument(ctx, kindIn, b = {}) {
  const kind = normKind(kindIn, true);
  if (!['receipts', 'outbounds'].includes(kind)) throw bad('API hiện chỉ tạo được phiếu nhập (receipts) và phiếu xuất (outbounds).');
  if (!Array.isArray(b.lines) || !b.lines.length) throw bad('Chứng từ cần ít nhất một dòng (lines).');
  if (b.lines.length > 500) throw bad('Tối đa 500 dòng mỗi chứng từ.');
  const date = b.date || today();
  if (!isDate(date)) throw bad('date phải có dạng YYYY-MM-DD.');
  for (const f of ['dueDate']) if (b[f] && !isDate(b[f])) throw bad(f + ' phải có dạng YYYY-MM-DD.');
  const apiRef = str(b.externalRef || b.idempotencyKey, 120) || null;
  const who = by(ctx.auth);
  let warnings = [];
  const res = await mutateState(ctx.env.DB, ctx.auth.tid, (S) => {
    for (const k of DOC_KINDS) S.docs[k] = Array.isArray(S.docs[k]) ? S.docs[k] : [];
    if (apiRef) { const dup = S.docs[kind].find((d) => d.apiRef === apiRef && d.apiKeyId === ctx.auth.keyId); if (dup) return { duplicate: true, id: dup.id }; }
    const W = findBy(S.warehouses, b.warehouse || b.warehouseId, 'Kho');
    if (!W) throw bad('Thiếu kho (warehouse: id hoặc mã kho).');
    if (!ctx.whOk(W.id)) throw new ApiErr(403, 'API key không được tạo chứng từ cho kho ' + W.code + '.');
    const data = { date, warehouseId: W.id, note: str(b.note, 2000), dueDate: b.dueDate || undefined, apiRef: apiRef || undefined, apiKeyId: ctx.auth.keyId };
    if (b.no) data.no = str(b.no, 40);
    const lines = b.lines.map((l, i) => {
      const P = findBy(S.products, l.product || l.productId || l.productCode, 'Dòng ' + (i + 1) + ': sản phẩm');
      if (!P) throw bad('Dòng ' + (i + 1) + ': thiếu sản phẩm (product: id hoặc mã).');
      const qty = num(l.qty, 'Dòng ' + (i + 1) + ': qty');
      const price = num(l.price, 'Dòng ' + (i + 1) + ': price');
      if (kind === 'receipts') return { productId: P.id, lot: str(l.lot, 80), location: str(l.location, 80), mfgDate: l.mfgDate || '', expDate: l.expDate || '', qty, price, unit: P.unit };
      return { productId: P.id, qty, price, note: str(l.note, 300) || undefined };
    });
    if (kind === 'receipts') {
      const SUP = findBy(S.suppliers, b.supplier || b.supplierId, 'Nhà cung cấp');
      Object.assign(data, { supplierId: SUP ? SUP.id : '', invoiceNo: str(b.invoiceNo, 60), deliverer: str(b.deliverer, 120), purchaseDoc: ['invoice', 'bk02'].includes(b.purchaseDoc) ? b.purchaseDoc : undefined, bkNo: str(b.bkNo, 60) || undefined });
    } else {
      const outType = b.outType || 'Sales';
      if (!['Sales', 'Internal', 'Other', 'Custom'].includes(outType)) throw bad('outType phải là Sales, Internal, Other hoặc Custom.');
      const C = findBy(S.customers, b.customer || b.customerId, 'Khách hàng');
      Object.assign(data, { outType, customerId: C ? C.id : '', outReason: str(b.outReason, 200) || undefined, refNo: str(b.refNo, 80), containerNo: str(b.containerNo, 40) || undefined, sealNo: str(b.sealNo, 40) || undefined });
    }
    data.lines = lines;
    const d = E.createDoc(S, kind, JSON.parse(JSON.stringify(data)), who.name);
    const errs = E.validateDoc(S, kind, d);
    if (errs.length) throw new ApiErr(422, 'Chứng từ chưa hợp lệ: ' + errs.join(' '), { errors: errs });
    if (kind === 'outbounds') {
      E.rebuildAll(S);
      const need = new Map(); d.lines.forEach((l) => need.set(l.productId, (need.get(l.productId) || 0) + (+l.qty || 0)));
      for (const [pid, q] of need) {
        const have = (S.derived[E.pk(pid, W.id)] || { layers: [] }).layers.reduce((s, L) => s + L.remaining, 0);
        if (have + 1e-9 < q) warnings.push('Sản phẩm ' + ((S.products.find((p) => p.id === pid) || {}).code) + ': xuất ' + q + ' nhưng tồn khả dụng hiện chỉ ' + r6(have) + '. Phiếu vẫn được lưu nhưng sẽ không ghi sổ được nếu không đủ hàng.');
      }
      S.derived = {};
    }
    if (bool(b.submit, false)) { d.status = 'SUBMITTED'; d.history.push({ from: 'DRAFT', to: 'SUBMITTED', by: who.name, at: new Date().toISOString(), reason: 'Gửi duyệt qua API' }); }
    pushAudit(S, who, 'Tạo ' + KIND_LABEL[kind].toLowerCase() + ' qua API', d.no, '', (d.status === 'SUBMITTED' ? 'Chờ duyệt' : 'Nháp') + ' · ' + d.lines.length + ' dòng' + (apiRef ? ' · ref ' + apiRef : ''));
    return { id: d.id };
  }, who.name);
  const id = res.out.id;
  const fresh = new Ctx(ctx.env, ctx.auth);
  const doc = await getDocument(fresh, { kind, id });
  return { created: !res.out.duplicate, duplicate: !!res.out.duplicate, document: doc, warnings };
}

const MASTER = {
  products: { label: 'Sản phẩm', prefix: 'P', fields: { name: 300, unit: 30, altUnit: 30, category: 120, spec: 300, kind: 120, vat: 10, alias: 300, status: 10 }, nums: ['altFactor', 'minStock', 'weightKg'], bools: ['trackLot'], required: ['name', 'unit'] },
  customers: { label: 'Khách hàng', prefix: 'C', fields: { name: 300, kind: 60, tax: 30, address: 500, phone: 60, email: 200, contact: 200, country: 80, status: 10, note: 1000, bank: 300 }, nums: [], bools: [], required: ['name'] },
  suppliers: { label: 'Nhà cung cấp', prefix: 'S', fields: { name: 300, kind: 60, tax: 30, address: 500, phone: 60, email: 200, contact: 200, idNo: 30, bank: 300, status: 10, note: 1000 }, nums: [], bools: [], required: ['name'] },
};
export const MASTER_ENTITIES = Object.keys(MASTER);

/** Thêm mới hoặc cập nhật (theo mã) sản phẩm / khách hàng / nhà cung cấp. Chỉ sửa các trường được gửi. */
export async function upsertMaster(ctx, ent, b = {}) {
  const M = MASTER[ent]; if (!M) throw bad('Danh mục không hợp lệ: ' + ent);
  const code = str(b.code, 60);
  if (!code) throw bad('Thiếu mã (code).');
  if (b.status && !['Active', 'Inactive'].includes(b.status)) throw bad('status phải là Active hoặc Inactive.');
  const who = by(ctx.auth);
  const res = await mutateState(ctx.env.DB, ctx.auth.tid, (S) => {
    S[ent] = Array.isArray(S[ent]) ? S[ent] : [];
    const ex = S[ent].find((x) => String(x.code).toLowerCase() === code.toLowerCase());
    const patch = {};
    for (const [f, max] of Object.entries(M.fields)) if (b[f] !== undefined) patch[f] = str(b[f], max);
    for (const f of M.nums) if (b[f] !== undefined) patch[f] = num(b[f], f) ?? '';
    for (const f of M.bools) if (b[f] !== undefined) patch[f] = bool(b[f], false);
    if (ex) {
      const before = JSON.stringify(ex);
      Object.assign(ex, patch);
      if (JSON.stringify(ex) === before) return SKIP;
      ex.updatedBy = who.name; ex.updatedAt = new Date().toISOString();
      pushAudit(S, who, 'Sửa ' + M.label.toLowerCase() + ' qua API', code, '', Object.keys(patch).join(', '));
      return { id: ex.id, created: false };
    }
    for (const f of M.required) if (!patch[f]) throw bad('Thiếu ' + f + ' khi tạo ' + M.label.toLowerCase() + ' mới.');
    const base = ent === 'products' ? { trackLot: true, trackFifo: true, status: 'Active', altUnit: '', altFactor: '', minStock: 0, category: '', spec: '', vat: '', kind: '', alias: '', defSupplier: '' }
      : ent === 'suppliers' ? { kind: 'Nhà vườn', status: 'Active' } : { status: 'Active' };
    const o = Object.assign({ id: E.nextId(S, M.prefix), code }, base, patch, { createdBy: who.name, createdAt: new Date().toISOString() });
    if (ent === 'products' && o.category && Array.isArray(S.categories) && !S.categories.includes(o.category)) S.categories.push(o.category);
    S[ent].push(o);
    pushAudit(S, who, 'Tạo ' + M.label.toLowerCase() + ' qua API', code, '', o.name);
    return { id: o.id, created: true };
  }, who.name);
  const S = res.state;
  const x = S[ent].find((z) => String(z.code).toLowerCase() === code.toLowerCase());
  return { created: !!(res.out && res.out.created), unchanged: !!res.skipped, item: ent === 'products' ? prodOut(x) : partyOut(x) };
}
