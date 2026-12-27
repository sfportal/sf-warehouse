// GET  /api/files?kind=receipts&doc=D1  → danh sách tệp của chứng từ
// GET  /api/files?link=ID               → link mã hóa của một tệp (Kho lưu trữ xin khi bấm xem, tải)
// GET  /api/files?all=1                 → mọi tệp của doanh nghiệp (metadata, cho Kho lưu trữ)
// GET  /api/files?summary=1             → số tệp theo chứng từ và nhóm (dùng cho cảnh báo thiếu hồ sơ)
// POST /api/files (multipart: file, kind, doc, category) → thêm tệp (≤ 1 MB, ≤ 3 tệp mỗi nhóm)
import { json, fail } from '../../_lib/auth.js';
import { logAccount } from '../../_lib/admin.js';
import { editsFiles, scopeOf } from '../../_lib/sync.js';
import { withLinks } from '../../_lib/filelink.js';
import { MAX_SIZE, MAX_PER_DOC, MAX_PER_CAT, CATEGORIES, MIMES, KINDS, fileFilter, findDoc, sniffMime } from '../../_lib/files.js';

export async function onRequestGet({ request, env, data }) {
  const s = data.session; const u = new URL(request.url);
  const sees = await fileFilter(env.DB, s);
  const one = +u.searchParams.get('link');
  if (one) {
    const f = await env.DB.prepare('SELECT id, doc_kind, doc_id FROM attachments WHERE id = ? AND tenant_id = ?').bind(one, s.tid).first();
    if (!f || !sees(f.doc_kind, f.doc_id)) return fail(404, 'Không tìm thấy tệp.');
    return json({ url: (await withLinks(request, s.tid, [{ id: f.id }]))[0].url });
  }
  if (u.searchParams.get('all')) {
    const q = await env.DB.prepare("SELECT id, doc_kind, doc_id, name, mime, size, COALESCE(category, 'other') AS category, created_by, created_at FROM attachments WHERE tenant_id = ? ORDER BY id DESC LIMIT 5000").bind(s.tid).all();
    return json({ files: (q.results || []).filter((f) => sees(f.doc_kind, f.doc_id)) });
  }
  if (u.searchParams.get('summary')) { // chỉ là số lượng: nhân viên văn phòng cần để thấy phiếu nào thiếu hồ sơ
    const { field } = scopeOf(s.perms);
    const q = await env.DB.prepare("SELECT doc_kind AS k, doc_id AS d, COALESCE(category, 'other') AS c, COUNT(*) AS n FROM attachments WHERE tenant_id = ? GROUP BY doc_kind, doc_id, COALESCE(category, 'other')").bind(s.tid).all();
    return json({ summary: (q.results || []).filter((r) => !field || sees(r.k, r.d)).map((r) => [r.k, r.d, r.c, r.n]) });
  }
  const kind = u.searchParams.get('kind'), doc = u.searchParams.get('doc');
  if (!KINDS.includes(kind) || !doc) return fail(400, 'Thiếu loại hoặc mã chứng từ.');
  const hidden = !sees(kind, doc);
  const r = await env.DB.prepare("SELECT id, name, mime, size, COALESCE(category, 'other') AS category, created_by, created_at FROM attachments WHERE tenant_id = ? AND doc_kind = ? AND doc_id = ? ORDER BY id").bind(s.tid, kind, doc).all();
  // Không được xem phiếu thì chỉ thấy tên tệp do chính mình gửi, để điện thoại biết ảnh nào đã lên.
  if (hidden) return json({ files: (r.results || []).filter((f) => f.created_by === s.user.name).map((f) => ({ name: f.name, category: f.category })), hidden: true, max: MAX_PER_DOC, maxPerCategory: MAX_PER_CAT, maxSize: MAX_SIZE });
  return json({ files: await withLinks(request, s.tid, r.results || []), max: MAX_PER_DOC, maxPerCategory: MAX_PER_CAT, maxSize: MAX_SIZE });
}

export async function onRequestPost({ request, env, data }) {
  const s = data.session; const db = env.DB;
  let form; try { form = await request.formData(); } catch (e) { return fail(400, 'Dữ liệu tải lên không hợp lệ.'); }
  const kind = String(form.get('kind') || ''), docId = String(form.get('doc') || ''), file = form.get('file');
  const category = CATEGORIES.includes(String(form.get('category'))) ? String(form.get('category')) : 'other';
  if (!KINDS.includes(kind) || !docId) return fail(400, 'Thiếu loại hoặc mã chứng từ.');
  if (!file || typeof file === 'string') return fail(400, 'Chưa chọn tệp.');
  if (!MIMES[file.type]) return fail(400, 'Chỉ nhận ảnh (JPG, PNG, WEBP) hoặc PDF.');
  if (file.size > MAX_SIZE) return fail(400, 'Tệp vượt quá 1 MB.');
  const buf = await file.arrayBuffer(), mime = sniffMime(buf);
  if (!mime) return fail(400, 'Nội dung tệp không phải ảnh (JPG, PNG, WEBP) hoặc PDF.');
  const d = await findDoc(db, s.tid, kind, docId);
  if (!d) return fail(404, 'Không tìm thấy chứng từ. Hãy lưu nháp trước khi đính kèm.');
  if (!editsFiles(kind, d, s.perms, s.user)) return fail(403, 'Bạn không có quyền đính kèm tệp vào chứng từ này.');
  const n = await db.prepare('SELECT COUNT(*) AS n FROM attachments WHERE tenant_id = ? AND doc_kind = ? AND doc_id = ?').bind(s.tid, kind, docId).first();
  if (n && n.n >= MAX_PER_DOC) return fail(400, 'Mỗi chứng từ tối đa ' + MAX_PER_DOC + ' tệp.');
  const nc = await db.prepare("SELECT COUNT(*) AS n FROM attachments WHERE tenant_id = ? AND doc_kind = ? AND doc_id = ? AND COALESCE(category, 'other') = ?").bind(s.tid, kind, docId, category).first();
  if (nc && nc.n >= MAX_PER_CAT) return fail(400, 'Mỗi nhóm tệp tối đa ' + MAX_PER_CAT + ' tệp.');
  const name = String(file.name || 'tep').replace(/[\\/\r\n]/g, '_').slice(0, 120);
  const r = await db.prepare('INSERT INTO attachments (tenant_id, doc_kind, doc_id, name, mime, size, data, created_by, category) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(s.tid, kind, docId, name, mime, buf.byteLength, buf, s.user.name, category).run();
  await logAccount(db, s.tid, s.viaSuper ? 'super:' + s.viaSuper : s.account.email, d.no || docId, 'Đính kèm tệp', name + ' (' + Math.round(buf.byteLength / 1024) + ' KB)');
  return json({ ok: true, id: r.meta.last_row_id });
}
