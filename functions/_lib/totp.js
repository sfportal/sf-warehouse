// Mã xác thực 6 số theo thời gian (TOTP, RFC 6238): dùng được với Google Authenticator, Microsoft Authenticator, 1Password…
import { sha256 } from './auth.js';

const A32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function newSecret() { return [...crypto.getRandomValues(new Uint8Array(32))].map((b) => A32[b & 31]).join(''); }
function unb32(s) {
  const out = []; let n = 0, v = 0;
  for (const c of s) { v = (v << 5) | A32.indexOf(c); n += 5; if (n >= 8) { n -= 8; out.push((v >> n) & 255); v &= (1 << n) - 1; } }
  return new Uint8Array(out);
}
export const stepNow = () => Math.floor(Date.now() / 30000);

export async function codeAt(secret, step) {
  const key = await crypto.subtle.importKey('raw', unb32(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const msg = new DataView(new ArrayBuffer(8)); msg.setUint32(0, Math.floor(step / 2 ** 32)); msg.setUint32(4, step >>> 0);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg.buffer)), o = h[19] & 15;
  return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6).padStart(6, '0');
}
/** Nhịp khớp với mã (chấp nhận lệch đồng hồ 30 giây mỗi bên), 0 nếu sai. Mã của nhịp đã dùng thì không nhận lại. */
export async function matchStep(secret, code, lastStep = 0) {
  if (!/^\d{6}$/.test(code)) return 0;
  const now = stepNow(); let hit = 0;
  for (const s of [now - 1, now, now + 1]) if (s > lastStep && (await codeAt(secret, s)) === code) hit = s;
  return hit;
}
export const otpUri = (secret, email) => `otpauth://totp/${encodeURIComponent('Salefronts:' + email)}?secret=${secret}&issuer=Salefronts`;

const plainCode = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
/** 8 mã dự phòng, mỗi mã dùng một lần. Chỉ lưu mã băm. */
export async function newBackupCodes() {
  const codes = Array.from({ length: 8 }, () => newSecret().slice(0, 12).replace(/(.{4})(?=.)/g, '$1-'));
  return { codes, hashes: await Promise.all(codes.map((c) => sha256('2fa:' + plainCode(c)))) };
}

/** Kiểm và dùng luôn một mã (6 số hoặc mã dự phòng). Hai yêu cầu gửi cùng lúc với cùng mã thì chỉ một cái được. */
export async function useCode(db, acc, input) {
  const code = String(input || '').replace(/\s/g, '');
  if (/^\d{6}$/.test(code)) {
    const step = await matchStep(acc.totp_secret, code, acc.totp_step); if (!step) return null;
    const r = await db.prepare('UPDATE super_accounts SET totp_step = ? WHERE id = ? AND totp_step < ?').bind(step, acc.id, step).run();
    return r.meta.changes ? 'app' : null;
  }
  if (plainCode(code).length !== 12) return null;
  const h = await sha256('2fa:' + plainCode(code)), left = JSON.parse(acc.totp_codes || '[]'); if (!left.includes(h)) return null;
  const r = await db.prepare('UPDATE super_accounts SET totp_codes = ? WHERE id = ? AND totp_codes = ?').bind(JSON.stringify(left.filter((x) => x !== h)), acc.id, acc.totp_codes).run();
  return r.meta.changes ? 'backup' : null;
}
