// Thông báo đẩy: chọn các máy cần nhận sau mỗi lần lưu và gửi. Người nhận theo đúng quy tắc của chuông thông báo.
import { OWNER_ID, permsOf } from './auth.js';
import { isRecipient } from './notify.js';
import { generateVapid, sendPush } from './webpush.js';
import { logError } from './syslog.js';

const MAX_DEVICES = 45; // Cloudflare gói miễn phí cho tối đa 50 lượt gọi ra ngoài mỗi yêu cầu
const SITE = 'https://sf-warehouse.pages.dev';

export async function getVapid(db) {
  const read = () => db.prepare('SELECT public_key AS publicKey, private_jwk AS privateJwk FROM push_keys WHERE id = 1').first();
  const v = await read(); if (v) return v;
  const n = await generateVapid();
  await db.prepare('INSERT OR IGNORE INTO push_keys (id, public_key, private_jwk) VALUES (1, ?, ?)').bind(n.publicKey, n.privateJwk).run();
  return read(); // hai yêu cầu cùng lúc: dùng khóa của bên ghi trước
}

/** Nội dung gửi tới một máy; nhiều sự kiện trong một lần lưu gộp thành một thông báo. */
export function payloadFor(events) {
  const e = events[0], cut = (s, n) => (s && s.length > n ? s.slice(0, n - 1) + '…' : s || '');
  if (events.length === 1) return { title: cut(e.title, 150), body: cut(e.body, 200), tag: 'sf-' + e.doc_id, url: '/?open=' + encodeURIComponent(e.doc_kind + '/' + e.doc_id) };
  return { title: events.length + ' thông báo mới', body: events.slice(0, 3).map((x) => cut(x.title, 100)).join('\n') + (events.length > 3 ? '\n…' : ''), tag: 'sf-many', url: '/' };
}

/** Các sự kiện một tài khoản được nhận, theo nhân sự và quyền trong dữ liệu kho hiện tại. */
export function eventsFor(events, who, acc, state) {
  const user = acc.is_owner ? { id: OWNER_ID, name: 'Chủ sở hữu' } : (state.users || []).find((u) => u.id === acc.user_id && u.status === 'Active');
  if (!user) return [];
  const perms = acc.is_owner ? ['*'] : permsOf(state, user), seen = new Set();
  return events.filter((e) => isRecipient(Object.assign({ actor_id: who.id }, e), user, perms))
    .filter((e) => { const k = e.doc_id + '|' + e.event; if (seen.has(k)) return false; seen.add(k); return true; });
}

export async function deliver(env, subs, tid) {
  const vapid = await getVapid(env.DB), dead = [], out = [];
  await Promise.all(subs.map(async ({ sub, payload }) => {
    let r;
    try { r = await sendPush(sub, payload, vapid, SITE); } catch (e) { r = { status: 0, detail: String((e && e.message) || e) }; }
    out.push(r);
    if (r.status === 404 || r.status === 410) dead.push(sub.id);
    else if (r.status < 200 || r.status >= 300) await logError(env, { source: 'server', message: 'Thông báo đẩy: ' + new URL(sub.endpoint).hostname + ' trả ' + r.status + ' ' + r.detail, tenantId: tid });
  }));
  if (dead.length) await env.DB.batch(dead.map((id) => env.DB.prepare('DELETE FROM push_subscriptions WHERE id = ?').bind(id)));
  return out;
}

/** Gửi thông báo của một lần lưu. Chạy nền (waitUntil), không làm hỏng việc lưu. */
export async function pushEvents(env, tid, who, events, state) {
  if (!events.length) return;
  try {
    const r = await env.DB.prepare(
      `SELECT p.id, p.endpoint, p.p256dh, p.auth, a.user_id, a.is_owner FROM push_subscriptions p
       JOIN accounts a ON a.id = p.account_id JOIN tenants t ON t.id = p.tenant_id
       WHERE p.tenant_id = ? AND a.tenant_id = p.tenant_id AND a.status = 'Active' AND t.status = 'Active' ORDER BY p.updated_at DESC`).bind(tid).all();
    const todo = [];
    for (const sub of r.results || []) { const ev = eventsFor(events, who, sub, state); if (ev.length) todo.push({ sub, payload: payloadFor(ev) }); }
    if (todo.length > MAX_DEVICES) await logError(env, { source: 'server', message: 'Thông báo đẩy: vượt số máy tối đa mỗi lần lưu, bỏ qua các máy lâu không mở ứng dụng', tenantId: tid });
    if (todo.length) await deliver(env, todo.slice(0, MAX_DEVICES), tid);
  } catch (e) {
    console.error('push', e);
    if (!/no such table/i.test(String(e && e.message))) await logError(env, { source: 'server', message: 'Thông báo đẩy: ' + (e && e.message), stack: e && e.stack, tenantId: tid });
  }
}
