// Vào nhanh doanh nghiệp từ Superadmin: phiên có hạn và nhật ký từng lần vào.
import { createSession, sessionHash } from './auth.js';

export const VISIT_HOURS = 3;
const WORK_MAX = 4000;

/** Mở phiên trong doanh nghiệp, đóng phiên vào nhanh trước đó của trình duyệt này. Trả về cookie và giờ hết hạn. */
export async function openVisit(db, request, email, tenantId, accountId) {
  const old = await sessionHash(request);
  if (old) await db.batch(closeVisits(db, 'Vào lại hoặc chuyển doanh nghiệp', 'token_hash = ?', old));
  const s = await createSession(db, request, accountId, 'tenant', { viaSuper: email, superHash: await sessionHash(request, 'super'), hours: VISIT_HOURS });
  await db.prepare('INSERT INTO super_visits (token_hash, email, tenant_id, expires_at, user_agent) VALUES (?, ?, ?, ?, ?)')
    .bind(s.hash, email, tenantId, s.expires, (request.headers.get('User-Agent') || '').slice(0, 200)).run();
  return s;
}

/** Các lệnh đóng phiên vào nhanh thỏa điều kiện trên bảng sessions, ghi lý do vào nhật ký. Chỉ đụng phiên vào nhanh. */
export const closeVisits = (db, reason, where, ...binds) => [
  db.prepare(`UPDATE super_visits SET ended_at = datetime('now'), end_reason = ? WHERE ended_at IS NULL AND expires_at > datetime('now')
    AND token_hash IN (SELECT token_hash FROM sessions WHERE via_super IS NOT NULL AND ${where})`).bind(reason, ...binds),
  db.prepare(`DELETE FROM sessions WHERE via_super IS NOT NULL AND ${where}`).bind(...binds),
];

const AREA = { accounts: 'Tài khoản đăng nhập', apikeys: 'API key', bank: 'Kết nối ngân hàng', files: 'Tệp đính kèm', kyso: 'Ký số', versions: 'Bản lưu dữ liệu' };
/** Việc đã làm trong một yêu cầu ghi: hàm xử lý tự khai (data.work), không thì lấy theo khu vực. Trả về null nếu không ghi gì. */
export function workOf(data, method, path, status) {
  if (data.work) return data.work;
  const a = (/^\/api\/([a-z]+)/.exec(path) || [])[1];
  return method !== 'GET' && method !== 'HEAD' && status < 400 && Object.hasOwn(AREA, a) ? AREA[a] : null;
}
export async function noteWork(db, hash, text) {
  try {
    await db.prepare(`UPDATE super_visits SET saves = saves + 1, work = substr(work || CASE WHEN work = '' THEN '' ELSE char(10) END || ?, 1, ${WORK_MAX}) WHERE token_hash = ?`).bind(String(text).slice(0, 400), hash).run();
  } catch (e) { console.error('super_visits', e); }
}

/** Lần thao tác gần nhất của tài khoản doanh nghiệp, Superadmin xem ở danh sách doanh nghiệp. */
export async function noteAction(db, accountId, text) {
  try { await db.prepare("UPDATE accounts SET last_action_at = datetime('now'), last_action = ? WHERE id = ?").bind(String(text).slice(0, 200), accountId).run(); }
  catch (e) { console.error('last_action', e); }
}

/** Lần vào gần nhất. active = phiên còn dùng được thật (chưa bị rút quyền, Superadmin chưa đăng xuất). */
export const listVisits = (db) => db.prepare(
  `SELECT v.id, v.at, v.email, v.expires_at, v.ended_at, v.end_reason, v.user_agent, v.saves, v.work, t.code, t.name, v.expires_at <= datetime('now') AS timed_out,
          v.ended_at IS NULL AND EXISTS (SELECT 1 FROM sessions s JOIN super_sessions p ON p.token_hash = s.super_hash WHERE s.token_hash = v.token_hash AND s.expires_at > datetime('now') AND p.expires_at > datetime('now')) AS active
   FROM super_visits v LEFT JOIN tenants t ON t.id = v.tenant_id ORDER BY v.id DESC LIMIT 200`);

/** Cookie còn đó nhưng phiên vào nhanh đã hết: trả về mã doanh nghiệp để đưa người dùng về trang Superadmin. */
export async function endedVisit(db, request) {
  const hash = await sessionHash(request); if (!hash) return null;
  const r = await db.prepare('SELECT t.code FROM super_visits v JOIN tenants t ON t.id = v.tenant_id WHERE v.token_hash = ?').bind(hash).first();
  return r ? r.code : null;
}
