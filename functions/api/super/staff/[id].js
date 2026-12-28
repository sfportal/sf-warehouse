// PATCH  /api/super/staff/:id {name, perms, allTenants, tenants} | {status:'Active'|'Locked'} | {password}
//        {twoFactor:false} gỡ xác thực hai lớp cho nhân sự mất điện thoại
// DELETE /api/super/staff/:id
// Chỉ Owner (middleware). Không đụng được tài khoản Owner. Quyền mới có hiệu lực ngay ở lần gọi kế tiếp, kể cả phiên đang mở trong doanh nghiệp.
import { json, readJson, hashPassword, passwordProblem } from '../../../_lib/auth.js';
import { handle, HttpErr, logAccount } from '../../../_lib/admin.js';
import { dropSuper } from '../../../_lib/alerts.js';
import { closeVisits } from '../../../_lib/super-visits.js';
import { clearTries, superWho } from '../../../_lib/login-limit.js';
import { cleanStaff, staffNote, tenantStmts } from '../../../_lib/super-staff.js';

async function target(context) {
  const a = await context.env.DB.prepare('SELECT id, email, is_owner FROM super_accounts WHERE id = ?').bind(+context.params.id).first();
  if (!a) throw new HttpErr(404, 'Không tìm thấy tài khoản.');
  if (a.is_owner) throw new HttpErr(403, 'Không thay đổi được tài khoản Owner.');
  return a;
}
// Đăng xuất khỏi Superadmin và khỏi mọi doanh nghiệp đang vào
const signOut = (db, a, why) => [
  db.prepare('DELETE FROM super_sessions WHERE account_id = ?').bind(a.id),
  ...closeVisits(db, why, 'via_super = ?', a.email),
];

export const onRequestPatch = handle(async (context) => {
  const { env, request, data } = context, db = env.DB;
  const a = await target(context), b = await readJson(request), by = 'super:' + data.superSession.account.email;
  if (!b) throw new HttpErr(400, 'Dữ liệu không hợp lệ.');
  if (b.password !== undefined) {
    const p = passwordProblem(b.password); if (p) throw new HttpErr(400, p);
    await db.batch([db.prepare("UPDATE super_accounts SET pass_hash = ?, must_change = 1, updated_at = datetime('now') WHERE id = ?").bind(await hashPassword(b.password), a.id), clearTries(db, superWho(a.email.toLowerCase())), ...signOut(db, a, 'Owner đặt lại mật khẩu')]);
    await dropSuper(db, { accountId: a.id });
    await logAccount(db, null, by, a.email, 'Đặt lại mật khẩu Superadmin', '');
  } else if (b.twoFactor === false) { // nhân sự mất điện thoại và hết mã dự phòng
    await db.batch([db.prepare("UPDATE super_accounts SET totp_on = 0, totp_secret = NULL, totp_codes = '[]', updated_at = datetime('now') WHERE id = ?").bind(a.id), ...signOut(db, a, 'Owner gỡ xác thực hai lớp')]);
    await dropSuper(db, { accountId: a.id });
    await logAccount(db, null, by, a.email, 'Gỡ xác thực hai lớp', '');
  } else if (b.status !== undefined) {
    if (!['Active', 'Locked'].includes(b.status)) throw new HttpErr(400, 'Trạng thái không hợp lệ.');
    const lock = b.status === 'Locked';
    await db.batch([db.prepare("UPDATE super_accounts SET status = ?, updated_at = datetime('now') WHERE id = ?").bind(b.status, a.id), ...(lock ? signOut(db, a, 'Owner khóa tài khoản') : [])]);
    if (lock) await dropSuper(db, { accountId: a.id });
    await logAccount(db, null, by, a.email, lock ? 'Khóa tài khoản Superadmin' : 'Mở khóa tài khoản Superadmin', '');
  } else {
    const v = await cleanStaff(db, b);
    await db.batch([db.prepare("UPDATE super_accounts SET name = ?, perms = ?, all_tenants = ?, updated_at = datetime('now') WHERE id = ?").bind(v.name, JSON.stringify(v.perms), v.allTenants ? 1 : 0, a.id), ...tenantStmts(db, a.id, v.tenants),
      ...(v.perms.includes('enter') ? (v.allTenants ? [] : closeVisits(db, 'Owner rút quyền', 'via_super = ? AND account_id NOT IN (SELECT c.id FROM accounts c JOIN super_tenants x ON x.tenant_id = c.tenant_id WHERE x.account_id = ?)', a.email, a.id)) : closeVisits(db, 'Owner rút quyền', 'via_super = ?', a.email))]);
    await logAccount(db, null, by, a.email, 'Sửa quyền Superadmin', staffNote(v));
  }
  return json({ ok: true });
});

export const onRequestDelete = handle(async (context) => {
  const db = context.env.DB, a = await target(context);
  await dropSuper(db, { accountId: a.id });
  await db.batch([...signOut(db, a, 'Owner xóa tài khoản'), db.prepare('DELETE FROM super_tenants WHERE account_id = ?').bind(a.id), db.prepare('DELETE FROM super_accounts WHERE id = ? AND is_owner = 0').bind(a.id)]);
  await logAccount(db, null, 'super:' + context.data.superSession.account.email, a.email, 'Xóa tài khoản Superadmin', '');
  return json({ ok: true });
});
