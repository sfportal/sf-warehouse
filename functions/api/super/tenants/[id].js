// PATCH /api/super/tenants/:id → đổi tên, ghi chú, tạm ngừng / mở lại, bật / tắt quyền xuất dữ liệu, đặt lại mật khẩu hoặc thêm chủ doanh nghiệp
import { json, readJson, hashPassword, passwordProblem, normEmail, validEmail, OWNER_ID } from '../../../_lib/auth.js';
import { clearTries, tenantWho } from '../../../_lib/login-limit.js';
import { superSees } from '../../../_lib/super.js';
import { closeVisits } from '../../../_lib/super-visits.js';
import { handle, needSuper, HttpErr, logAccount } from '../../../_lib/admin.js';

export const onRequestPatch = handle(async (context) => {
  const { env, request, params, data } = context;
  const db = env.DB;
  const t = await db.prepare('SELECT id, code, name, status FROM tenants WHERE id = ?').bind(+params.id).first();
  if (!t || !superSees(data.superSession.account, t.id)) throw new HttpErr(404, 'Không tìm thấy doanh nghiệp.');
  const b = await readJson(request);
  if (!b) throw new HttpErr(400, 'Dữ liệu không hợp lệ.');
  if (['name', 'note', 'status'].some((k) => b[k] !== undefined)) needSuper(context, 'edit', t.id);
  if (b.dataExport !== undefined) needSuper(context, 'export', t.id);
  if (b.ownerEmail !== undefined || b.ownerPassword !== undefined) needSuper(context, 'password', t.id);
  const by = 'super:' + data.superSession.account.email;
  const sets = [], binds = [], notes = [];
  if (b.name !== undefined) {
    const name = String(b.name).trim();
    if (!name) throw new HttpErr(400, 'Nhập tên doanh nghiệp.');
    sets.push('name = ?'); binds.push(name); notes.push('tên ' + name);
  }
  if (b.note !== undefined) { sets.push('note = ?'); binds.push(String(b.note).trim() || null); }
  if (b.status !== undefined) {
    if (!['Active', 'Suspended'].includes(b.status)) throw new HttpErr(400, 'Trạng thái không hợp lệ.');
    sets.push('status = ?'); binds.push(b.status); notes.push(b.status === 'Active' ? 'mở lại' : 'tạm ngừng');
  }
  const stmts = [];
  if (sets.length) {
    sets.push("updated_at = datetime('now')");
    stmts.push(db.prepare(`UPDATE tenants SET ${sets.join(', ')} WHERE id = ?`).bind(...binds, t.id));
  }
  if (b.dataExport !== undefined) {
    if (typeof b.dataExport !== 'boolean') throw new HttpErr(400, 'Giá trị quyền xuất dữ liệu không hợp lệ.');
    stmts.push(db.prepare(`INSERT INTO tenant_integrations (tenant_id, kind, config, updated_by, updated_at) VALUES (?, 'data_export', ?, ?, datetime('now'))
      ON CONFLICT(tenant_id, kind) DO UPDATE SET config = excluded.config, updated_by = excluded.updated_by, updated_at = excluded.updated_at`).bind(t.id, b.dataExport ? 'on' : 'off', by));
    notes.push((b.dataExport ? 'bật' : 'tắt') + ' quyền xuất dữ liệu');
  }
  if (b.status === 'Suspended') stmts.push(...closeVisits(db, 'Doanh nghiệp tạm ngừng', 'account_id IN (SELECT id FROM accounts WHERE tenant_id = ?)', t.id), db.prepare('DELETE FROM sessions WHERE account_id IN (SELECT id FROM accounts WHERE tenant_id = ?)').bind(t.id));

  // Đặt lại mật khẩu chủ doanh nghiệp (tạo tài khoản chủ nếu email chưa có trong doanh nghiệp này).
  if (b.ownerEmail !== undefined || b.ownerPassword !== undefined) {
    const email = normEmail(b.ownerEmail);
    if (!validEmail(email)) throw new HttpErr(400, 'Email chủ doanh nghiệp không hợp lệ.');
    const p = passwordProblem(b.ownerPassword); if (p) throw new HttpErr(400, p);
    const hash = await hashPassword(b.ownerPassword);
    const acc = await db.prepare('SELECT id, is_owner FROM accounts WHERE tenant_id = ? AND email = ?').bind(t.id, email).first();
    if (acc && !acc.is_owner) throw new HttpErr(409, 'Email này đang là tài khoản nhân sự của doanh nghiệp, không phải chủ doanh nghiệp.');
    if (acc) {
      stmts.push(db.prepare("UPDATE accounts SET pass_hash = ?, must_change = 1, status = 'Active', updated_at = datetime('now') WHERE id = ?").bind(hash, acc.id));
      stmts.push(db.prepare('DELETE FROM sessions WHERE account_id = ?').bind(acc.id), clearTries(db, tenantWho(t.id, email)));
      notes.push('đặt lại mật khẩu chủ ' + email);
    } else {
      stmts.push(db.prepare('INSERT INTO accounts (tenant_id, email, pass_hash, user_id, is_owner, must_change, created_by) VALUES (?, ?, ?, ?, 1, 1, ?)').bind(t.id, email, hash, OWNER_ID, by));
      notes.push('thêm chủ ' + email);
    }
  }
  if (!stmts.length) return json({ ok: true });
  await db.batch(stmts);
  await logAccount(db, t.id, by, t.code, 'Sửa doanh nghiệp', notes.join(', '));
  return json({ ok: true });
});
