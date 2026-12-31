// GET /api/files/:link → nội dung tệp; link mã hóa theo phiên đăng nhập (xem filelink.js), lấy từ GET /api/files · DELETE /api/files/:id → xóa (chỉ khi chứng từ chưa ghi sổ, hoặc quản trị viên)
import { json, fail } from '../../_lib/auth.js';
import { logAccount } from '../../_lib/admin.js';
import { openLink } from '../../_lib/filelink.js';
import { fileFilter, findDoc } from '../../_lib/files.js';
import { editsFiles } from '../../_lib/sync.js';
import { fileGate } from '../../_lib/ketoan/tep.js';

export async function onRequestGet(context) {
  const { env, params, data, request } = context;
  const dl = new URL(request.url).searchParams.get('dl') ? 'attachment' : 'inline';
  const id = await openLink(request, data.session.tid, String(params.id));
  if (!id) return fail(404, 'Link không dùng được. Hãy mở tệp từ chứng từ trong phần mềm.');
  const row = await env.DB.prepare('SELECT name, mime, data, doc_kind, doc_id FROM attachments WHERE id = ? AND tenant_id = ?').bind(id, data.session.tid).first();
  if (!row || !(await fileFilter(env.DB, data.session))(row.doc_kind, row.doc_id)) return fail(404, 'Không tìm thấy tệp.');
  const no = await fileGate(context, id); if (no) return no; // doanh nghiệp đang ở chế độ tệp chỉ xem
  return new Response(row.data instanceof ArrayBuffer ? row.data : new Uint8Array(row.data), { headers: {
    'Content-Type': row.mime, 'Content-Disposition': dl + "; filename*=UTF-8''" + encodeURIComponent(row.name),
    'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" } });
}

export async function onRequestDelete({ env, params, data }) {
  const s = data.session; const db = env.DB;
  const row = await db.prepare('SELECT id, doc_kind, doc_id, name FROM attachments WHERE id = ? AND tenant_id = ?').bind(+params.id, s.tid).first();
  if (!row) return fail(404, 'Không tìm thấy tệp.');
  const d = await findDoc(db, s.tid, row.doc_kind, row.doc_id);
  if (!editsFiles(row.doc_kind, d, s.perms, s.user)) return fail(403, 'Bạn không có quyền xóa tệp của chứng từ này.');
  if (d && d.status === 'POSTED' && !s.isAdmin) return fail(403, 'Chứng từ đã ghi sổ: chỉ quản trị viên được xóa tệp đính kèm.');
  await db.prepare('DELETE FROM attachments WHERE id = ?').bind(row.id).run();
  await logAccount(db, s.tid, s.actor, (d && d.no) || row.doc_id, 'Xóa tệp đính kèm', row.name);
  return json({ ok: true });
}
