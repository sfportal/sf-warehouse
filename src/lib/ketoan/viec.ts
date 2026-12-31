// Thẻ Bàn việc: hàng chờ theo hạn và màn hình soát từng bộ.
import { $, call, chon, doiChu, due, esc, fd, fm, khachList, lam, Loi, ME, nguoiList, nhieuNguoi, send, toast, trangHtml, when, type Any, type Tab } from './chung';
type Nhac = { rule: string; cat: string; body: string; level: 'phai' | 'nen' };
const TT: [string, string][] = [['ke_toan', 'Cần soát'], ['doanh_nghiep', 'Chờ doanh nghiệp'], ['da_soat', 'Đã soát'], ['tat_ca', 'Tất cả']];
const KIND: Any = { receipts: 'Mua vào', costs: 'Chi phí', outbounds: 'Bán ra' }, REDO: Any = { sua: 'Soát lại, phiếu đã sửa', sau: 'Soát lại sau ghi sổ', tra_loi: 'Doanh nghiệp đã trả lời' };
const NHOM = ['invoice', 'vat', 'cash', 'contract', 'delivery', 'commercial', 'customs', 'bol', 'phyto', 'other'];
const LOAI: [string, string][] = [['', 'Tất cả loại'], ['mua', 'Mua vào'], ['chi', 'Chi phí mua vào'], ['ban', 'Bán trong nước'], ['xk', 'Xuất khẩu']], loai = (r: Any) => (r.doc_kind === 'receipts' ? 'mua' : r.doc_kind === 'costs' ? 'chi' : r.is_export ? 'xk' : 'ban');
let tt = 'ke_toan', kh = '', lo = '', ng = '', q = '', trang = 1, lan = 0, D: Any = { items: [], counts: {} }, B: Any | null = null, nhac: Nhac[] = [], fi = 0, zoom = 1, xacnhan = false, root: HTMLElement, mark = '';
const nhap = new Map<string, Nhac[]>(); // nhắc đang soạn của từng bộ, mở bộ khác rồi quay lại vẫn còn
/** Trả về true nếu danh sách đổi. Lần tải cũ về sau lần mới thì bỏ. */
const load = async () => { const n = ++lan, p = new URLSearchParams({ tt, trang: String(trang), ...(kh && { lk: kh }), ...(lo && { loai: lo }), ...(ng && { nguoi: ng }), ...(q && { q }) }), d = await call('viec?' + p); if (n !== lan) return false; D = d; trang = d.trang; const s = JSON.stringify(D), moi = s !== mark; mark = s; return moi; };
const han = (r: Any) => r.gone ? '<span class="pill">Phiếu đã hủy</span>' : r.status === 'da_soat' ? `<span class="muted">${tt === 'tat_ca' ? 'Đã soát ' : ''}${esc(when(r.approved_at))}</span>` : `${tt === 'tat_ca' && r.status === 'doanh_nghiep' ? '<span class="pill">Chờ khách</span>' : ''}${due(r.due_at, r.flow === 'truoc' && r.depart_at ? 'Xe chạy' : 'Hạn')}`;
const row = (r: Any) => `<a class="k-row${B?.bo.id === r.id ? ' on' : ''}" href="#viec/${r.id}"><span class="k-l">${han(r)}${r.flow === 'truoc' ? '<span class="pill warn">Trước xe chạy</span>' : ''}</span><b>${esc(r.doc_no)}${ME.links.length > 1 ? ' · ' + esc(r.tenant) : ''}</b><span class="muted">${KIND[r.doc_kind]}${r.is_export ? ' xuất khẩu' : ''}, ${esc(r.party || '')}, ${fm(r.amount)} đ</span>${REDO[r.redo] ? `<span class="k-redo">${REDO[r.redo]}</span>` : ''}</a>`;
/** Khung lọc chỉ dựng khi vào trang; danh sách bên dưới vẽ lại mà không mất con trỏ ở ô tìm. */
function khung() {
  $('k-list').innerHTML = `<div class="k-tt" role="tablist" id="k-tt"></div><input class="input" type="search" id="k-q" placeholder="Tìm số phiếu, đối tác" aria-label="Tìm số phiếu hoặc đối tác" value="${esc(q)}">
    ${ME.links.length > 1 ? chon('k-kh', 'Lọc theo khách', khachList(), kh) : ''}${nhieuNguoi() ? chon('k-ng', 'Lọc theo người phụ trách', nguoiList(), ng) : ''}${chon('k-lo', 'Lọc theo loại', LOAI, lo)}<div id="k-ds" class="k-dsv"></div>`; list();
}
function list() {
  const sum = Object.values(D.counts as Record<string, number>).reduce((a, b) => a + b, 0), loc = !!(kh || lo || ng || q);
  $('k-tt').innerHTML = TT.map(([k, l]) => `<button type="button" role="tab" aria-selected="${k === tt}" data-tt="${k}">${l} ${fm(k === 'tat_ca' ? sum : D.counts[k] || 0)}</button>`).join('');
  $('k-ds').innerHTML = (D.items.map(row).join('') || `<p class="empty">${loc ? 'Không có bộ nào khớp với bộ lọc.' : tt === 'ke_toan' ? 'Không còn bộ nào cần soát.' : 'Chưa có bộ nào ở mục này.'}${loc ? ' <button type="button" class="btn sm" data-bo-loc>Bỏ lọc</button>' : ''}</p>`) + trangHtml(D, 'bộ') + (D.con ? `<p class="muted">Đang cập nhật ${D.con} khách, danh sách sẽ tự thêm.</p>` : '');
}
/** Tải theo bộ lọc mới, từ trang đầu. */
const loc = (p = 1) => { trang = p; return load().then(() => { if ($('k-ds')) list(); }, (e) => toast(e.message, true)); };
const soan = () => `<div class="k-soan">${nhac.map((n, i) => `<div class="k-nh"><textarea class="input" rows="3" maxlength="1000" data-nb="${i}" aria-label="Nội dung nhắc ${i + 1}" placeholder="Viết rõ cần sửa gì, ở giấy nào">${esc(n.body)}</textarea><div class="k-l"><label><input type="checkbox" data-nl="${i}"${n.level === 'phai' ? ' checked' : ''}> Phải sửa mới duyệt</label><select class="input k-cat" data-nc="${i}" aria-label="Giấy cần bổ sung"><option value="">Không cần thêm giấy</option>${NHOM.map((c) => `<option value="${c}"${c === n.cat ? ' selected' : ''}>${esc(B!.cats[c] || c)}</option>`).join('')}</select><button type="button" class="btn sm" data-nx="${i}">Bỏ</button></div></div>`).join('')}<button type="button" class="btn" data-them>Thêm nội dung nhắc</button></div>`;
function detail() {
  const el = $('k-bo'); root.classList.toggle('mo', !!B); if (!B) { el.innerHTML = '<p class="empty">Chọn một bộ ở danh sách để soát.</p>'; return; }
  const { bo, doc: d, files, notes, checks, fee } = B, mine = bo.status === 'ke_toan' && lam('soat'), p = d.party, sai = checks.filter((c: Any) => !c.ok), f = files[fi], has = (k: string) => nhac.some((n) => n.rule === k);
  el.innerHTML = `<p class="k-back"><a href="#viec">Về danh sách</a></p><header class="k-h"><div><h1>${esc(bo.doc_no)}</h1><p>${esc(bo.tenant)}, ${esc(d.label)} ngày ${fd(d.date)}</p></div><div class="k-l"><b class="k-sum">${fm(d.amount)} đ</b>${bo.status === 'da_soat' ? `<span class="pill ok">Đã soát ${esc(when(bo.approved_at))}</span>` : bo.status === 'ke_toan' ? due(bo.due_at, bo.depart_at ? 'Xe chạy' : 'Hạn') : '<span class="pill warn">Chờ doanh nghiệp</span>'}</div></header>
    ${bo.flow === 'truoc' ? '<p class="alert info">Soát trước giờ xe chạy: xem phiếu và giấy đã có. Khi doanh nghiệp ghi sổ xong, bộ này quay lại một lần để soát hóa đơn, không tính thêm phí.</p>' : ''}
    <section class="k-tw"><div class="k-xem"><div class="k-tabs" role="tablist" aria-label="Giấy tờ">${files.map((x: Any, i: number) => `<button type="button" role="tab" aria-selected="${i === fi}" data-f="${i}">${esc((x.category !== 'other' && B!.cats[x.category]) || x.name.replace(/\.\w+$/, '').slice(0, 40))}</button>`).join('') || '<span class="muted">Bộ này chưa có giấy đính kèm.</span>'}</div>
      ${f ? `<div class="k-l k-bar"><span class="k-fn">${esc(f.name)}</span><button type="button" class="btn sm" data-z="-1" aria-label="Thu nhỏ">Nhỏ</button><button type="button" class="btn sm" data-z="1" aria-label="Phóng to">Lớn</button></div><div class="k-pg" id="k-pg" tabindex="0"></div>` : ''}</div>
    <div class="k-tin"><section class="card"><div class="card-h"><h2>${sai.length ? sai.length + ' mục máy thấy chưa khớp' : 'Máy không thấy mục nào lệch'}</h2></div><div class="card-b"><ul class="k-ck">${[...sai, ...checks.filter((c: Any) => c.ok)].map((c: Any) => `<li class="${c.ok ? 'ok' : c.answered ? 'tl' : 'sai'}"><span>${esc(c.t)}${c.answered ? '<small>Doanh nghiệp đã trả lời, xem bên dưới</small>' : ''}</span>${!c.ok && mine ? `<button type="button" class="btn sm" data-ask="${esc(c.k)}"${has(c.k) ? ' disabled' : ''}>${has(c.k) ? 'Đã thêm' : 'Nhắc'}</button>` : ''}</li>`).join('')}</ul></div></section>
      ${notes.length ? `<section class="card"><div class="card-h"><h2>Đã nhắc</h2></div><div class="card-b k-nl">${notes.map((n: Any) => `<div><span class="pill ${n.status === 'xong' ? 'ok' : 'warn'}">${n.status === 'xong' ? 'Đã trả lời' : 'Đang chờ'}</span><p>${esc(n.body)}</p>${n.reply ? `<p class="k-rep">${esc(n.done_by || 'Doanh nghiệp')}: ${esc(n.reply)}</p>` : ''}</div>`).join('')}</div></section>` : ''}
      <section class="card"><div class="card-h"><h2>Thông tin trên phiếu</h2></div><div class="card-b"><dl class="k-dl">${([['Đối tác', p.name], ['Loại', p.kind], ['Mã số thuế', p.tax], ['Căn cước', p.idNo && `${p.idNo} (${p.idLen} số)`], ['Tài khoản', p.bank], ['Địa chỉ', p.address], ['Diện tích', p.area], ['Mã số vùng trồng', p.msvt], ...d.nums, ['Ghi chú', d.note]] as [string, string][]).filter(([, v]) => v).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
        <div class="tw"><table class="t"><thead><tr><th>Hàng</th><th>Số lượng</th><th>Đơn giá</th><th>Thành tiền</th></tr></thead><tbody>${d.lines.map((l: Any) => `<tr><td class="k-wrap">${esc(l.name)}</td><td class="n">${l.qty == null ? '' : l.qty.toLocaleString('vi-VN') + ' ' + esc(l.unit)}</td><td class="n">${l.price == null ? '' : fm(l.price)}</td><td class="n">${fm(l.amount)}</td></tr>`).join('')}</tbody></table></div>
        ${d.pays.length ? `<h3>Thu chi liên quan</h3>${d.pays.map((x: Any) => `<p>${esc(x.no)} ngày ${fd(x.date)}: ${fm(x.amount)} đ, ${esc(x.method)}${x.shared ? ', trả chung nhiều phiếu' : ''}</p>`).join('')}` : ''}</div></section></div></section>
    ${mine ? `<section class="k-act"><div id="k-soan">${nhac.length ? soan() : ''}</div><div id="k-warn"></div><div class="k-l"><button type="button" class="btn" data-tra>${nhac.length ? 'Trả lại để sửa' : 'Cần sửa'}</button><button type="button" class="btn p" data-xong>Đã soát</button><span class="muted">${!fee ? '' : fee.mode === 'mien' ? 'Không tính phí' : fee.mode === 'da_ghi' ? 'Đã tính phí ở lần soát đầu' : fee.mode === 'tinh' ? `Tính thử ${fm(fee.price)} đ, chưa thu` : `Phí bộ này ${fm(fee.price)} đ`}</span></div></section>` : ''}`;
  if (f) void draw();
}
const draw = async () => { const f = B!.files[fi], bo = B!.bo.id, box = $('k-pg'), z = zoom, { xem } = await import('./xem'); if (box.isConnected) void xem(box, { name: f.name, mime: f.mime, path: `tep/${f.id}?bo=${bo}` }, z); };
const redrawSoan = (focus?: number) => { $('k-soan').innerHTML = nhac.length ? soan() : ''; nhap.set(String(B!.bo.id), nhac); (root.querySelector('[data-tra]') as HTMLElement).textContent = nhac.length ? 'Trả lại để sửa' : 'Cần sửa'; root.querySelectorAll<HTMLButtonElement>('[data-ask]').forEach((b) => { const on = nhac.some((n) => n.rule === b.dataset.ask); b.disabled = on; b.textContent = on ? 'Đã thêm' : 'Nhắc'; }); if (focus != null) root.querySelector<HTMLElement>(`[data-nb="${focus}"]`)?.focus(); };
async function open(id: string) { B = id ? await call('bo/' + encodeURIComponent(id)) : null; nhac = nhap.get(id) || []; fi = 0; zoom = 1; xacnhan = false; }
/** Xong một bộ thì mở bộ kế tiếp trong đúng bộ lọc đang chọn, khỏi quay về danh sách. */
async function next() { const id = String(B!.bo.id); nhap.delete(id); trang = 1; await load(); const n = tt === 'ke_toan' ? D.items.find((r: Any) => !r.gone && String(r.id) !== id) : null; location.hash = n ? '#viec/' + n.id : '#viec'; return n ? `. Đang mở bộ tiếp theo, còn ${fm(D.total)} bộ.` : '. Hết bộ cần soát.'; }
async function reopen() { const id = String(B!.bo.id); await open(id); detail(); }
/** Tìm thì xem mọi trạng thái, vì người tìm số phiếu không biết phiếu đang ở mục nào. */
const tim = doiChu(() => { const v = ($('k-q') as HTMLInputElement).value.trim(); if (v === q) return; if (!!v !== !!q) tt = v ? 'tat_ca' : 'ke_toan'; q = v; void loc(); });
function bind() {
  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button'); if (!b) return; const x = b.dataset;
    if (x.tt) { tt = x.tt; void loc(); } if (x.trang) void loc(+x.trang).then(() => $('k-list').scrollTo(0, 0)); if (x.boLoc !== undefined) { kh = lo = ng = q = ''; void loc().then(khung); }
    if (x.f) { fi = +x.f; zoom = 1; root.querySelectorAll('[data-f]').forEach((t, i) => t.setAttribute('aria-selected', String(i === fi))); root.querySelector('.k-fn')!.textContent = B!.files[fi].name; void draw(); }
    if (x.z) { zoom = Math.min(3, Math.max(1, zoom + +x.z * 0.5)); void draw(); }
    if (x.ask) { const c = B!.checks.find((k: Any) => k.k === x.ask); nhac.push({ rule: c.k, cat: c.cat || '', body: c.ask, level: 'phai' }); redrawSoan(); toast('Đã thêm vào nội dung nhắc'); }
    if (x.them !== undefined) { nhac.push({ rule: '', cat: '', body: '', level: 'phai' }); redrawSoan(nhac.length - 1); }
    if (x.nx) { nhac.splice(+x.nx, 1); redrawSoan(); }
    if (x.tra !== undefined) { if (!nhac.length) { nhac.push({ rule: '', cat: '', body: '', level: 'phai' }); redrawSoan(0); return; }
      void send(b, async () => { try { await call('tra', { id: B!.bo.id, v: B!.bo.v, notes: nhac }); } catch (er) { if ((er as Loi).status === 409) await reopen(); throw er; } return 'Đã trả lại doanh nghiệp' + (await next()); }); }
    if (x.xong !== undefined) { if (nhac.some((n) => n.level === 'phai' && n.body.trim())) { toast('Đang có nội dung Phải sửa. Bấm Trả lại để sửa, hoặc bỏ dấu Phải sửa.', true); return; }
      void send(b, async () => {
        try { await call('xong', { id: B!.bo.id, v: B!.bo.v, hash: B!.bo.hash, confirm: xacnhan, notes: nhac.filter((n) => n.body.trim()) }); }
        catch (er) { const L = er as Loi; if (L.data?.code === 'CONFIRM') { xacnhan = true; $('k-warn').innerHTML = `<div class="alert warn" role="alert">Còn ${L.data.wrong.length} mục chưa khớp: ${esc(L.data.wrong.join('; '))}. Nếu bạn đã xem và chấp nhận, bấm lần nữa.</div>`; b.textContent = 'Vẫn xác nhận đã soát'; return; } if (L.status === 409) await reopen(); throw er; }
        return 'Đã soát xong' + (await next());
      }); }
  });
  root.addEventListener('input', (e) => { const t = e.target as HTMLInputElement, x = t.dataset; if (x.nb) nhac[+x.nb].body = t.value; if (x.nl) nhac[+x.nl].level = t.checked ? 'phai' : 'nen'; if (x.nc) nhac[+x.nc].cat = t.value; if (t.id === 'k-q') tim(); if (t.id === 'k-kh') { kh = t.value; void loc(); } if (t.id === 'k-ng') { ng = t.value; void loc(); } if (t.id === 'k-lo') { lo = t.value; void loc(); } if (B) nhap.set(String(B.bo.id), nhac); });
}
/** Mở Bàn việc đã lọc sẵn, từ các trang khác. tat: xem mọi trạng thái. */
export const locViec = (o: { kh?: string | number; lo?: string; ng?: string; q?: string; tat?: boolean }) => { kh = ME.links.length > 1 && o.kh ? String(o.kh) : ''; lo = o.lo || ''; ng = o.ng || ''; q = o.q || ''; tt = q || o.tat ? 'tat_ca' : 'ke_toan'; trang = 1; moLoc = true; };
let moLoc = true;
export const viec: Tab = {
  key: 'viec', label: 'Bàn việc', count: () => D.cho || 0,
  async show(el, arg) {
    if (!root || !el.contains(root)) { root = document.createElement('div'); root.className = 'k-2'; root.innerHTML = '<aside id="k-list" class="card" aria-label="Danh sách bộ"></aside><div id="k-bo"></div>'; el.replaceChildren(root); bind(); }
    if (moLoc || !arg) { if (moLoc) $('k-list').innerHTML = '<p class="empty">Đang tải…</p>'; moLoc = false; await load(); if (!$('k-ds')) khung(); }
    try { await open(arg); } catch (e) { B = null; toast((e as Error).message, true); }
    list(); detail(); if (B) scrollTo(0, 0);
  },
  async poll() { const moi = await load(); if (moi && $('k-ds')) list(); return moi; },
};
