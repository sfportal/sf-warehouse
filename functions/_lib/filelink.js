// Link xem tệp chứng từ: mã hóa số tệp bằng khóa suy ra từ cookie đăng nhập (AES-GCM).
// Máy chủ chỉ lưu mã băm của cookie nên không ai đọc database mà tạo được link. Link chép sang máy khác, tài khoản khác,
// hoặc dùng sau khi đăng xuất đều không mở được. Đây là lớp thêm: mỗi lần đọc tệp vẫn kiểm tra phiên và doanh nghiệp.
import { COOKIE, getCookie } from './auth.js';

const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function keyOf(request, tid) {
  const raw = await crypto.subtle.digest('SHA-256', enc.encode('file-link:' + tid + ':' + getCookie(request, COOKIE)));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** Thêm trường url (link mã hóa) vào từng tệp trong danh sách. */
export async function withLinks(request, tid, files) {
  if (!files.length) return files;
  const key = await keyOf(request, tid);
  return Promise.all(files.map(async (f) => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(String(f.id))));
    const all = new Uint8Array(12 + c.length); all.set(iv); all.set(c, 12);
    return { ...f, url: '/api/files/' + b64(all) };
  }));
}

/** Giải mã link về số tệp; null nếu link không thuộc phiên này hoặc bị sửa. */
export async function openLink(request, tid, link) {
  if (!/^[\w-]{39,80}$/.test(link)) return null;
  try {
    const all = unb64(link);
    const id = +dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, await keyOf(request, tid), all.slice(12)));
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  } catch { return null; }
}
