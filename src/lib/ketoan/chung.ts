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
/** an: ẩn thẻ khi người đang dùng không có quyền. Máy chủ vẫn là nơi chặn thật. */
export type Tab = { key: string; label: string; an?: () => boolean; count?: () => number; show: (el: HTMLElement, arg: string) => Promise<void> | void; poll?: () => Promise<boolean>; busy?: () => boolean };
/** via: email Superadmin khi đang vào nhanh, chỉ xem. quyen không có nghĩa là chủ đơn vị, được mọi việc. nguoi: người đang làm việc trong đơn vị. */
export const ME: { id: number; name: string; email: string; firm: string; code: string; vai: string; links: Any[]; nguoi: { id: number; name: string }[]; quyen?: string[]; via?: string } = { id: 0, name: '', email: '', firm: '', code: '', vai: '', links: [], nguoi: [] };
export const can = (k: string) => !ME.quyen || ME.quyen.includes(k);
/** Được bấm: có quyền và không phải Superadmin đang xem. */
export const lam = (k: string) => !ME.via && can(k);
export async function toi() { const { me, links, extra } = await call('toi'); Object.assign(ME, { id: me.id, name: me.name, email: me.email, firm: me.firm, code: me.code || '', vai: me.vai || '', quyen: me.quyen, via: me.viaSuper, links, nguoi: extra?.nguoi || [] }); return me; }
/** Chỗ nối giữa các phần, để gỡ một phần thì phần khác không phải sửa. */
export const NOI: { giao?: (rows: Any[], after: () => Promise<unknown>) => void; nhac?: (el: HTMLElement) => void; thoi?: () => Promise<void> } = {};
export const chon = (id: string, label: string, list: [string | number, string][], cur: unknown) => `<select class="input" id="${id}" aria-label="${label}">${list.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
export const khachList = (): [string, string][] => [['', 'Tất cả khách'], ...ME.links.map((l) => [String(l.id), l.name] as [string, string])];
/** Lọc theo người phụ trách chính. Người không phải chủ chỉ cần tách việc của mình khỏi việc phối hợp. */
export const nguoiList = (): [string, string][] => [['', ME.quyen ? 'Mọi khách của tôi' : 'Mọi người phụ trách'], ...(ME.via ? [] : [['toi', ME.quyen ? 'Tôi phụ trách chính' : 'Việc của tôi'] as [string, string]]), ...(ME.quyen ? [] : [...ME.nguoi.filter((p) => p.id !== ME.id).map((p) => [String(p.id), p.name] as [string, string]), ['0', 'Chưa giao'] as [string, string]])];
export const nhieuNguoi = () => ME.nguoi.length > 1;
/** Dòng "Đang hiện 1 đến 50 trên 640" và nút chuyển trang. Chỉ có nút khi nhiều hơn một trang. */
export const trangHtml = (D: Any, dv: string) => { const p = D.trang || 1, m = D.moi_trang || 50, t = D.total || 0; return t ? `<div class="k-l k-trang"><span class="muted">Đang hiện ${(p - 1) * m + 1} đến ${Math.min(p * m, t)} trên ${fm(t)} ${dv}</span>${t > m ? `<button type="button" class="btn" data-trang="${p - 1}"${p < 2 ? ' disabled' : ''}>Trước</button><button type="button" class="btn" data-trang="${p + 1}"${p * m >= t ? ' disabled' : ''}>Sau</button>` : ''}</div>` : ''; };
export const st6: Any = { khop: 'đã khớp', lech: 'còn lệch', doi: 'số liệu đã đổi', khong: 'không phát sinh', chua: 'chưa đối chiếu' };
export const thangVN = (ky: string) => ky.split('-').reverse().join('/');
export const doiChu = (fn: () => void, ms = 300) => { let t = 0; return () => { clearTimeout(t); t = window.setTimeout(fn, ms); }; };
