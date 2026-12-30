// GET   /api/super/tenants/:id → thông tin để mở hộp Chỉnh sửa
// PATCH /api/super/tenants/:id → sửa thông tin và người liên hệ, kích hoạt / ngừng hoạt động, bật / tắt quyền xuất dữ liệu, đặt lại mật khẩu hoặc thêm chủ doanh nghiệp
import { json, readJson, hashPassword, passwordProblem, normEmail, validEmail, pushAudit, OWNER_ID } from '../../../_lib/auth.js';
import { clearTries, tenantWho } from '../../../_lib/login-limit.js';
import { superCan, superSees } from '../../../_lib/super.js';
import { mutateState, readState, SKIP } from '../../../_lib/store.js';
import { INDUSTRIES, ORG_TYPES, hasProduction, industryOf, setIndustry, setProduction, validIndustry } from '../../../_lib/industry.js';
import { closeVisits } from '../../../_lib/super-visits.js';
import { handle, needSuper, HttpErr, logAccount } from '../../../_lib/admin.js';

// [tên hiện trong nhật ký, độ dài tối đa]. INFO nằm trong settings.printInfo (in lên chứng từ), CONTACT là cột của bảng tenants.
const INFO = { tax: ['Mã số thuế', 20], phone: ['Điện thoại', 40], address: ['Địa chỉ', 300], director: ['Người đại diện', 120] };
const CONTACT = { name: ['Người liên hệ', 120], title: ['Chức vụ người liên hệ', 120], phone: ['Điện thoại người liên hệ', 40], email: ['Email người liên hệ', 200] };
const TAX = /^(\d{10}(-?\d{3})?|\d{12})$/, PHONE = /^\+?[\d\s().-]{6,}$/;
const infoOf = (settings, k) => ((settings || {}).printInfo || {})[k] || ((settings || {}).bk02Info || {})[k] || '';

/** Các ô có gửi lên, đã cắt khoảng trắng và kiểm tra. */
function readFields(v, spec) {
  if (v === undefined) return {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new HttpErr(400, 'Dữ liệu không hợp lệ.');
  const out = {};
  for (const [k, [label, max]] of Object.entries(spec)) {
    if (v[k] === undefined) continue;
    const s = String(v[k] ?? '').replace(/\s+/g, ' ').trim();
    if (s.length > max) throw new HttpErr(400, label + ' dài quá ' + max + ' ký tự.');
    if (s && k === 'tax' && !TAX.test(s)) throw new HttpErr(400, 'Mã số thuế gồm 10 số, 10 số kèm 3 số chi nhánh, hoặc 12 số.');
    if (s && k === 'phone' && !PHONE.test(s)) throw new HttpErr(400, label + ' không hợp lệ.');
    if (s && k === 'email' && !validEmail(s)) throw new HttpErr(400, label + ' không hợp lệ.');
    out[k] = s;
  }
  return out;
}

export const onRequestGet = handle(async ({ env, params, data }) => {
  const db = env.DB, me = data.superSession.account, tid = +params.id;
  const t = superSees(me, tid) && await db.prepare('SELECT * FROM tenants WHERE id = ?').bind(tid).first();
  if (!t) throw new HttpErr(404, 'Không tìm thấy doanh nghiệp.');
  if (!['edit', 'password', 'export', 'sample'].some((p) => superCan(me, p))) throw new HttpErr(403, 'Tài khoản của bạn chưa được cấp quyền chỉnh sửa doanh nghiệp.');
  const cur = await readState(db, tid), s = (cur && cur.state.settings) || {}, k = industryOf(cur && cur.state);
  const pick = (spec, get) => Object.fromEntries(Object.keys(spec).map((x) => [x, get(x) || '']));
  return json({
    industry: k, industryLabel: INDUSTRIES[k] || '', orgLabel: ORG_TYPES[s.orgType] || '', production: hasProduction(cur && cur.state),
    ...(superCan(me, 'edit') ? { info: pick(INFO, (x) => infoOf(s, x)), contact: pick(CONTACT, (x) => t['contact_' + x]) } : {}),
    ...(superCan(me, 'password') ? { owners: (await db.prepare('SELECT email FROM accounts WHERE tenant_id = ? AND is_owner = 1 ORDER BY id').bind(tid).all()).results.map((a) => a.email) } : {}),
  });
});

export const onRequestPatch = handle(async (context) => {
  const { env, request, params, data } = context;
  const db = env.DB;
  const t = await db.prepare('SELECT id, code, name, status FROM tenants WHERE id = ?').bind(+params.id).first();
  if (!t || !superSees(data.superSession.account, t.id)) throw new HttpErr(404, 'Không tìm thấy doanh nghiệp.');
  const b = await readJson(request);
  if (!b) throw new HttpErr(400, 'Dữ liệu không hợp lệ.');
  if (['name', 'note', 'status', 'info', 'contact', 'industry', 'production'].some((k) => b[k] !== undefined)) needSuper(context, 'edit', t.id);
  if (b.dataExport !== undefined) needSuper(context, 'export', t.id);
  if (b.ownerEmail !== undefined || b.ownerPassword !== undefined) needSuper(context, 'password', t.id);
  const by = 'super:' + data.superSession.account.email;
  const sets = [], binds = [], notes = [];
  const info = readFields(b.info, INFO), contact = readFields(b.contact, CONTACT);
  if (b.industry !== undefined && !validIndustry(b.industry)) throw new HttpErr(400, 'Ngành kinh doanh không hợp lệ.');
  if (b.production !== undefined && b.production !== true) throw new HttpErr(400, 'Module Sản xuất đã bật thì không tắt được.');
  if (b.name !== undefined) {
    const name = String(b.name).trim();
    if (!name) throw new HttpErr(400, 'Nhập tên doanh nghiệp.');
    sets.push('name = ?'); binds.push(name); notes.push('tên ' + name);
  }
  if (b.note !== undefined) { sets.push('note = ?'); binds.push(String(b.note).trim() || null); }
  if (b.status !== undefined) {
    if (!['Active', 'Suspended'].includes(b.status)) throw new HttpErr(400, 'Trạng thái không hợp lệ.');
    sets.push('status = ?'); binds.push(b.status); notes.push(b.status === 'Active' ? 'kích hoạt' : 'ngừng hoạt động');
  }
  for (const [k, v] of Object.entries(contact)) { sets.push('contact_' + k + ' = ?'); binds.push(v || null); }
  if (Object.keys(contact).length) notes.push('người liên hệ');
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
  if (b.status === 'Suspended') stmts.push(...closeVisits(db, 'Doanh nghiệp ngừng hoạt động', 'account_id IN (SELECT id FROM accounts WHERE tenant_id = ?)', t.id), db.prepare('DELETE FROM sessions WHERE account_id IN (SELECT id FROM accounts WHERE tenant_id = ?)').bind(t.id));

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
  // Phần nằm trong dữ liệu kho: thông tin in trên chứng từ, tên công ty (nếu đang trùng tên cũ) và ngành khi chưa chọn.
  const newName = b.name === undefined ? t.name : String(b.name).trim();
  if (Object.keys(info).length || newName !== t.name || b.industry !== undefined || b.production) {
    const done = await mutateState(db, t.id, (s) => {
      const was = industryOf(s), old = s.settings || {}, p = Object.assign({}, old.printInfo), log = [];
      if (b.industry !== undefined && was && was !== b.industry) throw new HttpErr(409, 'Ngành kinh doanh đã chọn là "' + INDUSTRIES[was] + '" và không đổi được.');
      for (const [k, v] of Object.entries(info)) { const o = infoOf(old, k); if (o !== v) { p[k] = v; log.push([INFO[k][0], o, v]); } }
      s.settings = Object.assign({}, old);
      if (newName !== t.name && old.company === t.name) { s.settings.company = newName; log.push(['Tên công ty', t.name, newName]); }
      if (newName !== t.name && p.name === t.name) p.name = newName;
      if (Object.keys(p).length) s.settings.printInfo = p;
      if (b.industry !== undefined && !was) { setIndustry(s, b.industry); log.push(['Ngành kinh doanh', '', INDUSTRIES[b.industry]]); }
      if (b.production && !hasProduction(s)) { setProduction(s, 'Superadmin'); log.push(['Module Sản xuất', 'tắt', 'bật']); }
      if (!log.length) return SKIP;
      pushAudit(s, { name: data.superSession.account.email, role: 'Superadmin' }, 'Superadmin sửa thông tin doanh nghiệp', '—', log.map(([l, o]) => l + ': ' + (o || 'trống')).join('; '), log.map(([l, , v]) => l + ': ' + (v || 'trống')).join('; '));
      return log.map(([l]) => l.toLowerCase());
    }, by);
    if (!done.skipped) notes.push(...done.out);
  }
  if (!stmts.length && !notes.length) return json({ ok: true });
  if (stmts.length) await db.batch(stmts);
  await logAccount(db, t.id, by, t.code, 'Sửa doanh nghiệp', notes.join(', '));
  return json({ ok: true });
});
