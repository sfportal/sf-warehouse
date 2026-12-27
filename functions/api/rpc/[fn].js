// API đọc/ghi dữ liệu kho cho ứng dụng web (cần đăng nhập):
//   POST /api/rpc/mi_get_state  {}
//   POST /api/rpc/mi_put_state  {p_state, p_rev}
import { json, fail, readJson, permsOf, isAdminPerms, OWNER_ID } from '../../_lib/auth.js';
import { ensureState, stripSecrets, validState, writeState } from '../../_lib/store.js';
import { SAMPLES, applySample } from '../../_lib/samples/index.js';
import { logAccount } from '../../_lib/admin.js';
import { rightsProblem, statusProblem } from '../../_lib/guard.js';
import { notifyEvents, saveNotifications } from '../../_lib/notify.js';
import { pushEvents } from '../../_lib/push.js';
import { serverFault } from '../../_lib/syslog.js';

// So sánh hai giá trị JSON không phụ thuộc thứ tự khóa.
const canon = (v) => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}'
  : JSON.stringify(v === undefined ? null : v);
const usersView = (users) => (users || []).map((u) => { const c = Object.assign({}, u); delete c.passHash; return c; });


// ---- Nhật ký: máy chủ giữ nhật ký chỉ-thêm, đóng dấu người thao tác, tự ghi khi thiếu ----
const AUDIT_MAX = 3000, FRESH_MAX = 300;
const byId = (a) => new Map((a || []).filter((x) => x && x.id).map((x) => [x.id, x]));
function changeSummary(cur, next) {
  const out = [];
  for (const k of Object.keys(next.docs || {})) {
    const A = byId((cur.docs || {})[k]), B = byId(next.docs[k]);
    for (const [id, d] of B) {
      const o = A.get(id);
      if (!o) out.push('Tạo ' + (d.no || id));
      else if (o.status !== d.status) out.push((d.no || id) + ': ' + o.status + ' → ' + d.status);
      else if (JSON.stringify(o) !== JSON.stringify(d)) out.push('Sửa ' + (d.no || id));
    }
    for (const [id, o] of A) if (!B.has(id)) out.push('Xóa ' + (o.no || id));
  }
  for (const k of ['products', 'warehouses', 'suppliers', 'customers', 'locations', 'payments']) {
    const A = byId(cur[k]), B = byId(next[k]);
    for (const [id, x] of B) { const o = A.get(id); if (!o) out.push('Tạo ' + (x.no || x.code || id)); else if (JSON.stringify(o) !== JSON.stringify(x)) out.push('Sửa ' + (x.no || x.code || id)); }
    for (const [id, o] of A) if (!B.has(id)) out.push('Xóa ' + (o.no || o.code || id));
  }
  if (canon(usersView(next.users)) !== canon(usersView(cur.users))) out.push('Người dùng');
  if (canon(next.roles || null) !== canon(cur.roles || null)) out.push('Phân quyền');
  if (canon(next.settings || null) !== canon(cur.settings || null)) out.push('Cấu hình');
  return out;
}
function mergeAudit(cur, next, s) {
  const old = Array.isArray(cur.audit) ? cur.audit : [];
  const known = new Set(old.map((x) => x && x.id));
  const who = { user: s.user.name, role: s.viaSuper ? 'Superadmin' : s.user.role, acct: s.account.email };
  const fresh = (Array.isArray(next.audit) ? next.audit : []).filter((x) => x && x.id && !known.has(x.id) && !String(x.id).startsWith('L'))
    .slice(0, FRESH_MAX).map((x) => { const y = Object.assign({}, x, who, { ts: x.ts || new Date().toISOString() }); delete y.srv; return y; });
  // Máy chủ luôn tự đối chiếu thay đổi thật, kể cả khi trình duyệt đã gửi nhật ký (nội dung đó người dùng sửa được).
  const changes = changeSummary(cur, next);
  if (changes.length && fresh.length) fresh[0].srv = changes.length + ' thay đổi: ' + changes.slice(0, 20).join('; ');
  else if (changes.length) {
    fresh.push(Object.assign({ id: 'S' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ts: new Date().toISOString(),
      action: 'Thay đổi dữ liệu (máy chủ ghi nhận)', doc: changes.slice(0, 3).join('; '), oldValue: '', newValue: changes.length + ' thay đổi: ' + changes.slice(0, 12).join('; '), reason: '', session: 'máy chủ' }, who));
  }
  next.audit = fresh.concat(old).slice(0, AUDIT_MAX);
  return next.audit;
}

export async function onRequestPost(context) {
  const { request, env, params, data } = context;
  const s = data.session;
  if (!s) return fail(401, 'Cần đăng nhập.');
  const db = env.DB;
  const body = await readJson(request);
  if (!body) return fail(400, 'Nội dung JSON không hợp lệ.');

  try {
    if (params.fn === 'mi_get_state') {
      // Bộ dữ liệu mẫu chờ nạp (quản trị hệ thống đặt sẵn trong tenant_integrations, kind = 'sample_pending', config = mã bộ mẫu).
      const pend = await db.prepare("SELECT config FROM tenant_integrations WHERE tenant_id = ? AND kind = 'sample_pending'").bind(s.tid).first().catch(() => null);
      if (pend && SAMPLES[pend.config]) {
        await db.prepare("DELETE FROM tenant_integrations WHERE tenant_id = ? AND kind = 'sample_pending'").bind(s.tid).run();
        const t = await db.prepare('SELECT id, code, name FROM tenants WHERE id = ?').bind(s.tid).first();
        const label = await applySample(db, t, pend.config, 'system:sample_pending');
        await logAccount(db, s.tid, 'system:sample_pending', t.code, 'Nạp dữ liệu mẫu', label).catch(() => {});
      }
      const cur = await ensureState(db, s.tid);
      const state = stripSecrets(cur.state);
      if (s.isOwner) state.users = (state.users || []).concat([s.user]); // Owner: hồ sơ ảo, không lưu
      state.currentUser = s.user.id; // mỗi người dùng thấy chính mình là người đang đăng nhập
      let accountLog = [];
      if (s.perms.includes('*') || s.perms.includes('audit')) {
        const r = await db.prepare('SELECT id, at, actor, target, action, detail FROM account_log WHERE tenant_id = ? ORDER BY id DESC LIMIT 500').bind(s.tid).all();
        accountLog = r.results || [];
      }
      return json({ state, rev: cur.rev, account: { email: s.account.email }, perms: s.perms, tenant: s.tenant, viaSuper: s.viaSuper, canExport: s.canExport, accountLog });
    }

    if (params.fn === 'mi_put_state') {
      const next = body.p_state;
      if (!validState(next)) return json({ ok: false, code: 'INVALID' });
      const cur = await ensureState(db, s.tid);
      if (body.p_rev == null || +body.p_rev !== +cur.rev) return json({ ok: false, code: 'CONFLICT', rev: cur.rev });

      // Hồ sơ ảo của Owner không bao giờ được lưu vào danh sách nhân sự.
      next.users = next.users.filter((u) => u && u.id !== OWNER_ID && !u.virtual);
      // Quyền: lấy theo dữ liệu đang lưu (không tin dữ liệu gửi lên).
      const me = (cur.state.users || []).find((u) => u.id === s.user.id);
      const perms = s.isOwner ? ['*'] : permsOf(cur.state, me);
      const canWrite = perms.includes('*') || perms.some((p) => p !== 'audit');
      if (!canWrite) return json({ ok: false, code: 'READONLY', message: 'Tài khoản của bạn chỉ có quyền xem, thay đổi không được lưu.' }, 403);
      if (!isAdminPerms(perms)) {
        const changed = [];
        if (canon(usersView(next.users)) !== canon(usersView(cur.state.users))) changed.push('người dùng');
        if (canon(next.roles || null) !== canon(cur.state.roles || null)) changed.push('phân quyền');
        if (canon(next.settings || null) !== canon(cur.state.settings || null)) changed.push('cấu hình');
        if (changed.length) return json({ ok: false, code: 'NO_PERM', message: 'Bạn không có quyền thay đổi ' + changed.join(', ') + '.' }, 403);
      }
      const denied = rightsProblem(cur.state, next, perms);
      if (denied) return json({ ok: false, code: 'NO_PERM', message: denied }, 403);
      const wrong = statusProblem(cur.state, next);
      if (wrong) return json({ ok: false, code: 'INVALID', message: wrong }, 400);
      // Quản trị viên không được tự khóa mình hoặc xóa quyền quản trị cuối cùng.
      if (isAdminPerms(perms) && !s.isOwner) {
        const meNext = (next.users || []).find((u) => u.id === s.user.id);
        if (!meNext || meNext.status !== 'Active' || !isAdminPerms(permsOf(next, meNext))) {
          return json({ ok: false, code: 'NO_PERM', message: 'Không thể xóa, khóa hoặc bỏ quyền quản trị của chính bạn.' }, 403);
        }
      }

      // Giữ lại passHash cũ (web không gửi passHash lên).
      const old = cur.state.users || [];
      next.users = next.users.map((u) => {
        const o = u && old.find((x) => x.id === u.id);
        return o && o.passHash && u.passHash === undefined ? Object.assign({}, u, { passHash: o.passHash }) : u;
      });
      // Một giao dịch ngân hàng chỉ được đối chiếu với một phiếu thu/chi còn hiệu lực.
      const seen = new Set();
      for (const p of Array.isArray(next.payments) ? next.payments : []) {
        if (!p || p.status === 'CANCELLED' || !p.bankTxnId) continue;
        const k = String(p.bankTxnId);
        if (seen.has(k)) return json({ ok: false, code: 'DUP_BANK', message: 'Giao dịch ngân hàng #' + k + ' đã được đối chiếu với một phiếu khác.' }, 409);
        seen.add(k);
      }
      const audit = mergeAudit(cur.state, next, s);
      const rev = await writeState(db, s.tid, next, cur.rev, s.account.email);
      if (rev == null) {
        const now = await db.prepare('SELECT rev FROM mi_state WHERE id = ?').bind(s.tid).first();
        return json({ ok: false, code: 'CONFLICT', rev: now ? now.rev : null });
      }
      // Thông báo cho người liên quan (lỗi ở đây không làm hỏng việc lưu)
      try {
        const who = { id: s.user.id, name: s.user.name, role: s.viaSuper ? 'Superadmin' : s.user.role }, events = notifyEvents(cur.state, next, who);
        context.waitUntil(pushEvents(env, s.tid, who, events, next));
        await saveNotifications(db, s.tid, who, events);
      } catch (e) { console.error('notify', e); }
      return json({ ok: true, rev, audit: audit.slice(0, 1500) });
    }
    return fail(404, 'Không có hàm ' + params.fn);
  } catch (e) {
    return serverFault(context, e);
  }
}

export const onRequestGet = () => fail(405, 'Dùng phương thức POST.');
