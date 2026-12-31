// Phần 3: yêu cầu hỗ trợ. Doanh nghiệp hỏi, đơn vị kế toán trả lời. Không đổi trạng thái soát hay phí.
import { needSuper } from '../admin.js';
import { superSees } from '../super.js';
import { MIMES, sniffMime } from '../files.js';
import { readState } from '../store.js';
import { scopeOf } from '../sync.js';
import { IN, TRANG, bad, firmLink, idsJson, linksOfFirm, locLinks, log, myLink, need, tell, text, trangOf, writer } from './chung.js';
import { on } from './hub.js';
import { facts, findDoc } from './kiem.js';
import { addWorkHours, sqlTime } from './lich.js';
import { cuoiNgay } from './soat.js';

export const CHU_DE = ['Hỏi về thuế', 'Hóa đơn', 'Kê khai và hạn nộp', 'Chứng từ của một bộ', 'Phí soát', 'Khác'];
const CLOSE_H = 24, REOPEN_D = 7, MAX_FILE = 1024 * 1024, MAX_FILES = 10, MAX_OPEN = 50, MAX_MAU = 60;
const COLS = 't.id, t.link_id, t.tenant_id, t.topic, t.title, t.doc_kind, t.doc_id, t.doc_no, t.urgent, t.status, t.due_at, t.close_at, t.closed_at, t.closed_by, t.shared_at, t.shared_by, t.created_by, t.created_at, t.updated_at';
const dueIn = (h) => sqlTime(addWorkHours(Date.now(), h));
/** Kế toán đã trả lời mà 3 ngày làm việc doanh nghiệp không phản hồi: tự xong. Tính khi có người mở, không cần lịch chạy. */
const sweep = (db, where, id) => db.prepare(`UPDATE kt_tickets SET status = 'xong', closed_at = close_at, closed_by = 'Tự đóng sau 3 ngày làm việc' WHERE ${where} = ? AND status = 'doanh_nghiep' AND close_at <= datetime('now')`).bind(id).run();

/** Đọc nội dung gửi lên (JSON hoặc biểu mẫu có tệp). */
async function input(c) {
  if (c.b) return { b: c.b, file: null };
  let form; try { form = await c.request.formData(); } catch { bad('Dữ liệu tải lên không hợp lệ.'); }
  const f = form.get('file'), b = Object.fromEntries([...form].filter(([, v]) => typeof v === 'string'));
  if (!f || typeof f === 'string' || !f.size) return { b, file: null };
  if (f.size > MAX_FILE) bad('Tệp vượt quá 1 MB.');
  const buf = await f.arrayBuffer(), mime = sniffMime(buf); if (!mime || !MIMES[mime]) bad('Chỉ nhận ảnh (JPG, PNG, WEBP) hoặc PDF.');
  return { b, file: { name: String(f.name || 'tep').replace(/[\\/\r\n]/g, '_').slice(0, 120), mime, size: buf.byteLength, buf } };
}
const keyOf = (v) => (typeof v === 'string' && /^[\w-]{16,64}$/.test(v) ? v : crypto.randomUUID());
const addMsg = (db, id, side, author, body, file, key, guard) => db.prepare(`INSERT INTO kt_messages (ticket_id, side, author, body, key, file_name, file_mime, file_size, file_data) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE ${guard.sql}`)
  .bind(id, side, author, body, key, file && file.name, file && file.mime, file && file.size, file && file.buf, ...guard.b);
const thread = async (db, t) => ({ yc: t, tin: (await db.prepare('SELECT id, side, author, body, file_name, file_mime, file_size, created_at FROM kt_messages WHERE ticket_id = ? ORDER BY id LIMIT 500').bind(t.id).all()).results });

async function reply(c, t, side, author) {
  const { b, file } = await input(c), body = text(b.body, 4000, 'nội dung', !file), key = keyOf(b.key);
  if (file && (await c.db.prepare('SELECT COUNT(*) AS n FROM kt_messages WHERE ticket_id = ? AND file_name IS NOT NULL').bind(t.id).first()).n >= MAX_FILES) bad(`Mỗi yêu cầu tối đa ${MAX_FILES} tệp.`);
  if (t.status === 'xong') bad(side === 'dn' ? 'Yêu cầu đã xong. Bấm Mở lại nếu cần hỏi tiếp.' : 'Doanh nghiệp đã đóng yêu cầu này.', 409);
  const toFirm = side === 'dn', open = { sql: "EXISTS (SELECT 1 FROM kt_tickets WHERE id = ? AND status <> 'xong') AND NOT EXISTS (SELECT 1 FROM kt_messages WHERE key = ?)", b: [t.id, key] };
  const res = await c.db.batch([
    addMsg(c.db, t.id, side, author, body, file, key, open),
    // Doanh nghiệp nhắn thêm khi đang chờ kế toán: giữ hạn cũ, không kéo dài.
    toFirm ? c.db.prepare("UPDATE kt_tickets SET due_at = CASE WHEN status = 'ke_toan' THEN due_at ELSE ? END, status = 'ke_toan', close_at = NULL, updated_at = datetime('now') WHERE id = ? AND status <> 'xong' AND changes() > 0").bind(t.dueNext, t.id)
      : c.db.prepare("UPDATE kt_tickets SET status = 'doanh_nghiep', close_at = ?, updated_at = datetime('now') WHERE id = ? AND status <> 'xong' AND changes() > 0").bind(dueIn(CLOSE_H), t.id),
  ]);
  if (!res[0].meta.changes && !(await c.db.prepare('SELECT 1 FROM kt_messages WHERE key = ? AND ticket_id = ?').bind(key, t.id).first())) bad('Yêu cầu vừa được đóng. Tải lại để xem.', 409);
  return res[0].meta.changes > 0;
}
async function share(c, t, who, tenant, firm) {
  if (t.shared_at) return;
  await c.db.prepare("UPDATE kt_tickets SET shared_at = datetime('now'), shared_by = ? WHERE id = ? AND shared_at IS NULL").bind(who, t.id).run();
  await log(c.db, { firm, tenant, actor: who, action: 'Nhờ Salefronts xem yêu cầu', detail: '#' + t.id });
}
async function fileRes(c, tid) {
  if (c.request.headers.get('X-SF-Xem') !== '1') bad('Tệp chỉ xem được trong phần mềm.', 403);
  const f = await c.db.prepare('SELECT file_mime, file_data FROM kt_messages WHERE id = ? AND ticket_id = ? AND file_name IS NOT NULL').bind(+c.arg || 0, tid).first(); if (!f) bad('Không tìm thấy tệp.', 404);
  return new Response(f.file_data instanceof ArrayBuffer ? f.file_data : new Uint8Array(f.file_data), { headers: { 'Content-Type': f.file_mime, 'Content-Disposition': 'inline', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" } });
}

/* ---- Doanh nghiệp ---- */
const myTicket = async (c, id, active) => { const l = await myLink(c, active), t = await c.db.prepare(`SELECT ${COLS} FROM kt_tickets t WHERE t.id = ? AND t.tenant_id = ?`).bind(+id || 0, c.me.tid).first(); if (!t) bad('Không tìm thấy yêu cầu.', 404); if (active && t.link_id !== l.id) bad('Yêu cầu này thuộc liên kết cũ, chỉ đọc được.', 409); t.dueNext = dueIn(t.urgent ? l.urgent_h : l.sla_h); return t; };
const tenant = {
  'GET yeu-cau': async (c) => {
    const l = await myLink(c); await sweep(c.db, 'tenant_id', c.me.tid);
    if (c.arg) return thread(c.db, await myTicket(c, c.arg));
    return { items: (await c.db.prepare(`SELECT ${COLS} FROM kt_tickets t WHERE t.tenant_id = ? ORDER BY CASE t.status WHEN 'doanh_nghiep' THEN 0 WHEN 'ke_toan' THEN 1 ELSE 2 END, t.updated_at DESC LIMIT 200`).bind(c.me.tid).all()).results, topics: CHU_DE, live: l.live, sla_h: l.sla_h, urgent_h: l.urgent_h };
  },
  'POST yeu-cau': async (c) => {
    writer(c); const l = await myLink(c, true), { b, file } = await input(c), title = text(b.title, 120, 'điều cần hỏi', true), body = text(b.body, 4000, 'nội dung'), topic = CHU_DE.includes(b.topic) ? b.topic : bad('Chọn loại yêu cầu.'), urgent = b.urgent === true || b.urgent === '1' ? 1 : 0, key = keyOf(b.key);
    let doc = [null, null, null];
    if (b.doc_kind && b.doc_id) { const { state } = await readState(c.db, c.me.tid), d = findDoc(state, String(b.doc_kind), String(b.doc_id)); if (!d) bad('Không tìm thấy phiếu liên quan.', 404); doc = [b.doc_kind, d.id, facts(state, b.doc_kind, d).doc_no]; }
    const r = await c.db.prepare(`INSERT INTO kt_tickets (link_id, tenant_id, firm_id, topic, title, doc_kind, doc_id, doc_no, urgent, due_at, key, created_by) SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      WHERE (SELECT COUNT(*) FROM kt_tickets WHERE tenant_id = ? AND status <> 'xong') < ${MAX_OPEN} ON CONFLICT (key) DO NOTHING`).bind(l.id, c.me.tid, l.firm_id, topic, title, ...doc, urgent, dueIn(urgent ? l.urgent_h : l.sla_h), key, c.me.user.name, c.me.tid).run();
    const t = await c.db.prepare('SELECT id FROM kt_tickets WHERE key = ? AND tenant_id = ?').bind(key, c.me.tid).first(); if (!t) bad(`Đang có ${MAX_OPEN} yêu cầu chưa xong. Đóng bớt rồi tạo tiếp.`, 409);
    if (r.meta.changes && (body || file)) await addMsg(c.db, t.id, 'dn', c.me.user.name, body, file, null, { sql: '1', b: [] }).run();
    return { ok: true, id: t.id };
  },
  'POST tra-loi': async (c) => { writer(c); await reply(c, await myTicket(c, c.arg, true), 'dn', c.me.user.name); },
  'POST dong': async (c) => { writer(c); const t = await myTicket(c, c.arg, true); await c.db.prepare("UPDATE kt_tickets SET status = 'xong', closed_at = datetime('now'), closed_by = ?, updated_at = datetime('now') WHERE id = ? AND status <> 'xong'").bind(c.me.user.name, t.id).run(); },
  'POST mo-lai': async (c) => {
    writer(c); const t = await myTicket(c, c.arg, true);
    const r = await c.db.prepare(`UPDATE kt_tickets SET status = 'ke_toan', due_at = ?, close_at = NULL, closed_at = NULL, closed_by = NULL, updated_at = datetime('now') WHERE id = ? AND status = 'xong' AND closed_at > datetime('now', '-${REOPEN_D} days')`).bind(t.dueNext, t.id).run();
    if (!r.meta.changes && t.status === 'xong') bad(`Yêu cầu đã xong quá ${REOPEN_D} ngày. Hãy tạo yêu cầu mới.`, 409);
  },
  'POST nho-salefronts': async (c) => { writer(c); const t = await myTicket(c, c.arg, true); await share(c, t, c.me.user.name, c.me.tid, null); },
  'GET tep-yeu-cau': async (c) => fileRes(c, (await myTicket(c, c.q.get('yc'))).id),
};

/* ---- Đơn vị kế toán ---- */
/** Superadmin vào nhanh không đọc được yêu cầu chưa được nhờ xem, giống trang Superadmin. */
const kin = (c, t) => !!c.me.viaSuper && !t.shared_at, che = (t) => ({ ...t, title: null, doc_no: null, doc_id: null, created_by: null });
const firmTicket = async (c, id) => { const t = await c.db.prepare(`SELECT ${COLS} FROM kt_tickets t WHERE t.id = ? AND t.firm_id = ?`).bind(+id || 0, c.me.firmId).first(); if (!t) bad('Không tìm thấy yêu cầu.', 404); if (kin(c, t)) bad('Chỉ xem được nội dung khi doanh nghiệp hoặc đơn vị kế toán bấm Nhờ Salefronts xem.', 403); t.tenant = (await firmLink(c.db, c.me, t.link_id)).t_name; return t; };
const firm = {
  'GET yeu-cau': async (c) => {
    await sweep(c.db, 'firm_id', c.me.firmId);
    if (c.arg) return thread(c.db, await firmTicket(c, c.arg));
    const all = await linksOfFirm(c.db, c.me), links = await locLinks(c, all), tt = ['ke_toan', 'doanh_nghiep', 'xong'].includes(c.q.get('tt')) ? c.q.get('tt') : '', name = new Map(all.map((l) => [l.id, l.t_name]));
    const [n, cho] = await c.db.batch([c.db.prepare(`SELECT status, COUNT(*) AS n FROM kt_tickets WHERE link_id IN ${IN} GROUP BY status`).bind(idsJson(links)), c.db.prepare(`SELECT COUNT(*) AS n FROM kt_tickets WHERE link_id IN ${IN} AND status = 'ke_toan'`).bind(idsJson(all))]);
    const counts = Object.fromEntries(n.results.map((x) => [x.status, x.n])), total = tt ? counts[tt] || 0 : n.results.reduce((t, x) => t + x.n, 0), trang = Math.min(trangOf(c), Math.max(1, Math.ceil(total / TRANG)));
    const items = (await c.db.prepare(`SELECT ${COLS} FROM kt_tickets t WHERE t.link_id IN ${IN} AND (? = '' OR t.status = ?) ORDER BY CASE t.status WHEN 'ke_toan' THEN 0 WHEN 'doanh_nghiep' THEN 1 ELSE 2 END, CASE WHEN t.status = 'ke_toan' THEN t.due_at END, t.updated_at DESC, t.id DESC LIMIT ${TRANG} OFFSET ?`).bind(idsJson(links), tt, tt, (trang - 1) * TRANG).all()).results;
    return { items: items.map((t) => ({ ...(kin(c, t) ? che(t) : t), tenant: name.get(t.link_id) })), counts, total, cho: cho.results[0].n, trang, moi_trang: TRANG };
  },
  'POST tra-loi': async (c) => { need(c, 'traloi'); const t = await firmTicket(c, c.arg); if (await reply(c, t, 'kt', c.me.name)) tell(c, t.tenant_id, 'Kế toán đã trả lời: ' + t.title, '', 'ketoan/yc/' + t.id); },
  'POST nho-salefronts': async (c) => { need(c, 'traloi'); const t = await firmTicket(c, c.arg); await share(c, t, c.me.name, t.tenant_id, c.me.firmId); },
  'GET tep-yeu-cau': async (c) => fileRes(c, (await firmTicket(c, c.q.get('yc'))).id),
  /** Câu trả lời mẫu, dùng chung trong đơn vị. */
  'GET mau': async (c) => ({ items: (await c.db.prepare('SELECT id, title, body, created_by FROM kt_replies WHERE firm_id = ? ORDER BY title').bind(c.me.firmId).all()).results }),
  'POST mau': async (c) => {
    need(c, 'traloi'); const title = text(c.b.title, 80, 'tên mẫu', true), body = text(c.b.body, 4000, 'nội dung mẫu', true);
    const r = await c.db.prepare(`INSERT INTO kt_replies (firm_id, title, body, created_by) SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM kt_replies WHERE firm_id = ?1) < ${MAX_MAU}`).bind(c.me.firmId, title, body, c.me.name).run(); if (!r.meta.changes) bad(`Mỗi đơn vị lưu tối đa ${MAX_MAU} câu mẫu. Xóa bớt rồi thêm.`, 409);
  },
  'POST mau-xoa': async (c) => { need(c, 'traloi'); await c.db.prepare('DELETE FROM kt_replies WHERE id = ? AND firm_id = ?').bind(+c.b.id || 0, c.me.firmId).run(); },
};

/* ---- Superadmin: luôn thấy số lượng, loại, hạn; nội dung chỉ khi một bên nhờ ---- */
const superApi = {
  'GET yeu-cau': async (c) => {
    needSuper(c.context, 'ketoan');
    if (c.arg) {
      const t = await c.db.prepare(`SELECT ${COLS} FROM kt_tickets t WHERE t.id = ?`).bind(+c.arg || 0).first(); if (!t || !superSees(c.me, t.tenant_id)) bad('Không tìm thấy yêu cầu.', 404);
      if (!t.shared_at) bad('Chỉ xem được nội dung khi doanh nghiệp hoặc đơn vị kế toán bấm Nhờ Salefronts xem.', 403);
      await log(c.db, { tenant: t.tenant_id, actor: 'super:' + c.me.email, action: 'Xem nội dung yêu cầu', detail: '#' + t.id }); return thread(c.db, t);
    }
    const r = (await c.db.prepare(`SELECT ${COLS}, x.name AS tenant, f.name AS firm FROM kt_tickets t JOIN tenants x ON x.id = t.tenant_id JOIN kt_firms f ON f.id = t.firm_id ORDER BY t.status = 'xong', t.due_at LIMIT 300`).all()).results;
    return { items: r.filter((t) => superSees(c.me, t.tenant_id)).map((t) => (t.shared_at ? t : che(t))) };
  },
};
on('khach', async ({ db, links }) => new Map((await db.prepare(`SELECT link_id, SUM(status = 'ke_toan') AS yc, SUM(status = 'ke_toan' AND due_at < datetime('now')) AS yc_tre, SUM(status = 'ke_toan' AND due_at >= datetime('now') AND due_at < ?) AS yc_nay, MIN(CASE WHEN status = 'ke_toan' THEN due_at END) AS yc_den
  FROM kt_tickets WHERE link_id IN ${IN} GROUP BY link_id`).bind(cuoiNgay(), idsJson(links)).all()).results.map(({ link_id, ...x }) => [link_id, x])));
on('tenantMe', async ({ db, link, me }) => ({ yc: scopeOf(me.perms).wide ? (await db.prepare("SELECT COUNT(*) AS n FROM kt_tickets WHERE tenant_id = ? AND link_id = ? AND status = 'doanh_nghiep' AND close_at > datetime('now')").bind(link.tenant_id, link.id).first()).n : 0 }));
export default { key: 'yeucau', super: superApi, firm, tenant };
