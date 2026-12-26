// Kiểm tra và ghi quyền của tài khoản nhân sự Superadmin.
import { HttpErr } from './admin.js';
import { SUPER_PERMS, SUPER_SHORT } from './super.js';

export async function cleanStaff(db, b) {
  const name = String(b.name || '').trim().slice(0, 80);
  if (!name) throw new HttpErr(400, 'Nhập tên nhân sự.');
  if (!Array.isArray(b.perms) || b.perms.some((p) => !Object.hasOwn(SUPER_PERMS, p))) throw new HttpErr(400, 'Danh sách quyền không hợp lệ.');
  if (typeof b.allTenants !== 'boolean' || !Array.isArray(b.tenants)) throw new HttpErr(400, 'Danh sách doanh nghiệp không hợp lệ.');
  const perms = Object.keys(SUPER_PERMS).filter((p) => b.perms.includes(p));
  if (!perms.length) throw new HttpErr(400, 'Chọn ít nhất một quyền.');
  const tenants = b.allTenants ? [] : [...new Set(b.tenants.map(Number))];
  const known = new Map(((await db.prepare('SELECT id, code FROM tenants').all()).results || []).map((t) => [t.id, t.code]));
  if (tenants.some((t) => !known.has(t))) throw new HttpErr(400, 'Có doanh nghiệp không tồn tại.');
  if (!b.allTenants && !tenants.length && perms.some((p) => !['create', 'system', 'guide'].includes(p))) throw new HttpErr(400, 'Chọn doanh nghiệp giao cho nhân sự này.');
  return { name, perms, allTenants: b.allTenants, tenants, codes: tenants.map((t) => known.get(t)) };
}
export const staffNote = (v) => `${v.name} · quyền: ${v.perms.map((p) => SUPER_SHORT[p]).join('; ')} · doanh nghiệp: ${v.allTenants ? 'tất cả' : v.codes.join(', ') || 'chưa giao'}`;
export const tenantStmts = (db, id, tenants) => [
  db.prepare('DELETE FROM super_tenants WHERE account_id = ?').bind(id),
  ...tenants.map((t) => db.prepare('INSERT INTO super_tenants (account_id, tenant_id) VALUES (?, ?)').bind(id, t)),
];
