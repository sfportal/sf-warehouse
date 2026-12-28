// /api/super/login | logout | logout-all | me | password | 2fa-start | 2fa-on | 2fa-off | 2fa-codes — đăng nhập khu vực Superadmin.
import { dropSuper } from '../../_lib/alerts.js';
import { logAccount } from '../../_lib/admin.js';
import { json, fail, readJson, sessionHash, hashPassword, verifyPassword, passwordProblem, normEmail, createSession, destroySession } from '../../_lib/auth.js';
import { closeVisits } from '../../_lib/super-visits.js';
import { takeTry, superWho, LOCK_MSG } from '../../_lib/login-limit.js';
import { newSecret, matchStep, newBackupCodes, otpUri, useCode } from '../../_lib/totp.js';

const COLS = 'id, email, pass_hash, status, totp_secret, totp_on, totp_step, totp_codes';
const BAD_CODE = 'Mã xác thực không đúng hoặc đã dùng. Chờ mã mới rồi nhập lại.';

export async function onRequest(context) {
  const { request, env, params, data } = context;
  const a = params.action;
  const db = env.DB;

  if (a === 'login' && request.method === 'POST') {
    const b = await readJson(request);
    if (!b) return fail(400, 'Dữ liệu không hợp lệ.');
    const email = normEmail(b.email), pw = String(b.password || '');
    const slot = await takeTry(db, request, superWho(email));
    if (!slot) return fail(429, LOCK_MSG);
    const acc = await db.prepare(`SELECT ${COLS} FROM super_accounts WHERE email = ?`).bind(email).first();
    const bad = () => fail(401, 'Email hoặc mật khẩu không đúng.');
    if (!acc) { await hashPassword(pw); return bad(); }
    if (!(await verifyPassword(pw, acc.pass_hash))) return bad();
    if (acc.status !== 'Active') return fail(403, 'Tài khoản đã bị khóa.');
    if (acc.totp_on) {
      if (!b.code) { await slot.release(); return json({ needCode: true }); } // mới đúng mật khẩu, chưa mở phiên
      const via = await useCode(db, acc, b.code);
      if (!via) return fail(401, BAD_CODE, { needCode: true });
      if (via === 'backup') await logAccount(db, null, 'super:' + acc.email, acc.email, 'Đăng nhập bằng mã dự phòng', '');
    }
    await slot.ok();
    await db.prepare("UPDATE super_accounts SET last_login_at = datetime('now') WHERE id = ?").bind(acc.id).run();
    return json({ ok: true }, 200, { 'Set-Cookie': await createSession(db, request, acc.id, 'super') });
  }

  if (a === 'logout' && request.method === 'POST') {
    const hash = await sessionHash(request, 'super');
    await dropSuper(db, { sessionHash: hash }); // máy này thôi nhận cảnh báo
    if (hash) await db.batch(closeVisits(db, 'Superadmin đăng xuất', 'super_hash = ?', hash)); // các doanh nghiệp đã vào từ phiên này
    return json({ ok: true }, 200, { 'Set-Cookie': await destroySession(db, request, 'super') });
  }

  const s = data.superSession;
  if (!s) return fail(401, 'Cần đăng nhập Superadmin.');

  if (a === 'me' && request.method === 'GET') return json({ account: s.account });
  if (request.method !== 'POST') return fail(404, 'Không có API này.');

  const by = 'super:' + s.account.email;
  const signOutAll = [
    db.prepare('DELETE FROM super_sessions WHERE account_id = ?').bind(s.account.id),
    ...closeVisits(db, a === 'password' ? 'Đổi mật khẩu Superadmin' : 'Superadmin đăng xuất mọi máy', 'via_super = ?', s.account.email),
  ];
  if (a === 'logout-all') {
    await db.batch(signOutAll); await dropSuper(db, { accountId: s.account.id });
    await logAccount(db, null, by, s.account.email, 'Đăng xuất mọi máy', '');
    return json({ ok: true }, 200, { 'Set-Cookie': await destroySession(db, request, 'super') });
  }

  // Các việc dưới đây đều phải nhập lại mật khẩu (hoặc mã đang cài), tính vào giới hạn nhập sai như khi đăng nhập.
  if (!['password', '2fa-start', '2fa-on', '2fa-off', '2fa-codes'].includes(a)) return fail(404, 'Không có API này.');
  const b = await readJson(request);
  if (!b) return fail(400, 'Dữ liệu không hợp lệ.');
  const slot = await takeTry(db, request, superWho(s.account.email.toLowerCase()));
  if (!slot) return fail(429, LOCK_MSG);
  const acc = await db.prepare(`SELECT ${COLS} FROM super_accounts WHERE id = ?`).bind(s.account.id).first();

  if (a === '2fa-on') {
    if (acc.totp_on || !acc.totp_secret) return fail(400, 'Hãy bắt đầu lại từ bước quét mã.');
    const step = await matchStep(acc.totp_secret, String(b.code || '').replace(/\s/g, ''));
    if (!step) return fail(400, 'Mã chưa khớp. Kiểm tra giờ trên điện thoại rồi nhập mã đang hiện.');
    const { codes, hashes } = await newBackupCodes(), keep = await sessionHash(request, 'super');
    await db.batch([
      db.prepare("UPDATE super_accounts SET totp_on = 1, totp_step = ?, totp_codes = ?, updated_at = datetime('now') WHERE id = ? AND totp_secret = ?").bind(step, JSON.stringify(hashes), acc.id, acc.totp_secret),
      db.prepare('DELETE FROM super_sessions WHERE account_id = ? AND token_hash <> ?').bind(acc.id, keep), // máy khác phải đăng nhập lại bằng hai lớp
      ...closeVisits(db, 'Bật xác thực hai lớp', 'via_super = ? AND super_hash IS NOT ?', acc.email, keep),
    ]);
    await slot.ok(); await logAccount(db, null, by, acc.email, 'Bật xác thực hai lớp', '');
    return json({ ok: true, codes });
  }

  if (!(await verifyPassword(a === 'password' ? b.oldPassword : b.password, acc.pass_hash))) return fail(400, 'Mật khẩu hiện tại không đúng.');

  if (a === '2fa-start') {
    if (acc.totp_on) return fail(400, 'Tài khoản đã bật xác thực hai lớp.');
    const secret = newSecret();
    await db.prepare('UPDATE super_accounts SET totp_secret = ? WHERE id = ? AND totp_on = 0').bind(secret, acc.id).run();
    await slot.release();
    return json({ secret, uri: otpUri(secret, acc.email) });
  }

  if (a === '2fa-off' || a === '2fa-codes') {
    if (!acc.totp_on) return fail(400, 'Tài khoản chưa bật xác thực hai lớp.');
    if (!(await useCode(db, acc, b.code))) return fail(400, BAD_CODE);
    await slot.ok();
    if (a === '2fa-off') {
      await db.prepare("UPDATE super_accounts SET totp_on = 0, totp_secret = NULL, totp_codes = '[]', updated_at = datetime('now') WHERE id = ?").bind(acc.id).run();
      await logAccount(db, null, by, acc.email, 'Tắt xác thực hai lớp', '');
      return json({ ok: true });
    }
    const { codes, hashes } = await newBackupCodes();
    await db.prepare('UPDATE super_accounts SET totp_codes = ? WHERE id = ?').bind(JSON.stringify(hashes), acc.id).run();
    await logAccount(db, null, by, acc.email, 'Tạo lại mã dự phòng', '');
    return json({ ok: true, codes });
  }

  // Đổi mật khẩu
  await slot.release();
  const p = passwordProblem(b.newPassword); if (p) return fail(400, p);
  if (b.newPassword === b.oldPassword) return fail(400, 'Mật khẩu mới phải khác mật khẩu cũ.');
  await db.batch([
    db.prepare("UPDATE super_accounts SET pass_hash = ?, must_change = 0, updated_at = datetime('now') WHERE id = ?").bind(await hashPassword(b.newPassword), s.account.id),
    ...signOutAll,
  ]);
  await dropSuper(db, { accountId: s.account.id });
  return json({ ok: true }, 200, { 'Set-Cookie': await createSession(db, request, s.account.id, 'super') });
}
