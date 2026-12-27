// /quy-trinh — trang quy trình bằng hình. Link công khai, phải nhập mã PIN do Superadmin đặt ở /super/quy-trinh.
// Superadmin đang đăng nhập xem được ngay, kể cả khi link đang tắt.
import KHUNG from './_lib/quy-trinh/khung.html';
import { dungTrang } from './_lib/quy-trinh/render.js';
import { csp } from './_lib/csp.js';
import pkg from '../package.json';
import { getSuperSession } from './_lib/auth.js';
import { superCan } from './_lib/super.js';
import { PIN_MAX, cleanPin, readShare, tryPin, viewCookie, canView } from './_lib/guide-share.js';

const GUIDE = dungTrang(KHUNG, pkg.version); // roadmap là trang riêng: /super/roadmap

// Script trong trang này đều là mã của hệ thống (không có dữ liệu người dùng), mỗi lần trả về gắn một nonce mới.
const page = (body, status = 200, headers = {}) => {
  const nonce = crypto.randomUUID();
  return new Response(body.replaceAll('<script>', `<script nonce="${nonce}">`), {
    status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Content-Security-Policy': csp(nonce), ...headers },
  });
};

const shell = (inner) => `<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow">
<title>Quy trình quản lý kho · SF Warehouse</title><link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;600;800&display=swap">
<style>:root{color-scheme:light dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:20px;background:light-dark(#ffd23f,#0b130d);color:light-dark(#17251a,#f1f3e4);font:17px/1.55 "Be Vietnam Pro",system-ui,sans-serif}
main{width:min(420px,100%);background:light-dark(#fff,#1d2b1f);border-radius:20px;padding:32px}h1{font-size:28px;line-height:1.2;margin:0 0 8px;text-wrap:balance}p{margin:0 0 18px}label{display:block;font-weight:600;margin-bottom:6px}
input{width:100%;height:58px;border:2px solid light-dark(#24502f,#7fd694);border-radius:12px;background:transparent;color:inherit;font:inherit;font-size:22px;font-weight:800;text-align:center;padding:0 12px}.show{display:flex;align-items:center;gap:10px;margin:12px 0 0;font-weight:400;cursor:pointer}.show input{width:22px;height:22px;margin:0;accent-color:#24502f}
button{width:100%;min-height:52px;margin-top:14px;border:0;border-radius:12px;background:#24502f;color:#fff;font:inherit;font-weight:800;cursor:pointer}:focus-visible{outline:3px solid #c8321b;outline-offset:2px}.err{color:light-dark(#b32a15,#ff9c84);font-weight:600;margin:12px 0 0}</style></head><body><main>${inner}</main></body></html>`;

// Script nhỏ giữ phần #trang trong link (ví dụ #fmcg) khi chuyển sang nội dung.
const form = (err = '') => shell(`<h1>Quy trình quản lý kho</h1><p>Nhập mã PIN bạn được cấp để xem trang này.</p>
<form method="post" action="/quy-trinh"><label for="pin">Mã PIN</label><input id="pin" name="pin" type="password" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="${PIN_MAX}" required autofocus${err ? ' aria-describedby="err" aria-invalid="true"' : ''}>${err ? `<p class="err" id="err" role="alert">${err}</p>` : ''}<label class="show"><input type="checkbox" id="show">Hiện mã</label><button type="submit">Xem trang</button></form><script>document.forms[0].action+=location.hash;document.getElementById('show').onchange=e=>{document.getElementById('pin').type=e.target.checked?'text':'password'}</script>`);

const CLOSED = shell('<h1>Link đang tắt</h1><p style="margin:0">Trang này hiện không mở cho người xem. Hãy hỏi người đã gửi link cho bạn.</p>');

export async function onRequestGet({ request, env }) {
  const sup = await getSuperSession(env, request);
  if (sup && !sup.account.mustChange && superCan(sup.account, 'guide')) return page(GUIDE);
  const share = await readShare(env.DB);
  if (!share || !share.enabled) return page(CLOSED, 404);
  return (await canView(share, request)) ? page(GUIDE) : page(form());
}

export async function onRequestPost({ request, env }) {
  const share = await readShare(env.DB);
  if (!share || !share.enabled) return page(CLOSED, 404);
  let pin = '';
  try { pin = cleanPin((await request.formData()).get('pin')); } catch { /* không phải biểu mẫu: coi như chưa nhập */ }
  if (!pin) return page(form('Hãy nhập mã PIN.'), 400);
  const r = await tryPin(env.DB, share, request, pin);
  if (r === 'locked') return page(form('Đã nhập sai nhiều lần. Hãy thử lại sau 15 phút.'), 429, { 'Retry-After': '900' });
  if (r === 'wrong') return page(form('Mã PIN không đúng.'), 401);
  return new Response(null, { status: 303, headers: { Location: '/quy-trinh', 'Set-Cookie': await viewCookie(share, request), 'Cache-Control': 'no-store' } });
}
