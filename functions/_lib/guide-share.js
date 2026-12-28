// Chia sẻ trang quy trình bằng link công khai và mã PIN: lưu PIN (băm), cookie người xem (ký HMAC), chặn dò PIN, nhận góp ý.
import { getCookie, hashPassword, verifyPassword } from './auth.js';

export const GUIDE_COOKIE = 'sfw_guide';
const VIEW_DAYS = 7;
const WINDOW_MINUTES = 15;
const MAX_PER_IP = 5;
const MAX_TOTAL = 100; // chặn dò PIN từ nhiều địa chỉ cùng lúc

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const hmacKey = (secret, use) => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [use]);

export const PIN_MIN = 6, PIN_MAX = 50;
/** Chuẩn hóa mã trước khi lưu và so: bỏ khoảng trắng hai đầu, gộp dấu tiếng Việt về một dạng (máy Mac và Windows gõ khác nhau). */
export const cleanPin = (v) => String(v ?? '').normalize('NFC').trim();
const pinLengthOk = (pin) => pin.length >= PIN_MIN && pin.length <= PIN_MAX;

export function pinProblem(pin) {
  if (!pinLengthOk(pin)) return `Mã PIN dài từ ${PIN_MIN} đến ${PIN_MAX} ký tự, dùng được chữ, số và ký hiệu.`;
  const step = pin.charCodeAt(1) - pin.charCodeAt(0);
  if (Math.abs(step) <= 1 && [...pin].every((c, i) => !i || c.charCodeAt(0) - pin.charCodeAt(i - 1) === step)) return 'Mã PIN quá dễ đoán (các ký tự giống nhau hoặc liên tiếp). Hãy chọn mã khác.';
  return null;
}

export const readShare = (db) => db.prepare('SELECT enabled, pin_hash, secret, opens, last_open_at, updated_by, updated_at FROM guide_share WHERE id = 1').first();

/** Đặt PIN mới: bật link, đổi khóa ký để mọi người đang xem phải nhập lại, xóa các lần nhập sai cũ. */
export async function setPin(db, pin, by) {
  const secret = hex(crypto.getRandomValues(new Uint8Array(32)));
  await db.batch([
    db.prepare(`INSERT INTO guide_share (id, enabled, pin_hash, secret, updated_by) VALUES (1, 1, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET enabled = 1, pin_hash = excluded.pin_hash, secret = excluded.secret, updated_by = excluded.updated_by, updated_at = datetime('now')`)
      .bind(await hashPassword(pin), secret, by),
    db.prepare('DELETE FROM guide_attempts'),
  ]);
}

export async function setEnabled(db, on, by) {
  const r = await db.prepare("UPDATE guide_share SET enabled = ?, updated_by = ?, updated_at = datetime('now') WHERE id = 1").bind(on ? 1 : 0, by).run();
  return r.meta.changes > 0;
}

// IPv6: gộp theo dải /64 vì một máy có thể đổi địa chỉ tùy ý trong dải đó.
export function ipKey(request) {
  const ip = request.headers.get('CF-Connecting-IP') || 'khong-ro';
  if (!ip.includes(':')) return ip;
  const [head, tail] = ip.split('::');
  const a = head ? head.split(':') : [], b = tail ? tail.split(':') : [];
  const full = tail === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return full.slice(0, 4).join(':');
}

// Không lưu địa chỉ IP: chỉ lưu mã băm để so các lần gửi gần nhau.
const ipHash = async (request) => hex(await crypto.subtle.digest('SHA-256', enc.encode('guide:' + ipKey(request)))).slice(0, 32);

/** Kiểm tra PIN. Trả về 'ok' | 'wrong' | 'locked'. Giữ chỗ trước khi so PIN để gửi dồn dập không vượt được giới hạn. */
export async function tryPin(db, share, request, pin) {
  const ip = await ipHash(request);
  const since = `-${WINDOW_MINUTES} minutes`;
  await db.prepare("DELETE FROM guide_attempts WHERE at <= datetime('now', ?)").bind(since).run();
  const slot = await db.prepare(`INSERT INTO guide_attempts (ip_hash) SELECT ?1
    WHERE (SELECT COUNT(*) FROM guide_attempts WHERE ip_hash = ?1) < ?2 AND (SELECT COUNT(*) FROM guide_attempts) < ?3`).bind(ip, MAX_PER_IP, MAX_TOTAL).run();
  if (!slot.meta.changes) return 'locked';
  if (!pinLengthOk(pin) || !(await verifyPassword(pin, share.pin_hash))) return 'wrong';
  await db.batch([
    db.prepare('DELETE FROM guide_attempts WHERE ip_hash = ?').bind(ip),
    db.prepare("UPDATE guide_share SET opens = opens + 1, last_open_at = datetime('now') WHERE id = 1"),
  ]);
  return 'ok';
}

export async function viewCookie(share, request) {
  const exp = String(Date.now() + VIEW_DAYS * 864e5);
  const sig = hex(await crypto.subtle.sign('HMAC', await hmacKey(share.secret, 'sign'), enc.encode('view:' + exp)));
  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `${GUIDE_COOKIE}=${exp}.${sig}; Path=/quy-trinh; HttpOnly; SameSite=Lax; Max-Age=${VIEW_DAYS * 86400}${secure}`;
}

export async function canView(share, request) {
  const m = /^(\d{13})\.([0-9a-f]{64})$/.exec(getCookie(request, GUIDE_COOKIE) || '');
  if (!m || +m[1] < Date.now()) return false;
  const sig = Uint8Array.from(m[2].match(/../g), (h) => parseInt(h, 16));
  return crypto.subtle.verify('HMAC', await hmacKey(share.secret, 'verify'), sig, enc.encode('view:' + m[1]));
}

/* ---------- Góp ý của người xem ---------- */
const MAX_FEEDBACK_PER_IP = 10, MAX_FEEDBACK_TOTAL = 200; // mỗi giờ
const line = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

/** Kiểm tra biểu mẫu góp ý: cả bốn ô đều bắt buộc, nội dung giữ nguyên xuống dòng. */
export function parseFeedback(b) {
  b = b && typeof b === 'object' ? b : {};
  const name = line(b.name), company = line(b.company), phone = line(b.phone), content = String(b.content ?? '').replace(/\r\n?/g, '\n').trim();
  const bad = (field, problem) => ({ field, problem });
  if (!name) return bad('name', 'Hãy nhập tên của bạn.');
  if (name.length > 100) return bad('name', 'Tên dài quá 100 ký tự.');
  if (!company) return bad('company', 'Hãy nhập tên công ty.');
  if (company.length > 150) return bad('company', 'Tên công ty dài quá 150 ký tự.');
  if (!phone) return bad('phone', 'Hãy nhập số điện thoại.');
  const digits = phone.replace(/\D/g, '').length;
  if (!/^\+?[\d\s().-]+$/.test(phone) || digits < 8 || digits > 15) return bad('phone', 'Số điện thoại chưa đúng. Ví dụ: 0912 345 678.');
  if (!content) return bad('content', 'Hãy nhập nội dung góp ý.');
  if (content.length > 5000) return bad('content', 'Nội dung dài quá 5.000 ký tự.');
  return { name, company, phone, content, page: line(b.page).slice(0, 60) };
}

/** Lưu góp ý; false nếu vượt giới hạn gửi trong một giờ. */
export async function addFeedback(db, request, f) {
  const r = await db.prepare(`INSERT INTO guide_feedback (name, company, phone, content, page, ip_hash) SELECT ?1, ?2, ?3, ?4, ?5, ?6
    WHERE (SELECT COUNT(*) FROM guide_feedback WHERE ip_hash = ?6 AND at > datetime('now', '-1 hour')) < ?7
      AND (SELECT COUNT(*) FROM guide_feedback WHERE at > datetime('now', '-1 hour')) < ?8`)
    .bind(f.name, f.company, f.phone, f.content, f.page || null, await ipHash(request), MAX_FEEDBACK_PER_IP, MAX_FEEDBACK_TOTAL).run();
  return r.meta.changes > 0;
}

export async function listFeedback(db) {
  const [l, c] = await Promise.all([
    db.prepare('SELECT id, at, name, company, phone, content, page, done_at, done_by FROM guide_feedback ORDER BY (done_at IS NOT NULL), id DESC LIMIT 300').all(),
    db.prepare('SELECT COUNT(*) AS total, COALESCE(SUM(done_at IS NULL), 0) AS open FROM guide_feedback').first(),
  ]);
  return { feedback: l.results || [], total: c.total, open: c.open };
}
export const markFeedback = (db, id, done, by) => db.prepare("UPDATE guide_feedback SET done_at = CASE WHEN ?2 THEN datetime('now') END, done_by = CASE WHEN ?2 THEN ?3 END WHERE id = ?1").bind(id, done ? 1 : 0, by).run();
export const deleteFeedback = (db, id) => db.prepare('DELETE FROM guide_feedback WHERE id = ?').bind(id).run();
