// Chặn mọi trang và API khi chưa đăng nhập (trừ trang đăng nhập, thiết lập lần đầu và file tĩnh công khai).
import { csp } from './_lib/csp.js';
import { getSession, getSuperSession, destroySession, fail } from './_lib/auth.js';
import { areaPerm, superCan } from './_lib/super.js';
import { endedVisit, noteAction, noteWork, workOf } from './_lib/super-visits.js';
import { logError, logRequest, noteDeploy, serverFault } from './_lib/syslog.js';
import { logPath, redact } from './_lib/observe.js';
import { FIRM, firmGate } from './_lib/ketoan/cong.js';

const PUBLIC = [
  /^\/login\/?$/,
  /^\/setup\/?$/,
  /^\/guide\/?$/,
  /^\/developers\/?$/,
  /^\/quy-trinh(\/gop-y)?\/?$/, // tự kiểm tra mã PIN trong hàm xử lý
  /^\/_astro\//,
  /^\/assets\//,
  /^\/favicon\.(ico|svg)$/,
  /^\/(sw\.js|(manifest|super|field)\.webmanifest)$/,
  /^\/api\/auth\/(login|logout|status|setup)$/,
  /^\/super\/login\/?$/,
  /^\/api\/super\/(login|logout)$/,
  /^\/api\/(health|errors)$/,
  /^\/api\/digest$/, // hẹn giờ gọi: chỉ gửi bản tổng hợp đã đến giờ, mỗi người một lần mỗi ngày, không trả dữ liệu
  /^\/api\/tin-thue$/, // tin thuế công khai từ trang nhà nước, không có dữ liệu doanh nghiệp
  /^\/kiem-tra-ky-so\/?$/,
  /^\/api\/kyso\/verify(\/[A-Za-z0-9-]+)?$/,
];
// API mở và MCP: xác thực bằng API key trong chính hàm xử lý (không dùng cookie đăng nhập).
const KEY_AUTH = /^\/(api\/v1|mcp)(\/|$)/;
const SUPER = /^\/(super(\/|$)|api\/super\/)/;

// Header bảo mật cho mọi phản hồi. CSP chỉ gắn vào HTML để không ảnh hưởng trình xem PDF.
const HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(), payment=()',
};

// Bọc mọi yêu cầu: gắn mã yêu cầu, ghi log, ghi lại lỗi máy chủ (ngoại lệ và mã 5xx), ghi nhận bản triển khai đang chạy.
export async function onRequest(context) {
  const { request, env, data } = context;
  const t0 = Date.now();
  const requestId = crypto.randomUUID().slice(0, 8);
  data.requestId = requestId;
  if (env.DB) context.waitUntil(noteDeploy(env));
  let res;
  try { res = await route(context); }
  catch (e) { res = serverFault(context, e); }
  const ms = Date.now() - t0;
  const url = new URL(request.url), base = { url: request.url, method: request.method, status: res.status, requestId, ms, ...who(data) };
  if (data.fault) {
    const e = data.fault;
    console.error(redact((e && e.stack) || e));
    context.waitUntil(logError(env, { ...base, source: 'server', message: (e && e.message) || String(e), stack: e && e.stack, status: 500 }));
  } else if (res.status >= 500 && url.pathname !== '/api/errors') {
    let msg = 'HTTP ' + res.status;
    try { const j = JSON.parse(await res.clone().text()); msg = (j && (j.error || j.message)) || msg; } catch { /* không phải JSON */ }
    context.waitUntil(logError(env, { ...base, source: 'server', message: msg }));
  }
  logRequest(context, { ...base, path: logPath(request.url), status: data.fault ? 500 : res.status, ms });
  return withHeaders(res, requestId);
}

function withHeaders(res, requestId) {
  if (res.status === 101) return res;
  const r = new Response(res.body, res);
  for (const [k, v] of Object.entries(HEADERS)) r.headers.set(k, v);
  if ((r.headers.get('Content-Type') || '').includes('text/html') && !r.headers.has('Content-Security-Policy')) r.headers.set('Content-Security-Policy', csp());
  r.headers.set('X-Request-Id', requestId);
  return r;
}

function who(data) {
  const s = data.session, k = data.apiAuth;
  if (s) return { tenantId: s.tid, tenantCode: s.tenant && s.tenant.code, user: s.account && s.account.email, userId: s.account && s.account.id };
  if (k) return { tenantId: k.tid, tenantCode: k.tenant && k.tenant.code, user: 'api:' + k.prefix, userId: 'key-' + k.keyId };
  if (data.superSession) { const a = data.superSession.account || {}; return { user: 'superadmin:' + (a.email || ''), userId: 'super-' + a.id }; }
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
  if ((path.startsWith('/api/') || /^\/quy-trinh(\/|$)/.test(path)) && request.method !== 'GET' && request.method !== 'HEAD') {
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) return fail(403, 'Yêu cầu không hợp lệ (khác nguồn).');
  }

  if (PUBLIC.some((re) => re.test(path))) return next();
  if (!env.DB) return fail(500, 'Chưa gắn database D1 (binding "DB").');

  // Đường dẫn viết khác đi (%73uper, //super) không được lách khỏi kiểm tra của khu vực Superadmin.
  if (!SUPER.test(path) && SUPER.test(plain(path))) return fail(404, 'Không tìm thấy.');
  // Cổng của đơn vị kế toán: phiên riêng, cookie riêng. Người dùng doanh nghiệp không vào được và ngược lại.
  if (FIRM.test(path)) return noStore(await firmGate(context));
  if (FIRM.test(plain(path))) return fail(404, 'Không tìm thấy.');

  // Khu vực Superadmin: phiên riêng, cookie riêng.
  if (SUPER.test(path)) {
    const sup = await getSuperSession(env, request);
    if (!sup) {
      if (path.startsWith('/api/')) return fail(401, 'Cần đăng nhập Superadmin.');
      return Response.redirect(url.origin + '/super/login', 302);
    }
    data.superSession = sup;
    const isApi = path.startsWith('/api/'), need = areaPerm(path);
    // Mật khẩu tạm: chỉ mở được trang chính để đổi mật khẩu
    if (sup.account.mustChange && !/^\/(super\/?|api\/super\/(me|password))$/.test(path)) return isApi ? fail(403, 'Hãy đổi mật khẩu tạm trước khi tiếp tục.', { code: 'MUST_CHANGE' }) : Response.redirect(url.origin + '/super', 302);
    if (need && !superCan(sup.account, need)) return isApi ? fail(403, need === 'owner' ? 'Chỉ Owner dùng được chức năng này.' : 'Tài khoản của bạn chưa được cấp quyền này.') : Response.redirect(url.origin + '/super', 302);
    return rieng(noStore(await next()));
  }

  const session = await getSession(env, request);
  if (!session) {
    if (path.startsWith('/api/')) return fail(401, 'Cần đăng nhập.');
    const code = await endedVisit(env.DB, request);
    if (code) return new Response(null, { status: 302, headers: { Location: url.origin + '/super?het-phien=' + encodeURIComponent(code), 'Set-Cookie': await destroySession(env.DB, request) } });
    const nextUrl = path + url.search;
    return Response.redirect(url.origin + '/login' + (nextUrl && nextUrl !== '/' ? '?next=' + encodeURIComponent(nextUrl) : ''), 302);
  }
  // Bắt buộc đổi mật khẩu tạm trước khi dùng hệ thống.
  if (session.account.mustChange && !/^\/(account\/?|api\/auth\/(me|password)|_astro\/.*|app\/.*)$/.test(path)) {
    if (path.startsWith('/api/')) return fail(403, 'Hãy đổi mật khẩu tạm trước khi tiếp tục.', { code: 'MUST_CHANGE' });
    return Response.redirect(url.origin + '/account?first=1&next=' + encodeURIComponent(path + url.search), 302);
  }
  // Hàng chờ hiện trường ghi rõ phiếu của ai: máy đang đăng nhập tài khoản khác thì không nhận hộ.
  const acct = request.headers.get('X-SF-Acct');
  if (acct && acct !== encodeURIComponent(session.tenant.code + '/' + ((session.user || {}).id || ''))) return fail(401, 'Phiếu này thuộc tài khoản khác. Đăng nhập đúng tài khoản để gửi.');
  // Thẻ đang mở doanh nghiệp A mà trình duyệt đã chuyển sang doanh nghiệp B: không ghi nhầm dữ liệu của A vào B.
  const tab = request.headers.get('X-SF-Tenant');
  if (tab && tab !== encodeURIComponent(session.tenant.code)) return fail(409, 'Trình duyệt này đã chuyển sang doanh nghiệp ' + session.tenant.name + ' ở thẻ khác. Tải lại trang rồi làm tiếp.', { code: 'OTHER_TENANT', tenant: session.tenant });
  data.session = session;
  const res = await next();
  const work = workOf(data, request.method, path, res.status);
  if (work) context.waitUntil(session.visit ? noteWork(env.DB, session.visit.hash, work) : noteAction(env.DB, session.account.id, work));
  // Tệp ứng dụng có mã commit trong địa chỉ: máy người dùng giữ lại, lần sau mở không phải tải.
  if (res.status === 200 && /^\/app\/.*\.js$/.test(path) && /^[\d.]+-[0-9a-f]{10}$/.test(url.searchParams.get('v') || '')) {
    const r = new Response(res.body, res); r.headers.set('Cache-Control', 'private, max-age=31536000, immutable'); return r;
  }
  return noStore(res);
}

const plain = (p) => { try { return decodeURIComponent(p).replace(/\/{2,}/g, '/').toLowerCase(); } catch { return p; } };

// Trang HTML không được lưu cache (luôn kiểm tra đăng nhập).
function noStore(res) {
  if ((res.headers.get('Content-Type') || '').includes('text/html')) {
    const r = new Response(res.body, res);
    r.headers.set('Cache-Control', 'no-store');
    return r;
  }
  return res;
}
// Ảnh hướng dẫn trong khu vực Superadmin: trình duyệt được giữ, máy chủ đệm chung thì không; mỗi lần mở vẫn hỏi lại nên hết phiên là hết xem.
function rieng(res) {
  if (!(res.headers.get('Content-Type') || '').startsWith('image/')) return res;
  const r = new Response(res.body, res);
  r.headers.set('Cache-Control', 'private, no-cache');
  return r;
}
