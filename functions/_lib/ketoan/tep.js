// Phần 5: tệp chứng từ chỉ xem, xuất bảng cơ bản, xin bàn giao hồ sơ. Khách đang ở "Được tải" thì phần này không làm gì.
import { fail } from '../auth.js';
import { needSuper } from '../admin.js';
import { superSees } from '../super.js';
import { readState } from '../store.js';
import { bad, log, office, tell, text } from './chung.js';
import { cfgOf, fileLock, parse } from './cauhinh.js';
import { on } from './hub.js';
import { LOAI, facts } from './kiem.js';
import { rawCfg, saveCfg } from './nen.js';

const MO = 72 * 36e5, NHIEU = 100;
export const LY_DO = ['Cơ quan thuế hoặc cơ quan nhà nước yêu cầu', 'Kiểm toán, ngân hàng yêu cầu', 'Kết thúc dùng phần mềm', 'Khác'];
/** Superadmin vào nhanh không bị giới hạn. */
export const viewOnly = (s) => !!s && !s.viaSuper && fileLock(s.kt);

/** Gọi trước khi trả tệp. Trả về lời từ chối, hoặc null nếu được xem. */
export async function fileGate(context, fileId) {
  const s = context.data.session, { request } = context; if (!viewOnly(s)) return null;
  if (new URL(request.url).searchParams.get('dl') || request.headers.get('X-SF-Xem') !== '1') return fail(403, 'Tệp chứng từ chỉ xem trong phần mềm. Cần bản gốc thì chủ doanh nghiệp bấm Xin bàn giao hồ sơ ở Gói và phí.', { code: 'VIEW_ONLY' });
  if (fileId) await viewed({ c: { context, env: context.env, db: context.env.DB }, tid: s.tid, side: 'dn', who: s.account.email, file: fileId });
  return null;
}
/** Ghi lượt xem; quá 100 tệp khác nhau trong một giờ thì báo một lần cho chủ doanh nghiệp và nhật ký Superadmin. */
async function viewed({ c, tid, side, who, file }) {
  try {
    const [, n] = await c.db.batch([
      c.db.prepare("INSERT INTO kt_views (tenant_id, side, who, file_id) SELECT ?1, ?2, ?3, ?4 WHERE NOT EXISTS (SELECT 1 FROM kt_views WHERE tenant_id = ?1 AND who = ?3 AND file_id = ?4 AND at > datetime('now', '-1 hour'))").bind(tid, side, who, file),
      c.db.prepare("SELECT COUNT(*) AS n, changes() AS moi FROM kt_views WHERE tenant_id = ? AND who = ? AND at > datetime('now', '-1 hour')").bind(tid, who),
    ]);
    if (n.results[0].n !== NHIEU + 1 || !n.results[0].moi) return;
    await log(c.db, { tenant: tid, actor: who, action: 'Xem nhiều tệp bất thường', detail: `Hơn ${NHIEU} tệp trong một giờ` });
    tell(c, tid, `${who} đã xem hơn ${NHIEU} tệp trong một giờ`, 'Kiểm tra lại nếu đây không phải việc đã giao.', 'ketoan/goi', 'settings');
  } catch (e) { console.error('ketoan viewed', e); }
}
on('viewed', viewed);

const tenant = {
  /** Bảng cơ bản: một tháng, năm cột. Không có mặt hàng, LOT, đơn giá, giá vốn. */
  'GET xuat': async (c) => {
    office(c); if (cfgOf(c.me.kt).tep !== 'xem') bad('Doanh nghiệp đang dùng cách xuất dữ liệu thường.', 404);
    const ky = c.q.get('ky') || ''; if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ky)) bad('Chọn tháng cần xuất.');
    const { state } = await readState(c.db, c.me.tid), rows = [];
    for (const k of Object.keys(LOAI)) for (const d of (state.docs || {})[k] || []) if (d && d.status === 'POSTED' && String(d.date).startsWith(ky)) { const f = facts(state, k, d); rows.push([f.doc_date, f.doc_no, LOAI[k], f.party, f.amount]); }
    await log(c.db, { tenant: c.me.tid, actor: c.me.actor, action: 'Xuất bảng cơ bản tháng ' + ky, detail: rows.length + ' dòng' });
    return { ky, head: ['Ngày', 'Số phiếu', 'Loại phiếu', 'Đối tác', 'Tổng tiền'], rows: rows.sort((a, b) => (a[0] + a[1] < b[0] + b[1] ? -1 : 1)) };
  },
  'GET ban-giao': async (c) => { office(c); return { ly_do: LY_DO, mo: cfgOf(c.me.kt).mo, items: (await c.db.prepare('SELECT id, reason, note, status, asked_by, asked_at, done_at, expires_at, answer FROM kt_handovers WHERE tenant_id = ? ORDER BY id DESC LIMIT 20').bind(c.me.tid).all()).results }; },
  'POST ban-giao': async (c) => {
    if (!c.me.isOwner) bad('Chỉ chủ doanh nghiệp xin bàn giao hồ sơ được.', 403); if (!viewOnly(c.me)) bad('Doanh nghiệp đang được tải tệp, không cần xin bàn giao.', 409);
    if (!LY_DO.includes(c.b.reason)) bad('Chọn lý do.');
    const r = await c.db.prepare("INSERT INTO kt_handovers (tenant_id, reason, note, asked_by) SELECT ?1, ?2, ?3, ?4 WHERE NOT EXISTS (SELECT 1 FROM kt_handovers WHERE tenant_id = ?1 AND status = 'cho')").bind(c.me.tid, c.b.reason, text(c.b.note, 500, 'ghi chú'), c.me.account.email).run();
    if (!r.meta.changes) bad('Đã có một đề nghị đang chờ Salefronts duyệt.', 409);
    await log(c.db, { tenant: c.me.tid, actor: c.me.account.email, action: 'Xin bàn giao hồ sơ', detail: c.b.reason });
  },
};
const superApi = {
  'GET ban-giao': async (c) => { needSuper(c.context, 'export'); return { items: (await c.db.prepare('SELECT h.*, t.name AS tenant FROM kt_handovers h JOIN tenants t ON t.id = h.tenant_id ORDER BY h.status <> \'cho\', h.id DESC LIMIT 100').all()).results.filter((h) => superSees(c.me, h.tenant_id)) }; },
  'POST ban-giao': async (c) => {
    const h = await c.db.prepare('SELECT * FROM kt_handovers WHERE id = ?').bind(+c.b.id || 0).first(); needSuper(c.context, 'export'); if (!h) bad('Không tìm thấy đề nghị.', 404); needSuper(c.context, 'export', h.tenant_id);
    const ok = c.b.ok === true, answer = text(c.b.answer, 300, 'câu trả lời', !ok), who = 'super:' + c.me.email, until = new Date(Date.now() + MO).toISOString();
    if (!ok && h.reason === LY_DO[0]) bad('Không từ chối đề nghị do cơ quan nhà nước yêu cầu. Doanh nghiệp có nghĩa vụ xuất trình chứng từ.', 409);
    const r = await c.db.prepare("UPDATE kt_handovers SET status = ?, done_by = ?, done_at = datetime('now'), expires_at = ?, answer = ? WHERE id = ? AND status = 'cho'").bind(ok ? 'duyet' : 'tu_choi', who, ok ? until : null, answer, h.id).run();
    if (!r.meta.changes) bad('Đề nghị này đã được xử lý.', 409);
    if (ok) { const raw = await rawCfg(c.db, h.tenant_id); if (raw) await saveCfg(c.db, h.tenant_id, raw, { ...parse(raw), mo: until }, who); }
    await log(c.db, { tenant: h.tenant_id, actor: who, action: ok ? 'Duyệt bàn giao hồ sơ, mở tải 72 giờ' : 'Từ chối bàn giao hồ sơ', detail: h.reason + (answer ? '. ' + answer : '') });
    tell(c, h.tenant_id, ok ? 'Đã mở tải hồ sơ trong 72 giờ' : 'Đề nghị bàn giao hồ sơ chưa được duyệt', answer, 'ketoan/goi', 'settings');
  },
};
export default { key: 'tep', super: superApi, tenant };
