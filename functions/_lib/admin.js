// Tiện ích cho các API quản trị.
import { fail } from './auth.js';
import { SUPER_PERMS, superCan, superSees } from './super.js';
import { serverFault } from './syslog.js';

export function requireAdmin(context) {
  const s = context.data.session;
  if (!s) return fail(401, 'Cần đăng nhập.');
  if (!s.isAdmin) return fail(403, 'Cần quyền Quản trị (Cấu hình) để dùng chức năng này.');
  return null;
}

/** Thêm, sửa tài khoản đăng nhập. Superadmin đang vào doanh nghiệp thì cần thêm quyền Mật khẩu chủ, để không tạo được lối vào riêng. */
export function requireAccounts(context) {
  const s = context.data.session;
  if (s && s.viaSuper && !s.superAccounts) return fail(403, 'Tài khoản Superadmin của bạn chưa được cấp quyền: ' + SUPER_PERMS.password + '. Hãy nhờ chủ doanh nghiệp hoặc Owner.');
  return requireAdmin(context);
}

/** Chỉ người toàn quyền (khôi phục dữ liệu thay cả vai trò và nhân sự). */
export function requireFull(context) {
  return context.data.session.perms.includes('*') ? null : fail(403, 'Chỉ người toàn quyền hoặc chủ doanh nghiệp dùng được chức năng này.');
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

/** Quyền Superadmin theo việc; có tid thì phải là doanh nghiệp được giao (ngoài phạm vi coi như không tồn tại). */
export function needSuper(context, perm, tid) {
  const a = context.data.superSession.account;
  if (tid !== undefined && !superSees(a, tid)) throw new HttpErr(404, 'Không tìm thấy doanh nghiệp.');
  if (!superCan(a, perm)) throw new HttpErr(403, 'Tài khoản của bạn chưa được cấp quyền: ' + SUPER_PERMS[perm] + '.');
}
