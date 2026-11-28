// API đọc/ghi dữ liệu kho cho ứng dụng web (cần đăng nhập):
//   POST /api/rpc/mi_get_state  {}
//   POST /api/rpc/mi_put_state  {p_state, p_rev}
import { json, fail, readJson, permsOf, isAdminPerms, OWNER_ID } from '../../_lib/auth.js';
import { ensureState, stripSecrets, validState, writeState } from '../../_lib/store.js';

// So sánh hai giá trị JSON không phụ thuộc thứ tự khóa.
const canon = (v) => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}'
  : JSON.stringify(v === undefined ? null : v);
const usersView = (users) => (users || []).map((u) => { const c = Object.assign({}, u); delete c.passHash; return c; });

export async function onRequestPost(context) {
  const { request, env, params, data } = context;
  const s = data.session;
  if (!s) return fail(401, 'Cần đăng nhập.');
  const db = env.DB;
  const body = await readJson(request);
  if (!body) return fail(400, 'Nội dung JSON không hợp lệ.');

  try {
    if (params.fn === 'mi_get_state') {
      const cur = await ensureState(db, s.tid);
      const state = stripSecrets(cur.state);
      if (s.isOwner) state.users = (state.users || []).concat([s.user]); // Owner: hồ sơ ảo, không lưu
      state.currentUser = s.user.id; // mỗi người dùng thấy chính mình là người đang đăng nhập
      return json({ state, rev: cur.rev, account: { email: s.account.email }, perms: s.perms, tenant: s.tenant });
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
      const rev = await writeState(db, s.tid, next, cur.rev, s.account.email);
      if (rev == null) {
        const now = await db.prepare('SELECT rev FROM mi_state WHERE id = ?').bind(s.tid).first();
        return json({ ok: false, code: 'CONFLICT', rev: now ? now.rev : null });
      }
      return json({ ok: true, rev });
    }
    return fail(404, 'Không có hàm ' + params.fn);
  } catch (e) {
    console.error(e);
    return fail(500, 'Lỗi hệ thống: ' + e.message);
  }
}

export const onRequestGet = () => fail(405, 'Dùng phương thức POST.');
