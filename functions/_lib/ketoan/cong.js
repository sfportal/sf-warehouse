// Cửa vào của đơn vị kế toán: trang /ke-toan và API /api/ke-toan. Phiên, cookie, bảng tài khoản riêng, không dùng chung với doanh nghiệp hay Superadmin.
import { fail, getCookie, hashPassword, json, normEmail, passwordProblem, readJson, sha256, verifyPassword } from '../auth.js';
import { LOCK_MSG, takeTry } from '../login-limit.js';
import { sqlTime } from './lich.js';
import { ganQuyen } from './nhansu.js';
import { closeVisit, visitFirm, wasVisit } from './vao.js';

export const FIRM = /^\/(ke-toan(\/|$)|api\/ke-toan(\/|$))/;
export const COOKIE = 'sfw_kt';
const HOURS = 12, SAI = 'Mã đơn vị, email hoặc mật khẩu không đúng.';
export const firmWho = (email) => `k:${email}`.slice(0, 240);
export const newToken = () => [...crypto.getRandomValues(new Uint8Array(32))].map((x) => x.toString(16).padStart(2, '0')).join('');
export const firmCookie = (request, value, age) => `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${new URL(request.url).protocol === 'https:' ? '; Secure' : ''}`;

export async function getFirm(db, request) {
  const token = getCookie(request, COOKIE); if (!token) return null;
  const hash = await sha256(token);
  const r = await db.prepare(`SELECT a.id, a.email, a.name, a.must_change, a.status, a.role, f.id AS firm_id, f.name AS firm_name, f.code, f.status AS f_status FROM kt_sessions s
    JOIN kt_accounts a ON a.id = s.account_id JOIN kt_firms f ON f.id = a.firm_id WHERE s.token_hash = ? AND s.expires_at > datetime('now')`).bind(hash).first();
  if (!r) return visitFirm(db, hash);
  if (r.status !== 'Active' || r.f_status !== 'Active') return null;
  const me = { id: r.id, email: r.email, name: r.name, role: r.role, mustChange: !!r.must_change, firmId: r.firm_id, firm: r.firm_name, code: r.code, hash };
  await ganQuyen(db, me);
  return me.role === 'chu' || me.quyen ? me : null; // không đọc được quyền thì không cho vào
}

/** Kiểm tra phiên cho mọi đường dẫn khớp FIRM rồi mới cho đi tiếp. */
export async function firmGate(context) {
  const { request, env, next, data } = context, url = new URL(request.url), path = url.pathname, api = path.startsWith('/api/');
  if (/^\/ke-toan\/login\/?$/.test(path)) return next();
  const act = (/^\/api\/ke-toan\/(login|logout)$/.exec(path) || [])[1];
  if (act) return request.method !== 'POST' ? fail(405, 'Không có API này.') : act === 'login' ? login(env.DB, request) : logout(env.DB, request);
  const me = await getFirm(env.DB, request);
  if (!me && !api && (await wasVisit(env.DB, request))) return Response.redirect(url.origin + '/super/ke-toan', 302);
  if (me && me.viaSuper && request.method !== 'GET') return fail(403, 'Đang vào nhanh bằng tài khoản Superadmin nên chỉ xem được. Đơn vị kế toán tự soát, trả lời và lưu.');
  if (!me) return api ? fail(401, 'Cần đăng nhập cổng kế toán.') : Response.redirect(url.origin + '/ke-toan/login', 302);
  if (path === '/api/ke-toan/mat-khau' && request.method === 'POST') return password(env.DB, request, me);
  if (me.mustChange && api && path !== '/api/ke-toan/toi') return fail(403, 'Hãy đổi mật khẩu tạm trước khi tiếp tục.', { code: 'MUST_CHANGE' });
  data.firm = me;
  return next();
}

async function login(db, request) {
  const b = await readJson(request); if (!b) return fail(400, 'Dữ liệu không hợp lệ.');
  const code = String(b.code || '').trim().toUpperCase(); if (!code) return fail(400, 'Nhập mã đơn vị. Tải lại trang nếu chưa thấy ô này.');
  const email = normEmail(b.email), pw = String(b.password || ''), slot = await takeTry(db, request, firmWho(email));
  if (!slot) return fail(429, LOCK_MSG);
  const a = await db.prepare('SELECT a.id, a.pass_hash, a.status, f.status AS f_status FROM kt_accounts a JOIN kt_firms f ON f.id = a.firm_id WHERE a.email = ? AND f.code = ?').bind(email, code).first();
  if (!a) { await hashPassword(pw); return fail(401, SAI); }
  if (!(await verifyPassword(pw, a.pass_hash))) return fail(401, SAI);
  if (a.status !== 'Active' || a.f_status !== 'Active') return fail(403, 'Tài khoản đang bị khóa. Hãy liên hệ chủ đơn vị hoặc Salefronts.');
  await slot.ok();
  const token = newToken();
  await db.batch([
    db.prepare('INSERT INTO kt_sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), a.id, sqlTime(Date.now() + HOURS * 36e5)),
    db.prepare("DELETE FROM kt_sessions WHERE expires_at < datetime('now')"),
    db.prepare("UPDATE kt_accounts SET last_login_at = datetime('now') WHERE id = ?").bind(a.id),
  ]);
  return json({ ok: true }, 200, { 'Set-Cookie': firmCookie(request, token, HOURS * 3600) });
}
async function logout(db, request) {
  const t = getCookie(request, COOKIE);
  if (t) await db.prepare('DELETE FROM kt_sessions WHERE token_hash = ?').bind(await sha256(t)).run();
  if (t) await closeVisit(db, await sha256(t)).run();
  return json({ ok: true }, 200, { 'Set-Cookie': firmCookie(request, '', 0) });
}
async function password(db, request, me) {
  const b = await readJson(request); if (!b) return fail(400, 'Dữ liệu không hợp lệ.');
  const p = passwordProblem(b.next); if (p) return fail(400, p);
  const slot = await takeTry(db, request, firmWho(me.email)); if (!slot) return fail(429, LOCK_MSG);
  const a = await db.prepare('SELECT pass_hash FROM kt_accounts WHERE id = ?').bind(me.id).first();
  if (!(await verifyPassword(b.current, a.pass_hash))) return fail(400, 'Mật khẩu hiện tại không đúng.');
  if (b.next === b.current) return fail(400, 'Mật khẩu mới phải khác mật khẩu hiện tại.');
  await slot.ok();
  await db.batch([
    db.prepare('UPDATE kt_accounts SET pass_hash = ?, must_change = 0 WHERE id = ?').bind(await hashPassword(b.next), me.id),
    db.prepare('DELETE FROM kt_sessions WHERE account_id = ? AND token_hash <> ?').bind(me.id, me.hash), // máy khác phải đăng nhập lại
  ]);
  return json({ ok: true });
}
