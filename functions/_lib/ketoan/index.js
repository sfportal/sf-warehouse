// Cổng kế toán. Mỗi phần là một tệp, tự khai các API cho ba bên: super (Superadmin), firm (đơn vị kế toán), tenant (doanh nghiệp).
// Bỏ một phần: xóa dòng của nó ở đây, xóa tệp, xóa màn hình tương ứng. Xem docs/CONG-KE-TOAN.md.
import { fail, json, readJson } from '../auth.js';
import { handle } from '../admin.js';
import nen from './nen.js';
import soat from './soat.js';
import yeucau from './yeucau.js';
import phi from './phi.js';
import goi from './goi.js';   // cần phi.js
import tep from './tep.js';
import vao from './vao.js';
import doisoat from './doisoat.js';
import nhansu from './nhansu.js';
import khach from './khach.js';
import nhac from './nhac.js'; // cần khach.js

export const PHAN = [nen, soat, yeucau, phi, goi, tep, vao, doisoat, nhansu, khach, nhac];
const table = (side) => new Map(PHAN.flatMap((p) => Object.entries(p[side] || {})));

/** Hàm xử lý chung cho /api/.../[[path]].js. */
export function serve(side) {
  const T = table(side);
  const run = handle(async (context) => {
    const { request, env, params, data } = context, [name = '', arg] = [].concat(params.path || []), m = request.method, fn = T.get(m + ' ' + name);
    if (!fn) return fail(404, 'Không có API này.');
    const me = side === 'super' ? data.superSession && data.superSession.account : side === 'firm' ? data.firm : data.session;
    if (!me) return fail(401, 'Cần đăng nhập.');
    const c = { context, env, db: env.DB, request, arg, q: new URL(request.url).searchParams, me };
    // Superadmin vào nhanh chỉ để xem: không gửi, trả lời hay đóng thay doanh nghiệp.
    if (side === 'tenant' && m !== 'GET' && me.viaSuper) return fail(403, 'Đang vào bằng tài khoản Superadmin nên chỉ xem được. Doanh nghiệp tự gửi và trả lời.');
    if (m === 'POST' && !(request.headers.get('Content-Type') || '').startsWith('multipart/')) { c.b = await readJson(request); if (!c.b || typeof c.b !== 'object') return fail(400, 'Dữ liệu không hợp lệ.'); }
    const r = await fn(c);
    return r instanceof Response ? r : json(r || { ok: true });
  });
  return async (context) => {
    try { const res = await run(context); if (!/no such table: kt_/.test(String(context.data.fault && context.data.fault.message))) return res; }
    catch (e) { if (!/no such table: kt_/.test(String(e.message))) throw e; }
    context.data.fault = null; return fail(503, 'Cổng kế toán chưa được cài đặt xong trên máy chủ (thiếu cập nhật dữ liệu).');
  };
}
