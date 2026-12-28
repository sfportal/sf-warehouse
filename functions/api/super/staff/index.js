// Tài khoản nhân sự Superadmin (middleware chỉ cho Owner vào).
//   GET  /api/super/staff → tài khoản, danh mục quyền, doanh nghiệp, nhật ký vào nhanh, nhật ký thao tác gần đây
//   POST /api/super/staff {email, name, password, perms[], allTenants, tenants[]} → tạo tài khoản, phải đổi mật khẩu ở lần đăng nhập đầu
import { json, readJson, hashPassword, passwordProblem, normEmail, validEmail } from '../../../_lib/auth.js';
import { handle, HttpErr, logAccount } from '../../../_lib/admin.js';
import { SUPER_PERMS, SUPER_SHORT, parsePerms } from '../../../_lib/super.js';
import { listVisits } from '../../../_lib/super-visits.js';
import { lockedSql } from '../../../_lib/login-limit.js';
import { cleanStaff, staffNote, tenantStmts } from '../../../_lib/super-staff.js';

export const onRequestGet = handle(async ({ env }) => {
  const db = env.DB;
  const [a, st, t, log, visits] = await db.batch([
    db.prepare(`SELECT id, email, name, status, is_owner, perms, all_tenants, must_change, totp_on, last_login_at, created_at, created_by, ${lockedSql("'s:' || lower(email)")} AS temp_locked FROM super_accounts ORDER BY is_owner DESC, id`),
    db.prepare('SELECT account_id, tenant_id FROM super_tenants'),
    db.prepare('SELECT id, code, name FROM tenants ORDER BY id'),
    db.prepare("SELECT l.at, l.actor, l.target, l.action, l.detail, t.code FROM account_log l LEFT JOIN tenants t ON t.id = l.tenant_id WHERE l.actor LIKE 'super:%' ORDER BY l.id DESC LIMIT 100"),
    listVisits(db),
  ]);
  return json({
    accounts: a.results.map((x) => ({ ...x, perms: parsePerms(x.perms), tenants: st.results.filter((s) => s.account_id === x.id).map((s) => s.tenant_id) })),
    perms: SUPER_PERMS, short: SUPER_SHORT, tenants: t.results, log: log.results, visits: visits.results,
  });
});

export const onRequestPost = handle(async ({ env, request, data }) => {
  const db = env.DB, b = await readJson(request);
  if (!b) throw new HttpErr(400, 'Dữ liệu không hợp lệ.');
  const email = normEmail(b.email);
  if (!validEmail(email)) throw new HttpErr(400, 'Email không hợp lệ.');
  const p = passwordProblem(b.password); if (p) throw new HttpErr(400, p);
  const v = await cleanStaff(db, b);
  if (await db.prepare('SELECT id FROM super_accounts WHERE email = ?').bind(email).first()) throw new HttpErr(409, 'Email này đã có tài khoản Superadmin.');
  const by = 'super:' + data.superSession.account.email;
  const r = await db.prepare('INSERT INTO super_accounts (email, name, pass_hash, must_change, perms, all_tenants, created_by) VALUES (?, ?, ?, 1, ?, ?, ?)')
    .bind(email, v.name, await hashPassword(b.password), JSON.stringify(v.perms), v.allTenants ? 1 : 0, by).run();
  const id = r.meta.last_row_id;
  await db.batch(tenantStmts(db, id, v.tenants));
  await logAccount(db, null, by, email, 'Tạo tài khoản Superadmin', staffNote(v));
  return json({ ok: true, id }, 201);
});
