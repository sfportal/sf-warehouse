// Đăng nhập email + mật khẩu: băm mật khẩu (PBKDF2-SHA256), phiên đăng nhập lưu trong D1, cookie HttpOnly.
import { parsePerms, superCan, superSees } from './super.js';
import { readState } from './store.js';
import { fileLock } from './ketoan/cauhinh.js';

export const COOKIE = 'sfw_sess';
export const SUPER_COOKIE = 'sfw_super';
const SESSION_DAYS = 7;
const PBKDF2_ITER = 100000; // giới hạn tối đa của Cloudflare Workers

const enc = new TextEncoder();
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export function json(obj, status = 200, headers = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, headers),
  });
}
export const fail = (status, message, extra) => json(Object.assign({ message }, extra || {}), status);

export async function readJson(request) {
  try { const t = await request.text(); return t ? JSON.parse(t) : {}; } catch (e) { return null; }
}

export async function hashPassword(pw) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(String(pw)), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITER }, key, 256);
  return `pbkdf2$${PBKDF2_ITER}$${b64(salt)}$${b64(new Uint8Array(bits))}`;
}

export async function verifyPassword(pw, stored) {
  const [t, iter, saltB64, hashB64] = String(stored || '').split('$');
  if (t !== 'pbkdf2') return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(String(pw)), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(saltB64), iterations: +iter }, key, 256));
  const want = unb64(hashB64);
  if (bits.length !== want.length) return false;
  let d = 0;
  for (let i = 0; i < bits.length; i++) d |= bits[i] ^ want[i];
  return d === 0;
}

export function passwordProblem(pw) {
  pw = String(pw || '');
  if (pw.length < 8) return 'Mật khẩu cần tối thiểu 8 ký tự.';
  if (pw.length > 200) return 'Mật khẩu quá dài.';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Mật khẩu cần có cả chữ và số.';
  return null;
}

export const normEmail = (e) => String(e || '').trim().toLowerCase();
export const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200;

export async function sha256(s) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(s))); }

export function getCookie(request, name) {
  const h = request.headers.get('Cookie') || '';
  for (const part of h.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

function cookieHeader(request, value, maxAge, name = COOKIE) {
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

// Phiên của doanh nghiệp (sessions) và của Superadmin (super_sessions) dùng chung cách tạo, khác bảng và cookie.
const KINDS = { tenant: { table: 'sessions', cookie: COOKIE }, super: { table: 'super_sessions', cookie: SUPER_COOKIE } };

export async function createSession(db, request, accountId, kind = 'tenant', opts = {}) {
  const K = KINDS[kind];
  const hours = opts.hours || SESSION_DAYS * 24;
  const token = b64(crypto.getRandomValues(new Uint8Array(32))).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' }[c]));
  const expires = new Date(Date.now() + hours * 36e5).toISOString().replace('T', ' ').slice(0, 19);
  const hash = await sha256(token);
  await db.batch([
    kind === 'tenant'
      ? db.prepare('INSERT INTO sessions (token_hash, account_id, expires_at, user_agent, via_super, super_hash) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(hash, accountId, expires, (request.headers.get('User-Agent') || '').slice(0, 200), opts.viaSuper || null, opts.superHash || null)
      : db.prepare(`INSERT INTO ${K.table} (token_hash, account_id, expires_at, user_agent) VALUES (?, ?, ?, ?)`)
        .bind(hash, accountId, expires, (request.headers.get('User-Agent') || '').slice(0, 200)),
    db.prepare(`DELETE FROM ${K.table} WHERE expires_at < datetime('now')`),
  ]);
  // Cookie vào nhanh sống lâu hơn phiên một ngày, chỉ để nhận ra phiên đã hết và đưa về trang Superadmin; máy chủ vẫn từ chối theo expires_at.
  const cookie = cookieHeader(request, token, (hours + (opts.viaSuper ? 24 : 0)) * 3600, K.cookie);
  return opts.viaSuper ? { cookie, hash, expires } : cookie;
}

/** Mã băm của phiên hiện tại, null nếu không có cookie. */
export async function sessionHash(request, kind = 'tenant') {
  const token = getCookie(request, KINDS[kind].cookie);
  return token ? await sha256(token) : null;
}

export async function destroySession(db, request, kind = 'tenant') {
  const K = KINDS[kind];
  const token = getCookie(request, K.cookie);
  if (token) await db.prepare(`DELETE FROM ${K.table} WHERE token_hash = ?`).bind(await sha256(token)).run();
  return cookieHeader(request, '', 0, K.cookie);
}

const SUPER_COLS = "a.id, a.email, a.name, a.status, a.must_change, a.is_owner, a.perms, a.all_tenants, a.totp_on, (SELECT group_concat(x.tenant_id) FROM super_tenants x WHERE x.account_id = a.id) AS tenant_ids";
const superAccount = (r) => ({ id: r.id, email: r.email, name: r.name || '', mustChange: !!r.must_change, twoFactor: !!r.totp_on, isOwner: !!r.is_owner, perms: parsePerms(r.perms), allTenants: !!r.all_tenants, tenants: String(r.tenant_ids || '').split(',').filter(Boolean).map(Number) });

/** Phiên Superadmin hiện tại, hoặc null. */
export async function getSuperSession(env, request) {
  const token = getCookie(request, SUPER_COOKIE);
  if (!token) return null;
  const account = await superByHash(env.DB, await sha256(token));
  return account && { account };
}
/** Tài khoản Superadmin của một phiên còn hạn, tìm theo mã băm của phiên. */
export async function superByHash(db, hash) {
  const row = await db.prepare(
    `SELECT ${SUPER_COLS} FROM super_sessions s JOIN super_accounts a ON a.id = s.account_id
     WHERE s.token_hash = ? AND s.expires_at > datetime('now')`
  ).bind(hash).first();
  return row && row.status === 'Active' ? superAccount(row) : null;
}

export const normCode = (c) => String(c || '').trim().toUpperCase();
export const validCode = (c) => /^[A-Z0-9][A-Z0-9_-]{1,29}$/.test(c);

export function permsOf(state, user) {
  if (!user) return [];
  const role = (state.roles || {})[user.role];
  return role && Array.isArray(role.perms) ? role.perms : [];
}
export const isAdminPerms = (perms) => perms.includes('*') || perms.includes('settings');

export const OWNER_ID = 'OWNER';
/** Vai trò toàn quyền đầu tiên trong dữ liệu (dùng cho Owner để giao diện kho hiểu là toàn quyền). */
export function fullRoleName(state) {
  return Object.keys(state.roles || {}).find((k) => (state.roles[k].perms || []).includes('*')) || 'Quản trị viên';
}
/** Hồ sơ "ảo" của Owner, chỉ dùng trong phiên làm việc, không lưu vào danh sách nhân sự. */
export function ownerUser(state, email) {
  return { id: OWNER_ID, name: 'Chủ sở hữu', title: 'Owner · ' + email, role: fullRoleName(state), status: 'Active', virtual: true };
}

/**
 * Lấy phiên đăng nhập hiện tại. Trả về null nếu chưa đăng nhập, phiên hết hạn,
 * tài khoản bị khóa, hoặc nhân sự gắn với tài khoản không còn hoạt động.
 */
export async function getSession(env, request, opts = {}) {
  const token = getCookie(request, COOKIE);
  if (!token) return null;
  const hash = await sha256(token);
  const row = await env.DB.prepare(
    `SELECT s.via_super, s.expires_at, a.id, a.email, a.user_id, a.status, a.must_change, a.is_owner, a.tenant_id, t.code AS t_code, t.name AS t_name, t.status AS t_status,
            EXISTS (SELECT 1 FROM tenant_integrations i WHERE i.tenant_id = a.tenant_id AND i.kind = 'data_export' AND i.config = 'on') AS x_export,
            (SELECT config FROM tenant_integrations i WHERE i.tenant_id = a.tenant_id AND i.kind = 'ketoan') AS x_kt
     FROM sessions s JOIN accounts a ON a.id = s.account_id JOIN tenants t ON t.id = a.tenant_id
     WHERE s.token_hash = ? AND s.expires_at > datetime('now')
       AND (s.via_super IS NULL OR EXISTS (SELECT 1 FROM super_sessions p WHERE p.token_hash = s.super_hash AND p.expires_at > datetime('now')))` // Superadmin đã đăng xuất thì phiên họ mở trong doanh nghiệp cũng hết
  ).bind(hash).first();
  if (!row || row.status !== 'Active' || row.t_status !== 'Active') return null;
  const cur = opts.state || (await readState(env.DB, row.tenant_id));
  if (!cur) return null;
  const isOwner = !!row.is_owner;
  const viaSuper = row.via_super || null;
  // Phiên do Superadmin mở: kiểm tra lại quyền mỗi lần, để khóa hoặc rút quyền là có hiệu lực ngay.
  let sup = null;
  if (viaSuper) {
    const r = await env.DB.prepare(`SELECT ${SUPER_COLS} FROM super_accounts a WHERE a.email = ? AND a.status = 'Active'`).bind(viaSuper).first();
    sup = r && superAccount(r);
    if (!superCan(sup, 'enter') || !superSees(sup, row.tenant_id)) return null;
  }
  const user = viaSuper ? { id: OWNER_ID, name: 'Superadmin', title: 'Superadmin · ' + viaSuper, role: fullRoleName(cur.state), status: 'Active', virtual: true }
    : isOwner ? ownerUser(cur.state, row.email) : (cur.state.users || []).find((u) => u.id === row.user_id);
  if (!user || user.status !== 'Active') return null;
  const perms = isOwner ? ['*'] : permsOf(cur.state, user);
  return {
    isOwner,
    viaSuper,
    visit: viaSuper ? { hash, left: Date.parse(row.expires_at.replace(' ', 'T') + 'Z') - Date.now() } : null, // lần vào nhanh: để ghi nhật ký và báo giờ hết hạn
    actor: viaSuper ? 'super:' + viaSuper : row.email, // tên ghi vào account_log
    tid: row.tenant_id,
    tenant: { id: row.tenant_id, code: row.t_code, name: row.t_name },
    account: { id: row.id, email: viaSuper || row.email, mustChange: viaSuper ? false : !!row.must_change, isOwner },
    user: Object.assign({ id: user.id, name: user.name, title: user.title || '', role: user.role, status: user.status }, isOwner ? { virtual: true } : {}),
    perms,
    isAdmin: isAdminPerms(perms),
    superAccounts: superCan(sup, 'password'), // phiên do Superadmin mở: có được quản lý tài khoản đăng nhập không
    canExport: (!!row.x_export && (viaSuper || !fileLock(row.x_kt))) || superCan(sup, 'export'), // xuất CSV, Excel, bản lưu, API key: mặc định tắt, Superadmin bật cho từng doanh nghiệp
    kt: row.x_kt || null, // công tắc cổng kế toán, xem _lib/ketoan/cauhinh.js
    cur,
  };
}

export async function accountsCount(db) {
  const r = await db.prepare('SELECT COUNT(*) AS n FROM super_accounts').first();
  return r ? r.n : 0;
}

export function nextUserId(state) {
  let max = 0;
  for (const u of state.users || []) { const m = /^U(\d+)$/.exec(u.id); if (m) max = Math.max(max, +m[1]); }
  return 'U' + (max + 1);
}

export function pushAudit(state, by, action, doc, oldValue, newValue) {
  state.audit = Array.isArray(state.audit) ? state.audit : [];
  state.meta = state.meta || {};
  state.meta.idn = (+state.meta.idn || 0) + 1;
  state.audit.unshift({
    id: 'A' + state.meta.idn, ts: new Date().toISOString(), doc: doc || '—', role: by ? by.role : 'Hệ thống',
    user: by ? by.name : 'Hệ thống', action, reason: '', session: 'may-chu',
    newValue: newValue == null ? '' : String(newValue), oldValue: oldValue == null ? '' : String(oldValue),
  });
}
