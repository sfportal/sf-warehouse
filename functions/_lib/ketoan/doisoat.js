// Phần 7: đối soát theo tháng. Doanh nghiệp và đơn vị kế toán xem cùng một bảng số, chia theo mua vào, chi phí, bán trong nước, xuất khẩu, thuế, hồ sơ công ty.
// Số chỉ tính trên các bộ đã gửi soát. Phiếu chưa gửi: kế toán chỉ biết còn bao nhiêu phiếu. Giấy tờ công ty: chỉ thấy giấy doanh nghiệp đã chia.
import { bizType, isTrade } from '../docreq.js';
import { readState } from '../store.js';
import { IN, bad, firmLink, idsJson, linksOfFirm, locLinks, log, myLink, need, tell, text, writer } from './chung.js';
import { emit, on } from './hub.js';
import { CAT_LABEL, LOAI, canSend, checks, dau, findDoc, isExport, lineAmount, partyOf, vatNoOf } from './kiem.js';
import { nextMonth, vnDay, vnMonth } from './lich.js';
import { sync, syncAll } from './soat.js';

export const MUC = { mua: 'Mua vào', chi: 'Chi phí mua vào', ban: 'Bán trong nước', xk: 'Xuất khẩu', thue: 'Thuế', cty: 'Hồ sơ công ty' };
const HANG = ['mua', 'chi', 'ban', 'xk'], muc = (kind, ex) => (kind === 'receipts' ? 'mua' : kind === 'costs' ? 'chi' : ex ? 'xk' : 'ban');
/** Câu ngắn cho từng loại lệch, gom nhiều bộ vào một dòng. */
const LECH = { gia: 'Dòng hàng thiếu đơn giá hoặc số lượng', cccd: 'Căn cước người bán chưa đủ 12 số', bk: 'Chưa có số bảng kê mua hàng', hd: 'Chưa ghi số hóa đơn', giay: 'Chưa đính kèm hóa đơn hoặc bảng kê', tienmat: 'Mua từ 5 triệu đồng một ngày có trả tiền mặt',
  tradu: 'Đã trả nhiều hơn tiền hàng', unc: 'Chưa đính kèm giấy chuyển tiền hoặc phiếu chi', cont: 'Chưa có số container', mst: 'Khách chưa có mã số thuế hoặc căn cước', ts0: 'Bán trong nước nhưng mặt hàng đang ghi thuế suất 0%', ...Object.fromEntries(['commercial', 'customs', 'bol', 'phyto'].map((c) => [c, 'Chưa đính kèm ' + CAT_LABEL[c].toLowerCase()])) };
const VE_THUE = ['hd', 'bk', 'cccd', 'mst', 'tienmat', 'ts0'];
/** Tên giấy tờ của doanh nghiệp, giữ đồng bộ với CAT trong public/app/dossier.js (nơi gắn = company). */
export const GIAY = { dkkd: 'Đăng ký doanh nghiệp, hợp tác xã', attp: 'Chứng nhận đủ điều kiện an toàn thực phẩm', gmp: 'Chứng nhận GMP thực phẩm bảo vệ sức khỏe', csdg: 'Mã số cơ sở đóng gói', nuocxk: 'Đăng ký doanh nghiệp với nước nhập khẩu', pccc: 'Hồ sơ phòng cháy chữa cháy', moitruong: 'Giấy phép hoặc đăng ký môi trường', nuoc: 'Phiếu kiểm nghiệm nước sản xuất', suckhoe: 'Khám sức khỏe, tập huấn an toàn thực phẩm', nhanhieu: 'Đăng ký nhãn hiệu', thue: 'Hợp đồng thuê đất, nhà xưởng, kho', bvtv: 'Đủ điều kiện buôn bán thuốc bảo vệ thực vật' };
const NGANH = { fresh: 'Nông sản tươi', input: 'Vật tư nông nghiệp', fmcg: 'Hàng tiêu dùng' };

/* ---- Thuế suất trên hóa đơn bán ra. Giữ đồng bộ với vatAt, isOrg, rateOf trong public/app/taxrule.js (có kiểm tra so hai bên). ---- */
const HET_8 = '2026-12-31', LEGAL = /^(c[oô]ng\s*ty|cty|htx|h[ợo]p\s*t[áa]c\s*x[ãa]|li[êe]n\s*hi[ệe]p|dntn|doanh\s*nghi[ệe]p|chi\s*nh[áa]nh|t[ổo]ng\s*c[ôo]ng\s*ty|si[êe]u\s*th[ịi])(?=\s|$)/i;
const vatAt = (p, date) => { const v = String((p || {}).vat || ''); if (!p || p.ptype === 'Phân bón' || p.ptype === 'Thuốc bảo vệ thực vật') return v; if (v === '8%' && date > HET_8) return '10%'; if (v === '10%' && date <= HET_8 && p.vatFrom && p.vatFrom > date) return '8%'; return v; };
const isOrg = (c) => !!c && (/^\d{10}(-\d{3})?$/.test(String(c.tax || '').trim()) || LEGAL.test(String(c.name || '').trim()));
export function thueSuat(state, d, l, ex = isExport(state, 'outbounds', d)) {
  if (ex) return '0%'; const v = vatAt((state.products || []).find((x) => x.id === l.productId), d.date);
  return !isTrade(state) && (v === '5%' || v === 'KKKNT' || !v) ? (isOrg(partyOf(state, 'outbounds', d)) ? 'KKKNT' : '5%') : v || '?';
}

/** Tháng mở sẵn: mười ngày đầu tháng là lúc làm số tháng trước, trừ khi liên kết mới bắt đầu tháng này. */
const kyMac = (from) => { const nay = vnMonth(), truoc = nextMonth(nay, -1); return +vnDay().slice(8) <= 10 && (!from || from.slice(0, 7) <= truoc) ? truoc : nay; };
const kyOf = (v, from) => { const s = String(v || kyMac(from)); if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(s)) bad('Chọn tháng cần xem.'); return s; };
/** Dữ liệu thu gọn cho checks(): chỉ phiếu mua cùng người bán cùng ngày và phiếu chi có liên quan, để tháng nhiều phiếu không phải quét lại từ đầu mỗi bộ. */
function thuGon(state) {
  const ngay = new Map(), tra = new Map(), them = (m, k, x) => { if (!m.has(k)) m.set(k, []); m.get(k).push(x); };
  for (const d of state.docs.receipts || []) if (d) them(ngay, d.supplierId + '|' + d.date, d);
  for (const p of state.payments || []) if (p) { them(tra, p.partyId + '|' + p.date, p); for (const id of p.docIds || []) them(tra, id, p); }
  return (d) => ({ ...state, docs: { receipts: ngay.get(d.supplierId + '|' + d.date) || [] }, payments: [...new Set([...(tra.get(d.supplierId + '|' + d.date) || []), ...(tra.get(d.id) || [])])] });
}

/** Tình trạng một mục: khop | lech | doi (số liệu đã đổi) | khong (không phát sinh) | chua. */
const stOf = (m, kq) => (kq && !kq.doi ? kq.status : m.trong ? 'khong' : kq ? 'doi' : 'chua'), daXong = (L) => L.every((x) => x.st === 'khop' || x.st === 'khong');

/** Bảng đối soát của một liên kết trong một tháng. ben: 'dn' thấy mọi giấy công ty để chọn chia, 'kt' chỉ thấy giấy đã chia. */
export async function bang(db, l, ky, ben) {
  if (l.live) await sync(db, l);
  const [rv, ck, pp, fs] = await db.batch([
    db.prepare("SELECT id, doc_kind, doc_id, doc_no, amount, is_export, flow, status, gone FROM kt_reviews WHERE link_id = ? AND status <> 'huy' AND doc_date >= ? AND doc_date < ? ORDER BY doc_date, id").bind(l.id, ky + '-01', nextMonth(ky) + '-01'),
    db.prepare('SELECT part, status, note, mark, done_by, done_at FROM kt_checks WHERE link_id = ? AND period = ?').bind(l.id, ky),
    db.prepare('SELECT paper_id FROM kt_papers WHERE link_id = ?').bind(l.id),
    db.prepare("SELECT id, name, mime, doc_kind AS k, doc_id AS d, COALESCE(category, 'other') AS category FROM attachments WHERE tenant_id = ? AND doc_kind IN ('receipts', 'costs', 'outbounds', 'dossiers')").bind(l.tenant_id),
  ]);
  const { state } = await readState(db, l.tenant_id), gon = thuGon(state), F = new Map(), G = Object.fromEntries(HANG.map((k) => [k, { n: 0, amount: 0, chua: 0, ke_toan: 0, doanh_nghiep: 0, da_soat: 0, L: new Map() }])), T = new Map();
  for (const f of fs.results) { const k = f.k + '|' + f.d; if (!F.has(k)) F.set(k, []); F.get(k).push(f); }
  const ra = new Map(), da = new Set(), ghi = (M, k, r) => { if (!M.has(k)) M.set(k, []); M.get(k).push({ id: r.id, kind: r.doc_kind, doc: r.doc_id, no: r.doc_no }); }; let vao = 0;
  for (const r of rv.results) {
    const d = findDoc(state, r.doc_kind, r.doc_id); da.add(r.doc_kind + '|' + r.doc_id); if (!d || r.gone) continue;
    const g = G[muc(r.doc_kind, r.is_export)], sai = r.status === 'da_soat' ? [] : checks(gon(d), r.doc_kind, d, F.get(r.doc_kind + '|' + r.doc_id) || [], r.flow === 'truoc').filter((x) => !x.ok).map((x) => x.k);
    g.n++; g.amount += r.amount; g[r.status]++;
    if (d.status === 'POSTED' && r.doc_kind === 'costs') vao += (d.lines || []).filter((x) => x.type === 'vat').reduce((s, x) => s + lineAmount('costs', x), 0);
    if (d.status === 'POSTED' && r.doc_kind === 'outbounds') for (const x of d.lines || []) { const ts = thueSuat(state, d, x, !!r.is_export); ra.set(ts, (ra.get(ts) || 0) + lineAmount('outbounds', x)); if (ts === '0%' && !r.is_export && r.status !== 'da_soat' && !sai.includes('ts0')) sai.push('ts0'); }
    for (const k of sai) { ghi(g.L, k, r); if (VE_THUE.includes(k)) ghi(T, k, r); }
  }
  for (const k of Object.keys(LOAI)) for (const d of state.docs[k] || []) if (d && d.status === 'POSTED' && String(d.date).startsWith(ky) && d.date >= l.from_date && canSend(k, d) && !da.has(k + '|' + d.id)) G[muc(k, isExport(state, k, d))].chua++;
  const lech = (M) => [...M].map(([k, L]) => ({ t: LECH[k] || k, n: L.length, docs: L.slice(0, 20) })).sort((a, b) => b.n - a.n);
  const hang = [...ra].map(([ts, base]) => ({ ts, base: Math.round(base), vat: Math.round((base * (parseFloat(ts) || 0)) / 100) })).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const p = (state.settings || {}).printInfo || {}, chia = new Set(pp.results.map((x) => x.paper_id)), own = new Map((((state.settings || {}).dossierCat || {}).add || []).map((x) => [x.k, x.l]));
  const info = [['Tên', p.name || l.t_name], ['Mã số thuế', p.tax], ['Địa chỉ', p.address], ['Điện thoại', p.phone], ['Người đại diện', p.director], ['Kế toán', p.accountant], ['Ngành', NGANH[bizType(state)]]].map(([k, v]) => [k, String(v || '')]);
  const giay = (state.dossiers || []).filter((x) => x && x.scope === 'company' && !x.replaced && !x.na && (ben === 'dn' || chia.has(x.id)))
    .map((x) => ({ id: x.id, t: GIAY[x.type] || own.get(x.type) || 'Giấy tờ khác', no: x.no || '', issued: x.issued || '', expires: x.expires || '', chia: chia.has(x.id), tep: (F.get('dossiers|' + x.id) || []).map((f) => ({ id: f.id, name: f.name, mime: f.mime })) }));
  const thue = { ra: hang, raVat: hang.reduce((s, x) => s + x.vat, 0), vao: Math.round(vao), hd: rv.results.filter((r) => r.doc_kind === 'outbounds' && !r.gone).reduce((s, r) => { const d = findDoc(state, r.doc_kind, r.doc_id); return s + (d && vatNoOf(d) ? 1 : 0); }, 0) };
  const mark = { ...Object.fromEntries(HANG.map((k) => [k, dau([G[k].n, G[k].amount, G[k].chua].join('|'))])), thue: dau(JSON.stringify([hang, thue.vao])), cty: dau(JSON.stringify([info, giay.filter((x) => x.chia).map((x) => [x.id, x.no, x.expires, x.tep.map((f) => f.id)])])) };
  const C = new Map(ck.results.map((x) => [x.part, x])), kq = (k) => { const x = C.get(k); return { mark: mark[k], kq: x ? { status: x.status, note: x.note || '', by: x.done_by, at: x.done_at, doi: x.mark !== mark[k] } : null }; };
  const them = (m) => ({ ...m, trong: HANG.includes(m.k) ? !m.n && !m.chua : m.k === 'thue' && !m.ra.length && !m.vao });
  return { ky, from: l.from_date, muc: [...HANG.map((k) => { const { L, ...g } = G[k]; return { k, l: MUC[k], ...g, lech: lech(L), ...kq(k) }; }), { k: 'thue', l: MUC.thue, ...thue, lech: lech(T), ...kq('thue') }, { k: 'cty', l: MUC.cty, info, giay, lech: [], ...kq('cty') }].map(them).map((m) => ({ ...m, st: stOf(m, m.kq) })) };
}

const TINH = 20, BAN = 'v1'; // mỗi lần gọi tính lại tối đa 20 khách có thay đổi; đổi cách tính thì tăng BAN
/** Tình trạng sáu mục của nhiều khách. Số của khách không đổi lấy từ kt_totals, chỉ tính lại khách có thay đổi. con: số khách chưa tính kịp. */
async function tongKy(db, links, ky) {
  const L = links.filter((l) => l.from_date.slice(0, 7) <= ky), M = new Map(); if (!L.length) return { M, con: 0 }; const J = idsJson(L), den = nextMonth(ky) + '-01';
  const doc = async () => { const [r, k] = await db.batch([
    db.prepare(`SELECT l.id, t.mark, t.data, (SELECT mark FROM kt_sync WHERE link_id = l.id) || '|' || (SELECT COUNT(*) || ':' || COALESCE(SUM(v), 0) FROM kt_reviews WHERE link_id = l.id AND status <> 'huy' AND doc_date >= ?1 AND doc_date < ?2) || '|' || (SELECT COUNT(*) || ':' || COALESCE(MAX(shared_at), '') FROM kt_papers WHERE link_id = l.id) AS moi
      FROM kt_links l LEFT JOIN kt_totals t ON t.link_id = l.id AND t.period = ?3 WHERE l.id IN (SELECT value FROM json_each(?4))`).bind(ky + '-01', den, ky, J),
    db.prepare(`SELECT link_id, part, status, mark FROM kt_checks WHERE period = ? AND link_id IN ${IN}`).bind(ky, J)]); return [r.results, k.results]; };
  let [R, C] = await doc(); const by = new Map(L.map((l) => [l.id, l])), cu = R.filter((r) => r.mark !== BAN + r.moi), lam = cu.slice(0, TINH); let xong = 0;
  for (let i = 0; i < lam.length; i += 5) for (const x of await Promise.allSettled(lam.slice(i, i + 5).map(async (r) => {
    const b = await bang(db, by.get(r.id), ky, 'kt'), data = JSON.stringify({ tax: (b.muc.find((m) => m.k === 'cty').info.find((v) => v[0] === 'Mã số thuế') || [])[1] || '', m: b.muc.map((m) => ({ k: m.k, mark: m.mark, trong: m.trong ? 1 : 0, n: m.n || 0, chua: m.chua || 0, lech: m.lech.length })) });
    await db.prepare('INSERT INTO kt_totals (link_id, period, mark, data) VALUES (?, ?, ?, ?) ON CONFLICT (link_id, period) DO UPDATE SET mark = excluded.mark, data = excluded.data').bind(r.id, ky, BAN + r.moi, data).run();
  }))) { if (x.status === 'fulfilled') xong++; else console.error('ketoan tongKy', x.reason); }
  if (lam.length) [R, C] = await doc();
  for (const r of R) if (r.data) { const d = JSON.parse(r.data), ds = d.m.map(({ mark, ...m }) => { const k = C.find((x) => x.link_id === r.id && x.part === m.k); return { ...m, st: stOf(m, k && { status: k.status, doi: k.mark !== mark }) }; }); M.set(r.id, { tax: d.tax, ds, xong: daXong(ds) }); }
  return { M, con: cu.length - xong };
}

const firm = {
  'GET doi-soat': async (c) => {
    const links = (await linksOfFirm(c.db, c.me)).map((l) => ({ id: l.id, name: l.t_name, from: l.from_date })); if (!links.length) return { links, muc: [] };
    const l = await firmLink(c.db, c.me, c.q.get('lk') || links[0].id); return { links, lk: l.id, ...(await bang(c.db, l, kyOf(c.q.get('ky'), l.from_date), 'kt')) };
  },
  /** Bảng tổng: mọi khách theo sáu mục của một tháng. */
  'GET doi-soat-tong': async (c) => {
    const links = await locLinks(c, await linksOfFirm(c.db, c.me)), ky = kyOf(c.q.get('ky')), cho = await syncAll(c.db, links), { M, con } = await tongKy(c.db, links, ky);
    return { ky, muc: MUC, con: Math.max(cho, con), items: links.map((l) => ({ id: l.id, name: l.t_name, code: l.t_code, ...(M.get(l.id) || {}) })) };
  },
  /** Ghi kết quả đối chiếu một mục. status rỗng: bỏ kết quả đã ghi. */
  'POST doi-soat': async (c) => {
    need(c, 'doisoat'); const { b, db } = c, l = await firmLink(db, c.me, b.lk), ky = kyOf(b.ky || ' '), st = b.status; if (!Object.hasOwn(MUC, String(b.muc))) bad('Mục đối soát không hợp lệ.'); if (!['khop', 'lech', ''].includes(st)) bad('Kết quả đối soát không hợp lệ.');
    if (!st) { await db.prepare('DELETE FROM kt_checks WHERE link_id = ? AND period = ? AND part = ?').bind(l.id, ky, b.muc).run(); return { ok: true }; }
    const note = text(b.note, 1000, 'chỗ lệch', st === 'lech'), B = await bang(db, l, ky, 'kt'), m = B.muc.find((x) => x.k === b.muc); if (m.mark !== b.mark) bad('Số liệu mục này vừa thay đổi. Xem lại rồi bấm lần nữa.', 409);
    if (st === 'khop' && m.trong) bad('Tháng này mục này không phát sinh nên không cần xác nhận.', 409);
    const cho = (m.ke_toan || 0) + (m.doanh_nghiep || 0), con = [m.chua && `${m.chua} phiếu chưa gửi soát`, cho && `${cho} bộ chưa soát xong`, m.lech.length && `${m.lech.length} loại lệch máy tìm thấy`].filter(Boolean);
    if (st === 'khop' && con.length && b.confirm !== true) return Response.json({ code: 'CONFIRM', message: `Còn ${con.join(', ')}. Bấm lần nữa nếu vẫn xác nhận khớp.` }, { status: 409 });
    await db.prepare("INSERT INTO kt_checks (link_id, period, part, status, note, mark, done_by) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (link_id, period, part) DO UPDATE SET status = excluded.status, note = excluded.note, mark = excluded.mark, done_by = excluded.done_by, done_at = datetime('now')").bind(l.id, ky, b.muc, st, note, m.mark, c.me.name).run();
    const thang = ky.split('-').reverse().join('/'), trang = b.muc === 'thue' ? 'ketoan/thue' : b.muc === 'cty' ? 'ketoan/cty' : 'ketoan';
    if (st === 'lech') tell(c, l.tenant_id, `Đối soát tháng ${thang}: ${MUC[b.muc]} còn lệch`, note, trang);
    else if (daXong(B.muc.filter((x) => x.k !== b.muc)) && m.st !== 'khop') tell(c, l.tenant_id, `Kế toán đã đối chiếu xong tháng ${thang}`, 'Không còn mục nào lệch.', 'ketoan');
    return { ok: true };
  },
  'GET tep-cong-ty': async (c) => {
    if (c.request.headers.get('X-SF-Xem') !== '1') bad('Tệp chỉ xem được trong cổng kế toán.', 403);
    const l = await firmLink(c.db, c.me, c.q.get('lk')), f = await c.db.prepare("SELECT a.id, a.doc_id, a.mime, a.data FROM attachments a JOIN kt_papers p ON p.paper_id = a.doc_id AND p.link_id = ? WHERE a.id = ? AND a.tenant_id = ? AND a.doc_kind = 'dossiers'").bind(l.id, +c.arg || 0, l.tenant_id).first();
    const g = f && ((await readState(c.db, l.tenant_id)).state.dossiers || []).find((x) => x && x.id === f.doc_id); if (!g || g.scope !== 'company') bad('Không tìm thấy tệp.', 404);
    await emit('viewed', { c, tid: l.tenant_id, side: 'kt', who: c.me.email, file: f.id });
    return new Response(f.data instanceof ArrayBuffer ? f.data : new Uint8Array(f.data), { headers: { 'Content-Type': f.mime, 'Content-Disposition': 'inline', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" } });
  },
};
const tenant = {
  'GET doi-soat': async (c) => { const l = await myLink(c); return bang(c.db, l, kyOf(c.q.get('ky'), l.from_date), 'dn'); },
  /** Chia hoặc thôi chia một giấy tờ của công ty cho đơn vị kế toán xem. Thôi chia là mất quyền xem ngay. */
  'POST chia-giay': async (c) => {
    writer(c); const l = await myLink(c, true), id = String(c.b.id || ''), g = ((await readState(c.db, c.me.tid)).state.dossiers || []).find((x) => x && x.id === id && x.scope === 'company'); if (!g) bad('Không tìm thấy giấy tờ này.', 404);
    await (c.b.on === true ? c.db.prepare('INSERT INTO kt_papers (link_id, paper_id, shared_by) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(l.id, id, c.me.user.name) : c.db.prepare('DELETE FROM kt_papers WHERE link_id = ? AND paper_id = ?').bind(l.id, id)).run();
    await log(c.db, { firm: l.firm_id, tenant: l.tenant_id, actor: c.me.account.email, action: c.b.on === true ? 'Chia giấy tờ cho kế toán' : 'Thôi chia giấy tờ', detail: (GIAY[g.type] || 'Giấy tờ khác') + (g.no ? ', số ' + g.no : '') });
  },
};
on('tenantMe', async ({ link }) => ({ ds: 1, ky: kyMac(link.from_date) }));
/** Cột đối soát của trang Khách hàng. */
on('khach', async (o) => { o.ky = kyOf(o.ky); const { M, con } = await tongKy(o.db, o.links, o.ky); o.con = Math.max(o.con, con); return new Map([...M].map(([id, x]) => [id, { ...x, ds: x.ds.map((m) => m.st) }])); });
export default { key: 'doisoat', firm, tenant };
