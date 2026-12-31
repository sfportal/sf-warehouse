// Tiện ích chung của các phần: nhật ký, báo tin cho doanh nghiệp, tìm liên kết.
import { HttpErr } from '../admin.js';
import { saveNotifications } from '../notify.js';
import { pushEvents } from '../push.js';
import { readState } from '../store.js';
import { superSees } from '../super.js';
import { scopeOf } from '../sync.js';
import { cfgOf } from './cauhinh.js';
import { emit } from './hub.js';

export const bad = (m, s = 400) => { throw new HttpErr(s, m); };
export const text = (v, max, label, need) => {
  const s = String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim();
  if (need && !s) bad(`Nhập ${label}.`);
  if (s.length > max) bad(`${label[0].toUpperCase() + label.slice(1)} dài quá ${max} ký tự.`);
  return s;
};
export const int = (v, label, min = 0, max = 1e10) => { const n = Number(v); if (v === '' || v == null || !Number.isInteger(n) || n < min || n > max) bad(`${label} phải là số nguyên từ ${min.toLocaleString('vi-VN')} đến ${max.toLocaleString('vi-VN')}.`); return n; };
export const vnd = (n) => Math.round(+n || 0).toLocaleString('vi-VN') + ' đ';

export const logStmt = (db, { firm, tenant, actor, action, detail }) => db.prepare('INSERT INTO kt_log (firm_id, tenant_id, actor, action, detail) VALUES (?, ?, ?, ?, ?)')
  .bind(firm ?? null, tenant ?? null, actor, action, detail ? String(detail).slice(0, 1000) : null);
export const log = (db, x) => logStmt(db, x).run();

/** Báo cho doanh nghiệp: chuông trong phần mềm và thông báo đẩy. route: trang mở ra khi bấm. Lỗi ở đây không làm hỏng việc chính. */
export function tell(c, tid, title, body, route, perm = 'approve,post') {
  c.context.waitUntil((async () => {
    try {
      const who = { id: null, name: 'Cổng kế toán', role: '' }, ev = [{ event: 'submitted', doc_kind: 'ketoan', doc_id: route.replaceAll('/', '.'), doc_no: null, title, body, perm, to_name: null }];
      await saveNotifications(c.db, tid, who, ev);
      const cur = await readState(c.db, tid); if (cur) await pushEvents(c.env, tid, who, ev, cur.state);
    } catch (e) { console.error('ketoan tell', e); }
  })());
}

const LINK = `SELECT l.*, f.name AS firm_name, f.status AS firm_status, t.code AS t_code, t.name AS t_name, t.status AS t_status, i.config AS config
  FROM kt_links l JOIN kt_firms f ON f.id = l.firm_id JOIN tenants t ON t.id = l.tenant_id LEFT JOIN tenant_integrations i ON i.tenant_id = l.tenant_id AND i.kind = 'ketoan'`;
const live = (l) => { l.cfg = cfgOf(l.config); delete l.config; l.live = l.status === 'Active' && l.firm_status === 'Active' && l.t_status === 'Active' && l.cfg.kt === 'bat'; return l; };
/** Liên kết của một doanh nghiệp (kể cả đang tạm dừng), null nếu chưa có. */
export async function linkOfTenant(db, tid) { const l = await db.prepare(LINK + " WHERE l.tenant_id = ? AND l.status <> 'Ended'").bind(tid).first(); return l ? live(l) : null; }
/** Superadmin vào nhanh chỉ thấy các doanh nghiệp đã được giao cho mình; nhân sự của đơn vị kế toán chỉ thấy khách được giao (me.mine). */
const sees = (me, l) => (!me.sup || superSees(me.sup, l.tenant_id)) && (!me.mine || me.mine.has(l.id));
/** Các liên kết đơn vị kế toán đang được xem. Tạm dừng, tắt công tắc hay khóa một bên là mất ngay. */
export async function linksOfFirm(db, me) { const r = await db.prepare(LINK + " WHERE l.firm_id = ? AND l.status = 'Active' ORDER BY t.name").bind(me.firmId).all(); return r.results.map(live).filter((l) => l.live && sees(me, l)); }
export async function firmLink(db, me, linkId) {
  const l = await db.prepare(LINK + ' WHERE l.id = ? AND l.firm_id = ?').bind(+linkId || 0, me.firmId).first();
  return l && live(l).live && sees(me, l) ? l : bad('Không tìm thấy, hoặc liên kết đã dừng.', 404);
}

/** Quyền của người đang dùng cổng kế toán. Chủ đơn vị không có me.quyen nên được mọi việc. */
export const can = (me, k) => !me.quyen || me.quyen.has(k);
export const need = (c, k) => can(c.me, k) || bad('Bạn chưa được cấp quyền làm việc này. Hãy hỏi chủ đơn vị.', 403);
/** Danh sách mã đưa vào truy vấn bằng một tham số duy nhất, vì D1 chỉ nhận 100 tham số mỗi câu. */
export const IN = '(SELECT value FROM json_each(?))', idsJson = (links) => JSON.stringify(links.map((l) => l.id));
/** Lọc theo khách (lk) và người phụ trách (nguoi) trên địa chỉ. */
export async function locLinks(c, links) {
  const lk = c.q.get('lk'), nguoi = c.q.get('nguoi'); if (lk) links = links.filter((l) => l.id === +lk);
  const f = nguoi && (await emit('theoNguoi', { db: c.db, me: c.me, nguoi }))[0]; return f ? links.filter((l) => f(l.id)) : links;
}
export const TRANG = 50, trangOf = (c) => Math.max(1, Math.min(10000, Math.trunc(+c.q.get('trang')) || 1));

/** Doanh nghiệp: chỉ vai trò xem được toàn bộ sổ (chủ, quản lý, kế toán) dùng được cổng, vì bộ chứng từ có đơn giá và thanh toán. */
export const office = (c) => scopeOf(c.me.perms).wide || bad('Vai trò của bạn không dùng được mục Kế toán.', 403);
export const writer = (c) => ['*', 'settings', 'approve', 'post', 'debt'].some((p) => c.me.perms.includes(p)) || bad('Vai trò của bạn chỉ xem được, không gửi hoặc trả lời.', 403);
export async function myLink(c, active) {
  office(c); const l = await linkOfTenant(c.db, c.me.tid);
  if (!l || l.cfg.kt !== 'bat') bad('Doanh nghiệp chưa có liên kết với đơn vị kế toán.', 404);
  if (active && !l.live) bad('Liên kết đang tạm dừng nên chưa gửi được. Hãy liên hệ Salefronts.', 409);
  return l;
}
