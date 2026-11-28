// /api/auth/status | login | logout | me | setup | password
import {
  json, fail, readJson, hashPassword, verifyPassword, passwordProblem, normEmail, validEmail,
  createSession, destroySession, getSession, recordFailure, accountsCount, nextUserId, pushAudit, permsOf, isAdminPerms, OWNER_ID,
} from '../../_lib/auth.js';
import { ensureState, mutateState, SKIP } from '../../_lib/store.js';

const adminsOf = (state) => (state.users || []).filter((u) => u.status === 'Active' && isAdminPerms(permsOf(state, u)))
  .map((u) => ({ id: u.id, name: u.name, title: u.title || '' }));

export async function onRequest(context) {
  const { request, env, params } = context;
  const a = params.action;
  const db = env.DB;
  if (!db) return fail(500, 'Chưa gắn database D1.');

  if (a === 'status' && request.method === 'GET') {
    const n = await accountsCount(db);
    const s = n ? await getSession(env, request) : null;
    const out = { needsSetup: n === 0, loggedIn: !!s };
    if (n === 0) out.admins = adminsOf((await ensureState(db)).state);
    return json(out);
  }

  if (a === 'login' && request.method === 'POST') {
    const b = await readJson(request);
    if (!b) return fail(400, 'Dữ liệu không hợp lệ.');
    const email = normEmail(b.email), pw = String(b.password || '');
    const acc = await db.prepare("SELECT id, pass_hash, status, user_id, must_change, is_owner, failed_count, locked_until, (locked_until > datetime('now')) AS is_locked FROM accounts WHERE email = ?").bind(email).first();
    const bad = () => fail(401, 'Email hoặc mật khẩu không đúng.');
    if (!acc) { await hashPassword(pw); return bad(); } // giữ thời gian phản hồi tương đương
    if (acc.is_locked) return fail(429, 'Tài khoản tạm khóa do đăng nhập sai nhiều lần. Thử lại sau ít phút.');
    if (!(await verifyPassword(pw, acc.pass_hash))) {
      const r = await recordFailure(db, acc.id, acc.failed_count);
      if (r.locked) return fail(429, `Sai quá nhiều lần, tài khoản tạm khóa ${r.minutes} phút.`);
      return bad();
    }
    if (acc.status !== 'Active') return fail(403, 'Tài khoản đã bị khóa. Liên hệ quản trị viên.');
    if (!acc.is_owner) {
      const cur = await ensureState(db);
      const user = (cur.state.users || []).find((u) => u.id === acc.user_id);
      if (!user || user.status !== 'Active') return fail(403, 'Nhân sự gắn với tài khoản này không còn hoạt động.');
    }
    await db.prepare("UPDATE accounts SET failed_count = 0, locked_until = NULL, last_login_at = datetime('now') WHERE id = ?").bind(acc.id).run();
    const cookie = await createSession(db, request, acc.id);
    return json({ ok: true, mustChange: !!acc.must_change }, 200, { 'Set-Cookie': cookie });
  }

  if (a === 'logout' && request.method === 'POST') {
    return json({ ok: true }, 200, { 'Set-Cookie': await destroySession(db, request) });
  }

  if (a === 'me' && request.method === 'GET') {
    const s = context.data.session || (await getSession(env, request));
    if (!s) return fail(401, 'Cần đăng nhập.');
    return json({ account: s.account, user: s.user, perms: s.perms, isAdmin: s.isAdmin, isOwner: !!s.isOwner });
  }

  if (a === 'setup' && request.method === 'POST') {
    if ((await accountsCount(db)) > 0) return fail(409, 'Hệ thống đã được thiết lập.');
    const key = env.SETUP_KEY || env.APP_PASSWORD;
    if (!key) return fail(403, 'Chưa đặt biến SETUP_KEY trên Cloudflare nên không thể thiết lập.');
    const b = await readJson(request);
    if (!b) return fail(400, 'Dữ liệu không hợp lệ.');
    const norm = (v) => String(v || '').normalize('NFC').trim();
    if (!norm(key) || norm(b.setupKey) !== norm(key)) { await new Promise((r) => setTimeout(r, 800)); return fail(403, 'Mã thiết lập không đúng.'); }
    const email = normEmail(b.email);
    if (!validEmail(email)) return fail(400, 'Email không hợp lệ.');
    const p = passwordProblem(b.password); if (p) return fail(400, p);
    const passHash = await hashPassword(b.password);
    if (b.owner) {
      await ensureState(db);
      const r = await db.prepare('INSERT INTO accounts (email, pass_hash, user_id, is_owner, created_by) VALUES (?, ?, ?, 1, ?)').bind(email, passHash, OWNER_ID, 'setup').run();
      const cookie = await createSession(db, request, r.meta.last_row_id);
      return json({ ok: true, owner: true }, 200, { 'Set-Cookie': cookie });
    }
    let userId;
    try {
      const res = await mutateState(db, (s) => {
      if (b.userId) {
        const u = (s.users || []).find((x) => x.id === b.userId);
        if (!u || u.status !== 'Active' || !isAdminPerms(permsOf(s, u))) throw Object.assign(new Error('Nhân sự đã chọn không phải quản trị viên đang hoạt động.'), { status: 400 });
        userId = u.id;
        return SKIP;
      }
      const name = String(b.name || '').trim();
      if (!name) throw Object.assign(new Error('Nhập họ tên quản trị viên.'), { status: 400 });
      const role = Object.keys(s.roles || {}).find((k) => (s.roles[k].perms || []).includes('*')) || 'Quản trị viên';
      const u = { id: nextUserId(s), name, title: 'Quản trị viên', role, status: 'Active' };
      s.users.push(u);
      pushAudit(s, u, 'Thiết lập quản trị viên', u.name, '', email);
      return u.id;
      }, 'setup');
      if (!res.skipped) userId = res.out;
    } catch (e) {
      if (e.status) return fail(e.status, e.message);
      throw e;
    }
    const r = await db.prepare('INSERT INTO accounts (email, pass_hash, user_id, created_by) VALUES (?, ?, ?, ?)').bind(email, passHash, userId, 'setup').run();
    const cookie = await createSession(db, request, r.meta.last_row_id);
    return json({ ok: true }, 200, { 'Set-Cookie': cookie });
  }

  if (a === 'password' && request.method === 'POST') {
    const s = context.data.session;
    if (!s) return fail(401, 'Cần đăng nhập.');
    const b = await readJson(request);
    if (!b) return fail(400, 'Dữ liệu không hợp lệ.');
    const acc = await db.prepare('SELECT pass_hash FROM accounts WHERE id = ?').bind(s.account.id).first();
    if (!(await verifyPassword(b.oldPassword, acc.pass_hash))) return fail(400, 'Mật khẩu hiện tại không đúng.');
    const p = passwordProblem(b.newPassword); if (p) return fail(400, p);
    if (b.newPassword === b.oldPassword) return fail(400, 'Mật khẩu mới phải khác mật khẩu cũ.');
    await db.batch([
      db.prepare("UPDATE accounts SET pass_hash = ?, must_change = 0, updated_at = datetime('now') WHERE id = ?").bind(await hashPassword(b.newPassword), s.account.id),
      db.prepare('DELETE FROM sessions WHERE account_id = ?').bind(s.account.id),
    ]);
    const cookie = await createSession(db, request, s.account.id);
    return json({ ok: true }, 200, { 'Set-Cookie': cookie });
  }

  return fail(404, 'Không có API này.');
}
