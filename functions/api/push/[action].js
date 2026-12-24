// Đăng ký nhận thông báo đẩy trên từng máy (cần đăng nhập):
//   GET  /api/push/key          → khóa công khai để trình duyệt đăng ký
//   POST /api/push/subscribe    {endpoint, keys:{p256dh, auth}}
//   POST /api/push/unsubscribe  {endpoint}
//   POST /api/push/test         {endpoint}  → gửi thử tới chính máy này
import { json, fail, readJson, getCookie, sha256, COOKIE } from '../../_lib/auth.js';
import { deliver } from '../../_lib/push.js';
import { getVapid, validSubscription } from '../../_lib/webpush.js';

export async function onRequest({ request, env, params, data }) {
  const s = data.session; if (!s) return fail(401, 'Cần đăng nhập.');
  const db = env.DB, a = params.action, post = request.method === 'POST';
  if (s.viaSuper) return fail(403, 'Đang vào bằng quyền Superadmin: không đăng ký thông báo cho tài khoản của doanh nghiệp.');
  try {
    if (a === 'key' && request.method === 'GET') return json({ key: (await getVapid(db)).publicKey });
    if (!post) return fail(405, 'Dùng phương thức POST.');
    const b = await readJson(request); if (!b || typeof b.endpoint !== 'string') return fail(400, 'Dữ liệu không hợp lệ.');

    if (a === 'subscribe') {
      if (!validSubscription(b)) return fail(400, 'Trình duyệt này chưa được hỗ trợ nhận thông báo đẩy.');
      // Một máy chỉ thuộc một tài khoản: người khác đăng nhập trên cùng máy thì chuyển sang người đó.
      await db.prepare(`INSERT INTO push_subscriptions (tenant_id, account_id, session_hash, endpoint, p256dh, auth, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(endpoint) DO UPDATE SET tenant_id = excluded.tenant_id, account_id = excluded.account_id, session_hash = excluded.session_hash,
          p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent, updated_at = datetime('now')`)
        .bind(s.tid, s.account.id, await sha256(getCookie(request, COOKIE)), b.endpoint, b.keys.p256dh, b.keys.auth, (request.headers.get('User-Agent') || '').slice(0, 200)).run();
      return json({ ok: true });
    }
    if (a === 'unsubscribe') {
      await db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND account_id = ?').bind(b.endpoint, s.account.id).run();
      return json({ ok: true });
    }
    if (a === 'test') {
      const sub = await db.prepare('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE endpoint = ? AND account_id = ?').bind(b.endpoint, s.account.id).first();
      if (!sub) return fail(404, 'Máy này chưa bật thông báo.');
      const [r] = await deliver(env, [{ sub, payload: { title: 'Thông báo đã hoạt động', body: 'Máy này sẽ nhận thông báo phiếu của ' + s.user.name + ', kể cả khi khóa màn hình.', tag: 'sf-test', url: '/' } }], s.tid);
      if (r.status >= 200 && r.status < 300) return json({ ok: true });
      return fail(409, 'Máy chủ thông báo chưa nhận tin (mã ' + r.status + '). Tắt rồi bật lại thông báo trên máy này.');
    }
  } catch (e) {
    if (/no such table/i.test(String(e && e.message))) return fail(409, 'Hệ thống chưa bật thông báo đẩy. Liên hệ quản trị viên.', { code: 'NOT_READY' });
    throw e;
  }
  return fail(404, 'Không có API này.');
}
