// Thẻ Khách hàng, trang đầu tiên: mỗi khách một dòng, việc gấp lên trên. Bấm tên để mở trang riêng của khách đó.
import { $, call, can, chon, doiChu, due, esc, fm, lam, ME, nguoiList, nhieuNguoi, NOI, st6, thangVN, toast, type Any, type Tab } from './chung';
import { locViec } from './viec';
const MUC = ['Mua vào', 'Chi phí', 'Bán trong nước', 'Xuất khẩu', 'Thuế', 'Hồ sơ công ty'];
const TT: [string, string][] = [['', 'Mọi tình trạng'], ['tre', 'Có việc quá hạn'], ['nay', 'Có hạn hôm nay'], ['cho', 'Chờ khách bổ sung'], ['chua', 'Chưa đối soát xong']];
let D: Any = { items: [] }, ky = '', q = '', tt = '', ng = '', el: HTMLElement, co = false, lan = 0, tai = 0; const tick = new Set<number>();
const hop = (x: Any) => tt === 'tre' ? x.tre : tt === 'nay' ? x.nay : tt === 'cho' ? x.cho : tt === 'chua' ? !x.xong : true;
const nguoi = (x: Any) => !ng || (ng === '0' ? !x.pt : x.pt === (ng === 'toi' ? ME.id : +ng));
const thuong = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
const tim = (x: Any) => !q || [x.name, x.code, x.tax].some((v) => v && thuong(String(v)).includes(thuong(q)));
/** Khách nhiều dữ liệu được tính dần: gọi lại đến khi máy chủ báo hết, dòng nào có số trước thì hiện trước. */
async function load(sau?: () => void) { const n = ++lan; for (let i = 0; i < 40; i++) { const d = await call('khach' + (ky ? '?ky=' + ky : '')); if (n !== lan) return false; const het = !d.con || (i > 2 && d.con === D.con); D = d; ky = d.ky || ky; co = true; tai = Date.now(); if (het) break; sau?.(); } D.items.sort((a: Any, b: Any) => (b.tre || 0) - (a.tre || 0) || (a.den || '9').localeCompare(b.den || '9') || a.name.localeCompare(b.name, 'vi')); return true; }
const thanh = (x: Any) => `<span class="k-thanh" role="img" aria-label="${MUC.map((m, i) => `${m} ${st6[x.ds[i]]}`).join(', ')}" title="${MUC.map((m, i) => `${m}: ${st6[x.ds[i]]}`).join('\n')}">${x.ds.map((s: string) => `<i class="${s}"></i>`).join('')}</span>`;
const so = (x: Any) => `${x.ds.filter((s: string) => s === 'khop' || s === 'khong').length}/6`;
const giaoDuoc = () => lam('giao') && !!NOI.giao && nhieuNguoi();
function bang() {
  const L = D.items.filter((x: Any) => tim(x) && hop(x) && nguoi(x)), pt = nhieuNguoi(), ds = !!D.ky, g = giaoDuoc(); for (const id of tick) if (!L.some((x: Any) => x.id === id)) tick.delete(id);
  const n = (k: string) => D.items.filter((x: Any) => nguoi(x) && (k === 'xong' ? x.xong : x[k])).length, t = D.items.filter(nguoi).length;
  $('k-the').innerHTML = ([['tre', n('tre'), 'khách có việc quá hạn'], ['nay', n('nay'), 'khách có hạn hôm nay'], ['cho', n('cho'), 'khách chờ bổ sung giấy'], ...(ds ? [['chua', `${n('xong')} / ${t}`, 'đã đối soát xong tháng ' + thangVN(D.ky)]] : [])] as [string, string | number, string][]).map(([k, v, l]) => `<button type="button" class="stat${k === 'tre' && v ? ' bad' : ''}" data-tt="${k}" aria-pressed="${tt === k}"><b>${v}</b><span>${l}</span></button>`).join('');
  $('k-bang').innerHTML = `${q.length > 2 ? `<p class="k-goi"><button type="button" class="btn" data-phieu>Tìm phiếu “${esc(q)}” ở Bàn việc</button></p>` : ''}${L.length ? `<div class="tw"><table class="t k-tb"><thead><tr>${g ? '<th class="k-chk"><label class="k-hit"><input type="checkbox" id="k-all" aria-label="Chọn tất cả khách đang hiện"></label></th>' : ''}<th>Khách</th>${pt ? '<th>Phụ trách</th>' : ''}<th>Hạn gần nhất</th><th>Cần soát</th><th>Chờ khách</th><th>Yêu cầu mở</th>${ds ? `<th>Đối soát ${thangVN(D.ky)}</th>` : ''}</tr></thead><tbody>${L.map((x: Any) => `<tr>${g ? `<td class="k-chk"><label class="k-hit"><input type="checkbox" data-chon="${x.id}"${tick.has(x.id) ? ' checked' : ''} aria-label="Chọn ${esc(x.name)}"></label></td>` : ''}
    <td class="k-ten"><a href="#khach/${x.id}"><b>${esc(x.name)}</b></a><small class="muted">${esc([x.code, x.tax && 'MST ' + x.tax].filter(Boolean).join(', '))}</small></td>${pt ? `<td data-l="Phụ trách">${x.pt_ten ? esc(x.pt_ten) + (x.phu?.length ? ` <span class="muted" title="${esc(x.phu_ten.join(', '))}">và ${x.phu.length} người</span>` : '') : ME.quyen ? '<span class="muted">Chưa rõ</span>' : '<span class="pill warn">Chưa giao</span>'}</td>` : ''}
    <td data-l="Hạn gần nhất">${due(x.den) || '<span class="muted">Không có việc</span>'}${x.tre > 1 ? ` <span class="muted">${x.tre} việc quá hạn</span>` : ''}</td><td data-l="Cần soát"${x.can ? '' : ' class="k-0"'}>${x.can ? `<a class="k-so" href="#viec" data-viec="${x.id}" aria-label="Mở ${x.can} bộ cần soát của ${esc(x.name)}">${fm(x.can)}</a>` : '<span class="muted">0</span>'}</td><td data-l="Chờ khách"${x.cho ? '' : ' class="k-0"'}>${fm(x.cho)}</td><td data-l="Yêu cầu mở"${x.yc ? '' : ' class="k-0"'}>${fm(x.yc)}</td>
    ${ds ? `<td data-l="Đối soát">${x.ds ? `<a class="k-dsl" href="#doi-soat/${x.id}">${thanh(x)}<span>${so(x)}</span></a>` : x.xong === undefined && D.con ? '<span class="muted">Đang tính</span>' : '<span class="muted">Chưa bắt đầu</span>'}</td>` : ''}</tr>`).join('')}</tbody></table></div>` : `<p class="empty">${D.items.length ? 'Không có khách nào khớp. <button type="button" class="btn sm" data-bo-loc>Bỏ lọc</button>' : ME.quyen ? 'Bạn chưa được giao khách nào. Chủ đơn vị hoặc trưởng nhóm giao khách ở trang Nhân sự.' : 'Chưa có doanh nghiệp nào liên kết. Salefronts là bên tạo liên kết.'}</p>`}
    <p class="muted k-trang">Đang hiện ${L.length} trên ${D.items.length} khách${D.con ? `. Đang cập nhật ${D.con} khách` : ''}.</p>`; nut();
}
const nut = () => { const b = document.getElementById('k-giao') as HTMLButtonElement | null; if (b) { b.disabled = !tick.size; b.textContent = tick.size ? `Giao ${tick.size} khách` : 'Giao người phụ trách'; } };
function khung() {
  const o = document.getElementById('k-qk') as HTMLInputElement | null, dangGo = o && document.activeElement === o; if (dangGo) q = o.value.trim(); // tải xong lúc đang gõ thì không mất chữ
  el.innerHTML = `<div class="page-h"><div><h1>Khách hàng</h1><p>Khách có việc gấp nằm trên cùng.</p></div>${D.ky ? `<div class="field"><label for="k-kyk">Tháng đối soát</label><input class="input" type="month" id="k-kyk" value="${D.ky}"></div>` : ''}</div><div class="stats" id="k-the"></div>
    <section class="card"><div class="k-l k-loc"><input class="input" type="search" id="k-qk" placeholder="Tìm tên, mã, mã số thuế, số phiếu" aria-label="Tìm khách hoặc số phiếu" value="${esc(q)}">${nhieuNguoi() ? chon('k-ngk', 'Lọc theo người phụ trách', nguoiList(), ng) : ''}${chon('k-ttk', 'Lọc theo tình trạng', TT.filter(([k]) => D.ky || k !== 'chua'), tt)}${giaoDuoc() ? '<button type="button" class="btn" id="k-giao" disabled>Giao người phụ trách</button>' : ''}</div><div id="k-bang"></div></section><div id="k-nhac"></div>`;
  if (dangGo) { const i = $('k-qk') as HTMLInputElement; i.focus(); i.setSelectionRange(q.length, q.length); }
  bang(); NOI.nhac?.($('k-nhac'));
}
/* ---- Trang riêng của một khách: gom việc của khách đó từ các phần khác, phần nào không có thì bỏ qua ---- */
async function mot(id: string) {
  const x = D.items.find((i: Any) => String(i.id) === id), get = (p: string) => call(p).catch(() => null); if (!x) { el.innerHTML = '<p><a href="#khach">Tất cả khách</a></p><p class="card empty">Không tìm thấy khách này, hoặc bạn không còn được giao.</p>'; return; }
  const [v, y, d, p] = await Promise.all([get('viec?lk=' + id), get('yeu-cau?lk=' + id), get(`doi-soat?lk=${id}${ky ? '&ky=' + ky : ''}`), can('phi') ? get('phi') : null]), cty = d?.muc.find((m: Any) => m.k === 'cty'), g = p?.khach.find((k: Any) => String(k.id) === id), mo = (y?.items || []).filter((t: Any) => t.status !== 'xong');
  const card = (t: string, h: string, link = '') => `<section class="card"><div class="card-h"><h2>${t}</h2>${link}</div><div class="card-b">${h}</div></section>`;
  el.innerHTML = `<p><a href="#khach">Tất cả khách</a></p><div class="page-h"><div><h1>${esc(x.name)}</h1><p>${esc([x.code, x.tax && 'MST ' + x.tax, nhieuNguoi() && (x.pt_ten ? 'Phụ trách: ' + x.pt_ten : 'Chưa giao người phụ trách'), x.phu_ten?.length && 'phối hợp: ' + x.phu_ten.join(', ')].filter(Boolean).join('. '))}</p></div><div class="k-l">${due(x.den)}${giaoDuoc() ? '<button type="button" class="btn" data-giao1>Giao người phụ trách</button>' : ''}</div></div>
    <div class="k-g">${v ? card(`Bộ chứng từ, ${fm(x.can)} cần soát`, `${v.items.slice(0, 6).map((r: Any) => `<a class="k-row" href="#viec/${r.id}" data-viec="${x.id}"><span class="k-l">${due(r.due_at)}</span><b>${esc(r.doc_no)}</b><span class="muted">${esc(r.party || '')}, ${fm(r.amount)} đ</span></a>`).join('') || '<p class="muted">Không còn bộ nào cần soát.</p>'}<p class="k-l"><a class="btn" href="#viec" data-viec="${x.id}" data-tat="1">Mở mọi bộ của khách này</a>${x.cho ? `<span class="muted">${fm(x.cho)} bộ chờ khách bổ sung</span>` : ''}</p>`) : ''}
    ${d?.muc ? card('Đối soát tháng ' + thangVN(d.ky), `<ul class="k-muc">${d.muc.map((m: Any) => `<li><a href="#doi-soat/${id}/${m.k}"><i class="${m.st}"></i><span>${esc(m.l)}</span><span class="muted">${st6[m.st]}</span></a></li>`).join('')}</ul><p><a class="btn" href="#doi-soat/${id}">Mở đối soát</a></p>`) : ''}
    ${y ? card(`Yêu cầu, ${mo.length} đang mở`, mo.slice(0, 5).map((t: Any) => `<a class="k-row" href="#yeu-cau/${t.id}"><span class="k-l">${t.status === 'ke_toan' ? due(t.due_at, 'Trả lời trước') : '<span class="pill">Chờ doanh nghiệp</span>'}</span><b>${t.title == null ? 'Nội dung chỉ hai bên xem' : esc(t.title)}</b></a>`).join('') || '<p class="muted">Không có yêu cầu nào đang mở.</p>') : ''}
    ${cty ? card('Hồ sơ', `<dl class="k-dl">${cty.info.filter((i: string[]) => i[1]).map(([k, w]: string[]) => `<dt>${esc(k)}</dt><dd>${esc(w)}</dd>`).join('')}</dl><p class="muted">${cty.giay.length ? `Khách đã chia ${cty.giay.length} giấy tờ, xem ở mục Hồ sơ công ty của đối soát.` : 'Khách chưa chia giấy tờ nào.'}</p>`) : ''}
    ${g ? card('Phí soát', `<dl class="k-dl"><dt>Bộ trong nước</dt><dd>${g.price_dom == null ? 'Chưa đặt' : fm(g.price_dom) + ' đ'}</dd><dt>Bộ xuất khẩu</dt><dd>${g.price_exp == null ? 'Chưa đặt' : fm(g.price_exp) + ' đ'}</dd></dl><p><a href="#phi">Mở trang Phí</a></p>`) : ''}</div>`;
}
const giao = (rows: Any[]) => NOI.giao?.(rows, async () => { tick.clear(); await load(); const id = location.hash.split('/')[1]; if (id) await mot(id); else khung(); });
const loai = doiChu(() => { q = ($('k-qk') as HTMLInputElement).value.trim(); bang(); }, 150);
function bind() {
  el.addEventListener('click', (e) => { const t = (e.target as HTMLElement).closest<HTMLElement>('button,a'); if (!t) return; const x = t.dataset;
    if (x.tt) { tt = tt === x.tt ? '' : x.tt; ($('k-ttk') as HTMLSelectElement).value = tt; bang(); } if (x.boLoc !== undefined) { tt = ng = q = ''; khung(); }
    if (x.viec) locViec({ kh: x.viec, tat: !!x.tat }); if (x.phieu !== undefined) { locViec({ q }); location.hash = '#viec'; }
    if (t.id === 'k-giao') giao(D.items.filter((i: Any) => tick.has(i.id))); if (x.giao1 !== undefined) giao(D.items.filter((i: Any) => String(i.id) === location.hash.split('/')[1])); });
  el.addEventListener('input', (e) => { const t = e.target as HTMLInputElement; if (t.id === 'k-qk') loai(); if (t.id === 'k-ngk') { ng = t.value; bang(); } if (t.id === 'k-ttk') { tt = t.value; bang(); }
    if (t.dataset.chon) { if (t.checked) tick.add(+t.dataset.chon); else tick.delete(+t.dataset.chon); nut(); } if (t.id === 'k-all') { el.querySelectorAll<HTMLInputElement>('[data-chon]').forEach((c) => { c.checked = t.checked; if (t.checked) tick.add(+c.dataset.chon!); else tick.delete(+c.dataset.chon!); }); nut(); } });
  el.addEventListener('change', (e) => { const t = e.target as HTMLInputElement; if (t.id === 'k-kyk' && t.value) { ky = t.value; void load(() => bang()).then(khung, (x) => { toast(x.message, true); }); } });
}
export const khach: Tab = {
  key: 'khach', label: 'Khách hàng', busy: () => tick.size > 0,
  async show(box, arg) {
    if (el !== box) { el = box; bind(); } const cu = !co || Date.now() - tai > 5000;
    if (cu) await load(() => { if (!arg) khung(); }); if (arg) await mot(arg); else khung();
  },
  async poll() { if (location.hash && !/^#khach$/.test(location.hash)) return false; const m = await load(); if (m && document.getElementById('k-bang')) bang(); return m; },
};
