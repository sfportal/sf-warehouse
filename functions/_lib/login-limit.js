// Giới hạn đăng nhập sai. Đếm theo từng mạng, để người ngoài nhập sai không khóa được tài khoản của người khác.
import { sha256 } from './auth.js';
import { ipKey } from './guide-share.js';

export const LOCK_MINUTES = 15;
const PER_ACCOUNT_IP = 5;   // một mạng, một tài khoản
const PER_IP = 40;          // một mạng, mọi tài khoản (cả văn phòng dùng chung một mạng)
const PER_ACCOUNT = 50;     // một tài khoản, mọi mạng: chỉ chặn mạng chưa từng đăng nhập đúng
const KNOWN_DAYS = 30;

export const tenantWho = (tid, email) => `t:${tid}:${email}`.slice(0, 240);
export const superWho = (email) => `s:${email}`.slice(0, 240);
const ipOf = async (request) => (await sha256('login:' + ipKey(request))).slice(0, 32);

/** Giữ chỗ trước khi so mật khẩu, để gửi dồn dập không vượt được giới hạn. Trả về null nếu đã hết lượt. */
export async function takeTry(db, request, who) {
  const ip = await ipOf(request);
  await db.prepare(`DELETE FROM login_tries WHERE (ok = 0 AND at <= datetime('now', '-${LOCK_MINUTES} minutes')) OR (ok = 1 AND at <= datetime('now', '-${KNOWN_DAYS} days'))`).run();
  const r = await db.prepare(`INSERT INTO login_tries (who, ip) SELECT ?1, ?2
    WHERE (SELECT COUNT(*) FROM login_tries WHERE who = ?1 AND ip = ?2 AND ok = 0) < ${PER_ACCOUNT_IP}
      AND (SELECT COUNT(*) FROM login_tries WHERE ip = ?2 AND ok = 0) < ${PER_IP}
      AND ((SELECT COUNT(*) FROM login_tries WHERE who = ?1 AND ok = 0) < ${PER_ACCOUNT} OR EXISTS (SELECT 1 FROM login_tries WHERE who = ?1 AND ip = ?2 AND ok = 1))`).bind(who, ip).run();
  if (!r.meta.changes) return null;
  const id = r.meta.last_row_id;
  return {
    /** Đúng hết: xóa các lần sai của mạng này, nhớ mạng này là mạng quen. */
    ok: () => db.batch([
      db.prepare('DELETE FROM login_tries WHERE who = ? AND ip = ?').bind(who, ip),
      db.prepare('INSERT INTO login_tries (who, ip, ok) VALUES (?, ?, 1)').bind(who, ip),
    ]),
    /** Mật khẩu đúng, còn chờ mã xác thực: không tính là một lần sai. */
    release: () => db.prepare('DELETE FROM login_tries WHERE id = ?').bind(id).run(),
  };
}
export const LOCK_MSG = `Nhập sai nhiều lần. Thử lại sau ${LOCK_MINUTES} phút.`;
/** Quản trị viên đặt lại mật khẩu: bỏ mọi lần sai của tài khoản. */
export const clearTries = (db, who) => db.prepare('DELETE FROM login_tries WHERE who = ? AND ok = 0').bind(who);
/** Biểu thức SQL: tài khoản đang có mạng bị chặn. */
export const lockedSql = (who) => `EXISTS (SELECT 1 FROM login_tries x WHERE x.who = ${who} AND x.ok = 0 AND x.at > datetime('now', '-${LOCK_MINUTES} minutes') GROUP BY x.ip HAVING COUNT(*) >= ${PER_ACCOUNT_IP})`;
