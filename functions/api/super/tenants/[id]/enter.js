// POST /api/super/tenants/:id/enter {to}
// Superadmin mở một phiên làm việc trong doanh nghiệp (quyền chủ sở hữu, hết hạn sau 3 giờ), mọi thao tác ghi tên Superadmin.
import { json, readJson } from '../../../../_lib/auth.js';
import { handle, needSuper, HttpErr, logAccount } from '../../../../_lib/admin.js';
import { openVisit, VISIT_HOURS } from '../../../../_lib/super-visits.js';

const PAGES = { dashboard: '/#/dashboard', debt: '/#/debt/payable', container: '/#/debt/container', audit: '/#/admin/audit', accounts: '/admin/accounts', versions: '/versions', receipts: '/#/list/receipts', outbounds: '/#/list/outbounds' };

export const onRequestPost = handle(async (context) => {
  const { env, request, params, data } = context;
  const db = env.DB;
  needSuper(context, 'enter', params.id);
  const t = await db.prepare('SELECT id, code, name, status FROM tenants WHERE id = ?').bind(+params.id).first();
  if (!t) throw new HttpErr(404, 'Không tìm thấy doanh nghiệp.');
  if (t.status !== 'Active') throw new HttpErr(400, 'Doanh nghiệp đang ngừng hoạt động. Kích hoạt lại trước khi vào.');
  const acc = await db.prepare("SELECT id FROM accounts WHERE tenant_id = ? AND is_owner = 1 AND status = 'Active' ORDER BY id LIMIT 1").bind(t.id).first();
  if (!acc) throw new HttpErr(400, 'Doanh nghiệp chưa có chủ sở hữu đang hoạt động. Thêm chủ doanh nghiệp trước.');
  const b = (await readJson(request)) || {};
  const to = PAGES[b.to] || PAGES.dashboard;
  const email = data.superSession.account.email;
  const { cookie } = await openVisit(db, request, email, t.id, acc.id);
  await logAccount(db, t.id, 'super:' + email, t.code, 'Superadmin vào doanh nghiệp', to);
  return json({ ok: true, to, left: VISIT_HOURS * 36e5 }, 200, { 'Set-Cookie': cookie });
});
