// Chặn mọi trang và API khi chưa đăng nhập (trừ trang đăng nhập, thiết lập lần đầu và file tĩnh công khai).
import { getSession, getSuperSession, fail } from './_lib/auth.js';
import { logError, noteDeploy } from './_lib/syslog.js';

const PUBLIC = [
  /^\/login\/?$/,
  /^\/setup\/?$/,
  /^\/guide\/?$/,
  /^\/developers\/?$/,
  /^\/_astro\//,
  /^\/assets\//,
  /^\/favicon\.(ico|svg)$/,
  /^\/(sw\.js|manifest\.webmanifest)$/,
  /^\/api\/auth\/(login|logout|status|setup)$/,
  /^\/super\/login\/?$/,
  /^\/api\/super\/(login|logout)$/,
  /^\/api\/(health|errors)$/,
  /^\/kiem-tra-ky-so\/?$/,
  /^\/api\/kyso\/verify(\/[A-Za-z0-9-]+)?$/,
];
// API mở và MCP: xác thực bằng API key trong chính hàm xử lý (không dùng cookie đăng nhập).
const KEY_AUTH = /^\/(api\/v1|mcp)(\/|$)/;
const SUPER = /^\/(super(\/|$)|api\/super\/)/;

// Bọc mọi yêu cầu: ghi lại lỗi máy chủ (ngoại lệ và mã 5xx) vào nhật ký lỗi hệ thống, ghi nhận bản triển khai đang chạy.
export async function onRequest(context) {
  const { request, env, data } = context;
  if (env.DB) context.waitUntil(noteDeploy(env));
  let res;
  try { res = await route(context); }
  catch (e) {
    context.waitUntil(logError(env, { source: 'server', message: e && e.message, stack: e && e.stack, url: request.url, method: request.method, status: 500, ...who(data) }));
    return fail(500, 'Lỗi hệ thống. Lỗi đã được ghi lại để xử lý.');
  }
  if (res && res.status >= 500 && new URL(request.url).pathname !== '/api/errors') {
    let msg = 'HTTP ' + res.status;
    try { const t = await res.clone().text(); const j = JSON.parse(t); msg = (j && (j.error || j.message)) || msg; } catch { /* không phải JSON */ }
    context.waitUntil(logError(env, { source: 'server', message: msg, url: request.url, method: request.method, status: res.status, ...who(data) }));
  }
  return res;
}
function who(data) {
  const s = data && data.session;
  if (s) return { tenantId: s.tid, tenantCode: s.tenant && s.tenant.code, user: s.account && s.account.email };
  if (data && data.superSession) return { user: 'superadmin:' + ((data.superSession.account && data.superSession.account.email) || '') };
  return {};
}

async function route(context) {
  const { request, env, next, data } = context;
  const url = new URL(request.url);
  const path = url.pathname;

  if (KEY_AUTH.test(path)) {
    if (!env.DB) return fail(500, 'Chưa gắn database D1 (binding "DB").');
    return next();
  }

  // Chống gửi yêu cầu ghi từ trang web khác (CSRF): API ghi phải đến từ cùng tên miền.
  if (path.startsWith('/api/') && request.method !== 'GET' && request.method !== 'HEAD') {
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return fail(403, 'Yêu cầu không hợp lệ (khác nguồn).');
  }

  if (PUBLIC.some((re) => re.test(path))) return next();
  if (!env.DB) return fail(500, 'Chưa gắn database D1 (binding "DB").');

  // Khu vực Superadmin: phiên riêng, cookie riêng.
  if (SUPER.test(path)) {
    const sup = await getSuperSession(env, request);
    if (!sup) {
      if (path.startsWith('/api/')) return fail(401, 'Cần đăng nhập Superadmin.');
      return Response.redirect(url.origin + '/super/login', 302);
    }
    data.superSession = sup;
    return noStore(await next());
  }

  const session = await getSession(env, request);
  if (!session) {
    if (path.startsWith('/api/')) return fail(401, 'Cần đăng nhập.');
    const nextUrl = path + url.search;
    return Response.redirect(url.origin + '/login' + (nextUrl && nextUrl !== '/' ? '?next=' + encodeURIComponent(nextUrl) : ''), 302);
  }
  // Bắt buộc đổi mật khẩu tạm trước khi dùng hệ thống.
  if (session.account.mustChange && !/^\/(account\/?|api\/auth\/(me|password)|_astro\/.*|app\/.*)$/.test(path)) {
    if (path.startsWith('/api/')) return fail(403, 'Hãy đổi mật khẩu tạm trước khi tiếp tục.', { code: 'MUST_CHANGE' });
    return Response.redirect(url.origin + '/account?first=1', 302);
  }
  data.session = session;
  return noStore(await next());
}

// Trang HTML không được lưu cache (luôn kiểm tra đăng nhập).
function noStore(res) {
  if ((res.headers.get('Content-Type') || '').includes('text/html')) {
    const r = new Response(res.body, res);
    r.headers.set('Cache-Control', 'no-store');
    return r;
  }
  return res;
}
