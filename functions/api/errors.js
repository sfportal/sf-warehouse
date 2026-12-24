// POST /api/errors — trình duyệt gửi lỗi JavaScript (mở cả khi chưa đăng nhập để bắt lỗi trang đăng nhập).
// Giới hạn kích thước, gom lỗi trùng; thông tin doanh nghiệp/người dùng lấy từ phiên ở máy chủ, không tin dữ liệu gửi lên.
import { json, fail, getSession, getSuperSession } from '../_lib/auth.js';
import { logError } from '../_lib/syslog.js';

// Chặn gửi dồn dập làm đầy nhật ký (địa chỉ này mở cho người chưa đăng nhập). Đếm theo từng máy chủ Cloudflare nên chỉ là giới hạn gần đúng.
const PER_MIN = 20;
const hits = new Map();
function tooMany(ip) {
  const win = Math.floor(Date.now() / 60000);
  if (hits.size > 5000) hits.clear();
  const h = hits.get(ip);
  if (!h || h.win !== win) { hits.set(ip, { win, n: 1 }); return false; }
  return ++h.n > PER_MIN;
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (tooMany(request.headers.get('CF-Connecting-IP') || '')) return fail(429, 'Gửi quá nhiều.');
  const len = +(request.headers.get('Content-Length') || 0);
  if (len > 16384) return fail(413, 'Quá lớn.');
  let b;
  try { b = JSON.parse((await request.text()).slice(0, 16384)); } catch { return fail(400, 'Dữ liệu không hợp lệ.'); }
  const list = (Array.isArray(b) ? b : [b]).slice(0, 5);
  let who = {};
  try {
    const s = await getSession(env, request);
    if (s) who = { tenantId: s.tid, tenantCode: s.tenant && s.tenant.code, user: s.account && s.account.email, userId: s.account && s.account.id };
    else { const sup = await getSuperSession(env, request); if (sup) who = { user: 'superadmin:' + (sup.account && sup.account.email || ''), userId: 'super-' + (sup.account && sup.account.id) }; }
  } catch { /* bỏ qua */ }
  for (const e of list) {
    if (!e || !e.message) continue;
    await logError(env, { source: 'client', message: e.kind ? `[${String(e.kind).slice(0, 20)}] ${e.message}` : e.message, stack: e.stack, url: e.url, version: e.version, ua: request.headers.get('User-Agent'), requestId: context.data.requestId, ...who });
  }
  return json({ ok: true });
}
