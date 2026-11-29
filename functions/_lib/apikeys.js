// API key cho hệ thống khác và AI (MCP): tạo, xác thực, phạm vi quyền, giới hạn tốc độ, nhật ký gọi.
// Key dạng: sfw_<8 ký tự nhận diện>_<32 ký tự bí mật>. Máy chủ chỉ lưu SHA-256 của key.
import { fail } from './auth.js';

export const SCOPES = {
  read: 'Đọc danh mục, tồn kho, LOT/FIFO, chứng từ, sổ kho',
  'finance:read': 'Đọc công nợ phải thu, phải trả, phiếu thu chi',
  'docs:write': 'Tạo phiếu nhập, phiếu xuất ở trạng thái Nháp hoặc Chờ duyệt (không tự ghi sổ)',
  'master:write': 'Thêm, sửa sản phẩm, khách hàng, nhà cung cấp',
};
export const SCOPE_KEYS = Object.keys(SCOPES);

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function sha256hex(s) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(s))); }

const ALPHA = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function rand(n) {
  const b = crypto.getRandomValues(new Uint8Array(n));
  let s = ''; for (let i = 0; i < n; i++) s += ALPHA[b[i] % ALPHA.length];
  return s;
}

/** Tạo key mới: trả về { key (chỉ hiện một lần), prefix, hash }. */
export async function newKey() {
  const prefix = 'sfw_' + rand(8);
  const key = prefix + '_' + rand(32);
  return { key, prefix, hash: await sha256hex(key) };
}

export function parseScopes(v) {
  let a = v;
  if (typeof v === 'string') { try { a = JSON.parse(v); } catch { a = v.split(/[\s,]+/); } }
  return [...new Set((Array.isArray(a) ? a : []).map(String).filter((x) => SCOPE_KEYS.includes(x)))];
}

/** Lấy key từ yêu cầu: Authorization: Bearer …, X-API-Key, hoặc (cho công cụ không đặt được header) đường dẫn /mcp/<key>. */
export function keyFromRequest(request, pathKey) {
  const h = request.headers.get('Authorization') || '';
  const m = /^Bearer\s+(\S+)$/i.exec(h);
  if (m) return m[1];
  const x = request.headers.get('X-API-Key');
  if (x) return x.trim();
  return pathKey || null;
}

/**
 * Xác thực API key. Trả về { ok:true, auth } hoặc { ok:false, res }.
 * auth = { keyId, name, prefix, tid, tenant, scopes, warehouses, rateLimit }
 */
export async function authenticate(env, request, pathKey) {
  const key = keyFromRequest(request, pathKey);
  if (!key) return { ok: false, res: fail(401, 'Thiếu API key. Gửi kèm header "Authorization: Bearer <API key>".', { code: 'NO_KEY' }) };
  if (!/^sfw_[A-Za-z0-9]{8}_[A-Za-z0-9]{32}$/.test(key)) return { ok: false, res: fail(401, 'API key không hợp lệ.', { code: 'BAD_KEY' }) };
  const row = await env.DB.prepare(
    `SELECT k.id, k.name, k.prefix, k.tenant_id, k.scopes, k.warehouses, k.status, k.expires_at, k.rate_limit,
            t.code AS t_code, t.name AS t_name, t.status AS t_status
     FROM api_keys k JOIN tenants t ON t.id = k.tenant_id WHERE k.key_hash = ?`
  ).bind(await sha256hex(key)).first();
  if (!row) return { ok: false, res: fail(401, 'API key không hợp lệ hoặc đã bị xóa.', { code: 'BAD_KEY' }) };
  if (row.status !== 'Active') return { ok: false, res: fail(401, 'API key đã bị thu hồi.', { code: 'REVOKED' }) };
  if (row.expires_at && Date.parse(row.expires_at.replace(' ', 'T') + 'Z') < Date.now()) return { ok: false, res: fail(401, 'API key đã hết hạn.', { code: 'EXPIRED' }) };
  if (row.t_status !== 'Active') return { ok: false, res: fail(403, 'Doanh nghiệp đang bị tạm ngưng.', { code: 'TENANT_SUSPENDED' }) };

  // Giới hạn tốc độ theo phút.
  const win = new Date().toISOString().slice(0, 16);
  const r = await env.DB.prepare('INSERT INTO api_rate (key_id, win, n) VALUES (?, ?, 1) ON CONFLICT(key_id, win) DO UPDATE SET n = n + 1 RETURNING n')
    .bind(row.id, win).first();
  const limit = row.rate_limit || 120;
  if (r && r.n > limit) {
    return { ok: false, res: fail(429, `Vượt giới hạn ${limit} yêu cầu/phút của API key này. Thử lại sau ít giây.`, { code: 'RATE_LIMIT' }), rateLimited: true };
  }
  let warehouses = null;
  try { const w = row.warehouses ? JSON.parse(row.warehouses) : null; warehouses = Array.isArray(w) && w.length ? w.map(String) : null; } catch { warehouses = null; }
  return {
    ok: true,
    auth: {
      keyId: row.id, name: row.name, prefix: row.prefix, tid: row.tenant_id,
      tenant: { id: row.tenant_id, code: row.t_code, name: row.t_name },
      scopes: parseScopes(row.scopes), warehouses, rateLimit: limit,
    },
  };
}

export const hasScope = (auth, s) => auth.scopes.includes(s);
export function needScope(auth, s) {
  if (!hasScope(auth, s)) return fail(403, `API key không có quyền "${s}" (${SCOPES[s] || s}).`, { code: 'NO_SCOPE', scope: s });
  return null;
}

/** Ghi nhật ký gọi API và cập nhật lần dùng cuối (chạy nền). */
export async function logCall(env, request, auth, { channel, path, status, ms, error }) {
  if (!auth) return;
  const ip = request.headers.get('CF-Connecting-IP') || '';
  try {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO api_log (tenant_id, key_id, channel, method, path, status, ms, ip, error) VALUES (?,?,?,?,?,?,?,?,?)')
        .bind(auth.tid, auth.keyId, channel, request.method, String(path || '').slice(0, 200), status || null, ms || null, ip, error ? String(error).slice(0, 300) : null),
      env.DB.prepare("UPDATE api_keys SET last_used_at = datetime('now'), last_ip = ?, use_count = use_count + 1 WHERE id = ?").bind(ip, auth.keyId),
    ]);
    if (Math.random() < 0.02) {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM api_log WHERE tenant_id = ? AND id < (SELECT id FROM api_log WHERE tenant_id = ? ORDER BY id DESC LIMIT 1 OFFSET 5000)').bind(auth.tid, auth.tid),
        env.DB.prepare('DELETE FROM api_rate WHERE win < ?').bind(new Date(Date.now() - 36e5).toISOString().slice(0, 16)),
      ]);
    }
  } catch (e) { console.error('api_log', e); }
}
