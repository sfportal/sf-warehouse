// Bật, tắt tin tóm tắt việc mỗi sáng trên máy đang dùng. Dùng chung sw.js với phần mềm kho nhưng phạm vi riêng /ke-toan.
import { call, ME, NOI, send } from './chung';
const PREF = 'sf-kt-nhac', CO = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window, IOS = /iPad|iPhone|iPod/.test(navigator.userAgent), APP = matchMedia('(display-mode: standalone)').matches;
const khoa = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const sub = async () => (await navigator.serviceWorker.getRegistration('/ke-toan'))?.pushManager.getSubscription();
async function bat() {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Trình duyệt đang chặn thông báo của trang này. Cho phép trong cài đặt trình duyệt rồi bật lại.');
  const { key } = await call('nhac'), reg = await navigator.serviceWorker.register('/sw.js', { scope: '/ke-toan' }), sw = reg.active || reg.waiting || reg.installing;
  if (sw && sw.state !== 'activated') await new Promise<void>((ok) => sw.addEventListener('statechange', () => { if (sw.state === 'activated') ok(); }));
  const s = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: khoa(key) })); await call('nhac', s.toJSON()); localStorage.setItem(PREF, '1');
}
async function tat() { const s = await sub(); localStorage.removeItem(PREF); if (s) { await call('nhac', { on: false, endpoint: s.endpoint }); await s.unsubscribe(); } }
async function ve(el: HTMLElement) {
  if (ME.via) return; const co = CO && !!localStorage.getItem(PREF) && Notification.permission === 'granted' && !!(await sub().catch(() => null));
  const t = !CO ? (IOS && !APP ? 'Muốn nhận tóm tắt việc mỗi sáng trên iPhone: bấm Chia sẻ, chọn Thêm vào MH chính, rồi mở cổng từ màn hình chính.' : '') : co ? 'Máy này nhận tóm tắt việc lúc 8 giờ sáng các ngày làm việc, khi có việc đang chờ.' : 'Nhận tóm tắt việc lúc 8 giờ sáng các ngày làm việc trên máy này. Tin chỉ có số việc, không có tên khách.';
  el.innerHTML = t ? `<div class="card card-b k-l k-nhac"><span>${t}</span>${CO ? `<button type="button" class="btn">${co ? 'Tắt tin sáng' : 'Bật tin sáng'}</button>` : ''}</div>` : '';
  el.querySelector('button')?.addEventListener('click', (e) => send(e.currentTarget as HTMLButtonElement, async () => { await (co ? tat() : bat()); await ve(el); return co ? 'Đã tắt tin sáng' : 'Đã bật tin sáng'; }));
}
NOI.nhac = (el) => { void ve(el); }; NOI.thoi = async () => { if (CO && localStorage.getItem(PREF)) await tat(); };
