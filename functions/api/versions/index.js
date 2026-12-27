// GET  /api/versions → phiên bản ứng dụng, phiên bản dữ liệu hiện tại và danh sách bản lưu
// POST /api/versions → tạo bản lưu dữ liệu có tên (quản trị viên)
import { json, readJson } from '../../_lib/auth.js';
import { listSnapshots, createSnapshot } from '../../_lib/store.js';
import { requireAdmin, handle, HttpErr } from '../../_lib/admin.js';
import pkg from '../../../package.json';

export const onRequestGet = handle(async (context) => {
  const db = context.env.DB;
  const s = context.data.session;
  const row = await db.prepare('SELECT rev, updated_at, length(state) AS bytes FROM mi_state WHERE id = ?').bind(s.tid).first();
  return json({
    app: { version: pkg.version, commit: context.env.CF_PAGES_COMMIT_SHA || null, branch: context.env.CF_PAGES_BRANCH || null },
    data: row ? { rev: row.rev, updatedAt: row.updated_at, bytes: row.bytes } : null,
    snapshots: s.isAdmin ? await listSnapshots(db, s.tid) : [],
    canManage: s.isAdmin,
    canExport: s.canExport,
    canRestore: s.perms.includes('*'),
    canDelete: s.isOwner && !s.viaSuper,
    tenant: s.tenant,
  });
});

export const onRequestPost = handle(async (context) => {
  const deny = requireAdmin(context); if (deny) return deny;
  const b = (await readJson(context.request)) || {};
  const label = String(b.label || '').trim().slice(0, 120);
  if (!label) throw new HttpErr(400, 'Đặt tên cho bản lưu (ví dụ: Chốt sổ tháng 11).');
  const id = await createSnapshot(context.env.DB, context.data.session.tid, { label, kind: 'manual', by: context.data.session.account.email });
  return json({ ok: true, id }, 201);
});
