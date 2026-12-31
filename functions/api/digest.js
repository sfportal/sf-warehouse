// POST /api/digest — lịch hẹn (.github/workflows/tong-hop.yml) gọi mỗi giờ buổi chiều, tối để gửi bản tổng hợp cuối ngày, và mỗi giờ buổi sáng để nhắc việc kế toán liên kết
// khi không còn ai mở ứng dụng. Không cần khóa bí mật vì lời gọi không chọn được người nhận, không trả dữ liệu, và gọi thừa không gửi thừa:
// mỗi doanh nghiệp chỉ được xét một lần mỗi giờ, mỗi tài khoản một bản mỗi ngày. Trả {more} để biết còn doanh nghiệp chưa xét.
import { json, fail } from '../_lib/auth.js';
import { readState } from '../_lib/store.js';
import { claim, vnNow } from '../_lib/prefs.js';
import { runDigests } from '../_lib/digest.js';
import { logError } from '../_lib/syslog.js';
import { chayNhac } from '../_lib/ketoan/nhac.js';

const STEP = 3;
export async function onRequestPost({ env }) {
  const db = env.DB, { day, hour } = vnNow(), slot = day + 'T' + hour;
  let r, more = false;
  try { more = await chayNhac(env); } catch (e) { await logError(env, { source: 'server', message: 'Tin mỗi sáng của kế toán: ' + (e && e.message), stack: e && e.stack }); }
  try {
    r = await db.prepare(`SELECT DISTINCT p.tenant_id AS id FROM push_subscriptions p JOIN tenants t ON t.id = p.tenant_id
      LEFT JOIN tenant_integrations i ON i.tenant_id = p.tenant_id AND i.kind = 'digest-scan' WHERE t.status = 'Active' AND i.config IS NOT ? ORDER BY p.tenant_id LIMIT ${STEP}`).bind(slot).all();
  } catch (e) { if (/no such table/i.test(String(e && e.message))) return json({ more }); throw e; }
  const rows = r.results || [];
  for (const { id } of rows) {
    if (!(await claim(db, id, 'digest-scan', slot))) continue;
    try { const cur = await readState(db, id); if (cur) await runDigests(env, id, cur.state); }
    catch (e) { await logError(env, { source: 'server', message: 'Tổng hợp cuối ngày: ' + (e && e.message), stack: e && e.stack, tenantId: id }); }
  }
  return json({ more: more || rows.length === STEP });
}
export const onRequestGet = () => fail(405, 'Dùng phương thức POST.');
