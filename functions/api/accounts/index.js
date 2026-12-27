// GET  /api/accounts  → danh sách nhân sự kèm tài khoản đăng nhập, vai trò
// POST /api/accounts  → cấp tài khoản (cho nhân sự có sẵn hoặc tạo nhân sự mới)
import { json, readJson, hashPassword, passwordProblem, normEmail, validEmail, nextUserId, pushAudit, permsOf } from '../../_lib/auth.js';
import { ensureState, mutateState } from '../../_lib/store.js';
import { covers } from '../../_lib/guard.js';
import { lockedSql } from '../../_lib/login-limit.js';
import { requireAdmin, requireAccounts, handle, HttpErr, logAccount } from '../../_lib/admin.js';

export const onRequestGet = handle(async (context) => {
  const deny = requireAdmin(context); if (deny) return deny;
  const db = context.env.DB;
  const tid = context.data.session.tid;
  const cur = await ensureState(db, tid);
  const r = await db.prepare(
    `SELECT a.id, a.email, a.user_id, a.status, a.must_change, a.is_owner, a.last_login_at, a.created_at,
            ${lockedSql("'t:' || a.tenant_id || ':' || lower(a.email)")} AS temp_locked,
            (SELECT COUNT(*) FROM sessions s WHERE s.account_id = a.id AND s.expires_at > datetime('now')) AS sessions
     FROM accounts a WHERE a.tenant_id = ? ORDER BY a.created_at`
  ).bind(tid).all();
  const accounts = r.results || [];
  const staff = (cur.state.users || []).map((u) => ({
    id: u.id, name: u.name, title: u.title || '', role: u.role, status: u.status,
    accounts: accounts.filter((a) => a.user_id === u.id),
  }));
  const owners = accounts.filter((a) => a.is_owner);
  const orphans = accounts.filter((a) => !a.is_owner && !staff.some((u) => u.id === a.user_id));
  const roles = Object.entries(cur.state.roles || {}).map(([name, r]) => ({ name, desc: r.desc || '', perms: r.perms || [] }));
  return json({ staff, owners, orphans, roles, me: context.data.session.user.id, meAccount: context.data.session.account.id, isOwner: !!context.data.session.isOwner, tenant: context.data.session.tenant });
});

export const onRequestPost = handle(async (context) => {
  const deny = requireAccounts(context); if (deny) return deny;
  const { env, request, data } = context;
  const db = env.DB;
  const tid = data.session.tid;
  const b = await readJson(request);
  if (!b) throw new HttpErr(400, 'Dữ liệu không hợp lệ.');
  const email = normEmail(b.email);
  if (!validEmail(email)) throw new HttpErr(400, 'Email không hợp lệ.');
  const p = passwordProblem(b.password); if (p) throw new HttpErr(400, p);
  const exists = await db.prepare('SELECT id FROM accounts WHERE tenant_id = ? AND email = ?').bind(tid, email).first();
  if (exists) throw new HttpErr(409, 'Email này đã được dùng cho tài khoản khác.');
  const me = data.session.user;

  if (b.owner) {
    if (!data.session.isOwner) throw new HttpErr(403, 'Chỉ Owner mới được tạo thêm tài khoản Owner.');
    const r = await db.prepare("INSERT INTO accounts (tenant_id, email, pass_hash, user_id, is_owner, must_change, created_by) VALUES (?, ?, ?, 'OWNER', 1, ?, ?)")
      .bind(tid, email, await hashPassword(b.password), b.mustChange === false ? 0 : 1, data.session.account.email).run();
    await logAccount(db, tid, data.session.account.email, email, 'Cấp tài khoản', 'Owner');
    return json({ ok: true, id: r.meta.last_row_id, owner: true }, 201);
  }

  let userId = b.userId;
  if (userId) {
    const cur = await ensureState(db, tid);
    const u = (cur.state.users || []).find((x) => x.id === userId);
    if (!u) throw new HttpErr(404, 'Không tìm thấy nhân sự.');
    if (!covers(data.session.perms, permsOf(cur.state, u))) throw new HttpErr(403, 'Người này có quyền cao hơn bạn. Hãy nhờ người toàn quyền hoặc chủ doanh nghiệp.');
  } else {
    ({ out: userId } = await mutateState(db, tid, (s) => {
      const name = String(b.name || '').trim();
      if (!name) throw new HttpErr(400, 'Nhập họ tên nhân sự.');
      if (!(s.roles || {})[b.role]) throw new HttpErr(400, 'Vai trò không tồn tại.');
      if (!covers(data.session.perms, s.roles[b.role].perms)) throw new HttpErr(403, 'Vai trò này có quyền mà bạn không có.');
      const u = { id: nextUserId(s), name, title: String(b.title || '').trim(), role: b.role, status: 'Active' };
      s.users.push(u);
      pushAudit(s, me, 'Tạo người dùng', u.name, '', u.role);
      return u.id;
    }, data.session.account.email));
  }

  const r = await db.prepare('INSERT INTO accounts (tenant_id, email, pass_hash, user_id, must_change, created_by) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(tid, email, await hashPassword(b.password), userId, b.mustChange === false ? 0 : 1, data.session.account.email).run();
  await logAccount(db, tid, data.session.account.email, email, 'Cấp tài khoản', 'nhân sự ' + userId);
  return json({ ok: true, id: r.meta.last_row_id, userId }, 201);
});
