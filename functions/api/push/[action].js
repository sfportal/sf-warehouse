// Đăng ký nhận thông báo đẩy trên từng máy (cần đăng nhập):
//   GET  /api/push/key          → khóa công khai để trình duyệt đăng ký
//   POST /api/push/subscribe    {endpoint, keys:{p256dh, auth}}
//   POST /api/push/unsubscribe  {endpoint}
//   POST /api/push/test         {endpoint, topic?}  → gửi thử tới chính máy này; topic: tin mẫu của một loại, 'tonghop' là bản tổng hợp thật
//   GET  /api/push/settings     → thiết lập thông báo của tài khoản, loại tin vai trò này nhận được
//   POST /api/push/settings     {off, quiet, digest}
//   GET  /api/push/digest       → bản tổng hợp hôm nay, tính tại thời điểm xem
//   POST /api/push/check        {endpoint?}  → máy này đã đăng ký với máy chủ chưa, tài khoản đang bật ở mấy máy
//   GET  /api/push/team         → nhân sự nào đã bật thông báo (quản lý, quản trị)
import { json, fail, readJson, getCookie, sha256, COOKIE } from '../../_lib/auth.js';
import { deliver, personOf } from '../../_lib/push.js';
import { TOPICS, canDigest, digestOn, isQuiet, loadPrefs, savePrefs, topicsOf } from '../../_lib/prefs.js';
import { digestOf, digestPayload, digestSoon } from '../../_lib/digest.js';
import { getVapid, validSubscription } from '../../_lib/webpush.js';

// Tin mẫu: ghi rõ là mẫu để không ai đi tìm phiếu.
const SAMPLE = {
  duyet: ['Thủ kho gửi duyệt phiếu xuất XK001', 'Hàng mẫu × 20 thùng · Khách mẫu'], dao: ['Kế toán trả phiếu nhập NK001 về nháp', 'Lý do: sai đơn giá'], phieu: ['Nhân viên (hiện trường) vừa lập phiếu nhập NK002', 'Hàng mẫu × 500 kg'],
  giao: ['Tài xế đã giao phiếu xuất XK001, giao thiếu 1 dòng', 'Khách mẫu · Đã thu 2.000.000 đ, chờ kế toán xác nhận'], sx: ['Mẻ SX001: Sấy', 'Ghi nhật ký công đoạn'], kk: ['Quản lý đã duyệt kiểm kê KK001', 'Còn 2 lô lệch cần lập phiếu xử lý'],
  tien: ['Kế toán lập phiếu thu PT001: 5.000.000 đ', 'Khách mẫu · Chuyển khoản'], minh: ['Quản lý đã duyệt phiếu nhập NK001', 'Phiếu do bạn lập'],
};
const device = (ua) => (/iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Máy khác');

export async function onRequest({ request, env, params, data }) {
  const s = data.session; if (!s) return fail(401, 'Cần đăng nhập.');
  const db = env.DB, a = params.action, post = request.method === 'POST';
  if (s.viaSuper) return fail(403, 'Đang vào bằng quyền Superadmin: không đăng ký thông báo cho tài khoản của doanh nghiệp.');
  try {
    if (a === 'key' && request.method === 'GET') return json({ key: (await getVapid(db)).publicKey });
    const settings = async (prefs) => ({ prefs: { ...prefs, digest: { on: digestOn(prefs, s.perms), hour: prefs.digest.hour } }, topics: topicsOf(s.perms, s.cur.state), canDigest: canDigest(s.perms), canTeam: ['*', 'settings', 'approve'].some((p) => s.perms.includes(p)), quietNow: isQuiet(prefs) });
    if (a === 'settings' && !post) return json(await settings(await loadPrefs(db, s.tid, s.account.id)));
    if (a === 'digest' && !post) return canDigest(s.perms) ? json(digestOf(s.cur.state)) : fail(403, 'Vai trò của bạn không xem được bản tổng hợp.');
    if (a === 'team' && !post) {
      if (!['*', 'settings', 'approve'].some((p) => s.perms.includes(p))) return fail(403, 'Vai trò của bạn không xem được danh sách này.');
      const [A, P] = await db.batch([db.prepare("SELECT id, user_id, is_owner FROM accounts WHERE tenant_id = ? AND status = 'Active'").bind(s.tid), db.prepare('SELECT account_id, user_agent, updated_at FROM push_subscriptions WHERE tenant_id = ? ORDER BY updated_at DESC').bind(s.tid)]);
      const people = A.results.map((x) => ({ x, p: personOf(x, s.cur.state) })).filter((y) => y.p).map(({ x, p }) => { const own = P.results.filter((z) => z.account_id === x.id); return { name: p.user.name, role: x.is_owner ? 'Chủ sở hữu' : p.user.role, devices: [...new Set(own.map((z) => device(z.user_agent || '')))], count: own.length, at: own[0] ? own[0].updated_at.replace(' ', 'T') + 'Z' : null }; });
      return json({ people: people.sort((m, n) => (n.count > 0) - (m.count > 0) || m.name.localeCompare(n.name, 'vi')) });
    }
    if (!post) return fail(405, 'Dùng phương thức POST.');
    const b = await readJson(request);
    if (a === 'settings') {
      if (!b || typeof b !== 'object') return fail(400, 'Dữ liệu không hợp lệ.');
      const p = await savePrefs(db, s.tid, s.account.id, s.account.email, b); digestSoon(s.tid);
      return json(await settings(p));
    }
    if (a === 'check') {
      const r = await db.prepare('SELECT endpoint FROM push_subscriptions WHERE tenant_id = ? AND account_id = ?').bind(s.tid, s.account.id).all(), E = (r.results || []).map((x) => x.endpoint);
      return json({ here: !!(b && b.endpoint) && E.includes(b.endpoint), devices: E.length });
    }
    if (!b || typeof b.endpoint !== 'string') return fail(400, 'Dữ liệu không hợp lệ.');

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
      const T = TOPICS.find((t) => t[0] === b.topic);
      if (b.topic === 'tonghop' && !canDigest(s.perms)) return fail(403, 'Vai trò của bạn không xem được bản tổng hợp.');
      const payload = b.topic === 'tonghop' ? digestPayload(digestOf(s.cur.state)) : T ? { title: '[Mẫu] ' + SAMPLE[T[0]][0], body: SAMPLE[T[0]][1], tag: 'sf-mau-' + T[0], url: '/?open=nhac%2Fmau' }
        : { title: 'Thông báo đã hoạt động', body: 'Máy này sẽ nhận thông báo phiếu của ' + s.user.name + ', kể cả khi khóa màn hình.', tag: 'sf-test', url: '/?open=nhac%2Fmau' };
      const [r] = await deliver(env, [{ sub, payload }], s.tid);
      if (r.status >= 200 && r.status < 300) return json({ ok: true });
      return fail(409, 'Máy chủ thông báo chưa nhận tin (mã ' + r.status + '). Tắt rồi bật lại thông báo trên máy này.');
    }
  } catch (e) {
    if (/no such table/i.test(String(e && e.message))) return fail(409, 'Hệ thống chưa bật thông báo đẩy. Liên hệ quản trị viên.', { code: 'NOT_READY' });
    throw e;
  }
  return fail(404, 'Không có API này.');
}
