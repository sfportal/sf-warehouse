// Phần 10: tin tóm tắt việc mỗi sáng, gửi tới máy mà kế toán đã bật nhận tin. Chỉ có số lượng, không có tên khách hay số tiền.
// Gọi theo lịch từ functions/api/digest.js. Mỗi máy nhận tối đa một tin mỗi ngày làm việc; không có việc thì không gửi.
import { vnNow } from '../prefs.js';
import { SITE, getVapid, sendPush, validSubscription } from '../webpush.js';
import { bad, linksOfFirm } from './chung.js';
import { tongHop } from './khach.js';
import { isWorkday } from './lich.js';
import { ganQuyen } from './nhansu.js';

const TU = 8, DEN = 12, MOI_LUOT = 5; // từ 8 giờ đến trước 12 giờ; mỗi lượt gọi xét 5 người
/** Câu tóm tắt, null nếu hôm nay không có việc đến hạn. */
export function cauTomTat(rows) {
  const s = (k) => rows.reduce((t, x) => t + (x[k] || 0), 0), tre = s('tre'), nay = s('nay'), can = s('can') + s('yc'); if (!can) return null;
  return { title: tre ? `${tre} việc quá hạn, ${nay} việc đến hạn hôm nay` : nay ? `${nay} việc đến hạn hôm nay` : `${can} việc đang chờ soát hoặc trả lời`, body: `Tất cả ${can} việc đang chờ ở ${rows.filter((x) => x.can || x.yc).length} khách. Bấm để mở trang Khách hàng.` };
}
/** Gửi tới từng máy, kết quả đúng thứ tự. Không dùng deliver() của push.js vì hàm đó xóa máy hỏng ở bảng của doanh nghiệp. */
async function guiMay(env, list) { const vapid = await getVapid(env.DB); return Promise.all(list.map(({ sub, payload }) => sendPush(sub, payload, vapid, SITE).catch((e) => ({ status: 0, detail: String(e && e.message) })))); }
/** Trả về true nếu còn người chưa xét. */
export async function chayNhac(env, now = Date.now(), gui = guiMay) {
  const db = env.DB, { day, hour } = vnNow(now); if (hour < TU || hour >= DEN || !isWorkday(day)) return false; let R;
  try {
    R = (await db.prepare(`SELECT DISTINCT a.id, a.role, a.firm_id FROM kt_devices d JOIN kt_accounts a ON a.id = d.account_id JOIN kt_firms f ON f.id = a.firm_id
      WHERE a.status = 'Active' AND f.status = 'Active' AND a.must_change = 0 AND (d.sent_on IS NULL OR d.sent_on < ?) ORDER BY a.id LIMIT ${MOI_LUOT}`).bind(day).all()).results;
  } catch (e) { if (/no such (table|column)/i.test(String(e && e.message))) return false; throw e; }
  for (const a of R) {
    // Giữ chỗ trước khi gửi: hai lượt gọi cùng lúc không gửi hai tin.
    const [D, mark] = await db.batch([db.prepare('SELECT id, endpoint, p256dh, auth FROM kt_devices WHERE account_id = ? AND (sent_on IS NULL OR sent_on < ?)').bind(a.id, day), db.prepare('UPDATE kt_devices SET sent_on = ? WHERE account_id = ? AND (sent_on IS NULL OR sent_on < ?)').bind(day, a.id, day)]); if (!mark.meta.changes) continue;
    try {
      const me = { id: a.id, firmId: a.firm_id, role: a.role }; await ganQuyen(db, me); const t = cauTomTat((await tongHop(db, me, await linksOfFirm(db, me))).items); if (!t) continue;
      const out = await gui(env, D.results.slice(0, 10).map((sub) => ({ sub, payload: { ...t, tag: 'sf-ke-toan', url: '/ke-toan#khach' } })));
      const het = D.results.filter((_, i) => out[i] && [404, 410].includes(out[i].status)).map((d) => d.id); if (het.length) await db.prepare('DELETE FROM kt_devices WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(het)).run();
    } catch (e) { console.error('ketoan nhac', e); }
  }
  return R.length === MOI_LUOT;
}
const firm = {
  'GET nhac': async (c) => ({ key: (await getVapid(c.db)).publicKey }),
  'POST nhac': async (c) => {
    const { b, db, me } = c; if (typeof b.endpoint !== 'string') bad('Dữ liệu không hợp lệ.');
    if (b.on === false) { await db.prepare('DELETE FROM kt_devices WHERE endpoint = ? AND account_id = ?').bind(b.endpoint, me.id).run(); return; }
    if (!validSubscription(b)) bad('Trình duyệt này chưa hỗ trợ nhận thông báo.');
    // Một máy thuộc một người: người khác đăng nhập và bật trên cùng máy thì chuyển sang người đó.
    await db.prepare('INSERT INTO kt_devices (account_id, endpoint, p256dh, auth) VALUES (?, ?, ?, ?) ON CONFLICT (endpoint) DO UPDATE SET account_id = excluded.account_id, p256dh = excluded.p256dh, auth = excluded.auth').bind(me.id, b.endpoint, b.keys.p256dh, b.keys.auth).run();
    await db.prepare('DELETE FROM kt_devices WHERE account_id = ?1 AND id NOT IN (SELECT id FROM kt_devices WHERE account_id = ?1 ORDER BY id DESC LIMIT 5)').bind(me.id).run();
  },
};
export default { key: 'nhac', firm };
