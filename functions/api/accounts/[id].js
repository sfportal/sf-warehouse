// PATCH  /api/accounts/:id  → đổi email, khóa/mở khóa, đặt lại mật khẩu, đổi vai trò/chức vụ nhân sự
// DELETE /api/accounts/:id  → thu hồi tài khoản đăng nhập (giữ nguyên hồ sơ nhân sự)
import { json, readJson, hashPassword, passwordProblem, normEmail, validEmail, pushAudit, permsOf, isAdminPerms } from '../../_lib/auth.js';
import { ensureState, mutateState, SKIP } from '../../_lib/store.js';
import { covers } from '../../_lib/guard.js';
import { clearTries, tenantWho } from '../../_lib/login-limit.js';
import { requireAccounts, handle, HttpErr, logAccount } from '../../_lib/admin.js';

async function load(db, tid, id) {
  const a = await db.prepare('SELECT id, email, user_id, status, is_owner FROM accounts WHERE id = ? AND tenant_id = ?').bind(+id, tid).first();
  if (!a) throw new HttpErr(404, 'Không tìm thấy tài khoản.');
  return a;
}

// Không sửa, thu hồi được tài khoản của người có quyền cao hơn mình.
async function guardHigher(db, tid, a, s) {
  if (a.is_owner || s.perms.includes('*')) return;
  const { state } = await ensureState(db, tid), u = (state.users || []).find((x) => x.id === a.user_id);
  if (!covers(s.perms, permsOf(state, u))) throw new HttpErr(403, 'Người này có quyền cao hơn bạn. Hãy nhờ người toàn quyền hoặc chủ doanh nghiệp.');
}

export const onRequestPatch = handle(async (context) => {
  const deny = requireAccounts(context); if (deny) return deny;
  const { env, request, params, data } = context;
  const db = env.DB;
  const tid = data.session.tid;
  const a = await load(db, tid, params.id);
  const b = await readJson(request);
  if (!b) throw new HttpErr(400, 'Dữ liệu không hợp lệ.');
  const self = a.id === data.session.account.id;
  if (a.is_owner && !self && !data.session.isOwner) throw new HttpErr(403, 'Chỉ Owner mới được sửa tài khoản Owner.');
  if (a.is_owner && (b.role !== undefined || b.title !== undefined || b.name !== undefined)) throw new HttpErr(400, 'Tài khoản Owner không gắn với nhân sự nên không đổi vai trò được.');
  await guardHigher(db, tid, a, data.session);
  const me = data.session.user;
  const sets = [], binds = [], notes = [];

  if (b.email !== undefined) {
    const email = normEmail(b.email);
    if (!validEmail(email)) throw new HttpErr(400, 'Email không hợp lệ.');
    if (email !== a.email) { sets.push('email = ?'); binds.push(email); notes.push('email ' + email); }
  }
  if (b.status !== undefined) {
    if (!['Active', 'Locked'].includes(b.status)) throw new HttpErr(400, 'Trạng thái không hợp lệ.');
    if (self && b.status !== 'Active') throw new HttpErr(409, 'Không thể tự khóa tài khoản của chính bạn.');
    sets.push('status = ?'); binds.push(b.status); notes.push(b.status === 'Active' ? 'mở khóa' : 'khóa');
  }
  if (b.password !== undefined) {
    const p = passwordProblem(b.password); if (p) throw new HttpErr(400, p);
    sets.push('pass_hash = ?', 'must_change = ?');
    binds.push(await hashPassword(b.password), b.mustChange === false ? 0 : 1);
    notes.push('đặt lại mật khẩu');
  }

  // Vai trò / chức vụ / trạng thái của nhân sự nằm trong dữ liệu kho.
  if (b.role !== undefined || b.title !== undefined || b.name !== undefined) {
    notes.push('hồ sơ nhân sự');
    const ownerRow = await db.prepare("SELECT COUNT(*) AS n FROM accounts WHERE tenant_id = ? AND is_owner = 1 AND status = 'Active'").bind(tid).first();
    const hasOwner = (ownerRow?.n || 0) > 0;
    await mutateState(db, tid, (s) => {
      const u = (s.users || []).find((x) => x.id === a.user_id);
      if (!u) throw new HttpErr(404, 'Nhân sự gắn với tài khoản không còn tồn tại.');
      const before = JSON.stringify(u);
      if (b.role !== undefined) {
        if (!(s.roles || {})[b.role]) throw new HttpErr(400, 'Vai trò không tồn tại.');
        if (!covers(data.session.perms, s.roles[b.role].perms)) throw new HttpErr(403, 'Vai trò này có quyền mà bạn không có.');
        if (self && !isAdminPerms((s.roles[b.role].perms) || [])) throw new HttpErr(409, 'Không thể bỏ quyền quản trị của chính bạn.');
        if (u.role !== b.role) { pushAudit(s, me, 'Đổi vai trò', u.name, u.role, b.role); u.role = b.role; }
      }
      if (b.title !== undefined) u.title = String(b.title).trim();
      if (b.name !== undefined && String(b.name).trim()) u.name = String(b.name).trim();
      const admins = s.users.filter((x) => x.status === 'Active' && isAdminPerms(permsOf(s, x)));
      if (!admins.length && !hasOwner) throw new HttpErr(409, 'Phải còn ít nhất một quản trị viên đang hoạt động.');
      if (JSON.stringify(u) === before) return SKIP;
    }, data.session.account.email);
  }

  if (sets.length) {
    sets.push("updated_at = datetime('now')");
    const stmts = [db.prepare(`UPDATE accounts SET ${sets.join(', ')} WHERE id = ?`).bind(...binds, a.id)];
    if (b.status === 'Active' || b.password !== undefined) stmts.push(clearTries(db, tenantWho(tid, a.email.toLowerCase())));
    if (b.status === 'Locked' || b.password !== undefined) stmts.push(db.prepare('DELETE FROM sessions WHERE account_id = ?').bind(a.id));
    await db.batch(stmts);
  }
  if (notes.length) await logAccount(db, tid, data.session.actor, a.email, 'Sửa tài khoản', notes.join(', '));
  return json({ ok: true });
});

export const onRequestDelete = handle(async (context) => {
  const deny = requireAccounts(context); if (deny) return deny;
  const { env, params, data } = context;
  const db = env.DB;
  const tid = data.session.tid;
  const a = await load(db, tid, params.id);
  if (a.id === data.session.account.id) throw new HttpErr(409, 'Không thể thu hồi tài khoản bạn đang dùng.');
  if (a.is_owner && !data.session.isOwner) throw new HttpErr(403, 'Chỉ Owner mới được thu hồi tài khoản Owner.');
  await guardHigher(db, tid, a, data.session);
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE account_id = ?').bind(a.id),
    db.prepare('DELETE FROM accounts WHERE id = ?').bind(a.id),
    db.prepare('DELETE FROM tenant_integrations WHERE tenant_id = ? AND kind IN (?, ?)').bind(tid, 'notify:' + a.id, 'digest:' + a.id), // thiết lập thông báo của người đó
  ]);
  await logAccount(db, tid, data.session.actor, a.email, 'Thu hồi tài khoản', '');
  return json({ ok: true });
});
