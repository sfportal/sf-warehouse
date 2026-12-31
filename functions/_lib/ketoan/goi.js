// Phần 4b: phí phần mềm theo tháng, số chứng từ đầu ra và số mặt hàng. Mặc định miễn phí. "Tính thử" chỉ Superadmin thấy.
import { needSuper } from '../admin.js';
import { superSees } from '../super.js';
import { readState } from '../store.js';
import { scopeOf } from '../sync.js';
import { bad, int, log, vnd } from './chung.js';
import { cfgOf } from './cauhinh.js';
import { vnMonth } from './lich.js';
import { closeStatement, statements } from './phi.js';
import { software } from './tinhphi.js';

export const GOI_MAU = { base: 290000, docs: 50, doc_price: 3000, sku: 200, sku_price: 500 }; // giá đề xuất, sửa được từng khách
const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
export function usage(state, ky) {
  const docs = ((state.docs || {}).outbounds || []).filter((d) => d && d.status === 'POSTED' && d.outType === 'Sales' && String(d.date).startsWith(ky)).length;
  return { docs, sku: (state.products || []).filter((p) => p && p.status !== 'Inactive').length };
}
const planOf = async (db, tid) => { const r = await db.prepare('SELECT config FROM kt_plans WHERE tenant_id = ?').bind(tid).first(); return r ? { ...GOI_MAU, ...JSON.parse(r.config) } : { ...GOI_MAU }; };
const calc = async (db, tid, ky) => { const cur = await readState(db, tid), use = cur ? usage(cur.state, ky) : { docs: 0, sku: 0 }, plan = await planOf(db, tid); return { plan, use, ...software(plan, use) }; };
const superApi = {
  'GET goi': async (c) => {
    needSuper(c.context, 'phi'); const ky = PERIOD.test(c.q.get('ky') || '') ? c.q.get('ky') : vnMonth(), out = [];
    for (const t of (await c.db.prepare("SELECT t.id, t.name, i.config FROM tenants t JOIN tenant_integrations i ON i.tenant_id = t.id AND i.kind = 'ketoan' ORDER BY t.name").all()).results) { const cfg = cfgOf(t.config); if (cfg.pm !== 'mien' && superSees(c.me, t.id)) out.push({ id: t.id, name: t.name, mode: cfg.pm, ...(await calc(c.db, t.id, ky)) }); }
    return { ky, items: out };
  },
  'POST goi': async (c) => {
    const tid = +c.b.tenant || 0; needSuper(c.context, 'phi', tid); if (!(await c.db.prepare('SELECT 1 FROM tenants WHERE id = ?').bind(tid).first())) bad('Không tìm thấy doanh nghiệp.', 404);
    const v = { base: int(c.b.base, 'Phí tháng', 0, 1e9), docs: int(c.b.docs, 'Số chứng từ trong gói', 0, 1e6), doc_price: int(c.b.doc_price, 'Giá mỗi chứng từ thêm', 0, 1e7), sku: int(c.b.sku, 'Số mặt hàng trong gói', 0, 1e6), sku_price: int(c.b.sku_price, 'Giá mỗi mặt hàng thêm', 0, 1e7) };
    await c.db.prepare("INSERT INTO kt_plans (tenant_id, config, updated_by) VALUES (?, ?, ?) ON CONFLICT (tenant_id) DO UPDATE SET config = excluded.config, updated_by = excluded.updated_by, updated_at = datetime('now')").bind(tid, JSON.stringify(v), 'super:' + c.me.email).run();
    await log(c.db, { tenant: tid, actor: 'super:' + c.me.email, action: 'Đặt gói phần mềm', detail: `${vnd(v.base)} gồm ${v.docs} chứng từ, ${v.sku} mặt hàng; thêm ${vnd(v.doc_price)} và ${vnd(v.sku_price)}` });
  },
  'POST chot-goi': async (c) => {
    const tid = +c.b.tenant || 0, ky = c.b.ky; needSuper(c.context, 'phi', tid); if (!PERIOD.test(ky || '')) bad('Tháng không hợp lệ.');
    const r = await c.db.prepare("SELECT config FROM tenant_integrations WHERE tenant_id = ? AND kind = 'ketoan'").bind(tid).first(); if (!r || cfgOf(r.config).pm !== 'thu') bad('Doanh nghiệp này chưa bật thu phí phần mềm.');
    const x = await calc(c.db, tid, ky); return closeStatement(c, 'phanmem', tid, ky, x.total, x, 'Phí phần mềm');
  },
};
const tenant = {
  'GET goi': async (c) => {
    if (!scopeOf(c.me.perms).wide) bad('Vai trò của bạn không xem được gói và phí.', 403);
    const cfg = cfgOf(c.me.kt); if (cfg.pm !== 'thu') return { mode: 'mien', soon: cfg.soon };
    const ky = vnMonth(); return { mode: 'thu', soon: cfg.soon, ky, ...(await calc(c.db, c.me.tid, ky)), bangKe: (await statements(c.db, "s.kind = 'phanmem' AND s.payer_id = ?", c.me.tid)).map(({ created_by, ...s }) => s) };
  },
};
export default { key: 'goi', super: superApi, tenant };
