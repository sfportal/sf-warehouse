// GET /api/super/tenants/:id/accounts → từng tài khoản đăng nhập của doanh nghiệp: đăng nhập và thao tác gần nhất
import { json, OWNER_ID } from '../../../../_lib/auth.js';
import { readState } from '../../../../_lib/store.js';
import { superSees } from '../../../../_lib/super.js';
import { handle, HttpErr } from '../../../../_lib/admin.js';

export const onRequestGet = handle(async ({ env, params, data }) => {
  const db = env.DB, tid = +params.id;
  if (!superSees(data.superSession.account, tid)) throw new HttpErr(404, 'Không tìm thấy doanh nghiệp.');
  const r = await db.prepare('SELECT email, user_id, status, is_owner, last_login_at, last_action_at, last_action FROM accounts WHERE tenant_id = ? ORDER BY is_owner DESC, id').bind(tid).all();
  const cur = await readState(db, tid), users = (cur && cur.state.users) || [], audit = (cur && cur.state.audit) || [];
  return json({ accounts: r.results.map(({ user_id, ...a }) => {
    const owner = user_id === OWNER_ID, u = owner ? { name: 'Chủ sở hữu' } : users.find((x) => x.id === user_id) || {};
    // Thao tác trước khi có cột riêng: lấy từ nhật ký dữ liệu. Dòng cũ không ghi tài khoản thì so tên, nếu tên không trùng ai.
    const same = u.name && (owner ? r.results.filter((x) => x.is_owner).length === 1 : users.filter((x) => x.name === u.name).length === 1);
    const old = audit.find((x) => x && x.role !== 'Superadmin' && (x.acct ? x.acct === a.email : same && x.user === u.name)), newer = old && (!a.last_action_at || Date.parse(old.ts) > Date.parse(a.last_action_at.replace(' ', 'T') + 'Z') + 60e3);
    return { ...a, name: owner ? 'Chủ doanh nghiệp' : u.name || '', role: owner ? '' : u.role || '',
      ...(newer ? { last_action_at: old.ts, last_action: [String(old.action || '').replace(' (máy chủ ghi nhận)', ''), old.doc].filter((x) => x && x !== '—').join(' ') } : {}) };
  }) });
});
