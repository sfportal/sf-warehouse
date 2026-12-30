// GET  /api/super/tenants → danh sách doanh nghiệp
// POST /api/super/tenants → tạo doanh nghiệp mới: mã, tên, ngành, email chủ doanh nghiệp, mật khẩu tạm
import { json, readJson, hashPassword, passwordProblem, normEmail, validEmail, normCode, validCode, OWNER_ID } from '../../../_lib/auth.js';
import { ensureState, mutateState } from '../../../_lib/store.js';
import { INDUSTRIES, setIndustry, setProduction, validIndustry } from '../../../_lib/industry.js';
import { superSees } from '../../../_lib/super.js';
import { handle, needSuper, HttpErr, logAccount } from '../../../_lib/admin.js';

export const onRequestGet = handle(async (context) => {
  const db = context.env.DB;
  const r = await db.prepare(
    `SELECT t.id, t.code, t.name, t.status, t.note, t.created_at, t.created_by,
            (SELECT COUNT(*) FROM accounts a WHERE a.tenant_id = t.id) AS accounts,
            (SELECT group_concat(a.email, ', ') FROM accounts a WHERE a.tenant_id = t.id AND a.is_owner = 1) AS owners,
            (SELECT MAX(a.last_login_at) FROM accounts a WHERE a.tenant_id = t.id) AS last_login_at,
            (SELECT MAX(a.last_action_at) FROM accounts a WHERE a.tenant_id = t.id) AS last_action_at,
            (SELECT a.email FROM accounts a WHERE a.tenant_id = t.id AND a.last_action_at IS NOT NULL ORDER BY a.last_action_at DESC LIMIT 1) AS last_action_by,
            (SELECT COUNT(*) FROM api_keys k WHERE k.tenant_id = t.id AND k.status = 'Active') AS api_keys,
            (SELECT MAX(k.last_used_at) FROM api_keys k WHERE k.tenant_id = t.id) AS api_last,
            (SELECT COUNT(*) FROM api_log l WHERE l.tenant_id = t.id AND l.at > datetime('now', '-30 days')) AS api_calls,
            EXISTS (SELECT 1 FROM tenant_integrations i WHERE i.tenant_id = t.id AND i.kind = 'data_export' AND i.config = 'on') AS data_export,
            m.rev, m.updated_at AS data_updated_at, length(m.state) AS bytes
     FROM tenants t LEFT JOIN mi_state m ON m.id = t.id ORDER BY t.id`
  ).all();
  const me = context.data.superSession.account;
  return json({ tenants: (r.results || []).filter((t) => superSees(me, t.id)), me });
});

export const onRequestPost = handle(async (context) => {
  const { env, request, data } = context;
  const db = env.DB;
  needSuper(context, 'create');
  const b = await readJson(request);
  if (!b) throw new HttpErr(400, 'Dữ liệu không hợp lệ.');
  const code = normCode(b.code), name = String(b.name || '').trim(), email = normEmail(b.ownerEmail);
  if (!validCode(code)) throw new HttpErr(400, 'Mã doanh nghiệp gồm 2–30 ký tự chữ, số, gạch ngang hoặc gạch dưới (ví dụ: ABC, CTY-ABC).');
  if (!name) throw new HttpErr(400, 'Nhập tên doanh nghiệp.');
  if (b.industry && !validIndustry(b.industry)) throw new HttpErr(400, 'Ngành kinh doanh không hợp lệ.');
  if (b.production !== undefined && typeof b.production !== 'boolean') throw new HttpErr(400, 'Lựa chọn module Sản xuất không hợp lệ.');
  if (!validEmail(email)) throw new HttpErr(400, 'Email chủ doanh nghiệp không hợp lệ.');
  const p = passwordProblem(b.password); if (p) throw new HttpErr(400, p);
  if (await db.prepare('SELECT id FROM tenants WHERE code = ?').bind(code).first()) throw new HttpErr(409, 'Mã doanh nghiệp này đã tồn tại.');
  const by = 'super:' + data.superSession.account.email;
  const t = await db.prepare('INSERT INTO tenants (code, name, note, created_by) VALUES (?, ?, ?, ?)').bind(code, name, String(b.note || '').trim() || null, by).run();
  const tid = t.meta.last_row_id;
  await ensureState(db, tid, name);
  if (b.industry || b.production) await mutateState(db, tid, (s) => { if (b.industry) setIndustry(s, b.industry); if (b.production) setProduction(s, 'Superadmin'); }, by);
  await db.prepare("INSERT INTO accounts (tenant_id, email, pass_hash, user_id, is_owner, must_change, created_by) VALUES (?, ?, ?, ?, 1, ?, ?)")
    .bind(tid, email, await hashPassword(b.password), OWNER_ID, b.mustChange === false ? 0 : 1, by).run();
  const me = data.superSession.account; // nhân sự tạo doanh nghiệp nào thì được giao doanh nghiệp đó
  if (!me.isOwner && !me.allTenants) await db.prepare('INSERT OR IGNORE INTO super_tenants (account_id, tenant_id) VALUES (?, ?)').bind(me.id, tid).run();
  await logAccount(db, tid, by, email, 'Tạo doanh nghiệp', code + ' · ' + name + (b.industry ? ' · ' + INDUSTRIES[b.industry] : '') + (b.production ? ' · có module Sản xuất' : ''));
  return json({ ok: true, id: tid, code }, 201);
});
