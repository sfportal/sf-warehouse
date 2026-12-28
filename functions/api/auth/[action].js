// /api/auth/status | login | logout | me | setup | password
import {
  json, fail, readJson, hashPassword, verifyPassword, passwordProblem, normEmail, validEmail, normCode,
  createSession, destroySession, getSession, accountsCount,
} from '../../_lib/auth.js';
import { takeTry, tenantWho, LOCK_MSG } from '../../_lib/login-limit.js';
import { closeVisits } from '../../_lib/super-visits.js';
import { ensureState } from '../../_lib/store.js';
import { logAccount } from '../../_lib/admin.js';

export async function onRequest(context) {
  const { request, env, params } = context;
  const a = params.action;
  const db = env.DB;
  if (!db) return fail(500, 'Chưa gắn database D1.');

  if (a === 'status' && request.method === 'GET') {
    const n = await accountsCount(db);
    const s = await getSession(env, request);
    return json({ needsSetup: n === 0, loggedIn: !!s });
  }

  if (a === 'login' && request.method === 'POST') {
    const b = await readJson(request);
    if (!b) return fail(400, 'Dữ liệu không hợp lệ.');
    const code = normCode(b.tenant), email = normEmail(b.email), pw = String(b.password || '');
    if (!code) return fail(400, 'Nhập mã doanh nghiệp.');
    const bad = () => fail(401, 'Mã doanh nghiệp, email hoặc mật khẩu không đúng.');
    const t = await db.prepare('SELECT id, status FROM tenants WHERE code = ?').bind(code).first();
    const acc = t ? await db.prepare("SELECT id, pass_hash, status, user_id, must_change, is_owner FROM accounts WHERE tenant_id = ? AND email = ?").bind(t.id, email).first() : null;
    const slot = await takeTry(db, request, tenantWho(t ? t.id : 0, email)); // tài khoản không có thật cũng bị giới hạn y như vậy, để không dò được email
    if (!slot) return fail(429, LOCK_MSG);
    if (!acc) { await hashPassword(pw); return bad(); } // giữ thời gian phản hồi tương đương
    if (!(await verifyPassword(pw, acc.pass_hash))) return bad();
    await slot.ok();
    if (t.status !== 'Active') return fail(403, 'Doanh nghiệp này đang ngừng hoạt động. Liên hệ nhà cung cấp dịch vụ.');
    if (acc.status !== 'Active') return fail(403, 'Tài khoản đã bị khóa. Liên hệ quản trị viên.');
    if (!acc.is_owner) {
      const cur = await ensureState(db, t.id);
      const user = (cur.state.users || []).find((u) => u.id === acc.user_id);
      if (!user || user.status !== 'Active') return fail(403, 'Nhân sự gắn với tài khoản này không còn hoạt động.');
    }
    await db.prepare("UPDATE accounts SET last_login_at = datetime('now') WHERE id = ?").bind(acc.id).run();
    const cookie = await createSession(db, request, acc.id);
    await logAccount(db, t.id, email, email, 'Đăng nhập', (request.headers.get('User-Agent') || '').slice(0, 120));
    return json({ ok: true, mustChange: !!acc.must_change }, 200, { 'Set-Cookie': cookie });
  }

  if (a === 'logout' && request.method === 'POST') {
    const cs = await getSession(env, request);
    if (cs) await logAccount(db, cs.tid, cs.actor, cs.account.email, cs.viaSuper ? 'Thoát doanh nghiệp' : 'Đăng xuất', '');
    if (cs && cs.visit) await db.batch(closeVisits(db, 'Tự thoát', 'token_hash = ?', cs.visit.hash));
    return json({ ok: true }, 200, { 'Set-Cookie': await destroySession(db, request) });
  }

  if (a === 'me' && request.method === 'GET') {
    const s = context.data.session || (await getSession(env, request));
    if (!s) return fail(401, 'Cần đăng nhập.');
    return json({ account: s.account, user: s.user, perms: s.perms, isAdmin: s.isAdmin, isOwner: !!s.isOwner, tenant: s.tenant, viaSuper: s.viaSuper, superLeft: s.visit ? s.visit.left : 0, canExport: s.canExport });
  }

  // Lần đầu cài đặt: tạo tài khoản Superadmin (cần mã thiết lập SETUP_KEY / APP_PASSWORD).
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
    const r = await db.prepare('INSERT INTO super_accounts (email, pass_hash, created_by, is_owner) VALUES (?, ?, ?, 1)').bind(email, await hashPassword(b.password), 'setup').run();
    const cookie = await createSession(db, request, r.meta.last_row_id, 'super');
    return json({ ok: true }, 200, { 'Set-Cookie': cookie });
  }

  if (a === 'password' && request.method === 'POST') {
    const s = context.data.session;
    if (!s) return fail(401, 'Cần đăng nhập.');
    if (s.viaSuper) return fail(403, 'Đang vào bằng quyền Superadmin: không đổi mật khẩu của chủ doanh nghiệp tại đây.');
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
    await logAccount(db, s.tid, s.account.email, s.account.email, 'Đổi mật khẩu', '');
    return json({ ok: true }, 200, { 'Set-Cookie': cookie });
  }

  return fail(404, 'Không có API này.');
}
