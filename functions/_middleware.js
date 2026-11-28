// Khóa toàn bộ trang bằng mật khẩu (HTTP Basic Auth) khi đặt biến APP_PASSWORD
// (và tùy chọn APP_USER, mặc định "admin") trong cài đặt Cloudflare Pages.
// Không đặt APP_PASSWORD thì ai có đường link cũng mở được trang và dữ liệu.
export async function onRequest({ request, env, next }) {
  const pass = env.APP_PASSWORD;
  if (!pass) return next();
  const user = env.APP_USER || 'admin';
  const h = request.headers.get('Authorization') || '';
  if (h.startsWith('Basic ')) {
    try {
      const [u, ...rest] = atob(h.slice(6)).split(':');
      if (u === user && rest.join(':') === pass) return next();
    } catch (e) { /* bỏ qua, trả về 401 */ }
  }
  return new Response('Cần đăng nhập.', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="SF Warehouse", charset="UTF-8"' },
  });
}
