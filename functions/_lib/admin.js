// Tiện ích cho các API quản trị.
import { fail } from './auth.js';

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
      if (String(e.message || '').includes('UNIQUE constraint failed: accounts.email')) return fail(409, 'Email này đã được dùng cho tài khoản khác.');
      console.error(e);
      return fail(500, 'Lỗi hệ thống: ' + e.message);
    }
  };
}

export async function logAccount(db, actor, target, action, detail) {
  try {
    await db.prepare('INSERT INTO account_log (actor, target, action, detail) VALUES (?, ?, ?, ?)').bind(actor || null, target || null, action, detail || null).run();
  } catch (e) { console.error('account_log', e); }
}
