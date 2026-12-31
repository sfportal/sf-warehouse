// Dùng chung cho cổng của đơn vị kế toán. Phiên riêng, không dùng chung với trang của doanh nghiệp.
import { esc, toast } from '../client';
export { esc, toast };
export type Any = Record<string, any>;
export class Loi extends Error { data: Any; status: number; constructor(m: string, status: number, data: Any) { super(m); this.status = status; this.data = data; } }
const API = '/api/ke-toan/';
export async function call(name: string, body?: unknown): Promise<any> {
  const form = body instanceof FormData;
  const r = await fetch(API + name, { method: body ? 'POST' : 'GET', credentials: 'same-origin', headers: body && !form ? { 'Content-Type': 'application/json' } : {}, body: form ? body : body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && name !== 'login') location.href = ME.via ? '/super/ke-toan' : '/ke-toan/login';
  if (!r.ok) throw new Loi(j.message || 'Không kết nối được máy chủ. Thử lại sau.', r.status, j);
  return j;
}
export const blob = async (path: string) => { const r = await fetch(API + path, { credentials: 'same-origin', headers: { 'X-SF-Xem': '1' } }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || 'Không mở được tệp.'); return r.blob(); };
export const $ = (id: string) => document.getElementById(id)!;
export const fm = (n: unknown) => Math.round(Number(n) || 0).toLocaleString('vi-VN');
export const fd = (s: string) => (s || '').split('-').reverse().join('/');
const T = (s: string) => Date.parse(s.replace(' ', 'T') + 'Z');
export const when = (s?: string | null) => (s ? new Date(T(s)).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
export const due = (s?: string | null, pre = 'Hạn') => { if (!s) return ''; const d = T(s) - Date.now(); return `<span class="pill ${d < 0 ? 'bad' : d < 864e5 ? 'warn' : ''}">${d < 0 ? 'Quá hạn' : pre} ${esc(when(s))}</span>`; };
export const key = () => [...crypto.getRandomValues(new Uint8Array(12))].map((x) => x.toString(16).padStart(2, '0')).join('');
/** Khóa nút trong lúc gửi. Lỗi thì báo và giữ nguyên nội dung đang nhập. */
export async function send(b: HTMLButtonElement | null, fn: () => Promise<string | void>) {
  if (b?.disabled) return; if (b) { b.disabled = true; b.setAttribute('aria-busy', 'true'); }
  try { const m = await fn(); if (m) toast(m); } catch (e) { toast((e as Error).message, true); } finally { if (b) { b.disabled = false; b.removeAttribute('aria-busy'); } }
}
export type Tab = { key: string; label: string; count?: () => number; show: (el: HTMLElement, arg: string) => Promise<void> | void; poll?: () => Promise<boolean>; busy?: () => boolean };
/** via: email Superadmin khi đang vào nhanh, chỉ xem. */
export const ME: { name: string; email: string; firm: string; links: Any[]; via?: string } = { name: '', email: '', firm: '', links: [] };
