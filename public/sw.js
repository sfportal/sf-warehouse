/* Service worker: nhận thông báo đẩy khi ứng dụng đang đóng hoặc điện thoại khóa màn hình.
 * Không lưu cache trang hay dữ liệu kho: mọi yêu cầu vẫn đi thẳng tới máy chủ. */
'use strict';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { /* nội dung hỏng: vẫn phải hiện thông báo */ }
  // iPhone thu hồi quyền nếu nhận tin đẩy mà không hiện thông báo, nên luôn hiện.
  e.waitUntil(self.registration.showNotification(d.title || 'Salefronts có thông báo mới', {
    body: d.body || '', tag: d.tag || undefined, renotify: !!d.tag, lang: 'vi',
    icon: '/assets/pwa/icon-192.png', badge: '/assets/pwa/badge-96.png',
    data: { url: d.url || '/' },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data || {}).url || '/', self.location.origin);
  e.waitUntil((async () => {
    if (url.pathname.startsWith('/super/')) return self.clients.openWindow(url.href); // cảnh báo lỗi của Superadmin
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
