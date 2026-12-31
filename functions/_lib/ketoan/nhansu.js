// Phần 8: nhân sự của đơn vị kế toán. Vai trò, quyền từng người, giao khách, bàn giao khi nghỉ việc.
// Người không phải chủ đơn vị chỉ thấy khách được giao: me.mine được lọc trong linksOfFirm và firmLink (chung.js), nên mọi API đều qua đó.
import { hashPassword, normEmail, passwordProblem, validEmail } from '../auth.js';
import { clearTries } from '../login-limit.js';
import { bad, can, linksOfFirm, logStmt, need, text } from './chung.js';
import { firmWho } from './cong.js';
import { on } from './hub.js';

export const QUYEN = { soat: 'Soát chứng từ, trả lại để sửa', traloi: 'Trả lời yêu cầu hỗ trợ', doisoat: 'Xác nhận đối soát tháng', giao: 'Giao khách cho người khác', phi: 'Xem phí và hoa hồng', bieuphi: 'Sửa biểu phí', nhansu: 'Quản lý nhân sự' };
const KEYS = Object.keys(QUYEN);
export const VAI = { chu: { l: 'Chủ đơn vị', q: KEYS }, truong: { l: 'Trưởng nhóm', q: ['soat', 'traloi', 'doisoat', 'giao'] }, soat: { l: 'Nhân viên soát', q: ['soat', 'traloi'] }, xem: { l: 'Chỉ xem', q: [] } };
/** Quyền thật của một tài khoản. Quyền đặt riêng hỏng thì về đúng vai trò; vai trò lạ thì không có quyền nào. */
export function quyenOf(role, perms) {
  const v = Object.hasOwn(VAI, role) ? VAI[role] : { q: [] }; if (role === 'chu') return v.q;
  let p = null; try { p = perms ? JSON.parse(perms) : null; } catch { /* dữ liệu hỏng */ }
  const q = Array.isArray(p) ? KEYS.filter((k) => p.includes(k)) : v.q; return q.includes('bieuphi') && !q.includes('phi') ? [...q, 'phi'] : q;
}
/** Gắn quyền và danh sách khách được giao vào phiên. Đọc lại ở mỗi yêu cầu nên bỏ giao là mất quyền ngay. */
export async function ganQuyen(db, me) {
  me.vai = VAI[me.role] ? VAI[me.role].l : ''; if (me.role === 'chu') return;
  const r = await db.prepare('SELECT perms, (SELECT json_group_array(link_id) FROM kt_assign WHERE account_id = a.id) AS mine FROM kt_accounts a WHERE id = ?').bind(me.id).first();
  me.quyen = new Set(quyenOf(me.role, r.perms)); me.mine = new Set(JSON.parse(r.mine));
}

const people = async (db, firm) => (await db.prepare('SELECT id, email, name, role, perms, status, must_change, last_login_at FROM kt_accounts WHERE firm_id = ? ORDER BY status, name').bind(firm).all()).results;
const assigned = async (db, firm) => (await db.prepare('SELECT s.link_id, s.account_id, s.main FROM kt_assign s JOIN kt_links l ON l.id = s.link_id WHERE l.firm_id = ?').bind(firm).all()).results;
/** Ai phụ trách từng khách. Đơn vị chỉ có một người thì mọi khách là của người đó, không cần giao. */
async function phuTrach(db, firm) {
  const [P, G] = await Promise.all([people(db, firm), assigned(db, firm)]), A = new Map(P.filter((p) => p.status === 'Active').map((p) => [p.id, p])), one = A.size === 1 ? [...A.values()][0] : null, M = new Map();
  for (const g of G) if (A.has(g.account_id)) { if (!M.has(g.link_id)) M.set(g.link_id, { main: null, phu: [] }); const m = M.get(g.link_id); if (g.main) m.main = g.account_id; else m.phu.push(g.account_id); }
  return { P, A, of: (id) => { const m = M.get(id) || { main: null, phu: [] }; return one ? { main: one.id, phu: [] } : m; } };
}
const ids = (v, max = 1000) => [...new Set((Array.isArray(v) ? v : []).map(Number))].filter((n) => Number.isInteger(n) && n > 0).slice(0, max);
const mine = (me) => (me.quyen ? me.quyen : new Set(KEYS));

/** Người được sửa: chủ đơn vị sửa mọi người; người có quyền Quản lý nhân sự không sửa được chủ, người nhiều quyền hơn mình hoặc giữ khách mình không thấy. */
function duoc(me, p, G) { return !me.quyen || (me.quyen.has('nhansu') && p.role !== 'chu' && quyenOf(p.role, p.perms).every((q) => me.quyen.has(q)) && G.every((g) => g.account_id !== p.id || me.mine.has(g.link_id))); }
async function target(c) {
  need(c, 'nhansu'); const p = (await people(c.db, c.me.firmId)).find((x) => x.id === +c.b.id); if (!p) bad('Không tìm thấy nhân sự.', 404);
  if (p.id === c.me.id) bad('Không tự đổi vai trò, khóa hoặc đặt lại mật khẩu của chính mình ở đây. Nhờ một chủ đơn vị khác hoặc Salefronts.', 409);
  if (!duoc(c.me, p, await assigned(c.db, c.me.firmId))) bad('Người này có quyền hoặc khách mà bạn không có. Nhờ chủ đơn vị thực hiện.', 403); return p;
}
function readRole(c) {
  const role = String(c.b.role || ''); if (!Object.hasOwn(VAI, role)) bad('Chọn vai trò.'); if (role === 'chu') { if (c.me.quyen) bad('Chỉ chủ đơn vị thêm được chủ đơn vị khác.', 403); return { role, perms: null }; }
  const q = Array.isArray(c.b.perms) ? KEYS.filter((k) => c.b.perms.includes(k)) : VAI[role].q; if (q.some((k) => !mine(c.me).has(k))) bad('Bạn không cấp được quyền mà chính bạn không có.', 403);
  return { role, perms: q.join() === VAI[role].q.join() ? null : JSON.stringify(q) };
}
const tempPw = async (v) => { const p = passwordProblem(v); if (p) bad(p); return hashPassword(v); };
const FULL = 'Đơn vị đã đủ số nhân sự tối đa. Khóa bớt tài khoản không dùng hoặc liên hệ Salefronts để tăng.';
const SLOT = "(SELECT COUNT(*) FROM kt_accounts WHERE firm_id = ?1 AND status = 'Active') < (SELECT max_staff FROM kt_firms WHERE id = ?1)";
const LAST = "(role <> 'chu' OR EXISTS (SELECT 1 FROM kt_accounts o WHERE o.firm_id = kt_accounts.firm_id AND o.role = 'chu' AND o.status = 'Active' AND o.id <> kt_accounts.id))";
const NO_OWNER = 'Đơn vị phải còn ít nhất một chủ đang hoạt động.';
/** Chuyển mọi khách của một người sang người khác; người nhận đang phụ trách sẵn thì giữ nguyên vai chính. */
const chuyen = (db, from, to, who) => [
  db.prepare('DELETE FROM kt_assign WHERE account_id = ?1 AND link_id IN (SELECT link_id FROM kt_assign WHERE account_id = ?2 AND main = 1)').bind(from, to),
  db.prepare('DELETE FROM kt_assign WHERE account_id = ?2 AND link_id IN (SELECT link_id FROM kt_assign WHERE account_id = ?1)').bind(from, to),
  db.prepare("UPDATE kt_assign SET account_id = ?2, by = ?3, at = datetime('now') WHERE account_id = ?1").bind(from, to, who),
];
const active = (P, id) => P.find((p) => p.id === +id && p.status === 'Active') || bad('Chọn người đang làm việc trong đơn vị.');

const firm = {
  'GET nhan-su': async (c) => {
    if (!can(c.me, 'nhansu') && !can(c.me, 'giao')) bad('Bạn chưa được cấp quyền quản lý nhân sự.', 403); const full = can(c.me, 'nhansu');
    const links = await linksOfFirm(c.db, c.me), see = new Set(links.map((l) => l.id)), G = await assigned(c.db, c.me.firmId), P = await people(c.db, c.me.firmId), f = await c.db.prepare('SELECT max_staff FROM kt_firms WHERE id = ?').bind(c.me.firmId).first();
    const W = new Map((await c.db.prepare("SELECT s.account_id AS id, COUNT(*) AS n, SUM(r.due_at < datetime('now')) AS tre FROM kt_assign s JOIN kt_reviews r ON r.link_id = s.link_id AND r.status = 'ke_toan' WHERE s.main = 1 AND s.link_id IN (SELECT value FROM json_each(?)) GROUP BY s.account_id").bind(JSON.stringify([...see])).all()).results.map((x) => [x.id, x]));
    return { max: f.max_staff, dang: P.filter((p) => p.status === 'Active').length, full, vai: VAI, quyen: QUYEN, cap: [...mine(c.me)], links: links.map((l) => ({ id: l.id, name: l.t_name, code: l.t_code })), giao: G.filter((g) => see.has(g.link_id)),
      nguoi: P.filter((p) => full || p.status === 'Active').map(({ perms, email, last_login_at, ...p }) => ({ ...p, ...(full && { email, last_login_at }), quyen: quyenOf(p.role, perms), viec: (W.get(p.id) || { n: 0 }).n, tre: (W.get(p.id) || { tre: 0 }).tre || 0, sua: full && p.id !== c.me.id && duoc(c.me, p, G) })) };
  },
  'POST nhan-su': async (c) => {
    const { b, db, me } = c; need(c, 'nhansu'); const name = text(b.name, 120, 'họ tên', true);
    if (b.id) {
      const p = await target(c), r = readRole(c), res = await db.prepare(`UPDATE kt_accounts SET name = ?, role = ?, perms = ? WHERE id = ? AND firm_id = ? AND (? = 'chu' OR ${LAST})`).bind(name, r.role, r.perms, p.id, me.firmId, r.role).run(); if (!res.meta.changes) bad(NO_OWNER, 409);
      await logStmt(db, { firm: me.firmId, actor: me.email, action: 'Sửa nhân sự', detail: `${p.email}: ${VAI[r.role].l}, quyền: ${quyenOf(r.role, r.perms).map((k) => QUYEN[k]).join('; ') || 'chỉ xem'}` }).run(); return { ok: true, id: p.id };
    }
    const r = readRole(c), email = normEmail(b.email); if (!validEmail(email)) bad('Email không hợp lệ.'); const hash = await tempPw(b.password);
    if (await db.prepare('SELECT 1 FROM kt_accounts WHERE email = ?').bind(email).first()) bad('Email này đã có tài khoản cổng kế toán. Mỗi email chỉ thuộc một đơn vị.', 409);
    const x = await db.prepare(`INSERT INTO kt_accounts (firm_id, email, name, pass_hash, role, perms, created_by) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE ${SLOT} ON CONFLICT (email) DO NOTHING`).bind(me.firmId, email, name, hash, r.role, r.perms, me.email).run(); if (!x.meta.changes) bad(FULL, 409);
    await logStmt(db, { firm: me.firmId, actor: me.email, action: 'Thêm nhân sự', detail: `${email}, ${VAI[r.role].l}` }).run(); return { ok: true, id: x.meta.last_row_id };
  },
  'POST nhan-su-mk': async (c) => {
    const p = await target(c), hash = await tempPw(c.b.password);
    await c.db.batch([c.db.prepare('UPDATE kt_accounts SET pass_hash = ?, must_change = 1 WHERE id = ?').bind(hash, p.id), c.db.prepare('DELETE FROM kt_sessions WHERE account_id = ?').bind(p.id), clearTries(c.db, firmWho(p.email)), logStmt(c.db, { firm: c.me.firmId, actor: c.me.email, action: 'Đặt lại mật khẩu nhân sự', detail: p.email })]);
  },
  /** Khóa hoặc mở. Khóa kèm `to` thì chuyển hết khách trong cùng một lần; không kèm thì khách trở thành Chưa giao. */
  'POST nhan-su-khoa': async (c) => {
    const p = await target(c), { db, me } = c; if (!['Active', 'Locked'].includes(c.b.status)) bad('Trạng thái không hợp lệ.');
    if (c.b.status === 'Active') { const r = await db.prepare(`UPDATE kt_accounts SET status = 'Active' WHERE id = ?2 AND firm_id = ?1 AND ${SLOT}`).bind(me.firmId, p.id).run(); if (!r.meta.changes) bad(FULL, 409); await logStmt(db, { firm: me.firmId, actor: me.email, action: 'Mở lại nhân sự', detail: p.email }).run(); return; }
    const to = c.b.to ? active(await people(db, me.firmId), c.b.to) : null; if (to && to.id === p.id) bad('Chọn người khác để nhận khách.');
    const r = await db.batch([db.prepare(`UPDATE kt_accounts SET status = 'Locked' WHERE id = ? AND ${LAST}`).bind(p.id), db.prepare("DELETE FROM kt_sessions WHERE account_id IN (SELECT id FROM kt_accounts WHERE id = ? AND status = 'Locked')").bind(p.id)]); if (!r[0].meta.changes) bad(NO_OWNER, 409);
    await db.batch([...(to ? chuyen(db, p.id, to.id, me.email) : [db.prepare('DELETE FROM kt_assign WHERE account_id = ?').bind(p.id)]), logStmt(db, { firm: me.firmId, actor: me.email, action: 'Khóa nhân sự', detail: p.email + (to ? ', chuyển khách cho ' + to.email : '') })]);
  },
  /** Bàn giao mọi khách của một người mà không khóa tài khoản. */
  'POST ban-giao-khach': async (c) => {
    need(c, 'giao'); const { db, me } = c, P = await people(db, me.firmId), from = P.find((p) => p.id === +c.b.from) || bad('Không tìm thấy nhân sự.', 404), to = active(P, c.b.to); if (from.id === to.id) bad('Chọn người khác để nhận khách.');
    const G = (await assigned(db, me.firmId)).filter((g) => g.account_id === from.id); if (me.mine && G.some((g) => !me.mine.has(g.link_id))) bad('Người này giữ khách mà bạn không phụ trách. Nhờ chủ đơn vị bàn giao.', 403);
    await db.batch([...chuyen(db, from.id, to.id, me.email), logStmt(db, { firm: me.firmId, actor: me.email, action: 'Bàn giao khách', detail: `${from.email} sang ${to.email}, ${G.length} khách` })]); return { ok: true, n: G.length };
  },
  /** Giao một hoặc nhiều khách. main rỗng: bỏ người phụ trách chính. phu không gửi: giữ nguyên người phối hợp. */
  'POST giao': async (c) => {
    need(c, 'giao'); const { b, db, me } = c, L = ids(b.links), V = new Map((await linksOfFirm(db, me)).map((l) => [l.id, l])); if (!L.length) bad('Chọn khách cần giao.'); if (L.some((id) => !V.has(id))) bad('Có khách bạn không phụ trách, hoặc liên kết đã dừng.', 404);
    const P = await people(db, me.firmId), main = b.main ? active(P, b.main) : null, phu = b.phu === undefined ? null : ids(b.phu, 50).filter((id) => !main || id !== main.id).map((id) => active(P, id)), J = JSON.stringify(L);
    await db.batch([
      db.prepare(`DELETE FROM kt_assign WHERE link_id IN (SELECT value FROM json_each(?)) AND (main = 1 OR account_id = ? OR ? = 1)`).bind(J, main ? main.id : 0, phu ? 1 : 0),
      ...(main ? [db.prepare('INSERT INTO kt_assign (link_id, account_id, main, by) SELECT value, ?, 1, ? FROM json_each(?)').bind(main.id, me.email, J)] : []),
      ...(phu && phu.length ? [db.prepare('INSERT INTO kt_assign (link_id, account_id, main, by) SELECT l.value, a.value, 0, ? FROM json_each(?) l, json_each(?) a').bind(me.email, J, JSON.stringify(phu.map((p) => p.id)))] : []),
      // Trưởng nhóm giao khách cho nhân viên thì vẫn ở lại làm người phối hợp, không tự mất quyền xem.
      ...(me.mine ? [db.prepare('INSERT INTO kt_assign (link_id, account_id, main, by) SELECT value, ?, 0, ? FROM json_each(?) WHERE 1 ON CONFLICT DO NOTHING').bind(me.id, me.email, J)] : []),
      logStmt(db, { firm: me.firmId, tenant: L.length === 1 ? V.get(L[0]).tenant_id : null, actor: me.email, action: 'Giao khách', detail: `${main ? main.name + ' phụ trách' : 'Bỏ người phụ trách'} ${L.length} khách: ${L.slice(0, 10).map((id) => V.get(id).t_name).join(', ')}${L.length > 10 ? '…' : ''}${phu && phu.length ? '. Phối hợp: ' + phu.map((p) => p.name).join(', ') : ''}` }),
    ]);
    return { ok: true, n: L.length };
  },
};

/* ---- Nối vào các phần khác ---- */
on('firmMe', async ({ db, me }) => { const { A } = await phuTrach(db, me.firmId); return { nguoi: [...A.values()].map((p) => ({ id: p.id, name: p.name })) }; });
/** Lọc theo người phụ trách chính: "toi", mã người, hoặc "0" là chưa giao. */
on('theoNguoi', async ({ db, me, nguoi }) => { const { of } = await phuTrach(db, me.firmId), id = nguoi === 'toi' ? me.id : +nguoi || null; return (l) => of(l).main === id; });
on('khach', async ({ db, me, links }) => { const { A, of } = await phuTrach(db, me.firmId); return new Map(links.map((l) => { const m = of(l.id); return [l.id, { pt: m.main, pt_ten: m.main ? A.get(m.main).name : '', phu: m.phu, phu_ten: m.phu.map((id) => A.get(id).name) }]; })); });
on('tenantMe', async ({ db, link }) => { const { A, of } = await phuTrach(db, link.firm_id), m = of(link.id).main; return { nguoi: m ? A.get(m).name : '' }; });
on('superTong', async ({ db, see }) => ({ vai: Object.fromEntries(Object.entries(VAI).map(([k, v]) => [k, v.l])), giao: (await db.prepare("SELECT s.link_id, s.account_id, s.main, l.tenant_id FROM kt_assign s JOIN kt_links l ON l.id = s.link_id WHERE l.status <> 'Ended'").all()).results.filter((g) => see.has(g.tenant_id)) }));
export default { key: 'nhansu', firm };
