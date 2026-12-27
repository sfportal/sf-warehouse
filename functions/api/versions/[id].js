// GET    /api/versions/:id  → tải bản lưu dạng JSON
// POST   /api/versions/:id  {action:'restore'} → khôi phục dữ liệu về bản lưu này
// DELETE /api/versions/:id  → xóa bản lưu
import { json, readJson } from '../../_lib/auth.js';
import { readSnapshot, restoreSnapshot, stripSecrets } from '../../_lib/store.js';
import { requireAdmin, requireExport, requireFull, handle, HttpErr, logAccount } from '../../_lib/admin.js';

export const onRequestGet = handle(async (context) => {
  const deny = requireAdmin(context) || requireExport(context); if (deny) return deny;
  const snap = await readSnapshot(context.env.DB, context.data.session.tid, +context.params.id);
  if (!snap) throw new HttpErr(404, 'Không tìm thấy bản lưu.');
  await logAccount(context.env.DB, context.data.session.tid, context.data.session.account.email, 'du-lieu', 'Tải bản lưu dữ liệu', 'bản #' + snap.id);
  const name = `sf-warehouse-ban-luu-${snap.id}-${String(snap.created_at).slice(0, 10)}.json`;
  return new Response(JSON.stringify(stripSecrets(snap.state), null, 1), {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' },
  });
});

export const onRequestPost = handle(async (context) => {
  const deny = requireAdmin(context) || requireFull(context); if (deny) return deny;
  const b = (await readJson(context.request)) || {};
  if (b.action !== 'restore') throw new HttpErr(400, 'Thao tác không hợp lệ.');
  if (b.confirm !== 'KHOI-PHUC') throw new HttpErr(400, 'Cần xác nhận khôi phục.');
  const r = await restoreSnapshot(context.env.DB, context.data.session.tid, +context.params.id, context.data.session.account.email);
  if (!r) throw new HttpErr(404, 'Không tìm thấy bản lưu.');
  await logAccount(context.env.DB, context.data.session.tid, context.data.session.account.email, 'du-lieu', 'Khôi phục dữ liệu', 'bản #' + context.params.id);
  return json({ ok: true, rev: r.rev });
});

export const onRequestDelete = handle(async (context) => {
  const s = context.data.session;
  if (!s.isOwner || s.viaSuper) throw new HttpErr(403, 'Chỉ chủ doanh nghiệp xóa được bản lưu.');
  const r = await context.env.DB.prepare('DELETE FROM mi_state_backups WHERE id = ? AND tenant_id = ?').bind(+context.params.id, context.data.session.tid).run();
  if (!r.meta.changes) throw new HttpErr(404, 'Không tìm thấy bản lưu.');
  await logAccount(context.env.DB, s.tid, s.account.email, 'du-lieu', 'Xóa bản lưu dữ liệu', 'bản #' + context.params.id);
  return json({ ok: true });
});
