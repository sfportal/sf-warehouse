// Quản lý API key của doanh nghiệp (cần đăng nhập, quyền Quản trị / Cấu hình).
//   GET    /api/apikeys                 danh sách key, phạm vi quyền, kho
//   POST   /api/apikeys                 tạo key {name, scopes[], warehouses[], expiresDays, rateLimit, note} → trả key đầy đủ MỘT LẦN
//   PATCH  /api/apikeys/:id             sửa tên, phạm vi, kho, giới hạn, ghi chú
//   POST   /api/apikeys/:id/revoke      thu hồi key (ngừng hoạt động ngay)
//   DELETE /api/apikeys/:id             xóa key đã thu hồi
//   GET    /api/apikeys/log[?key&limit] nhật ký gọi API / MCP gần đây
import { json, fail, readJson } from '../../_lib/auth.js';
import { requireAdmin, requireAccounts, requireExport, handle, HttpErr, logAccount } from '../../_lib/admin.js';
import { ensureState } from '../../_lib/store.js';
import { SCOPES, newKey, parseScopes } from '../../_lib/apikeys.js';

const MAX_KEYS = 50;
const cols = 'id, name, prefix, scopes, warehouses, status, expires_at, rate_limit, note, created_by, created_at, last_used_at, last_ip, use_count, revoked_at, revoked_by';
const view = (r) => r && ({ ...r, scopes: parseScopes(r.scopes), warehouses: r.warehouses ? JSON.parse(r.warehouses) : null,
  expired: !!(r.expires_at && Date.parse(r.expires_at.replace(' ', 'T') + 'Z') < Date.now()) });

function cleanInput(b, whIds, partial) {
  const out = {};
  if (!partial || b.name !== undefined) { const n = String(b.name || '').trim(); if (!n) throw new HttpErr(400, 'Đặt tên cho API key (vd: "Phần mềm kế toán", "Claude").'); if (n.length > 80) throw new HttpErr(400, 'Tên tối đa 80 ký tự.'); out.name = n; }
  if (!partial || b.scopes !== undefined) { const s = parseScopes(b.scopes); if (!s.includes('read')) s.unshift('read'); /* luôn có quyền đọc */ out.scopes = JSON.stringify(s); }
  if (!partial || b.warehouses !== undefined) {
    const w = Array.isArray(b.warehouses) ? [...new Set(b.warehouses.map(String))] : [];
    const badW = w.filter((x) => !whIds.includes(x)); if (badW.length) throw new HttpErr(400, 'Kho không tồn tại: ' + badW.join(', '));
    out.warehouses = w.length ? JSON.stringify(w) : null;
  }
  if (!partial || b.rateLimit !== undefined) { const r = parseInt(b.rateLimit, 10) || 120; if (r < 10 || r > 600) throw new HttpErr(400, 'Giới hạn từ 10 đến 600 yêu cầu/phút.'); out.rate_limit = r; }
  if (!partial || b.note !== undefined) out.note = String(b.note || '').trim().slice(0, 300) || null;
  return out;
}

export const onRequest = handle(async (context) => {
  const deny = requireAdmin(context); if (deny) return deny;
  const { request, env, params, data } = context;
  const s = data.session, db = env.DB, tid = s.tid, m = request.method;
  const parts = Array.isArray(params.path) ? params.path : params.path ? [params.path] : [];
  const [p0, p1] = parts;
  const actor = s.actor;

  if (!p0 && m === 'GET') {
    const cur = await ensureState(db, tid);
    const r = await db.prepare(`SELECT ${cols} FROM api_keys WHERE tenant_id = ? ORDER BY status = 'Active' DESC, id DESC`).bind(tid).all();
    const stats = await db.prepare("SELECT COUNT(*) AS n, SUM(status >= 400) AS errors FROM api_log WHERE tenant_id = ? AND at > datetime('now', '-1 day')").bind(tid).first();
    return json({ keys: (r.results || []).map(view), scopes: SCOPES, warehouses: (cur.state.warehouses || []).map((w) => ({ id: w.id, code: w.code, name: w.name })),
      canExport: s.canExport, origin: new URL(request.url).origin, last24h: { calls: (stats && stats.n) || 0, errors: (stats && stats.errors) || 0 } });
  }

  if (p0 === 'log' && m === 'GET') {
    const u = new URL(request.url);
    const limit = Math.max(1, Math.min(500, parseInt(u.searchParams.get('limit'), 10) || 100));
    const key = parseInt(u.searchParams.get('key'), 10) || null;
    const r = await db.prepare(`SELECT l.id, l.at, l.channel, l.method, l.path, l.status, l.ms, l.ip, l.error, l.key_id, k.name AS key_name, k.prefix
      FROM api_log l LEFT JOIN api_keys k ON k.id = l.key_id WHERE l.tenant_id = ? ${key ? 'AND l.key_id = ?' : ''} ORDER BY l.id DESC LIMIT ?`)
      .bind(...(key ? [tid, key, limit] : [tid, limit])).all();
    return json({ items: r.results || [] });
  }

  // Key đọc được toàn bộ dữ liệu nên đi theo quyền xuất dữ liệu; key đã cấp vẫn chạy, thu hồi và xóa thì luôn được.
  if ((!p0 && m === 'POST') || (p0 && m === 'PATCH')) { const no = requireExport(context) || requireAccounts(context); if (no) return no; } // key sống lâu hơn phiên vào nhanh nên Superadmin cần thêm quyền Mật khẩu chủ

  if (!p0 && m === 'POST') {
    const b = (await readJson(request)) || {};
    const cur = await ensureState(db, tid);
    const v = cleanInput(b, (cur.state.warehouses || []).map((w) => w.id), false);
    const n = await db.prepare("SELECT COUNT(*) AS n FROM api_keys WHERE tenant_id = ? AND status = 'Active'").bind(tid).first();
    if (n && n.n >= MAX_KEYS) throw new HttpErr(400, 'Tối đa ' + MAX_KEYS + ' API key đang hoạt động mỗi doanh nghiệp. Thu hồi bớt key không dùng.');
    const days = parseInt(b.expiresDays, 10) || 0;
    if (days < 0 || days > 3650) throw new HttpErr(400, 'Thời hạn từ 1 đến 3650 ngày, hoặc để trống (không hết hạn).');
    const k = await newKey();
    const r = await db.prepare(`INSERT INTO api_keys (tenant_id, name, prefix, key_hash, scopes, warehouses, rate_limit, note, expires_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ${days ? "datetime('now', '+' || ? || ' days')" : '?'}, ?)`)
      .bind(tid, v.name, k.prefix, k.hash, v.scopes, v.warehouses, v.rate_limit, v.note, days ? days : null, actor).run();
    const id = r.meta.last_row_id;
    await logAccount(db, tid, actor, v.name, 'Tạo API key', k.prefix + ' · ' + parseScopes(v.scopes).join(', '));
    const row = await db.prepare(`SELECT ${cols} FROM api_keys WHERE id = ?`).bind(id).first();
    return json({ key: k.key, item: view(row) }, 201);
  }

  const id = parseInt(p0, 10);
  if (!id) return fail(404, 'Không có API này.');
  const row = await db.prepare(`SELECT ${cols} FROM api_keys WHERE id = ? AND tenant_id = ?`).bind(id, tid).first();
  if (!row) return fail(404, 'Không tìm thấy API key.');

  if (!p1 && m === 'PATCH') {
    if (row.status !== 'Active') throw new HttpErr(400, 'Key đã thu hồi, không sửa được.');
    const b = (await readJson(request)) || {};
    const cur = await ensureState(db, tid);
    const v = cleanInput(b, (cur.state.warehouses || []).map((w) => w.id), true);
    const keys = Object.keys(v); if (!keys.length) return json({ item: view(row) });
    // Tên cột do cleanInput đặt sẵn, không lấy từ yêu cầu.
    // nosemgrep
    await db.prepare(`UPDATE api_keys SET ${keys.map((c) => c + ' = ?').join(', ')} WHERE id = ?`).bind(...keys.map((c) => v[c]), id).run();
    await logAccount(db, tid, actor, row.name, 'Sửa API key', row.prefix + ' · ' + keys.join(', '));
    return json({ item: view(await db.prepare(`SELECT ${cols} FROM api_keys WHERE id = ?`).bind(id).first()) });
  }
  if (p1 === 'revoke' && m === 'POST') {
    if (row.status === 'Active') {
      await db.prepare("UPDATE api_keys SET status = 'Revoked', revoked_at = datetime('now'), revoked_by = ? WHERE id = ?").bind(actor, id).run();
      await logAccount(db, tid, actor, row.name, 'Thu hồi API key', row.prefix);
    }
    return json({ item: view(await db.prepare(`SELECT ${cols} FROM api_keys WHERE id = ?`).bind(id).first()) });
  }
  if (!p1 && m === 'DELETE') {
    if (row.status === 'Active') throw new HttpErr(400, 'Thu hồi key trước khi xóa.');
    await db.batch([db.prepare('DELETE FROM api_keys WHERE id = ?').bind(id), db.prepare('DELETE FROM api_rate WHERE key_id = ?').bind(id)]);
    await logAccount(db, tid, actor, row.name, 'Xóa API key', row.prefix);
    return json({ ok: true });
  }
  return fail(405, 'Phương thức không hỗ trợ.');
});

