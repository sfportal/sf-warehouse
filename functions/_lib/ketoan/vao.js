// Phần 6: Superadmin vào nhanh đơn vị kế toán. Phiên riêng 3 giờ, chỉ xem, mỗi yêu cầu kiểm lại phiên và quyền của Superadmin.
import { getCookie, json, sessionHash, sha256, superByHash } from '../auth.js';
import { needSuper } from '../admin.js';
import { superCan } from '../super.js';
import { bad, logStmt } from './chung.js';
import { COOKIE, firmCookie, newToken } from './cong.js';
import { sqlTime } from './lich.js';

export const VAO_GIO = 3;
/** Người vào nhanh đang mở cổng của đơn vị nào, null nếu phiên đã hết, đơn vị bị khóa hoặc Superadmin bị rút quyền. */
export async function visitFirm(db, hash) {
  const v = await db.prepare(`SELECT v.super_hash, v.expires_at, f.id, f.name, f.code FROM kt_visits v JOIN kt_firms f ON f.id = v.firm_id
    WHERE v.token_hash = ? AND v.ended_at IS NULL AND v.expires_at > datetime('now') AND f.status = 'Active'`).bind(hash).first();
  const sup = v && (await superByHash(db, v.super_hash)); if (!sup || !superCan(sup, 'enter') || !superCan(sup, 'ketoan')) return null;
  return { id: 0, email: sup.email, name: 'Salefronts', mustChange: false, firmId: v.id, firm: v.name, code: v.code, vai: 'Superadmin, chỉ xem', hash, viaSuper: sup.email, sup, left: Date.parse(v.expires_at.replace(' ', 'T') + 'Z') - Date.now() };
}
export const closeVisit = (db, hash) => db.prepare("UPDATE kt_visits SET ended_at = datetime('now') WHERE token_hash = ? AND ended_at IS NULL").bind(hash);
/** Cookie của một lần vào nhanh đã hết: đưa về trang Superadmin thay vì trang đăng nhập của kế toán. */
export const wasVisit = async (db, request) => { const t = getCookie(request, COOKIE); return !!t && !!(await db.prepare('SELECT 1 FROM kt_visits WHERE token_hash = ?').bind(await sha256(t)).first()); };

const superApi = {
  'POST vao': async (c) => {
    needSuper(c.context, 'ketoan'); needSuper(c.context, 'enter');
    const f = await c.db.prepare('SELECT id, name, status FROM kt_firms WHERE id = ?').bind(+c.b.firm_id || 0).first(); if (!f) bad('Không tìm thấy đơn vị kế toán.', 404);
    if (f.status !== 'Active') bad('Đơn vị kế toán đang bị khóa. Mở lại trước khi vào.');
    const token = newToken(), old = getCookie(c.request, COOKIE);
    await c.db.batch([
      ...(old ? [closeVisit(c.db, await sha256(old))] : []),
      c.db.prepare('INSERT INTO kt_visits (token_hash, firm_id, email, super_hash, expires_at) VALUES (?, ?, ?, ?, ?)').bind(await sha256(token), f.id, c.me.email, await sessionHash(c.request, 'super'), sqlTime(Date.now() + VAO_GIO * 36e5)),
      logStmt(c.db, { firm: f.id, actor: 'super:' + c.me.email, action: 'Vào nhanh đơn vị kế toán', detail: f.name + ', chỉ xem trong ' + VAO_GIO + ' giờ' }),
    ]);
    return json({ ok: true, to: '/ke-toan' }, 200, { 'Set-Cookie': firmCookie(c.request, token, VAO_GIO * 3600) });
  },
};
export default { key: 'vao', super: superApi };
