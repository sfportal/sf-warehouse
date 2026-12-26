// Tiện ích cho các API quản trị.
import { fail } from './auth.js';
import { serverFault } from './syslog.js';

export function requireAdmin(context) {
  const s = context.data.session;
  if (!s) return fail(401, 'Cần đăng nhập.');
  if (!s.isAdmin) return fail(403, 'Cần quyền Quản trị (Cấu hình) để dùng chức năng này.');
  return null;
}

export class HttpErr extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function handle(fn) {
  return async (context) => {
    try { return await fn(context); }
    catch (e) {
      if (e instanceof HttpErr) return fail(e.status, e.message);
      if (String(e.message || '').includes('accounts.email')) return fail(409, 'Email này đã được dùng cho tài khoản khác.');
      return serverFault(context, e);
    }
  };
}

export async function logAccount(db, tid, actor, target, action, detail) {
  try {
    await db.prepare('INSERT INTO account_log (tenant_id, actor, target, action, detail) VALUES (?, ?, ?, ?, ?)').bind(tid ?? null, actor || null, target || null, action, detail || null).run();
  } catch (e) { console.error('account_log', e); }
}

/** Chặn đưa dữ liệu ra ngoài khi Superadmin chưa bật quyền xuất dữ liệu cho doanh nghiệp. */
export function requireExport(context) {
  return context.data.session.canExport ? null : fail(403, 'Doanh nghiệp chưa được bật quyền xuất dữ liệu. Hãy liên hệ nhà cung cấp phần mềm.', { code: 'NO_EXPORT' });
}
