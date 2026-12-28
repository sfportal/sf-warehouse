// Tiện ích dùng chung cho các trang quản trị (chạy trên trình duyệt).
export type Me = {
  account: { id: number; email: string; mustChange: boolean };
  user: { id: string; name: string; title?: string; role: string; status: string } | null;
  perms: string[];
  isAdmin: boolean;
  isOwner?: boolean;
  viaSuper?: string | null;
  tenant?: { id: number; code: string; name: string };
};

export class ApiError extends Error {
  status: number;
  data: any;
  constructor(status: number, message: string, data: any) { super(message); this.status = status; this.data = data; }
}

let viaSuper = false, tab = ''; // doanh nghiệp của thẻ này, để không ghi nhầm khi trình duyệt đã chuyển sang doanh nghiệp khác
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const r = await fetch(path, {
    method: opts.method || (opts.body ? 'POST' : 'GET'),
    headers: { ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...(tab && !path.startsWith('/api/super/') && !path.startsWith('/api/auth/') ? { 'X-SF-Tenant': tab } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
  });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && !/^\/api\/(auth|super)\/login$/.test(path)) {
    location.href = path.startsWith('/api/super/') ? '/super/login' : viaSuper ? '/super?het-phien=' + tab : '/login?next=' + encodeURIComponent(location.pathname + location.search);
  }
  if (!r.ok) throw new ApiError(r.status, data.message || 'Lỗi ' + r.status, data);
  return data as T;
}

let mePromise: Promise<Me | null> | null = null;
export function loadMe(): Promise<Me | null> {
  if (!mePromise) mePromise = api<Me>('/api/auth/me').then((m) => { tab = encodeURIComponent(m.tenant?.code || ''); viaSuper = !!m.viaSuper; return m; }).catch(() => null);
  return mePromise;
}

export async function logout() {
  try { await api('/api/auth/logout', { method: 'POST' }); } catch (e) { /* bỏ qua */ }
  location.href = viaSuper ? '/super' : '/login';
}

export function toast(msg: string, bad = false) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : '');
  t.setAttribute('role', 'status');
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), bad ? 5000 : 2600);
}

export const esc = (s: unknown) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export function fmtTime(s: string | null | undefined) {
  if (!s) return '—';
  const d = new Date(s.includes('T') ? s : s.replace(' ', 'T') + 'Z');
  return isNaN(+d) ? s : d.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
}

export function bindPwToggles(root: ParentNode = document) {
  root.querySelectorAll<HTMLButtonElement>('.pw button').forEach((b) => {
    b.addEventListener('click', () => {
      const i = b.parentElement!.querySelector('input')!;
      i.type = i.type === 'password' ? 'text' : 'password';
      b.textContent = i.type === 'password' ? 'Hiện' : 'Ẩn';
    });
  });
}

// Khu vực Superadmin: tài khoản đang đăng nhập và quyền của tài khoản đó.
export type SuperMe = { id: number; email: string; name: string; isOwner: boolean; mustChange: boolean; twoFactor: boolean; perms: string[] };
let superPromise: Promise<SuperMe> | null = null;
export const superMe = () => (superPromise ??= api<{ account: SuperMe }>('/api/super/me').then((r) => r.account));
export const superCan = (me: SuperMe, p: string) => me.isOwner || (p !== 'owner' && me.perms.includes(p));

/** Mật khẩu tạm 10 ký tự, có chữ và số, bỏ các ký tự dễ nhầm. */
export function genPassword() {
  const a = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ', d = '23456789';
  const r = crypto.getRandomValues(new Uint32Array(10));
  let s = '';
  for (let i = 0; i < 10; i++) s += (i % 4 === 3 ? d : a)[r[i] % (i % 4 === 3 ? d.length : a.length)];
  return s;
}
