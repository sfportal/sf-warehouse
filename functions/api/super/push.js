// Cảnh báo lỗi trên máy của Superadmin.
//   GET  /api/super/push                                          khóa công khai để trình duyệt đăng ký, 20 cảnh báo gần nhất
//   POST /api/super/push {action:'on', endpoint, keys:{p256dh, auth}} | {action:'off'|'test', endpoint}
import { json, fail, readJson, sessionHash } from '../../_lib/auth.js';
import { getVapid, validSubscription, sendPush, SITE } from '../../_lib/webpush.js';
import { dropSuperEndpoint, isGone, isSent } from '../../_lib/alerts.js';

const MAX_DEVICES = 10;

export async function onRequestGet({ env, data }) {
  if (!data.superSession) return fail(401, 'Cần đăng nhập Superadmin.');
  const [k, a] = await Promise.all([getVapid(env.DB), env.DB.prepare('SELECT id, at, error_id, title, body, sent FROM alerts ORDER BY id DESC LIMIT 20').all()]);
  return json({ key: k.publicKey, alerts: a.results || [] });
}

export async function onRequestPost({ env, request, data }) {
  if (!data.superSession) return fail(401, 'Cần đăng nhập Superadmin.');
  const db = env.DB, id = data.superSession.account.id, b = await readJson(request);
  if (!b || typeof b.endpoint !== 'string') return fail(400, 'Dữ liệu không hợp lệ.');
  if (b.action === 'on') {
    if (!validSubscription(b)) return fail(400, 'Trình duyệt này dùng dịch vụ thông báo chưa được hỗ trợ.');
    await db.batch([
      db.prepare(`INSERT INTO super_push_subs (endpoint, account_id, p256dh, auth, session_hash, user_agent) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(endpoint) DO UPDATE SET account_id = excluded.account_id, p256dh = excluded.p256dh, auth = excluded.auth, session_hash = excluded.session_hash, user_agent = excluded.user_agent, updated_at = datetime('now')`)
        .bind(b.endpoint, id, b.keys.p256dh, b.keys.auth, await sessionHash(request, 'super'), (request.headers.get('User-Agent') || '').slice(0, 200)),
      db.prepare('DELETE FROM super_push_subs WHERE account_id = ? AND endpoint NOT IN (SELECT endpoint FROM super_push_subs WHERE account_id = ? ORDER BY updated_at DESC, rowid DESC LIMIT ?)').bind(id, id, MAX_DEVICES),
    ]);
    return json({ ok: true });
  }
  const sub = await db.prepare('SELECT endpoint, p256dh, auth FROM super_push_subs WHERE endpoint = ? AND account_id = ?').bind(b.endpoint, id).first();
  if (b.action === 'off') { if (sub) await dropSuperEndpoint(db, sub.endpoint); return json({ ok: true }); }
  if (b.action === 'test') {
    if (!sub) return fail(404, 'Máy này chưa bật cảnh báo.');
    const r = await sendPush(sub, { title: 'Cảnh báo đã hoạt động', body: 'Máy này sẽ nhận tin khi hệ thống có lỗi mới.', url: '/super/system/', tag: 'test' }, await getVapid(db), SITE);
    if (isGone(r)) { await dropSuperEndpoint(db, sub.endpoint); return fail(410, 'Đăng ký trên máy này đã hết hiệu lực. Hãy bật lại cảnh báo.'); }
    return isSent(r) ? json({ ok: true }) : fail(424, 'Dịch vụ thông báo từ chối (mã ' + r.status + ').');
  }
  return fail(400, 'Thao tác không hợp lệ.');
}
