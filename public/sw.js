/* Service worker: nhận thông báo đẩy khi ứng dụng đang đóng hoặc điện thoại khóa màn hình.
 * Giữ giao diện trang hiện trường (/hien-truong: HTML, mã, kiểu chữ) để mở được khi không có mạng.
 * Không giữ dữ liệu kho hay phản hồi API: bản dữ liệu mã hóa trên máy do /app/offline.js lo. */
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

/* ---- Giao diện khi không có mạng ---- */
const BOX = 'sf-giao-dien', SHELL = '/hien-truong', WAIT = 3000;
const SUPER = new URL(self.registration.scope).pathname.startsWith('/super/'); // bản đăng ký của trang Hệ thống không giữ gì
const isAsset = (u) => (u.origin === self.location.origin ? /^\/(app|assets|_astro)\/|^\/(field\.webmanifest|favicon\.svg)$/.test(u.pathname) : u.hostname === 'fonts.googleapis.com');
// Địa chỉ đổi theo từng bản phát hành: có trên máy là dùng luôn, không hỏi máy chủ.
const isFixed = (u) => u.pathname.startsWith('/_astro/') || u.hostname === 'fonts.googleapis.com' || /^[\d.]+-[0-9a-f]{10}$/.test(u.searchParams.get('v') || '');
const good = (r) => r.ok && !r.redirected;

async function take(box, url, fresh) {
  if (!fresh && await box.match(url)) return;
  const r = await fetch(url, { credentials: new URL(url).origin === self.location.origin ? 'same-origin' : 'omit' });
  if (!good(r)) throw new Error(url + ' ' + r.status);
  await box.put(url, r);
}
// Chỉ thay bản cũ khi đã tải đủ mọi tệp của bản mới, nên lúc mất mạng luôn mở được một bản trọn vẹn.
async function keep(res) {
  const box = await caches.open(BOX), html = await res.clone().text();
  const urls = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => new URL(m[1].replace(/&amp;/g, '&'), self.location.origin)).filter(isAsset);
  await Promise.all(urls.map((u) => take(box, u.href, !isFixed(u)).catch((e) => { if (u.origin === self.location.origin) throw e; })));
  await box.put(SHELL, res);
  const live = new Set(urls.map((u) => u.href));
  for (const k of await box.keys()) { const u = new URL(k.url); if (u.pathname !== SHELL && !u.pathname.startsWith('/app/vendor/') && !live.has(u.href)) await box.delete(k); }
}
async function page(e) {
  const net = fetch(e.request).then((r) => { if (good(r) && r.status === 200) e.waitUntil(keep(r.clone()).catch((x) => console.warn('sw', x))); return r; });
  net.catch(() => {});
  e.waitUntil(net.catch(() => {}));
  const first = await Promise.race([net.catch(() => null), new Promise((ok) => setTimeout(ok, WAIT))]);
  if (first && first.status < 500) return first;
  return (await caches.match(SHELL, { cacheName: BOX, ignoreVary: true })) || net;
}
async function asset(req, u) {
  const hit = await caches.match(req.url, { cacheName: BOX, ignoreVary: true });
  if (hit && isFixed(u)) return hit;
  try { return await fetch(req); } catch (x) { if (hit) return hit; throw x; }
}
self.addEventListener('fetch', (e) => {
  if (SUPER || e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (e.request.mode === 'navigate') { if (u.origin === self.location.origin && /^\/hien-truong\/?$/.test(u.pathname)) e.respondWith(page(e)); return; }
  if (isAsset(u)) e.respondWith(asset(e.request, u));
});
self.addEventListener('message', (e) => {
  if (!e.data || e.data.type !== 'sf-shell') return;
  e.waitUntil((async () => {
    const box = await caches.open(BOX);
    if (!(await box.match(SHELL))) { const r = await fetch(SHELL + '/', { credentials: 'same-origin' }); if (good(r)) await keep(r); }
    const x = String(e.data.extra || ''); // bộ giải mã vạch cho máy không có sẵn
    if (!/^\/app\/vendor\/[\w.-]+\.js\?v=[\w.-]+$/.test(x)) return;
    const href = new URL(x, self.location.origin).href;
    await take(box, href);
    for (const k of await box.keys()) if (new URL(k.url).pathname.startsWith('/app/vendor/') && k.url !== href) await box.delete(k);
  })().catch((x) => console.warn('sw', x)));
});

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { /* nội dung hỏng: vẫn phải hiện thông báo */ }
  // iPhone thu hồi quyền nếu nhận tin đẩy mà không hiện thông báo, nên luôn hiện.
  const show = self.registration.showNotification(d.title || 'Salefronts có thông báo mới', {
    body: d.body || '', tag: d.tag || undefined, renotify: !!d.tag, lang: 'vi',
    icon: '/assets/pwa/icon-192.png', badge: '/assets/pwa/badge-96.png',
    data: { url: d.url || '/' },
  });
  // Trang Thông báo đang mở biết máy đã nhận tin (phần Kiểm tra trên máy này).
  const tell = self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((W) => W.forEach((w) => w.postMessage({ type: 'sf-push', tag: d.tag || '' }))).catch(() => {});
  e.waitUntil(Promise.all([show, tell]));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data || {}).url || '/', self.location.origin);
  e.waitUntil((async () => {
    if (/^\/(super\/|ke-toan)/.test(url.pathname)) return self.clients.openWindow(url.href); // cảnh báo lỗi của Superadmin, việc của đơn vị kế toán
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = wins.find((c) => /^\/(hien-truong\/?)?$/.test(new URL(c.url).pathname));
    if (w) { w.postMessage({ type: 'sf-open', url: url.pathname + url.search }); try { return await w.focus(); } catch (_) { /* mở cửa sổ mới */ } }
    return self.clients.openWindow(url.href);
  })());
});

// Trình duyệt đổi địa chỉ nhận tin: đăng ký lại (nếu phiên đã hết hạn thì lần mở ứng dụng sau sẽ tự đăng ký).
self.addEventListener('pushsubscriptionchange', (e) => {
  e.waitUntil((async () => {
    const sup = new URL(self.registration.scope).pathname.startsWith('/super/'); // bản đăng ký riêng của trang Hệ thống
    const r = await fetch(sup ? '/api/super/push' : '/api/push/key', { credentials: 'same-origin' });
    if (!r.ok) return;
    const sub = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: (await r.json()).key });
    await fetch(sup ? '/api/super/push' : '/api/push/subscribe', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sup ? { action: 'on', ...sub.toJSON() } : sub) });
  })());
});
