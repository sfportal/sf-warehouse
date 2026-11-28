// Chặn mọi trang và API khi chưa đăng nhập (trừ trang đăng nhập, thiết lập lần đầu và file tĩnh công khai).
import { getSession, fail } from './_lib/auth.js';

const PUBLIC = [
  /^\/login\/?$/,
  /^\/setup\/?$/,
  /^\/_astro\//,
  /^\/assets\//,
  /^\/favicon\.(ico|svg)$/,
  /^\/api\/auth\/(login|logout|status|setup)$/,
];

export async function onRequest(context) {
  const { request, env, next, data } = context;
  const url = new URL(request.url);
  const path = url.pathname;

  // Chống gửi yêu cầu ghi từ trang web khác (CSRF): API ghi phải đến từ cùng tên miền.
  if (path.startsWith('/api/') && request.method !== 'GET' && request.method !== 'HEAD') {
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return fail(403, 'Yêu cầu không hợp lệ (khác nguồn).');
  }

  if (PUBLIC.some((re) => re.test(path))) return next();
  if (!env.DB) return fail(500, 'Chưa gắn database D1 (binding "DB").');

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
  const res = await next();
  // Trang HTML không được lưu cache (luôn kiểm tra đăng nhập).
  if ((res.headers.get('Content-Type') || '').includes('text/html')) {
    const r = new Response(res.body, res);
    r.headers.set('Cache-Control', 'no-store');
    return r;
  }
  return res;
}
