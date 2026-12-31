// Hộp thoại và mảnh giao diện dùng chung cho cổng kế toán và hai trang Superadmin của cổng.
import { api, bindPwToggles, esc } from '../client';
export const $ = (id: string) => document.getElementById(id)!;
export const fm = (n: unknown) => Math.round(Number(n) || 0).toLocaleString('vi-VN');
export const fd = (s?: string | null) => (s || '').slice(0, 10).split('-').reverse().join('/');
export const val = (id: string) => ($(id) as HTMLInputElement).value.trim();
export const num = (id: string) => val(id).replace(/[.\s,]/g, '');
export const on = (id: string) => ($(id) as HTMLInputElement).checked;
export const post = (name: string, body: unknown) => api<any>('/api/super/ke-toan/' + name, { body });
export const field = (id: string, label: string, value: unknown = '', extra = '', note = '') => `<div class="field"><label for="${id}">${label}</label><input class="input" id="${id}" value="${esc(value)}" ${extra}>${note ? `<small>${note}</small>` : ''}</div>`;
export const pick = (id: string, label: string, list: [string | number, string][], cur: unknown = '') => `<div class="field"><label for="${id}">${label}</label><select class="input" id="${id}">${list.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
export const tick = (id: string, label: string, checked = false) => `<label class="kt-ck"><input type="checkbox" id="${id}"${checked ? ' checked' : ''}><span>${label}</span></label>`;
/** Mở hộp thoại. fn trả false thì giữ hộp thoại mở. */
export function hop(title: string, html: string, ok: string, fn: () => Promise<unknown>, after: () => Promise<unknown>) {
  const d = document.createElement('dialog'); d.setAttribute('aria-labelledby', 'hTitle');
  d.innerHTML = `<form novalidate><h3 id="hTitle">${esc(title)}</h3><div class="alert bad" role="alert"></div><div>${html}</div><div class="acts"><button class="btn" type="button" data-x>Bỏ</button><button class="btn p" type="submit">${ok}</button></div></form>`;
  document.body.append(d); const err = d.querySelector('.alert')!, b = d.querySelector<HTMLButtonElement>('.p')!;
  d.addEventListener('close', () => d.remove()); d.querySelector('[data-x]')!.addEventListener('click', () => d.close()); bindPwToggles(d);
  d.querySelector('form')!.addEventListener('submit', async (e) => { e.preventDefault(); if (b.disabled) return; b.disabled = true; err.textContent = ''; try { if ((await fn()) !== false) { d.close(); await after(); } } catch (x) { err.textContent = (x as Error).message; err.scrollIntoView({ block: 'nearest' }); } finally { b.disabled = false; } });
  d.showModal(); return d;
}
