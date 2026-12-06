// GET /api/files/:id → nội dung tệp · DELETE /api/files/:id → xóa (chỉ khi chứng từ chưa ghi sổ, hoặc quản trị viên)
import { json, fail } from '../../_lib/auth.js';
import { logAccount } from '../../_lib/admin.js';
import { canWrite, findDoc } from '../../_lib/files.js';

export async function onRequestGet({ env, params, data, request }) {
  const dl = new URL(request.url).searchParams.get('dl') ? 'attachment' : 'inline';
  const row = await env.DB.prepare('SELECT name, mime, data FROM attachments WHERE id = ? AND tenant_id = ?').bind(+params.id, data.session.tid).first();
  if (!row) return fail(404, 'Không tìm thấy tệp.');
  return new Response(row.data instanceof ArrayBuffer ? row.data : new Uint8Array(row.data), { headers: {
    'Content-Type': row.mime, 'Content-Disposition': dl + "; filename*=UTF-8''" + encodeURIComponent(row.name),
    'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox" } });
}

export async function onRequestDelete({ env, params, data }) {
  const s = data.session; const db = env.DB;
  if (!canWrite(s)) return fail(403, 'Tài khoản chỉ có quyền xem.');
  const row = await db.prepare('SELECT id, doc_kind, doc_id, name FROM attachments WHERE id = ? AND tenant_id = ?').bind(+params.id, s.tid).first();
  if (!row) return fail(404, 'Không tìm thấy tệp.');
  const d = await findDoc(db, s.tid, row.doc_kind, row.doc_id);
  if (d && d.status === 'POSTED' && !s.isAdmin) return fail(403, 'Chứng từ đã ghi sổ: chỉ quản trị viên được xóa tệp đính kèm.');
  await db.prepare('DELETE FROM attachments WHERE id = ?').bind(row.id).run();
  await logAccount(db, s.tid, s.viaSuper ? 'super:' + s.viaSuper : s.account.email, (d && d.no) || row.doc_id, 'Xóa tệp đính kèm', row.name);
  return json({ ok: true });
}
