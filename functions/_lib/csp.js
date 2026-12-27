// Chính sách nội dung cho mọi trang HTML.
// script-src không có 'unsafe-inline': mã chèn vào dữ liệu (onerror=…, <script>) không chạy được.
// Trang do hàm máy chủ sinh ra và có script viết thẳng (như /quy-trinh) dùng mã một lần (nonce).
export const csp = (nonce = '') => [
  "default-src 'self'",
  `script-src 'self'${nonce ? ` 'nonce-${nonce}'` : ''} 'wasm-unsafe-eval' https://cdnjs.cloudflare.com`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self' blob: data: https://api.github.com", // GitHub: trang Hệ thống của Superadmin xem lần triển khai
  "worker-src 'self' blob:",
  "frame-src 'self' blob:",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self'",
].join('; ');
