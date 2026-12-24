// /api/super/login | logout | me | password — đăng nhập khu vực Superadmin.
import { dropSuper } from '../../_lib/alerts.js';
import { json, fail, readJson, sessionHash, hashPassword, verifyPassword, passwordProblem, normEmail, createSession, destroySession, recordFailure } from '../../_lib/auth.js';

export async function onRequest(context) {
  const { request, env, params, data } = context;
  const a = params.action;
  const db = env.DB;

  if (a === 'login' && request.method === 'POST') {
    const b = await readJson(request);
    if (!b) return fail(400, 'Dữ liệu không hợp lệ.');
    const email = normEmail(b.email), pw = String(b.password || '');
    const acc = await db.prepare("SELECT id, pass_hash, status, must_change, failed_count, (locked_until > datetime('now')) AS is_locked FROM super_accounts WHERE email = ?").bind(email).first();
    const bad = () => fail(401, 'Email hoặc mật khẩu không đúng.');
    if (!acc) { await hashPassword(pw); return bad(); }
    if (acc.is_locked) return fail(429, 'Tài khoản tạm khóa do đăng nhập sai nhiều lần. Thử lại sau ít phút.');
    if (!(await verifyPassword(pw, acc.pass_hash))) {
      const r = await recordFailure(db, acc.id, acc.failed_count, 'super_accounts');
      if (r.locked) return fail(429, `Sai quá nhiều lần, tài khoản tạm khóa ${r.minutes} phút.`);
      return bad();
    }
    if (acc.status !== 'Active') return fail(403, 'Tài khoản đã bị khóa.');
    await db.prepare("UPDATE super_accounts SET failed_count = 0, locked_until = NULL, last_login_at = datetime('now') WHERE id = ?").bind(acc.id).run();
    return json({ ok: true }, 200, { 'Set-Cookie': await createSession(db, request, acc.id, 'super') });
  }

  if (a === 'logout' && request.method === 'POST') {
    await dropSuper(db, { sessionHash: await sessionHash(request, 'super') }); // máy này thôi nhận cảnh báo
    return json({ ok: true }, 200, { 'Set-Cookie': await destroySession(db, request, 'super') });
  }

  const s = data.superSession;
  if (!s) return fail(401, 'Cần đăng nhập Superadmin.');

  if (a === 'me' && request.method === 'GET') return json({ account: s.account });

  if (a === 'password' && request.method === 'POST') {
    const b = await readJson(request);
    if (!b) return fail(400, 'Dữ liệu không hợp lệ.');
    const acc = await db.prepare('SELECT pass_hash FROM super_accounts WHERE id = ?').bind(s.account.id).first();
    if (!(await verifyPassword(b.oldPassword, acc.pass_hash))) return fail(400, 'Mật khẩu hiện tại không đúng.');
    const p = passwordProblem(b.newPassword); if (p) return fail(400, p);
    if (b.newPassword === b.oldPassword) return fail(400, 'Mật khẩu mới phải khác mật khẩu cũ.');
    await db.batch([
      db.prepare("UPDATE super_accounts SET pass_hash = ?, must_change = 0, updated_at = datetime('now') WHERE id = ?").bind(await hashPassword(b.newPassword), s.account.id),
      db.prepare('DELETE FROM super_sessions WHERE account_id = ?').bind(s.account.id),
    ]);
    await dropSuper(db, { accountId: s.account.id });
    return json({ ok: true }, 200, { 'Set-Cookie': await createSession(db, request, s.account.id, 'super') });
  }

  return fail(404, 'Không có API này.');
}
