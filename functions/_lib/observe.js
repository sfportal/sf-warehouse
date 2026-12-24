// Log có cấu trúc: che dữ liệu nhạy cảm và chọn yêu cầu nào đáng ghi. Không phụ thuộc dịch vụ ngoài.
const SLOW_MS = 3000;

/** Che khóa bí mật (API key có thể nằm ngay trong đường dẫn /mcp/<key>). */
export const redact = (s) => String(s ?? '')
  .replace(/sfw_[A-Za-z0-9_-]+/g, 'sfw_[ẩn]')
  .replace(/(bearer\s+)[^\s"',]+/gi, '$1[ẩn]');
/** Che thêm email, số điện thoại: dùng cho cảnh báo hiện trên màn hình khóa. */
export const scrub = (s) => redact(s)
  .replace(/[^\s@"'<>()=:,;/]+@[^\s@"'<>(),;/]+\.[A-Za-z]{2,}/g, '[email]')
  .replace(/(?<![\w.])\+?\d(?:[ .-]?\d){8,}(?!\w)/g, '[số]');
/** Đường dẫn để ghi log: bỏ tên miền, tham số và khóa. */
export const logPath = (url) => redact(String(url || '').replace(/^https?:\/\/[^/]+/, '').replace(/[?#].*$/, ''));

/** Mức log của một yêu cầu; null = không ghi (đọc bình thường, tệp tĩnh). */
export function requestLevel({ path, method, status, ms }) {
  if (status >= 500) return 'error';
  if (status === 403 || status === 429) return 'warn';
  if (status === 401 && /^\/(api\/(auth|super)\/(login|setup)|api\/v1|mcp)(\/|$)/.test(path)) return 'warn'; // dò mật khẩu, dò API key
  if (!/^\/(api|mcp)(\/|$)/.test(path)) return null;
  if (ms >= SLOW_MS) return 'warn';
  if (status < 400 && !['GET', 'HEAD', 'OPTIONS'].includes(method)) return 'info';
  return null;
}

/** Giới hạn số dòng ghi vào D1 mỗi phút trên một máy chủ, để bị quét dồn dập không ăn hết hạn mức của database. */
export function budget(perMin) {
  let win = 0, n = 0;
  return (now = Date.now()) => { const w = Math.floor(now / 60000); if (w !== win) { win = w; n = 0; } return ++n <= perMin; };
}
