// Phần 2: soát chứng từ. Doanh nghiệp gửi (hoặc tự gửi khi ghi sổ), kế toán trả lại để sửa hoặc bấm Đã soát.
// Kết quả soát chỉ là khuyến nghị: không đổi phiếu, không chặn ghi sổ, xuất hàng hay chi tiền.
import { readState } from '../store.js';
import { scopeOf } from '../sync.js';
import { bad, firmLink, linksOfFirm, log, myLink, tell, text, writer } from './chung.js';
import { emit, on } from './hub.js';
import { CAT_LABEL, LOAI, canSend, checks, facts, findDoc, fingerprint, view } from './kiem.js';
import { addWorkHours, sqlTime } from './lich.js';

const SAU = 16, VIEC = 16, TRUOC = 4; // giờ làm việc: soát sau 2 ngày, việc phải sửa 2 ngày, soát trước mà chưa có giờ xe chạy
const KEYS = Object.keys(LOAI), now = () => sqlTime(Date.now()), dueIn = (h) => sqlTime(addWorkHours(Date.now(), h));
const PAGE = 100;
const filesOf = async (db, tid, kind, id) => (await db.prepare("SELECT id, name, mime, size, COALESCE(category, 'other') AS category FROM attachments WHERE tenant_id = ? AND doc_kind = ? AND doc_id = ? ORDER BY id").bind(tid, kind, id).all()).results;
const insertReview = (db, l, kind, d, F, o) => db.prepare(`INSERT INTO kt_reviews (link_id, tenant_id, firm_id, doc_kind, doc_id, doc_no, doc_date, party, amount, is_export, flow, depart_at, due_at, sent_by)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (link_id, doc_kind, doc_id) DO UPDATE SET status = 'ke_toan', redo = '', flow = excluded.flow, depart_at = excluded.depart_at, due_at = excluded.due_at,
    sent_by = excluded.sent_by, sent_at = datetime('now'), v = v + 1 WHERE kt_reviews.status = 'huy'`)
  .bind(l.id, l.tenant_id, l.firm_id, kind, d.id, F.doc_no, F.doc_date, F.party, F.amount, F.is_export, o.flow, o.depart || null, o.due, o.by);

/**
 * Đối chiếu các bộ đang soát với dữ liệu kho hiện tại: phiếu bị hủy, bộ bị sửa sau khi đã soát, bộ soát trước nay đã ghi sổ, phiếu mới cần tự gửi.
 * Chạy khi có người mở màn hình. Dữ liệu kho và tệp chưa đổi từ lần trước thì chỉ tốn một câu truy vấn.
 */
export async function sync(db, l) {
  const m = await db.prepare(`SELECT (SELECT rev FROM mi_state WHERE id = ?1) AS rev, (SELECT COUNT(*) || ':' || COALESCE(MAX(id), 0) FROM attachments WHERE tenant_id = ?1) AS files, (SELECT mark FROM kt_sync WHERE link_id = ?2) AS mark`).bind(l.tenant_id, l.id).first();
  const mark = [m.rev, m.files, l.auto_send, l.from_date].join('|'); if (mark === m.mark) return false;
  const rows = (await db.prepare('SELECT id, doc_kind, doc_id, doc_no, doc_date, party, amount, is_export, status, flow, hash, v, gone FROM kt_reviews WHERE link_id = ?').bind(l.id).all()).results, q = [];
  if (rows.length || l.auto_send) {
    const { state } = await readState(db, l.tenant_id), F = new Map(), D = new Map();
    for (const f of (await db.prepare("SELECT id, doc_kind AS k, doc_id AS d, COALESCE(category, 'other') AS category FROM attachments WHERE tenant_id = ? AND doc_kind IN ('receipts', 'costs', 'outbounds')").bind(l.tenant_id).all()).results) { const k = f.k + '|' + f.d; if (!F.has(k)) F.set(k, []); F.get(k).push(f); }
    for (const k of KEYS) for (const d of (state.docs || {})[k] || []) if (d) D.set(k + '|' + d.id, d);
    const set = (r, sql, ...b) => q.push(db.prepare(`UPDATE kt_reviews SET ${sql}, v = v + 1 WHERE id = ? AND v = ?`).bind(...b, r.id, r.v));
    for (const r of rows) {
      const key = r.doc_kind + '|' + r.doc_id, d = D.get(key);
      if (!d || d.status === 'CANCELLED') { if (r.status === 'da_soat') { if (!r.gone) set(r, 'gone = 1'); } else if (r.status !== 'huy') set(r, "status = 'huy'"); continue; }
      if (r.status === 'huy') continue;
      const x = facts(state, r.doc_kind, d), upd = 'doc_no = ?, doc_date = ?, party = ?, amount = ?, is_export = ?, gone = 0', vals = [x.doc_no, x.doc_date, x.party, x.amount, x.is_export], posted = d.status === 'POSTED';
      if (r.flow === 'truoc' && posted) set(r, upd + ", flow = 'sau', due_at = ?" + (r.status === 'da_soat' ? ", status = 'ke_toan', redo = 'sau'" : ''), ...vals, dueIn(SAU));
      else if (r.status === 'da_soat' && r.hash !== fingerprint(r.doc_kind, d, F.get(key) || [])) set(r, upd + ", status = 'ke_toan', redo = 'sua', due_at = ?", ...vals, dueIn(r.flow === 'sau' ? SAU : TRUOC));
      else if (r.gone || ['doc_no', 'doc_date', 'party', 'amount', 'is_export'].some((k, i) => r[k] !== vals[i])) set(r, upd, ...vals);
    }
    if (l.auto_send && !(await emit('sendCheck', { db, l })).length) {
      const known = new Set(rows.map((r) => r.doc_kind + '|' + r.doc_id));
      for (const k of ['receipts', 'outbounds']) for (const d of (state.docs || {})[k] || []) if (canSend(k, d) && d.status === 'POSTED' && d.date >= l.from_date && !known.has(k + '|' + d.id)) q.push(insertReview(db, l, k, d, facts(state, k, d), { flow: 'sau', due: dueIn(SAU), by: 'Tự gửi khi ghi sổ' }));
    }
  }
  for (let i = 0; i < q.length; i += PAGE) await db.batch(q.slice(i, i + PAGE));
  await db.prepare('INSERT INTO kt_sync (link_id, mark) VALUES (?, ?) ON CONFLICT (link_id) DO UPDATE SET mark = excluded.mark').bind(l.id, mark).run();
  return true;
}

const COLS = 'r.id, r.link_id, r.doc_kind, r.doc_id, r.doc_no, r.doc_date, r.party, r.amount, r.is_export, r.flow, r.status, r.redo, r.depart_at, r.due_at, r.sent_at, r.sent_by, r.approved_at, r.approved_by, r.first_at, r.gone, r.v';
const notesOf = async (db, ids) => { const out = []; for (let i = 0; i < ids.length; i += 90) { const p = ids.slice(i, i + 90); out.push(...(await db.prepare(`SELECT id, review_id, level, rule, cat, body, status, due_at, reply, done_by, done_at, created_by, created_at FROM kt_notes WHERE review_id IN (${p.map(() => '?')}) ORDER BY id`).bind(...p).all()).results); } return out; };
async function firmReview(c, id) {
  const r = await c.db.prepare('SELECT * FROM kt_reviews WHERE id = ? AND firm_id = ?').bind(+id || 0, c.me.firmId).first(); if (!r) bad('Không tìm thấy bộ chứng từ.', 404);
  return { r, l: await firmLink(c.db, c.me.firmId, r.link_id) };
}
const CHANGED = 'Bộ này vừa được đổi ở nơi khác. Mở lại để xem bản mới.';

const firm = {
  'GET viec': async (c) => {
    const links = await linksOfFirm(c.db, c.me.firmId); if (!links.length) return { items: [], counts: {} };
    for (let i = 0; i < links.length; i += 5) await Promise.all(links.slice(i, i + 5).map((l) => sync(c.db, l)));
    const ids = links.map((l) => l.id), IN = `link_id IN (${ids.map(() => '?')})`, st = c.q.get('tt') === 'da_soat' ? 'da_soat' : c.q.get('tt') === 'doanh_nghiep' ? 'doanh_nghiep' : 'ke_toan';
    const [items, n] = await c.db.batch([
      c.db.prepare(`SELECT ${COLS}, (SELECT COUNT(*) FROM kt_notes n WHERE n.review_id = r.id AND n.status = 'mo' AND n.level = 'phai') AS open_n FROM kt_reviews r WHERE r.${IN} AND r.status = ? ORDER BY ${st === 'da_soat' ? 'r.approved_at DESC' : 'r.due_at, r.id'} LIMIT 300`).bind(...ids, st),
      c.db.prepare(`SELECT status, COUNT(*) AS n FROM kt_reviews WHERE ${IN} GROUP BY status`).bind(...ids),
    ]);
    const name = new Map(links.map((l) => [l.id, l.t_name]));
    return { items: items.results.map((r) => ({ ...r, tenant: name.get(r.link_id) })), counts: Object.fromEntries(n.results.map((x) => [x.status, x.n])) };
  },
  'GET bo': async (c) => {
    const { r, l } = await firmReview(c, c.arg); await sync(c.db, l);
    const cur = await c.db.prepare(`SELECT ${COLS} FROM kt_reviews r WHERE r.id = ?`).bind(r.id).first(), { state } = await readState(c.db, l.tenant_id), d = findDoc(state, r.doc_kind, r.doc_id), files = await filesOf(c.db, l.tenant_id, r.doc_kind, r.doc_id);
    if (!d) bad('Phiếu này không còn trong dữ liệu của doanh nghiệp.', 404);
    const notes = await notesOf(c.db, [r.id]), answered = new Set(notes.filter((n) => n.status === 'xong' && n.rule).map((n) => n.rule));
    return { bo: { ...cur, tenant: l.t_name, hash: fingerprint(r.doc_kind, d, files) }, doc: view(state, r.doc_kind, d), files, notes, checks: checks(state, r.doc_kind, d, files, cur.flow === 'truoc').map((x) => ({ ...x, answered: !x.ok && answered.has(x.k) })), fee: (await emit('feeOf', { db: c.db, l, r }))[0] ?? null, cats: CAT_LABEL };
  },
  'POST tra': async (c) => {
    const { r, l } = await firmReview(c, c.b.id), L = (Array.isArray(c.b.notes) ? c.b.notes : []).slice(0, 30).map((n) => ({ body: text(n && n.body, 1000, 'nội dung cần sửa', true), level: n.level === 'nen' ? 'nen' : 'phai', rule: n.rule ? text(n.rule, 20, 'mã mục') : null, cat: n.cat ? text(n.cat, 20, 'nhóm giấy') : null }));
    if (!L.some((n) => n.level === 'phai')) bad('Ghi ít nhất một nội dung Phải sửa trước khi trả lại.');
    const op = crypto.randomUUID(), due = dueIn(VIEC);
    const res = await c.db.batch([
      c.db.prepare("UPDATE kt_reviews SET status = 'doanh_nghiep', due_at = ?, v = v + 1, op = ? WHERE id = ? AND v = ? AND status = 'ke_toan'").bind(due, op, r.id, +c.b.v),
      ...L.map((n) => c.db.prepare('INSERT INTO kt_notes (review_id, tenant_id, level, rule, cat, body, due_at, created_by) SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM kt_reviews WHERE id = ? AND op = ?)').bind(r.id, r.tenant_id, n.level, n.rule, n.cat, n.body, due, c.me.name, r.id, op)),
    ]);
    if (!res[0].meta.changes) bad(CHANGED, 409);
    tell(c, r.tenant_id, `Kế toán nhắc ${L.length} việc ở ${r.doc_no}`, L[0].body, 'ketoan');
    return { ok: true };
  },
  'POST xong': async (c) => {
    const { r, l } = await firmReview(c, c.b.id), cur = await readState(c.db, l.tenant_id), d = findDoc(cur.state, r.doc_kind, r.doc_id); if (!d || d.status === 'CANCELLED') bad('Phiếu này đã bị hủy.', 409);
    const files = await filesOf(c.db, l.tenant_id, r.doc_kind, r.doc_id), hash = fingerprint(r.doc_kind, d, files);
    if (c.b.hash !== hash) bad(CHANGED, 409);
    const flow = r.flow === 'truoc' && d.status === 'POSTED' ? 'sau' : r.flow, wrong = checks(cur.state, r.doc_kind, d, files, flow === 'truoc').filter((x) => !x.ok);
    if (wrong.length && c.b.confirm !== true) return Response.json({ code: 'CONFIRM', message: `Còn ${wrong.length} mục máy thấy chưa khớp. Bấm lần nữa nếu vẫn xác nhận đã soát.`, wrong: wrong.map((x) => x.t) }, { status: 409 });
    const op = crypto.randomUUID(), at = now();
    const more = (await emit('approved', { db: c.db, r, l, op, isExport: !!facts(cur.state, r.doc_kind, d).is_export })).flat();
    const nen = (Array.isArray(c.b.notes) ? c.b.notes : []).slice(0, 30).map((n) => text(n && n.body, 1000, 'nội dung nhắc', true));
    const res = await c.db.batch([
      c.db.prepare("UPDATE kt_reviews SET status = 'da_soat', redo = '', flow = ?, hash = ?, approved_by = ?, approved_at = ?, first_at = COALESCE(first_at, ?), v = v + 1, op = ? WHERE id = ? AND v = ? AND status = 'ke_toan'").bind(flow, hash, c.me.name, at, at, op, r.id, +c.b.v),
      ...more,
      ...nen.map((body) => c.db.prepare("INSERT INTO kt_notes (review_id, tenant_id, level, body, created_by) SELECT ?, ?, 'nen', ?, ? WHERE EXISTS (SELECT 1 FROM kt_reviews WHERE id = ? AND op = ?)").bind(r.id, r.tenant_id, body, c.me.name, r.id, op)),
    ]);
    if (!res[0].meta.changes) bad(CHANGED, 409);
    if (wrong.length) await log(c.db, { firm: r.firm_id, tenant: r.tenant_id, actor: c.me.email, action: 'Đã soát dù còn mục chưa khớp', detail: r.doc_no + ': ' + wrong.map((x) => x.t).join('; ') });
    if (r.flow === 'truoc') tell(c, r.tenant_id, `Đã soát ${r.doc_no} trước giờ xe chạy`, nen[0] || '', 'ketoan');
    return { ok: true };
  },
  // Tệp chỉ trả cho khung xem trong cổng: không có tên tải về, mở thẳng địa chỉ trên trình duyệt bị từ chối.
  'GET tep': async (c) => {
    if (c.request.headers.get('X-SF-Xem') !== '1') bad('Tệp chỉ xem được trong cổng kế toán.', 403);
    const { r, l } = await firmReview(c, c.q.get('bo')), f = await c.db.prepare('SELECT id, mime, data FROM attachments WHERE id = ? AND tenant_id = ? AND doc_kind = ? AND doc_id = ?').bind(+c.arg || 0, l.tenant_id, r.doc_kind, r.doc_id).first();
    if (!f) bad('Không tìm thấy tệp.', 404);
    await emit('viewed', { c, tid: l.tenant_id, side: 'kt', who: c.me.email, file: f.id });
    return new Response(f.data instanceof ArrayBuffer ? f.data : new Uint8Array(f.data), { headers: { 'Content-Type': f.mime, 'Content-Disposition': 'inline', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" } });
  },
};

/* ---- Doanh nghiệp ---- */
function departOf(v) {
  if (!v) return null; const t = Date.parse(v); if (isNaN(t)) bad('Giờ xe chạy không hợp lệ.');
  if (t < Date.now()) bad('Giờ xe chạy đã qua. Chọn giờ khác hoặc để trống.'); if (t > Date.now() + 60 * 864e5) bad('Giờ xe chạy quá xa.');
  return sqlTime(t);
}
const tenant = {
  'GET soat': async (c) => {
    const l = await myLink(c); if (l.live) await sync(c.db, l);
    const rows = (await c.db.prepare(`SELECT ${COLS} FROM kt_reviews r WHERE r.link_id = ? AND (r.status IN ('ke_toan', 'doanh_nghiep') OR (r.status = 'da_soat' AND r.approved_at > datetime('now', '-400 days'))) ORDER BY CASE r.status WHEN 'doanh_nghiep' THEN 0 WHEN 'ke_toan' THEN 1 ELSE 2 END, r.due_at, r.id DESC LIMIT 2000`).bind(l.id).all()).results;
    const notes = (await c.db.prepare("SELECT n.id, n.review_id, n.level, n.cat, n.body, n.status, n.due_at, n.reply, n.created_by, n.created_at FROM kt_notes n JOIN kt_reviews r ON r.id = n.review_id WHERE r.link_id = ? AND r.status <> 'huy' AND (n.status = 'mo' OR n.done_at > datetime('now', '-30 days')) ORDER BY n.id").bind(l.id).all()).results;
    return { items: rows, notes, stop: l.live ? (await emit('sendCheck', { db: c.db, l }))[0] || '' : 'Liên kết đang tạm dừng nên chưa gửi được.' };
  },
  'POST gui': async (c) => {
    writer(c); const l = await myLink(c, true), stop = (await emit('sendCheck', { db: c.db, l }))[0]; if (stop) bad(stop, 409);
    const L = (Array.isArray(c.b.docs) ? c.b.docs : []).slice(0, 200), depart = departOf(c.b.depart); if (!L.length) bad('Chọn phiếu cần gửi.');
    const { state } = await readState(c.db, c.me.tid), q = [], skip = [];
    for (const x of L) {
      const kind = String((x && x.kind) || ''), d = findDoc(state, kind, x && x.id); if (!d) bad('Không tìm thấy phiếu. Lưu phiếu rồi gửi lại.', 404);
      const F = facts(state, kind, d);
      if (!canSend(kind, d)) skip.push(F.doc_no + ': loại phiếu này không cần soát'); else if (d.date < l.from_date) skip.push(F.doc_no + ': trước ngày bắt đầu soát ' + l.from_date.split('-').reverse().join('/'));
      else { const pre = d.status !== 'POSTED'; q.push(insertReview(c.db, l, kind, d, F, { flow: pre ? 'truoc' : 'sau', depart: pre ? depart : null, due: pre ? depart || dueIn(TRUOC) : dueIn(SAU), by: c.me.user.name })); }
    }
    let n = 0; for (let i = 0; i < q.length; i += PAGE) for (const r of await c.db.batch(q.slice(i, i + PAGE))) n += r.meta.changes;
    return { ok: true, sent: n, already: q.length - n, skip };
  },
  'POST gio-xe': async (c) => {
    writer(c); const l = await myLink(c, true), t = departOf(c.b.depart);
    const r = await c.db.prepare("UPDATE kt_reviews SET depart_at = ?, due_at = CASE WHEN status = 'ke_toan' THEN ? ELSE due_at END, v = v + 1 WHERE id = ? AND link_id = ? AND flow = 'truoc' AND status IN ('ke_toan', 'doanh_nghiep')").bind(t, t || dueIn(TRUOC), +c.b.id || 0, l.id).run();
    if (!r.meta.changes) bad('Bộ này không còn chờ soát trước giờ xe chạy.', 409);
  },
  'POST rut': async (c) => {
    writer(c); const l = await myLink(c, true), r = await c.db.prepare("UPDATE kt_reviews SET status = 'huy', v = v + 1 WHERE id = ? AND link_id = ? AND status = 'ke_toan' AND first_at IS NULL").bind(+c.b.id || 0, l.id).run();
    if (!r.meta.changes) bad('Chỉ rút được bộ đang chờ kế toán và chưa soát lần nào.', 409);
  },
  /** Xử lý một việc kế toán nhắc. Hết việc phải sửa thì bộ tự về lượt kế toán. */
  'POST xu-ly': async (c) => {
    writer(c); const l = await myLink(c, true), n = await c.db.prepare('SELECT n.id, n.review_id, n.status, r.flow, r.depart_at, r.doc_no FROM kt_notes n JOIN kt_reviews r ON r.id = n.review_id WHERE n.id = ? AND r.link_id = ?').bind(+c.b.id || 0, l.id).first();
    if (!n) bad('Không tìm thấy việc này.', 404); if (n.status === 'xong') return { ok: true, back: false };
    const reply = text(c.b.reply, 1000, 'câu trả lời', true), due = n.flow === 'truoc' ? (n.depart_at && n.depart_at > now() ? n.depart_at : dueIn(TRUOC)) : dueIn(SAU);
    const res = await c.db.batch([
      c.db.prepare("UPDATE kt_notes SET status = 'xong', reply = ?, done_by = ?, done_at = datetime('now') WHERE id = ? AND status = 'mo'").bind(reply, c.me.user.name, n.id),
      c.db.prepare("UPDATE kt_reviews SET status = 'ke_toan', redo = 'tra_loi', due_at = ?, v = v + 1 WHERE id = ? AND status = 'doanh_nghiep' AND NOT EXISTS (SELECT 1 FROM kt_notes WHERE review_id = ? AND status = 'mo' AND level = 'phai')").bind(due, n.review_id, n.review_id),
    ]);
    return { ok: true, back: res[1].meta.changes > 0 };
  },
};
on('tenantMe', async ({ db, link, me }) => (scopeOf(me.perms).wide ? { viec: (await db.prepare("SELECT COUNT(*) AS n FROM kt_notes n JOIN kt_reviews r ON r.id = n.review_id WHERE r.link_id = ? AND r.status = 'doanh_nghiep' AND n.status = 'mo' AND n.level = 'phai'").bind(link.id).first()).n } : { viec: 0 }));
on('superTong', async ({ db }) => ({ soat: (await db.prepare("SELECT link_id, SUM(status = 'ke_toan') AS kt, SUM(status = 'doanh_nghiep') AS dn, SUM(status = 'da_soat') AS xong, SUM(status = 'ke_toan' AND due_at < datetime('now')) AS tre FROM kt_reviews GROUP BY link_id").all()).results }));
export default { key: 'soat', firm, tenant };
