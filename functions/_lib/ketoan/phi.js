// Phần 4: giá soát, trần phí, hoa hồng Salefronts, bảng kê tháng và khoản đã thu. Doanh nghiệp không thấy mức hoa hồng.
import { needSuper } from '../admin.js';
import { superCan, superSees } from '../super.js';
import { IN, bad, int, linksOfFirm, log, logStmt, myLink, need, text, vnd } from './chung.js';
import { on } from './hub.js';
import { addDays, nextMonth, vnDay, vnMonth } from './lich.js';
import { commission } from './tinhphi.js';

const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/, CHOT = 5, HAN = 15, NGUNG = 7; // chốt từ ngày 5, hạn trả ngày 15, quá hạn 7 ngày thì ngừng nhận bộ mới
const by = (c) => 'super:' + c.me.email;
const periodOf = (c, v = c.q.get('ky')) => { const p = v || vnMonth(); if (!PERIOD.test(p)) bad('Tháng không hợp lệ.'); return p; };
const TERM = ['price_dom', 'price_exp', 'cap', 'com_kind', 'com_rate', 'com_min'];
/** Giá và hoa hồng đang áp dụng cho một tháng. */
export const termOf = (db, link, period) => db.prepare('SELECT * FROM kt_terms WHERE link_id = ? AND from_period <= ? ORDER BY from_period DESC LIMIT 1').bind(link, period).first();
/** Như termOf cho nhiều liên kết, một câu truy vấn. */
const termsOf = async (db, links, period) => new Map((await db.prepare(`SELECT * FROM kt_terms WHERE from_period <= ? AND link_id IN ${IN} ORDER BY from_period`).bind(period, JSON.stringify(links)).all()).results.map((t) => [t.link_id, t]));
const show = (t) => `giá trong nước ${vnd(t.price_dom)}, xuất khẩu ${vnd(t.price_exp)}, trần ${t.cap == null ? 'không' : vnd(t.cap)}, hoa hồng ${t.com_kind === 'pt' ? t.com_rate + '%, tối thiểu ' + vnd(t.com_min) + ' mỗi bộ' : t.com_kind === 'bo' ? vnd(t.com_rate) + ' mỗi bộ' : vnd(t.com_rate) + ' mỗi tháng'}`;

/** Đọc và kiểm tra giá, hoa hồng Superadmin nhập; trả về hàm lưu. */
async function readTerms(c, link) {
  const x = c.b.terms; if (x === undefined) return null; if (!x || typeof x !== 'object') bad('Giá soát không hợp lệ.');
  const cur = vnMonth(), old = link ? await c.db.prepare('SELECT * FROM kt_terms WHERE link_id = ? ORDER BY from_period DESC LIMIT 1').bind(link.id).first() : null, v = { price_dom: int(x.price_dom, 'Giá soát bộ trong nước', 0, 1e8), price_exp: int(x.price_exp, 'Giá soát bộ xuất khẩu', 0, 1e8), cap: x.cap === '' || x.cap == null ? null : int(x.cap, 'Trần phí mỗi tháng', 0, 1e9) };
  if (c.me.isOwner) {
    if (!['pt', 'bo', 'thang'].includes(x.com_kind)) bad('Chọn cách tính hoa hồng.');
    v.com_kind = x.com_kind; v.com_rate = Number(x.com_rate); if (x.com_rate === '' || !(v.com_rate >= 0) || (x.com_kind === 'pt' ? v.com_rate > 100 : !Number.isInteger(v.com_rate) || v.com_rate > 1e8)) bad(x.com_kind === 'pt' ? 'Phần trăm hoa hồng từ 0 đến 100.' : 'Mức hoa hồng phải là số tiền từ 0 đồng.');
    v.com_min = x.com_kind === 'pt' ? int(x.com_min || 0, 'Hoa hồng tối thiểu mỗi bộ', 0, 1e7) : 0;
  } else { // nhân sự Superadmin đổi được giá, không đổi được hoa hồng
    Object.assign(v, old ? { com_kind: old.com_kind, com_rate: old.com_rate, com_min: old.com_min } : { com_kind: 'pt', com_rate: 0, com_min: 0 });
    if (['com_kind', 'com_rate', 'com_min'].some((k) => x[k] !== undefined && x[k] !== '' && String(x[k]) !== String(v[k]))) bad('Chỉ Owner đặt được mức hoa hồng.', 403);
  }
  v.note = c.me.isOwner && x.note !== undefined ? text(x.note, 500, 'ghi chú') : old ? old.note : null;
  if (old && TERM.every((k) => (old[k] ?? null) === (v[k] ?? null)) && (old.note || '') === (v.note || '')) return null;
  const from = PERIOD.test(x.from_period || '') ? x.from_period : old ? nextMonth(cur) : cur;
  if (from < cur) bad('Giá mới chỉ áp dụng từ tháng này trở đi.');
  if (old && from === cur && (await c.db.prepare('SELECT 1 FROM kt_fees WHERE link_id = ? AND period = ?').bind(link.id, cur).first())) bad('Tháng này đã có bộ tính phí. Giá và hoa hồng mới áp dụng từ tháng sau.');
  return (id) => c.db.batch([
    c.db.prepare(`INSERT INTO kt_terms (link_id, from_period, price_dom, price_exp, cap, com_kind, com_rate, com_min, note, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (link_id, from_period) DO UPDATE SET price_dom = excluded.price_dom, price_exp = excluded.price_exp, cap = excluded.cap, com_kind = excluded.com_kind, com_rate = excluded.com_rate, com_min = excluded.com_min, note = excluded.note, created_by = excluded.created_by, created_at = datetime('now')`).bind(id, from, v.price_dom, v.price_exp, v.cap, v.com_kind, v.com_rate, v.com_min, v.note, by(c)),
    logStmt(c.db, { firm: link ? link.firm_id : null, tenant: link ? link.tenant_id : null, actor: by(c), action: 'Đặt giá soát, hoa hồng từ ' + from, detail: (old ? 'Trước: ' + show(old) + '. Sau: ' : '') + show(v) }),
  ]);
}
on('linkCheck', async (c) => readTerms(c, c.link));

/* ---- Nối vào phần soát ---- */
on('feeOf', async ({ db, l, r }) => {
  if (l.cfg.phi === 'mien') return { mode: 'mien', price: 0 };
  if (await db.prepare('SELECT 1 FROM kt_fees WHERE review_id = ?').bind(r.id).first()) return { mode: 'da_ghi', price: 0 };
  const t = await termOf(db, l.id, vnMonth()); return { mode: l.cfg.phi, price: t ? (r.is_export ? t.price_exp : t.price_dom) : 0 };
});
/** Ghi phí cùng lô lệnh với "Đã soát": chỉ khi chính lần bấm đó thành công (op), mỗi bộ một lần (UNIQUE), không vượt trần tháng. */
on('approved', async ({ db, r, l, op, isExport }) => {
  if (l.cfg.phi === 'mien') return null;
  const period = vnMonth(), t = await termOf(db, l.id, period); if (!t) return null;
  const price = isExport ? t.price_exp : t.price_dom;
  return db.prepare(`INSERT INTO kt_fees (link_id, tenant_id, firm_id, review_id, doc_no, is_export, mode, period, full_price, price) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9,
    CASE WHEN ?10 IS NULL THEN ?9 ELSE MAX(0, MIN(?9, ?10 - (SELECT COALESCE(SUM(price), 0) FROM kt_fees WHERE link_id = ?1 AND period = ?8 AND mode = ?7 AND void = 0))) END
    WHERE EXISTS (SELECT 1 FROM kt_reviews WHERE id = ?4 AND op = ?11) ON CONFLICT (review_id) DO NOTHING`).bind(l.id, l.tenant_id, l.firm_id, r.id, r.doc_no, isExport ? 1 : 0, l.cfg.phi, period, price, t.cap, op);
});
/** Đơn vị kế toán nợ hoa hồng quá hạn 7 ngày: ngừng nhận bộ mới. Bộ đang soát và kho của doanh nghiệp không bị ảnh hưởng. */
on('sendCheck', async ({ db, l }) => {
  const r = await db.prepare(`SELECT 1 FROM kt_statements s WHERE s.kind = 'hoahong' AND s.payer_id = ? AND s.due_on < ? AND s.amount > (SELECT COALESCE(SUM(p.amount), 0) FROM kt_payments p WHERE p.statement_id = s.id) LIMIT 1`).bind(l.firm_id, addDays(vnDay(), 1 - NGUNG)).first();
  return r ? 'Đơn vị kế toán đang tạm ngừng nhận bộ mới. Các bộ đã gửi vẫn được soát tiếp. Hãy liên hệ Salefronts nếu cần đổi đơn vị.' : null;
});

/* ---- Tính tháng ---- */
/** Từng liên kết của một tháng: số bộ, phí doanh nghiệp trả, hoa hồng. thu: phần thu thật; tinh: tính thử. */
async function month(db, period, firmId) {
  const fees = (await db.prepare(`SELECT * FROM kt_fees WHERE period = ? ${firmId ? 'AND firm_id = ?' : ''} ORDER BY id`).bind(...(firmId ? [period, firmId] : [period])).all()).results, out = new Map();
  for (const f of fees) { if (!out.has(f.link_id)) out.set(f.link_id, { link_id: f.link_id, tenant_id: f.tenant_id, firm_id: f.firm_id, fees: [] }); out.get(f.link_id).fees.push(f); }
  const terms = await termsOf(db, [...out.keys()], period); for (const x of out.values()) { const t = terms.get(x.link_id) || null; for (const m of ['thu', 'tinh']) { const L = x.fees.filter((f) => f.mode === m && !f.void); x[m] = { n: L.length, xk: L.filter((f) => f.is_export).length, phi: L.reduce((s, f) => s + f.price, 0), hh: commission(t, L) }; } }
  return [...out.values()];
}
const paidSql = '(SELECT COALESCE(SUM(p.amount), 0) FROM kt_payments p WHERE p.statement_id = s.id) AS paid';
const statements = async (db, where, ...b) => (await db.prepare(`SELECT s.*, ${paidSql} FROM kt_statements s WHERE ${where} ORDER BY s.period DESC, s.id DESC LIMIT 200`).bind(...b).all()).results.map((s) => ({ ...s, lines: JSON.parse(s.lines) }));

/** Chốt bảng kê một tháng. Chốt lại lần nữa không tạo thêm (UNIQUE). Dùng chung cho hoa hồng và gói phần mềm. */
export async function closeStatement(c, kind, payer, period, amount, lines, note) {
  const today = vnDay(); if (today < nextMonth(period) + '-0' + CHOT) bad(`Bảng kê tháng ${period.split('-').reverse().join('/')} chốt được từ ngày ${CHOT} tháng sau, để hai bên kịp hỏi lại từng bộ.`);
  const code = 'SF' + [...crypto.getRandomValues(new Uint8Array(8))].map((x) => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[x % 32]).join(''), plan = nextMonth(period) + '-' + HAN, due = plan < addDays(today, 10) ? addDays(today, 10) : plan; // chốt trễ thì vẫn cho đủ 10 ngày để trả
  const r = await c.db.prepare('INSERT INTO kt_statements (kind, payer_id, period, amount, lines, code, due_on, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (kind, payer_id, period) DO NOTHING').bind(kind, payer, period, amount, JSON.stringify(lines), code, due, by(c)).run();
  if (!r.meta.changes) bad('Tháng này đã chốt bảng kê.', 409);
  await log(c.db, { firm: kind === 'hoahong' ? payer : null, tenant: kind === 'hoahong' ? null : payer, actor: by(c), action: 'Chốt bảng kê ' + period, detail: note + ': ' + vnd(amount) }); return { ok: true, code };
}
const closed = (db, firm, period) => db.prepare("SELECT 1 FROM kt_statements WHERE kind = 'hoahong' AND payer_id = ? AND period = ?").bind(firm, period).first();

const superApi = {
  'GET phi': async (c) => {
    needSuper(c.context, 'phi'); const ky = periodOf(c), [t, f, l] = await c.db.batch([c.db.prepare('SELECT id, code, name FROM tenants'), c.db.prepare('SELECT id, name FROM kt_firms'), c.db.prepare('SELECT id, firm_id, tenant_id, status FROM kt_links')]);
    const see = new Set(t.results.filter((x) => superSees(c.me, x.id)).map((x) => x.id));
    return { ky, thang: (await month(c.db, ky)).filter((x) => see.has(x.tenant_id)), bangKe: (await statements(c.db, '1 = 1')).filter((s) => (s.kind === 'phanmem' ? see.has(s.payer_id) : c.me.isOwner || c.me.allTenants)),
      tenants: Object.fromEntries(t.results.map((x) => [x.id, x.name])), firms: Object.fromEntries(f.results.map((x) => [x.id, x.name])), chotTu: nextMonth(ky) + '-0' + CHOT, today: vnDay(), full: c.me.isOwner || c.me.allTenants };
  },
  'POST chot': async (c) => {
    needSuper(c.context, 'phi'); if (!c.me.isOwner && !c.me.allTenants) bad('Tài khoản chỉ được giao một số doanh nghiệp nên không chốt được bảng kê của cả đơn vị kế toán.', 403);
    const ky = periodOf(c, c.b.ky), firm = await c.db.prepare('SELECT id, name FROM kt_firms WHERE id = ?').bind(+c.b.firm || 0).first(); if (!firm) bad('Không tìm thấy đơn vị kế toán.', 404);
    const M = (await month(c.db, ky, firm.id)).filter((x) => x.thu.n); if (!M.length) bad('Tháng này chưa có bộ nào thu phí thật.');
    const names = new Map((await c.db.prepare('SELECT id, name FROM tenants').all()).results.map((x) => [x.id, x.name]));
    const lines = M.map((x) => ({ tenant: names.get(x.tenant_id), n: x.thu.n, xk: x.thu.xk, phi: x.thu.phi, hh: x.thu.hh, bo: x.fees.filter((f) => f.mode === 'thu' && !f.void).map((f) => [f.doc_no, f.price]) }));
    return closeStatement(c, 'hoahong', firm.id, ky, M.reduce((s, x) => s + x.thu.hh, 0), lines, 'Hoa hồng của ' + firm.name);
  },
  'POST thu': async (c) => {
    needSuper(c.context, 'phi'); const s = (await statements(c.db, 's.id = ?', +c.b.id || 0))[0]; if (!s || (s.kind === 'phanmem' && !superSees(c.me, s.payer_id))) bad('Không tìm thấy bảng kê.', 404);
    const amount = int(c.b.amount, 'Số tiền', 1, 1e10), ref = text(c.b.ref, 80, 'mã giao dịch ngân hàng', true).toUpperCase().replace(/\s+/g, ''), day = c.b.paid_on || vnDay(); if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > vnDay()) bad('Ngày nhận tiền không hợp lệ.');
    const r = await c.db.prepare('INSERT INTO kt_payments (statement_id, amount, paid_on, ref, created_by) VALUES (?, ?, ?, ?, ?) ON CONFLICT (ref) DO NOTHING').bind(s.id, amount, day, ref, by(c)).run();
    if (!r.meta.changes) bad('Mã giao dịch này đã được ghi. Không ghi lại lần hai.', 409);
    await log(c.db, { firm: s.kind === 'hoahong' ? s.payer_id : null, tenant: s.kind === 'phanmem' ? s.payer_id : null, actor: by(c), action: 'Ghi đã thu bảng kê ' + s.period, detail: `${vnd(amount)}, mã ${ref}` });
    const left = s.amount - s.paid - amount; return { ok: true, left };
  },
  /** Bỏ phí một bộ khi hai bên khiếu nại đúng, chỉ khi tháng chưa chốt. */
  'POST bo-phi': async (c) => {
    const f = await c.db.prepare('SELECT * FROM kt_fees WHERE id = ?').bind(+c.b.id || 0).first(); needSuper(c.context, 'phi'); if (!f) bad('Không tìm thấy khoản phí.', 404); needSuper(c.context, 'phi', f.tenant_id);
    const why = text(c.b.reason, 300, 'lý do', true); if (await closed(c.db, f.firm_id, f.period)) bad('Tháng này đã chốt, không sửa được.', 409);
    const r = await c.db.prepare('UPDATE kt_fees SET void = 1, void_note = ? WHERE id = ? AND void = 0').bind(why, f.id).run();
    if (r.meta.changes) await log(c.db, { firm: f.firm_id, tenant: f.tenant_id, actor: by(c), action: 'Bỏ phí bộ ' + f.doc_no, detail: vnd(f.price) + '. ' + why });
  },
};
const PRICE = { dom: 'Giá bộ trong nước', exp: 'Giá bộ xuất khẩu', month: 'Gói tháng' };
const readPrice = async (db, firm) => { const r = await db.prepare('SELECT config, updated_at FROM kt_prices WHERE firm_id = ?').bind(firm).first(); return r ? { ...JSON.parse(r.config), at: r.updated_at } : null; };
const firm = {
  'GET phi': async (c) => {
    need(c, 'phi'); if (c.me.sup && !superCan(c.me.sup, 'phi')) bad('Tài khoản Superadmin của bạn chưa được cấp quyền Phí, thu tiền.', 403);
    const ky = periodOf(c), links = new Map((await linksOfFirm(c.db, c.me)).map((l) => [l.id, l]));
    const M = (await month(c.db, ky, c.me.firmId)).filter((x) => !c.me.sup || superSees(c.me.sup, x.tenant_id)).filter((x) => !c.me.mine || links.has(x.link_id)).map((x) => ({ ...x, tenant: links.has(x.link_id) ? links.get(x.link_id).t_name : 'Doanh nghiệp đã ngừng liên kết', fees: x.fees.map((f) => ({ no: f.doc_no, price: f.price, full: f.full_price, mode: f.mode, void: f.void, note: f.void_note, at: f.at, xk: f.is_export })) }));
    const khach = [], T = await termsOf(c.db, [...links.keys()], ky); for (const l of links.values()) { const t = T.get(l.id); khach.push({ id: l.id, tenant: l.t_name, mode: l.cfg.phi, ...(t ? { price_dom: t.price_dom, price_exp: t.price_exp, cap: t.cap, com_kind: t.com_kind, com_rate: t.com_rate, com_min: t.com_min } : { price_dom: null }) }); }
    return { ky, thang: M, khach, bangKe: c.me.mine || (c.me.sup && !c.me.sup.isOwner && !c.me.sup.allTenants) ? [] /* bảng kê gồm mọi khách nên người chỉ thấy một phần khách không xem */ : await statements(c.db, "s.kind = 'hoahong' AND s.payer_id = ?", c.me.firmId), bieuPhi: await readPrice(c.db, c.me.firmId) };
  },
  /** Biểu phí chung: giá chào. Giá áp dụng với từng khách do Superadmin nhập theo thỏa thuận. */
  'POST bieu-phi': async (c) => {
    need(c, 'bieuphi');
    const v = Object.fromEntries(Object.entries(PRICE).map(([k, l]) => [k, c.b[k] === '' || c.b[k] == null ? null : int(c.b[k], l, 0, 1e9)])); v.note = text(c.b.note, 1000, 'ghi chú');
    await c.db.batch([c.db.prepare("INSERT INTO kt_prices (firm_id, config, updated_by) VALUES (?, ?, ?) ON CONFLICT (firm_id) DO UPDATE SET config = excluded.config, updated_by = excluded.updated_by, updated_at = datetime('now')").bind(c.me.firmId, JSON.stringify(v), c.me.email),
      logStmt(c.db, { firm: c.me.firmId, actor: c.me.email, action: 'Đổi biểu phí chung', detail: Object.entries(PRICE).map(([k, l]) => l + ': ' + (v[k] == null ? 'chưa đặt' : vnd(v[k]))).join('; ') })]);
  },
};
const tenant = {
  'GET phi': async (c) => {
    const l = await myLink(c), ky = periodOf(c), t = await termOf(c.db, l.id, ky);
    const fees = (await c.db.prepare('SELECT doc_no, is_export, mode, full_price, price, void, void_note, at FROM kt_fees WHERE tenant_id = ? AND period = ? ORDER BY id').bind(c.me.tid, ky).all()).results;
    const live = fees.filter((f) => !f.void && f.mode === l.cfg.phi);
    return { ky, mode: l.cfg.phi, firm: l.firm_name, price_dom: t ? t.price_dom : null, price_exp: t ? t.price_exp : null, cap: t ? t.cap : null, fees, sum: live.reduce((s, f) => s + f.price, 0), bieuPhi: await readPrice(c.db, l.firm_id) };
  },
};
on('superTong', async ({ db }) => { const [t, p] = await db.batch([db.prepare('SELECT * FROM kt_terms ORDER BY link_id, from_period'), db.prepare('SELECT * FROM kt_prices')]); return { terms: t.results, prices: Object.fromEntries(p.results.map((x) => [x.firm_id, JSON.parse(x.config)])) }; });
export { statements };
export default { key: 'phi', super: superApi, firm, tenant };
