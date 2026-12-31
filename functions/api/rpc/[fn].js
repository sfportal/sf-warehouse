// API đọc/ghi dữ liệu kho cho ứng dụng web (cần đăng nhập):
//   POST /api/rpc/mi_get_state  {}
//   POST /api/rpc/mi_patch      {p_patch}         lưu các bản ghi vừa đổi (xem _lib/sync.js)
//   POST /api/rpc/mi_put_state  {p_state, p_rev}  thay cả bộ dữ liệu, chỉ vai trò toàn quyền (nạp mẫu, xóa trắng)
import { json, fail, readJson, permsOf, isAdminPerms, OWNER_ID } from '../../_lib/auth.js';
import { ensureState, stripSecrets, validState, writeState } from '../../_lib/store.js';
import { SAMPLES, applySample } from '../../_lib/samples/index.js';
import { logAccount } from '../../_lib/admin.js';
import { rightsProblem, statusProblem } from '../../_lib/guard.js';
import { industryProblem } from '../../_lib/industry.js';
import { canon, applyPatch, permProblem, stampDocs, stockProblem, viewFor, viewRecord, scopeOf } from '../../_lib/sync.js';
import { notifyEvents, saveNotifications } from '../../_lib/notify.js';
import { pushEvents } from '../../_lib/push.js';
import { serverFault } from '../../_lib/syslog.js';
import { forApp } from '../../_lib/ketoan/cauhinh.js';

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
  for (const k of ['products', 'warehouses', 'suppliers', 'customers', 'locations', 'payments', 'counts', 'productions', 'dossiers', 'recipes']) {
    const A = byId(cur[k]), B = byId(next[k]);
    for (const [id, x] of B) { const o = A.get(id); if (!o) out.push('Tạo ' + (x.no || x.code || id)); else if (JSON.stringify(o) !== JSON.stringify(x)) out.push('Sửa ' + (x.no || x.code || id)); }
    for (const [id, o] of A) if (!B.has(id)) out.push('Xóa ' + (o.no || o.code || id));
  }
  if (canon(usersView(next.users)) !== canon(usersView(cur.users))) out.push('Người dùng');
  if (canon(next.roles || null) !== canon(cur.roles || null)) out.push('Phân quyền');
  if (canon(next.settings || null) !== canon(cur.settings || null)) out.push('Cấu hình');
  return out;
}
// Một dòng cho nhật ký vào nhanh của Superadmin.
const workNote = (cur, next) => { const L = changeSummary(cur, next); return L.slice(0, 12).join('; ') + (L.length > 12 ? '; và ' + (L.length - 12) + ' thay đổi khác' : '') || 'Lưu dữ liệu'; };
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

// Thông báo cho người liên quan (lỗi ở đây không làm hỏng việc lưu)
async function tell(context, before, next) {
  const { env, data: { session: s } } = context;
  try {
    const who = { id: s.user.id, name: s.user.name, role: s.viaSuper ? 'Superadmin' : s.user.role }, events = notifyEvents(before, next, who);
    context.waitUntil(pushEvents(env, s.tid, who, events, next));
    await saveNotifications(env.DB, s.tid, who, events);
  } catch (e) { console.error('notify', e); }
}

// Một giao dịch ngân hàng chỉ được đối chiếu với một phiếu thu/chi còn hiệu lực.
function bankProblem(next) {
  const seen = new Set();
  for (const p of Array.isArray(next.payments) ? next.payments : []) {
    if (!p || p.status === 'CANCELLED' || !p.bankTxnId) continue;
    const k = String(p.bankTxnId);
    if (seen.has(k)) return 'Giao dịch ngân hàng #' + k + ' đã được đối chiếu với một phiếu khác.';
    seen.add(k);
  }
  return null;
}

// Lưu phần vừa đổi. Người khác lưu cùng lúc thì ghép lại trên bản mới nhất, chỉ báo trùng khi hai người sửa cùng một bản ghi.
async function patchState(context, patch) {
  const { env, data: { session: s } } = context, db = env.DB;
  const no = (code, message, status = 403, more = {}) => json({ ok: false, code, message, ...more }, status);
  for (let i = 0; i < 6; i++) {
    const cur = await ensureState(db, s.tid);
    // Quyền lấy theo dữ liệu đang lưu, không tin dữ liệu gửi lên.
    const perms = s.isOwner ? ['*'] : permsOf(cur.state, (cur.state.users || []).find((u) => u.id === s.user.id));
    const r = applyPatch(cur.state, patch, { perms, user: s.user });
    if (r.bad) return no('INVALID', r.bad, 400);
    if (r.conflicts) return json({ ok: false, code: 'CONFLICT', conflicts: r.conflicts });
    const { next, touched, renamed } = r;
    next.users = (next.users || []).filter((u) => u && u.id !== OWNER_ID && !u.virtual);
    const wrong = statusProblem(cur.state, next) || industryProblem(cur.state, next); if (wrong) return no('INVALID', wrong, 400);
    const denied = permProblem(cur.state, next, perms) || rightsProblem(cur.state, next, perms); if (denied) return no('NO_PERM', denied);
    if (isAdminPerms(perms) && !s.isOwner) {
      const meNext = next.users.find((u) => u.id === s.user.id);
      if (!meNext || meNext.status !== 'Active' || !isAdminPerms(permsOf(next, meNext))) return no('NO_PERM', 'Không thể xóa, khóa hoặc bỏ quyền quản trị của chính bạn.');
    }
    const dup = bankProblem(next); if (dup) return no('DUP_BANK', dup, 409);
    stampDocs(cur.state, next, s.user);
    const stock = stockProblem(cur.state, next); if (stock) return no('STOCK', stock, 409);
    const logs = (Array.isArray(patch.logs) ? patch.logs : []).filter((x) => x && typeof x === 'object' && x.id).slice(0, FRESH_MAX);
    const known = new Set((next.recalcLogs || []).map((x) => x && x.id));
    next.recalcLogs = logs.filter((x) => !known.has(x.id)).map((x) => ({ id: String(x.id).slice(0, 40), ts: x.ts, user: s.user.name, trigger: String(x.trigger || '').slice(0, 200), docNo: String(x.docNo || '').slice(0, 60), productId: x.productId, warehouseId: x.warehouseId, affected: Array.isArray(x.affected) ? x.affected.slice(0, 500) : [], layers: +x.layers || 0, ms: +x.ms || 0 })).concat(next.recalcLogs || []).slice(0, 300);
    const before = new Set((cur.state.audit || []).map((x) => x && x.id));
    next.audit = Array.isArray(patch.audit) ? patch.audit : [];
    const audit = mergeAudit(cur.state, next, s).filter((x) => !before.has(x.id));
    const scope = scopeOf(perms), find = (c, id) => (c in next.docs ? next.docs[c] : next[c]).find((x) => x && x.id === id);
    const nothing = !touched.length && !audit.length && !logs.length && canon(cur.state) === canon(next);
    const rev = nothing ? cur.rev : await writeState(db, s.tid, next, cur.rev, s.account.email);
    if (rev == null) continue; // người khác vừa lưu: đọc lại rồi ghép tiếp
    if (!nothing) { context.data.work = workNote(cur.state, next); await tell(context, cur.state, next); }
    const recs = touched.filter(([c]) => !['settings', 'roles', 'bankMarks', 'taxBook'].includes(c)).map(([c, id]) => ({ c, id, r: viewRecord(c, find(c, id), scope, s.user) }));
    return json({ ok: true, rev, base: cur.rev, recs, renamed, audit: scope.audit ? audit : [] });
  }
  return no('BUSY', 'Nhiều người đang lưu cùng lúc, sẽ tự thử lại.', 503);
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
        const label = await applySample(db, t, pend.config, 'system:sample_pending', { env, url: request.url });
        await logAccount(db, s.tid, 'system:sample_pending', t.code, 'Nạp dữ liệu mẫu', label).catch(() => {});
      }
      const cur = await ensureState(db, s.tid);
      const state = viewFor(stripSecrets(cur.state), s.perms, s.user), scope = scopeOf(s.perms);
      if (s.isOwner) state.users = (state.users || []).concat([s.user]); // Owner: hồ sơ ảo, không lưu
      state.currentUser = s.user.id; // mỗi người dùng thấy chính mình là người đang đăng nhập
      let accountLog = [];
      if (s.perms.includes('*') || s.perms.includes('audit')) {
        const r = await db.prepare('SELECT id, at, actor, target, action, detail FROM account_log WHERE tenant_id = ? ORDER BY id DESC LIMIT 500').bind(s.tid).all();
        accountLog = r.results || [];
      }
      return json({ state, rev: cur.rev, account: { email: s.account.email }, perms: s.perms, tenant: s.tenant, viaSuper: s.viaSuper, superLeft: s.visit ? s.visit.left : 0, canExport: s.canExport, scope: { pay: scope.pay, field: scope.field }, accountLog, ...forApp(s) });
    }

    if (params.fn === 'mi_patch') {
      if (!body.p_patch || typeof body.p_patch !== 'object') return fail(400, 'Thiếu nội dung cần lưu.');
      return await patchState(context, body.p_patch);
    }

    if (params.fn === 'mi_put_state') {
      const next = body.p_state;
      if (!validState(next)) return json({ ok: false, code: 'INVALID' });
      const cur = await ensureState(db, s.tid);
      // Bản ứng dụng cũ còn mở trên máy: bắt tải lại, vì bộ dữ liệu của vai trò thường đã được lọc bớt.
      if (!s.perms.includes('*')) return fail(409, 'Phần mềm vừa cập nhật. Hãy tải lại trang rồi nhập lại phần vừa sửa.', { code: 'RELOAD' });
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
      const wrong = statusProblem(cur.state, next) || industryProblem(cur.state, next);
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
      const dup = bankProblem(next); if (dup) return json({ ok: false, code: 'DUP_BANK', message: dup }, 409);
      const audit = mergeAudit(cur.state, next, s);
      const rev = await writeState(db, s.tid, next, cur.rev, s.account.email);
      if (rev == null) {
        const now = await db.prepare('SELECT rev FROM mi_state WHERE id = ?').bind(s.tid).first();
        return json({ ok: false, code: 'CONFLICT', rev: now ? now.rev : null });
      }
      data.work = workNote(cur.state, next);
      await tell(context, cur.state, next);
      return json({ ok: true, rev, audit: audit.slice(0, 1500) });
    }
    return fail(404, 'Không có hàm ' + params.fn);
  } catch (e) {
    return serverFault(context, e);
  }
}

export const onRequestGet = () => fail(405, 'Dùng phương thức POST.');
