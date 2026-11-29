// Kết nối SePay thu chi (giao dịch ngân hàng) cho từng doanh nghiệp.
//   GET  /api/bank/config        → trạng thái kết nối (không trả API key)
//   PUT  /api/bank/config        → lưu địa chỉ + API key (quản trị viên)
//   GET  /api/bank/transactions  → ?from&to&type&q&page — lấy giao dịch qua API v1 của SePay thu chi
//   GET  /api/bank/accounts      → danh sách tài khoản ngân hàng
import { json, fail, readJson } from '../../_lib/auth.js';
import { logAccount } from '../../_lib/admin.js';

const DEFAULT_BASE = 'https://sepay-thuchi.sfportal.workers.dev';
const canSee = (s) => s.perms.includes('*') || s.perms.includes('debt') || s.perms.includes('post');
const hint = (k) => (k ? k.slice(0, 6) + '…' + k.slice(-4) : '');

async function getCfg(db, tid) {
  return db.prepare("SELECT base_url, api_key, updated_by, updated_at FROM tenant_integrations WHERE tenant_id = ? AND kind = 'sepay'").bind(tid).first();
}
async function callV1(env, cfg, path) {
  const base = (cfg.base_url || DEFAULT_BASE).replace(/\/+$/, '');
  const req = new Request(base + '/api/v1' + path, { headers: { Authorization: 'Bearer ' + cfg.api_key, Accept: 'application/json' } });
  // Cùng tài khoản Cloudflare: gọi qua service binding (nhanh, không ra Internet); nơi khác: gọi qua Internet.
  const viaBinding = env.SEPAY && new URL(base).host === new URL(DEFAULT_BASE).host;
  let r;
  try { r = viaBinding ? await env.SEPAY.fetch(req) : await fetch(req); }
  catch (e) { return { status: 502, body: { message: 'Không kết nối được SePay thu chi: ' + e.message } }; }
  let body = null; try { body = await r.json(); } catch (e) { body = { message: 'SePay thu chi trả về dữ liệu không đọc được (HTTP ' + r.status + ').' }; }
  return { status: r.status, body };
}

export async function onRequest({ request, env, params, data }) {
  const s = data.session; const db = env.DB; const a = params.action; const m = request.method;
  if (!canSee(s)) return fail(403, 'Bạn không có quyền xem giao dịch ngân hàng.');
  const cfg = await getCfg(db, s.tid);

  if (a === 'config' && m === 'GET') {
    return json({ connected: !!(cfg && cfg.api_key), base: (cfg && cfg.base_url) || DEFAULT_BASE, keyHint: cfg ? hint(cfg.api_key) : '', updatedBy: cfg && cfg.updated_by, updatedAt: cfg && cfg.updated_at, canEdit: s.isAdmin });
  }
  if (a === 'config' && m === 'PUT') {
    if (!s.isAdmin) return fail(403, 'Chỉ quản trị viên được cấu hình kết nối ngân hàng.');
    const b = (await readJson(request)) || {};
    let base = String(b.base || DEFAULT_BASE).trim().replace(/\/+$/, '');
    try { const u = new URL(base); if (u.protocol !== 'https:' && !(u.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(u.hostname))) throw new Error(); base = u.origin; } catch (e) { return fail(400, 'Địa chỉ phải là https://…'); }
    if (b.remove) {
      await db.prepare("DELETE FROM tenant_integrations WHERE tenant_id = ? AND kind = 'sepay'").bind(s.tid).run();
      await logAccount(db, s.tid, s.account.email, 'SePay', 'Ngắt kết nối ngân hàng', base);
      return json({ ok: true });
    }
    const key = String(b.apiKey || '').trim() || (cfg && cfg.api_key) || '';
    if (!key) return fail(400, 'Nhập API key tạo trong SePay thu chi (mục API keys).');
    const test = await callV1(env, { base_url: base, api_key: key }, '/accounts');
    if (test.status !== 200) return fail(400, 'Kiểm tra kết nối thất bại: ' + ((test.body && test.body.message) || 'HTTP ' + test.status));
    await db.prepare(`INSERT INTO tenant_integrations (tenant_id, kind, base_url, api_key, updated_by, updated_at) VALUES (?, 'sepay', ?, ?, ?, datetime('now'))
      ON CONFLICT(tenant_id, kind) DO UPDATE SET base_url = excluded.base_url, api_key = excluded.api_key, updated_by = excluded.updated_by, updated_at = excluded.updated_at`)
      .bind(s.tid, base, key, s.account.email).run();
    await logAccount(db, s.tid, s.account.email, 'SePay', 'Kết nối ngân hàng', base + ' · key ' + hint(key));
    return json({ ok: true, accounts: (test.body && test.body.data) || [] });
  }
  if (!cfg || !cfg.api_key) return fail(409, 'Chưa kết nối SePay thu chi.', { code: 'NOT_CONNECTED' });
  if (a === 'accounts' && m === 'GET') {
    const r = await callV1(env, cfg, '/accounts');
    return json(r.body, r.status === 200 ? 200 : 502);
  }
  if (a === 'transactions' && m === 'GET') {
    const u = new URL(request.url), q = new URLSearchParams();
    for (const k of ['from', 'to', 'type', 'q', 'page', 'account']) { const v = u.searchParams.get(k); if (v) q.set(k, v); }
    q.set('per_page', '100');
    const r = await callV1(env, cfg, '/transactions?' + q.toString());
    return json(r.body, r.status === 200 ? 200 : 502);
  }
  return fail(404, 'Không có API này.');
}
