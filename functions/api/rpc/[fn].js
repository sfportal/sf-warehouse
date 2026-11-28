// API đọc/ghi dữ liệu cho web, giữ nguyên cách gọi của bản Supabase:
//   POST /api/rpc/mi_get_state  {}
//   POST /api/rpc/mi_put_state  {p_state, p_rev, p_key}
import { getState, putState } from '../../_lib/store.js';

const json = (obj, status = 200) => new Response(JSON.stringify(obj), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});

function sameKey(a, b) {
  a = String(a || ''); b = String(b || '');
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function onRequestPost({ request, env, params }) {
  if (!env.DB) return json({ message: 'Chưa gắn database D1 (binding "DB").' }, 500);
  let body = {};
  try { const t = await request.text(); if (t) body = JSON.parse(t); }
  catch (e) { return json({ message: 'Nội dung JSON không hợp lệ.' }, 400); }

  try {
    if (params.fn === 'mi_get_state') return json(await getState(env.DB));
    if (params.fn === 'mi_put_state') {
      // Khóa đồng bộ chỉ kiểm tra khi đã đặt biến MI_SYNC_KEY trên Cloudflare.
      if (env.MI_SYNC_KEY && !sameKey(body.p_key, env.MI_SYNC_KEY)) return json({ ok: false, code: 'FORBIDDEN' });
      return json(await putState(env.DB, body.p_state, body.p_rev));
    }
    return json({ message: 'Không có hàm ' + params.fn }, 404);
  } catch (e) {
    console.error(e);
    return json({ message: 'Lỗi hệ thống: ' + e.message }, 500);
  }
}

export const onRequestGet = () => json({ message: 'Dùng phương thức POST.' }, 405);
