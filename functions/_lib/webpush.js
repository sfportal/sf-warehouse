// Gửi Web Push bằng WebCrypto (Cloudflare Workers): mã hóa nội dung theo RFC 8291 (aes128gcm), ký VAPID theo RFC 8292.
const enc = new TextEncoder();
export const SITE = 'https://sf-warehouse.pages.dev'; // địa chỉ liên hệ trong chữ ký VAPID
const EC = { name: 'ECDH', namedCurve: 'P-256' };

export function b64u(buf) {
  let s = ''; for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64u(s) {
  return Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
}
function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}

/** Mã hóa nội dung cho một máy nhận. opts chỉ dùng khi kiểm thử theo ví dụ của RFC 8291. */
export async function encryptPayload(sub, text, opts = {}) {
  const uaPub = unb64u(sub.p256dh), auth = unb64u(sub.auth);
  const pair = opts.pair || (await crypto.subtle.generateKey(EC, true, ['deriveBits']));
  const salt = opts.salt || crypto.getRandomValues(new Uint8Array(16));
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, EC, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, pair.privateKey, 256));
  const ikm = await hkdf(auth, shared, concat(enc.encode('WebPush: info\0'), uaPub, asPub), 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(enc.encode(text), new Uint8Array([2]))));
  return concat(salt, new Uint8Array([0, 0, 16, 0, asPub.length]), asPub, body); // cỡ bản ghi 4096
}

export async function generateVapid() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return { publicKey: b64u(await crypto.subtle.exportKey('raw', pair.publicKey)), privateJwk: JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)) };
}

/** Khóa VAPID của hệ thống: tạo ở lần dùng đầu, lưu trong D1 (bảng push_keys). */
export async function getVapid(db) {
  const read = () => db.prepare('SELECT public_key AS publicKey, private_jwk AS privateJwk FROM push_keys WHERE id = 1').first();
  const v = await read(); if (v) return v;
  const n = await generateVapid();
  await db.prepare('INSERT OR IGNORE INTO push_keys (id, public_key, private_jwk) VALUES (1, ?, ?)').bind(n.publicKey, n.privateJwk).run();
  return read(); // hai yêu cầu cùng lúc: dùng khóa của bên ghi trước
}

export async function vapidHeader(endpoint, vapid, subject) {
  const key = await crypto.subtle.importKey('jwk', JSON.parse(vapid.privateJwk), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const part = (o) => b64u(enc.encode(JSON.stringify(o)));
  const head = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject });
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(head));
  return `vapid t=${head}.${b64u(sig)}, k=${vapid.publicKey}`;
}

// Chỉ gửi tới máy chủ đẩy của các trình duyệt, để địa chỉ do người dùng gửi lên không biến máy chủ thành công cụ gọi trang khác.
const HOSTS = [/^fcm\.googleapis\.com$/, /^jmt17\.google\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];
export function validSubscription(b) {
  try {
    const u = new URL(b.endpoint);
    return u.protocol === 'https:' && !u.port && b.endpoint.length <= 1000 && HOSTS.some((h) => h.test(u.hostname))
      && unb64u(b.keys.p256dh).length === 65 && unb64u(b.keys.p256dh)[0] === 4 && unb64u(b.keys.auth).length === 16;
  } catch { return false; }
}

/** Gửi một tin. Trả về mã HTTP của máy chủ đẩy (201 là đã nhận; 404, 410 là máy đã gỡ đăng ký). */
export async function sendPush(sub, payload, vapid, subject, fetcher = fetch) {
  const body = await encryptPayload(sub, JSON.stringify(payload));
  const r = await fetcher(sub.endpoint, {
    method: 'POST', body, redirect: 'manual', signal: AbortSignal.timeout(10000),
    headers: { Authorization: await vapidHeader(sub.endpoint, vapid, subject), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high' },
  });
  return { status: r.status, detail: r.status >= 300 ? (await r.text().catch(() => '')).slice(0, 200) : '' };
}
