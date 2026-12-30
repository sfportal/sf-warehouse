// GET /api/notify?since=<id>  → thông báo mới của người đang đăng nhập + số phiên bản dữ liệu (rev) để ứng dụng tự tải lại.
// Ứng dụng gọi vài giây một lần khi đang mở (thưa hơn khi ẩn tab): quản lý, kế toán thấy ngay việc nhân viên hiện trường vừa làm.
import { json, fail } from '../_lib/auth.js';
import { listNotifications } from '../_lib/notify.js';
import { digestTick } from '../_lib/digest.js';

export async function onRequestGet(context) {
  const { request, env, data } = context;
  const s = data.session; if (!s) return fail(401, 'Cần đăng nhập.');
  if (!s.viaSuper) context.waitUntil(digestTick(env, s.tid, s.cur.state)); // đã đến giờ thì gửi bản tổng hợp cuối ngày
  const u = new URL(request.url), since = Math.max(0, parseInt(u.searchParams.get('since') || '0', 10) || 0);
  const rev = await env.DB.prepare('SELECT rev FROM mi_state WHERE id = ?').bind(s.tid).first().catch(() => null);
  let items = [];
  try { items = await listNotifications(env.DB, s, since, since ? 50 : 30); } catch (e) { /* bảng chưa có (chưa chạy migration) */ }
  const last = await env.DB.prepare('SELECT MAX(id) AS m FROM notifications WHERE tenant_id = ?').bind(s.tid).first().catch(() => null);
  return json({ rev: rev ? rev.rev : null, items, last: (last && last.m) || 0 });
}
