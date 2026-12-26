// Cảnh báo lỗi tới các máy của Superadmin bằng thông báo đẩy tự gửi (webpush.js).
import { getVapid, sendPush, SITE } from './webpush.js';
import { scrub } from './observe.js';

const PER_HOUR = 10; // khi sự cố lớn sinh nhiều lỗi khác nhau, không gửi dồn dập
const REPEAT = [10, 100, 1000, 10000];
const MAX_DEVICES = 30;

/** Lỗi này có cần báo không: lần đầu xuất hiện (hoặc tái phát sau khi đã đánh dấu xử lý), rồi ở các mốc 10, 100, 1000 lần. */
export function alertReason({ source, count, known }) {
  // Lỗi trình duyệt gửi từ người chưa đăng nhập: ai cũng gửi được nên chỉ ghi, không báo.
  if (source === 'client' && !known) return null;
  if (count === 1) return 'new';
  return REPEAT.includes(count) ? 'repeat' : null;
}

/** Không ném lỗi và không gọi logError, để cảnh báo hỏng không sinh thêm lỗi mới. */
export async function alertError(env, { id, source, message, path, count, known, tenantCode }) {
  try {
    const why = alertReason({ source, count, known });
    if (!why) return;
    const db = env.DB;
    const where = source === 'server' ? 'Lỗi máy chủ' : 'Lỗi trình duyệt';
    const title = why === 'new' ? where + ' mới' : `${where} đã lặp ${count} lần`;
    const body = [scrub(message).slice(0, 140), path && scrub(path).slice(0, 80), tenantCode].filter(Boolean).join(' · ');
    const row = await db.prepare("INSERT INTO alerts (error_id, title, body) SELECT ?, ?, ? WHERE (SELECT COUNT(*) FROM alerts WHERE at > datetime('now', '-1 hour')) < ? RETURNING id").bind(id, title, body, PER_HOUR).first();
    if (!row) return;
    const sent = await pushSupers(env, { title, body, url: '/super/system/?err=' + id + '#err', tag: 'err:' + id });
    await db.batch([
      db.prepare('UPDATE alerts SET sent = ? WHERE id = ?').bind(sent, row.id),
      db.prepare("DELETE FROM alerts WHERE at < datetime('now', '-90 days')"),
    ]);
  } catch (e) { console.error('alertError', e); }
}

async function pushSupers(env, msg) {
  const { results } = await env.DB.prepare("SELECT s.endpoint, s.p256dh, s.auth FROM super_push_subs s JOIN super_accounts a ON a.id = s.account_id WHERE a.status = 'Active' AND (a.is_owner = 1 OR a.perms LIKE '%\"system\"%') ORDER BY s.updated_at DESC LIMIT ?").bind(MAX_DEVICES).all();
  if (!results || !results.length) return 0;
  const vapid = await getVapid(env.DB);
  const sent = await Promise.all(results.map((sub) => pushOne(env, sub, msg, vapid)));
  return sent.filter(Boolean).length;
}
async function pushOne(env, sub, msg, vapid) {
  try {
    const r = await sendPush(sub, msg, vapid, SITE);
    if (isGone(r)) await dropSuperEndpoint(env.DB, sub.endpoint);
    else if (!isSent(r)) console.error('Cảnh báo bị từ chối', new URL(sub.endpoint).hostname, r.status, r.detail);
    return isSent(r);
  } catch (e) { console.error('pushOne', e); return false; }
}
export const isSent = (r) => r.status >= 200 && r.status < 300;
export const isGone = (r) => r.status === 404 || r.status === 410; // máy đã gỡ đăng ký
export const dropSuperEndpoint = (db, endpoint) => db.prepare('DELETE FROM super_push_subs WHERE endpoint = ?').bind(endpoint).run();
/** Gỡ máy khi đăng xuất hoặc đổi mật khẩu; hỏng thì không chặn thao tác chính. */
export async function dropSuper(db, { sessionHash, accountId }) {
  try {
    if (sessionHash) await db.prepare('DELETE FROM super_push_subs WHERE session_hash = ?').bind(sessionHash).run();
    if (accountId) await db.prepare('DELETE FROM super_push_subs WHERE account_id = ?').bind(accountId).run();
  } catch (e) { console.error('dropSuper', e); }
}
