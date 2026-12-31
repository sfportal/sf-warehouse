// Phần 1, nền: đơn vị kế toán, tài khoản, liên kết, công tắc từng doanh nghiệp. Chỉ Superadmin tạo, đổi, dừng liên kết.
import { hashPassword, normEmail, passwordProblem, validEmail } from '../auth.js';
import { HttpErr, needSuper } from '../admin.js';
import { superCan, superSees } from '../super.js';
import { scopeOf } from '../sync.js';
import { bad, int, linkOfTenant, linksOfFirm, log, logStmt, tell, text } from './chung.js';
import { BAO_TRUOC, BO_MAU, NHOM, cfgOf, clean, diff, diffText, needsNotice, parse } from './cauhinh.js';
import { emit } from './hub.js';
import { addDays, vnDay } from './lich.js';

const by = (c) => 'super:' + c.me.email;
const owner = (c) => c.me.isOwner || bad('Chỉ Owner dùng được chức năng này.', 403);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Ghi công tắc, chỉ khi chưa ai đổi từ lúc đọc. */
export async function saveCfg(db, tid, was, next, who) {
  const r = await db.prepare(`INSERT INTO tenant_integrations (tenant_id, kind, config, updated_by, updated_at) VALUES (?1, 'ketoan', ?2, ?3, datetime('now'))
    ON CONFLICT(tenant_id, kind) DO UPDATE SET config = excluded.config, updated_by = excluded.updated_by, updated_at = excluded.updated_at WHERE config IS ?4`).bind(tid, JSON.stringify(next), who, was).run();
  if (!r.meta.changes) bad('Người khác vừa đổi thiết lập này. Tải lại trang rồi làm lại.', 409);
}
export const rawCfg = async (db, tid) => { const r = await db.prepare("SELECT config FROM tenant_integrations WHERE tenant_id = ? AND kind = 'ketoan'").bind(tid).first(); return r ? r.config : null; };

const superApi = {
  'GET tong': async (c) => {
    needSuper(c.context, 'ketoan');
    const [firms, accounts, links, tenants, logs, off] = await c.db.batch([
      c.db.prepare('SELECT * FROM kt_firms ORDER BY name'),
      c.db.prepare('SELECT id, firm_id, email, name, role, status, must_change, last_login_at FROM kt_accounts ORDER BY role <> \'chu\', name'),
      c.db.prepare("SELECT * FROM kt_links WHERE status <> 'Ended' ORDER BY id"),
      c.db.prepare("SELECT t.id, t.code, t.name, t.status, t.created_at, i.config FROM tenants t LEFT JOIN tenant_integrations i ON i.tenant_id = t.id AND i.kind = 'ketoan' ORDER BY t.name"),
      c.db.prepare('SELECT * FROM kt_log ORDER BY id DESC LIMIT 200'),
      c.db.prepare("SELECT COUNT(*) AS n FROM tenant_integrations WHERE kind = 'ketoan-tat'"),
    ]);
    const T = tenants.results.filter((t) => superSees(c.me, t.id)), see = new Set(T.map((t) => t.id));
    return {
      firms: firms.results, accounts: accounts.results, links: links.results.filter((l) => see.has(l.tenant_id)),
      tenants: T.map(({ config, ...t }) => ({ ...t, cfg: cfgOf(config), canBack: !!parse(config).prev })),
      log: logs.results.filter((l) => !l.tenant_id || see.has(l.tenant_id)), off: off.results[0].n,
      groups: NHOM, presets: BO_MAU, notice: BAO_TRUOC, today: vnDay(), can: { owner: c.me.isOwner, phi: superCan(c.me, 'phi'), vao: superCan(c.me, 'enter') },
      extra: Object.assign({}, ...(await emit('superTong', { ...c, see }))),
    };
  },
  'POST don-vi': async (c) => {
    needSuper(c.context, 'ketoan');
    const { b, db } = c, id = +b.id || 0;
    if (b.status !== undefined) {
      if (!['Active', 'Locked'].includes(b.status)) bad('Trạng thái không hợp lệ.');
      const r = await db.batch([db.prepare('UPDATE kt_firms SET status = ? WHERE id = ?').bind(b.status, id), db.prepare("DELETE FROM kt_sessions WHERE ? = 'Locked' AND account_id IN (SELECT id FROM kt_accounts WHERE firm_id = ?)").bind(b.status, id)]);
      if (!r[0].meta.changes) bad('Không tìm thấy đơn vị kế toán.', 404);
      await log(db, { firm: id, actor: by(c), action: b.status === 'Active' ? 'Mở lại đơn vị kế toán' : 'Khóa đơn vị kế toán' });
      return { ok: true };
    }
    const name = text(b.name, 160, 'tên đơn vị kế toán', true), tax = text(b.tax, 20, 'mã số thuế'), phone = text(b.phone, 40, 'điện thoại'), email = normEmail(text(b.email, 200, 'email'));
    if (tax && !/^(\d{10}(-?\d{3})?|\d{12})$/.test(tax)) bad('Mã số thuế gồm 10 số, 10 số kèm 3 số chi nhánh, hoặc 12 số.');
    if (email && !validEmail(email)) bad('Email không hợp lệ.');
    if (!id && b.noAudit !== true) bad('Hãy xác nhận đơn vị này không nhận dịch vụ kiểm toán cho doanh nghiệp liên kết.');
    const old = id ? await db.prepare('SELECT code, max_staff, EXISTS (SELECT 1 FROM kt_accounts WHERE firm_id = f.id AND last_login_at IS NOT NULL) AS used FROM kt_firms f WHERE id = ?').bind(id).first() : null; if (id && !old) bad('Không tìm thấy đơn vị kế toán.', 404);
    const code = b.code === undefined && old ? old.code : text(b.code, 20, 'mã đơn vị', true).toUpperCase(), max = b.max_staff === undefined ? (old ? old.max_staff : 20) : int(b.max_staff, 'Số nhân sự tối đa', 1, 500);
    if (!/^[A-Z0-9]{3,20}$/.test(code)) bad('Mã đơn vị gồm 3 đến 20 chữ không dấu hoặc số, viết liền.'); if (old && old.used && code !== old.code) bad('Mã đơn vị đã được dùng để đăng nhập nên không đổi được.', 409);
    if (await db.prepare('SELECT 1 FROM kt_firms WHERE code = ? AND id <> ?').bind(code, id).first()) bad('Mã đơn vị này đã có. Chọn mã khác.', 409);
    const r = id ? await db.prepare('UPDATE kt_firms SET name = ?, tax = ?, phone = ?, email = ?, code = ?, max_staff = ? WHERE id = ?').bind(name, tax, phone, email, code, max, id).run()
      : await db.prepare('INSERT INTO kt_firms (name, tax, phone, email, code, max_staff, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(name, tax, phone, email, code, max, by(c)).run();
    if (!r.meta.changes) bad('Không tìm thấy đơn vị kế toán.', 404);
    await log(db, { firm: id || r.meta.last_row_id, actor: by(c), action: id ? 'Sửa đơn vị kế toán' : 'Thêm đơn vị kế toán', detail: `${name}, mã ${code}, tối đa ${max} nhân sự` });
    return { ok: true, id: id || r.meta.last_row_id };
  },
  'POST tai-khoan': async (c) => {
    needSuper(c.context, 'ketoan');
    const { b, db } = c, id = +b.id || 0;
    if (b.password !== undefined) { const p = passwordProblem(b.password); if (p) bad(p); }
    if (id) {
      const a = await db.prepare('SELECT * FROM kt_accounts WHERE id = ?').bind(id).first(); if (!a) bad('Không tìm thấy tài khoản.', 404);
      if (b.status !== undefined && !['Active', 'Locked'].includes(b.status)) bad('Trạng thái không hợp lệ.');
      const q = [db.prepare('DELETE FROM kt_sessions WHERE account_id = ?').bind(id)];
      if (b.password !== undefined) q.push(db.prepare('UPDATE kt_accounts SET pass_hash = ?, must_change = 1 WHERE id = ?').bind(await hashPassword(b.password), id));
      if (b.status !== undefined) q.push(db.prepare('UPDATE kt_accounts SET status = ? WHERE id = ?').bind(b.status, id));
      await db.batch([...q, logStmt(db, { firm: a.firm_id, actor: by(c), action: b.password !== undefined ? 'Đặt lại mật khẩu' : b.status === 'Active' ? 'Mở tài khoản' : 'Khóa tài khoản', detail: a.email })]);
      return { ok: true };
    }
    // Superadmin tạo tài khoản chủ đơn vị. Nhân sự khác do chủ đơn vị tự thêm ở trang Nhân sự.
    const email = normEmail(b.email), name = text(b.name, 120, 'họ tên', true), f = await db.prepare("SELECT id, max_staff, (SELECT COUNT(*) FROM kt_accounts WHERE firm_id = kt_firms.id AND status = 'Active') AS n FROM kt_firms WHERE id = ?").bind(+b.firm_id || 0).first();
    if (!f) bad('Chọn đơn vị kế toán.'); if (f.n >= f.max_staff) bad('Đơn vị đã đủ số nhân sự tối đa. Bấm Sửa để tăng.', 409); if (!validEmail(email)) bad('Email không hợp lệ.'); if (b.password === undefined) bad('Nhập mật khẩu tạm.');
    if (await db.prepare('SELECT 1 FROM kt_accounts WHERE email = ?').bind(email).first()) bad('Email này đã có tài khoản cổng kế toán.', 409);
    await db.batch([db.prepare('INSERT INTO kt_accounts (firm_id, email, name, pass_hash, created_by) VALUES (?, ?, ?, ?, ?)').bind(f.id, email, name, await hashPassword(b.password), by(c)),
      logStmt(db, { firm: f.id, actor: by(c), action: 'Tạo tài khoản cổng kế toán', detail: email })]);
    return { ok: true };
  },
  'POST lien-ket': async (c) => {
    needSuper(c.context, 'ketoan');
    const { b, db } = c, id = +b.id || 0;
    if (!id && (b.agreed !== true || b.consent !== true)) bad('Đánh dấu cả hai ô xác nhận trước khi tạo liên kết.');
    const cur = id ? await db.prepare("SELECT * FROM kt_links WHERE id = ? AND status <> 'Ended'").bind(id).first() : null; if (id && !cur) bad('Không tìm thấy liên kết.', 404);
    const tid = cur ? cur.tenant_id : +b.tenant_id || 0; needSuper(c.context, 'ketoan', tid);
    const t = await db.prepare('SELECT id, code, name, status FROM tenants WHERE id = ?').bind(tid).first(); if (!t) bad('Chọn doanh nghiệp.');
    const f = await db.prepare("SELECT id, name, status FROM kt_firms WHERE id = ?").bind(cur ? cur.firm_id : +b.firm_id || 0).first(); if (!f) bad('Chọn đơn vị kế toán.');
    if (!id && f.status !== 'Active') bad('Đơn vị kế toán đang bị khóa.');
    if (!DATE.test(b.from_date || '') || isNaN(Date.parse(b.from_date))) bad('Chọn ngày bắt đầu soát.');
    const v = [b.auto_send ? 1 : 0, b.from_date, int(b.sla_h, 'Hạn trả lời thường (giờ làm việc)', 1, 80), int(b.urgent_h, 'Hạn trả lời gấp (giờ làm việc)', 1, 40)];
    const checked = await emit('linkCheck', { ...c, link: cur });
    let link = cur;
    if (id) await db.prepare('UPDATE kt_links SET auto_send = ?, from_date = ?, sla_h = ?, urgent_h = ? WHERE id = ?').bind(...v, id).run();
    else {
      const r = await db.prepare(`INSERT INTO kt_links (firm_id, tenant_id, auto_send, from_date, sla_h, urgent_h, created_by) SELECT ?, ?, ?, ?, ?, ?, ?
        WHERE NOT EXISTS (SELECT 1 FROM kt_links WHERE tenant_id = ? AND status <> 'Ended')`).bind(f.id, tid, ...v, by(c), tid).run();
      if (!r.meta.changes) bad('Doanh nghiệp này đang có liên kết. Kết thúc liên kết cũ trước.', 409);
      link = { id: r.meta.last_row_id };
    }
    for (const save of checked) await save(link.id);
    await log(db, { firm: f.id, tenant: tid, actor: by(c), action: id ? 'Sửa liên kết' : 'Tạo liên kết', detail: `${f.name} và ${t.name}. Soát từ ${v[1].split('-').reverse().join('/')}, ${v[0] ? 'tự gửi khi ghi sổ' : 'doanh nghiệp bấm gửi'}, trả lời ${v[2]} giờ, gấp ${v[3]} giờ` });
    if (!id) tell(c, tid, 'Đã liên kết với ' + f.name, 'Đơn vị kế toán chỉ xem được bộ chứng từ bạn gửi soát.', 'ketoan', 'settings,post');
    return { ok: true, id: link.id };
  },
  /** Liên kết nhiều doanh nghiệp với một đơn vị, chung điều khoản. Hai ô xác nhận phải đánh dấu cho từng doanh nghiệp. */
  'POST lien-ket-nhieu': async (c) => {
    needSuper(c.context, 'ketoan'); const { items, ...chung } = c.b, L = Array.isArray(items) ? items : []; if (!L.length || L.length > 50) bad('Chọn từ 1 đến 50 doanh nghiệp mỗi lần.'); if (new Set(L.map((x) => x && +x.tenant_id)).size !== L.length) bad('Có doanh nghiệp được chọn hai lần.');
    if (L.some((x) => !x || x.agreed !== true || x.consent !== true)) bad('Đánh dấu đủ hai ô xác nhận cho từng doanh nghiệp.');
    const xong = [], loi = [];
    for (const x of L) try { const r = await superApi['POST lien-ket']({ ...c, b: { ...chung, id: undefined, tenant_id: x.tenant_id, agreed: true, consent: true } }); xong.push({ tenant_id: +x.tenant_id, id: r.id }); } catch (e) { if (!(e instanceof HttpErr)) throw e; loi.push({ tenant_id: +x.tenant_id, message: e.message }); }
    if (!xong.length) bad(loi[0].message, 409); return { ok: true, xong, loi };
  },
  'POST lien-ket-trang-thai': async (c) => {
    const { b, db } = c, l = await db.prepare("SELECT l.*, f.name AS firm FROM kt_links l JOIN kt_firms f ON f.id = l.firm_id WHERE l.id = ? AND l.status <> 'Ended'").bind(+b.id || 0).first();
    needSuper(c.context, 'ketoan'); if (!l) bad('Không tìm thấy liên kết.', 404); needSuper(c.context, 'ketoan', l.tenant_id);
    if (!['Active', 'Paused', 'Ended'].includes(b.status)) bad('Trạng thái không hợp lệ.');
    if (b.status === l.status) return { ok: true };
    const r = await db.prepare("UPDATE kt_links SET status = ?, ended_at = CASE WHEN ? = 'Ended' THEN datetime('now') END WHERE id = ? AND status = ?").bind(b.status, b.status, l.id, l.status).run();
    if (!r.meta.changes) bad('Người khác vừa đổi liên kết này. Tải lại trang.', 409);
    const what = { Active: 'Mở lại liên kết', Paused: 'Tạm dừng liên kết', Ended: 'Kết thúc liên kết' }[b.status];
    await log(db, { firm: l.firm_id, tenant: l.tenant_id, actor: by(c), action: what, detail: l.firm + (b.reason ? '. ' + text(b.reason, 300, 'lý do') : '') });
    tell(c, l.tenant_id, what + ' với ' + l.firm, b.status === 'Active' ? '' : 'Đơn vị kế toán không còn xem được chứng từ của bạn.', 'ketoan', 'settings,post');
    return { ok: true };
  },
  /** dry: chỉ xem trước. preset hoặc set; from: ngày hiệu lực; consent: khách đã đồng ý bằng văn bản cho áp dụng sớm. */
  'POST cong-tac': async (c) => {
    const { b, db } = c, ids = [...new Set((Array.isArray(b.tenants) ? b.tenants : []).map(Number))].filter(Number.isInteger).slice(0, 200); if (!ids.length) bad('Chọn doanh nghiệp.');
    const preset = b.preset && Object.hasOwn(BO_MAU, b.preset) ? BO_MAU[b.preset] : null; if (!preset && (!b.set || typeof b.set !== 'object')) bad('Chọn bộ thiết lập.');
    for (const [k, v] of Object.entries(b.set || {})) if (!Object.hasOwn(NHOM, k) || !Object.hasOwn(NHOM[k].v, v)) bad('Giá trị công tắc không hợp lệ.');
    const today = vnDay(), from = b.from || today; if (!DATE.test(from) || from < today) bad('Ngày hiệu lực phải từ hôm nay trở đi.');
    const out = [];
    for (const id of ids) {
      if (!superSees(c.me, id)) bad('Không tìm thấy doanh nghiệp.', 404);
      const t = await db.prepare('SELECT id, name, created_at FROM tenants WHERE id = ?').bind(id).first(); if (!t) bad('Không tìm thấy doanh nghiệp.', 404);
      const raw = await rawCfg(db, id), now = cfgOf(raw), next = clean({ ...now, ...(preset ? preset.set : {}), ...(b.set || {}) }), d = diff(now, next);
      const warn = [];
      if (needsNotice(now, next) && from < addDays(today, BAO_TRUOC) && String(t.created_at).slice(0, 10) <= addDays(today, -BAO_TRUOC) && b.consent !== true) warn.push(`Bật thu phí hoặc chỉ xem cho khách đang chạy phải báo trước ít nhất ${BAO_TRUOC} ngày (từ ${addDays(today, BAO_TRUOC).split('-').reverse().join('/')}), trừ khi khách đã đồng ý bằng văn bản.`);
      const info = []; if (next.kt === 'bat' && !(await linkOfTenant(db, id))) info.push('Chưa có liên kết với đơn vị kế toán nên khách chưa thấy gì.');
      out.push({ id, name: t.name, diff: d, warn, info, raw, now, next });
    }
    const perms = new Set(out.flatMap((o) => o.diff.map((x) => NHOM[x.k].perm))); for (const p of perms) needSuper(c.context, p);
    if (!perms.size) needSuper(c.context, 'ketoan');
    if (ids.length > 1 && out.some((o) => needsNotice(o.now, o.next))) owner(c);
    const view = out.map(({ raw, now, next, ...x }) => x);
    if (b.dry) return { items: view, from };
    const w = out.find((o) => o.warn.length); if (w) bad(w.name + ': ' + w.warn[0]);
    for (const o of out) {
      const p = parse(o.raw); if (!o.diff.length && !p.next) continue;
      const prev = { set: clean(o.now), next: o.now.soon ? p.next : null };
      await saveCfg(db, o.id, o.raw, from > today ? { set: clean(o.now), next: o.diff.length ? { from, set: o.next } : null, prev, mo: p.mo } : { set: o.next, prev, mo: p.mo }, by(c));
      await log(db, { tenant: o.id, actor: by(c), action: from > today ? 'Hẹn đổi công tắc từ ' + from.split('-').reverse().join('/') : 'Đổi công tắc', detail: diffText(o.now, o.next) + (b.consent === true ? '. Khách đã đồng ý bằng văn bản' : '') });
      if (needsNotice(o.now, o.next)) tell(c, o.id, 'Thay đổi dịch vụ từ ' + from.split('-').reverse().join('/'), o.diff.map((x) => x.l + ': ' + x.b).join('; '), 'ketoan/goi', 'settings');
    }
    return { ok: true, items: view, from };
  },
  'POST tra-ve': async (c) => {
    const id = +c.b.tenant || 0; needSuper(c.context, 'ketoan', id);
    const raw = await rawCfg(c.db, id), p = parse(raw); if (!p.prev) bad('Chưa có lần đổi nào để trả về.');
    const now = cfgOf(raw), back = clean(p.prev.set); for (const x of diff(now, back)) needSuper(c.context, NHOM[x.k].perm);
    if (needsNotice(now, back) && !p.prev.next) needSuper(c.context, 'phi');
    await saveCfg(c.db, id, raw, { set: back, next: p.prev.next || null, prev: { set: clean(now), next: now.soon ? p.next : null }, mo: p.mo }, by(c));
    await log(c.db, { tenant: id, actor: by(c), action: 'Trả công tắc về trước đó', detail: diffText(now, back) });
    return { ok: true };
  },
  // Cầu dao chung: đổi tên dòng thiết lập nên mọi chỗ đọc đều thấy "chưa bật", dữ liệu giữ nguyên.
  'POST cau-dao': async (c) => {
    owner(c); const off = c.b.off === true, [a, z] = off ? ['ketoan', 'ketoan-tat'] : ['ketoan-tat', 'ketoan'];
    const r = await c.db.batch([c.db.prepare('UPDATE OR REPLACE tenant_integrations SET kind = ? WHERE kind = ?').bind(z, a), logStmt(c.db, { actor: by(c), action: off ? 'Tắt toàn bộ cổng kế toán' : 'Bật lại cổng kế toán' })]);
    return { ok: true, n: r[0].meta.changes };
  },
};

const firmApi = {
  'GET toi': async (c) => {
    const { hash, sup, mine, quyen, ...me } = c.me; if (quyen) me.quyen = [...quyen]; if (me.mustChange) return { me, links: [] };
    const links = await linksOfFirm(c.db, c.me);
    return { me, links: links.map((l) => ({ id: l.id, code: l.t_code, name: l.t_name, from: l.from_date, auto: !!l.auto_send, sla_h: l.sla_h, urgent_h: l.urgent_h })), extra: Object.assign({}, ...(await emit('firmMe', { ...c, links }))) };
  },
};
const tenantApi = {
  'GET toi': async (c) => {
    const l = scopeOf(c.me.perms).wide && cfgOf(c.me.kt).kt === 'bat' ? await linkOfTenant(c.db, c.me.tid) : null;
    return { link: l && { firm: l.firm_name, status: l.live ? 'Active' : 'Paused', from: l.from_date, auto: !!l.auto_send, sla_h: l.sla_h, urgent_h: l.urgent_h }, dem: l ? Object.assign({}, ...(await emit('tenantMe', { ...c, link: l }))) : {} };
  },
};
export default { key: 'nen', super: superApi, firm: firmApi, tenant: tenantApi };
