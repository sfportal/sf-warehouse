// Thẻ Đối soát: một tháng của một khách, chia sáu mục, kế toán xác nhận khớp hoặc ghi chỗ lệch. Doanh nghiệp xem cùng bảng số này.
import { $, call, chon, esc, fd, fm, lam, Loi, ME, nguoiList, nhieuNguoi, send, st6, thangVN, when, type Any, type Tab } from './chung';
import { locViec } from './viec';
let D: Any = { links: [], muc: [] }, lk = '', ky = '', mo = '', chu = '', chac = ''; // mo: mục đang ghi chỗ lệch; chac: mục đã được hỏi lại, bấm lần nữa là ghi
const TS: Any = { KKKNT: 'Không kê khai, tính nộp', '?': 'Chưa rõ thuế suất' }, thang = () => D.ky.split('-').reverse().join('/');
let G: Any = { items: [], muc: {} }, ng = '', chiChua = false; // bảng tổng
const load = async () => { const q = new URLSearchParams(); if (lk) q.set('lk', lk); if (ky) q.set('ky', ky); D = await call('doi-soat?' + q); lk = String(D.lk || ''); ky = D.ky || ky; };
const pill = (x: Any) => (x.st === 'khong' ? '<span class="pill">Không phát sinh</span>' : !x.kq ? '<span class="pill">Chưa đối chiếu</span>' : x.kq.doi ? '<span class="pill warn">Số liệu đã đổi, đối chiếu lại</span>' : x.kq.status === 'khop' ? '<span class="pill ok">Đã xác nhận khớp</span>' : '<span class="pill bad">Còn lệch</span>');
const dem = (x: Any) => ([[x.chua, 'khách chưa gửi'], [x.ke_toan, 'cần soát'], [x.doanh_nghiep, 'chờ khách sửa'], [x.da_soat, 'đã soát']] as [number, string][]).filter(([n]) => n).map(([n, l]) => `${n} ${l}`).join(', ');
const lech = (L: Any[]) => (L.length ? `<ul class="k-ds">${L.map((x) => `<li><b>${x.n} bộ</b> ${esc(x.t)}: ${x.docs.slice(0, 6).map((d: Any) => `<a href="#viec/${d.id}">${esc(d.no)}</a>`).join(', ')}${x.n > 6 ? ` và ${x.n - 6} bộ khác` : ''}</li>`).join('')}</ul>` : '');
const than = (x: Any) => x.k === 'thue' ? `${x.ra.length ? `<div class="tw"><table class="t"><thead><tr><th>Bán ra theo thuế suất</th><th>Tiền hàng</th><th>Thuế dự tính</th></tr></thead><tbody>${x.ra.map((r: Any) => `<tr><td>${esc(TS[r.ts] || r.ts)}</td><td class="n">${fm(r.base)}</td><td class="n">${fm(r.vat)}</td></tr>`).join('')}</tbody></table></div>` : ''}<dl class="k-dl"><dt>Thuế đầu ra dự tính</dt><dd>${fm(x.raVat)} đ</dd><dt>Thuế đầu vào ghi ở Chi phí</dt><dd>${fm(x.vao)} đ</dd></dl><p class="muted">Chưa trừ hàng trả lại, không thay tờ khai.</p>`
  : x.k === 'cty' ? `<dl class="k-dl">${x.info.map(([k, v]: string[]) => `<dt>${esc(k)}</dt><dd>${v ? esc(v) : '<span class="pill warn">Chưa có</span>'}</dd>`).join('')}</dl>${x.giay.map((g: Any) => `<div class="k-giay"><b>${esc(g.t)}</b><span class="muted">${esc([g.no && 'số ' + g.no, g.expires && 'hạn ' + fd(g.expires)].filter(Boolean).join(', '))}</span>${g.tep.map((f: Any) => `<button type="button" class="btn sm" data-giay="${f.id}" data-mime="${esc(f.mime)}" data-ten="${esc(f.name)}">${esc(f.name)}</button>`).join('') || '<span class="muted">Chưa có tệp</span>'}</div>`).join('') || '<p class="muted">Khách chưa chia giấy tờ nào. Khách chọn giấy để chia ở mục Kế toán, trang Hồ sơ công ty.</p>'}<div class="k-pg" id="k-pg" tabindex="0" hidden></div>`
  : `<p class="k-sum">${x.n ? `${x.n} bộ, ${fm(x.amount)} đ` : 'Chưa có bộ nào'}</p>${dem(x) ? `<p class="muted">${dem(x)}</p>` : ''}`;
const nut = (x: Any) => !lam('doisoat') || (x.st === 'khong' && !x.kq) ? '' : mo === x.k ? `<form data-lech="${x.k}" class="k-nh"><label for="k-lech">Lệch ở đâu, khách cần làm gì</label><textarea class="input" id="k-lech" rows="3" maxlength="1000">${esc(chu)}</textarea><div class="k-l"><button class="btn p" type="submit">Gửi cho khách</button><button class="btn" type="button" data-bo>Bỏ</button></div></form>`
  : `<div class="k-l"><button type="button" class="btn${x.kq?.status === 'khop' && !x.kq.doi ? '' : ' p'}" data-khop="${x.k}"${x.kq?.status === 'khop' && !x.kq.doi ? ' disabled' : ''}>${chac === x.k ? 'Vẫn xác nhận khớp' : 'Khớp'}</button><button type="button" class="btn" data-mo="${x.k}">Còn lệch</button>${x.kq ? `<button type="button" class="btn" data-xoa="${x.k}">Bỏ kết quả</button>` : ''}</div>`;
function ve(el: HTMLElement) {
  if (!D.links.length) { el.innerHTML = '<div class="page-h"><div><h1>Đối soát tháng</h1></div></div><p class="card empty">Chưa có doanh nghiệp nào đang liên kết.</p>'; return; }
  const xong = D.muc.filter((x: Any) => x.st === 'khop' || x.st === 'khong').length, l = D.links.find((x: Any) => x.id === D.lk);
  el.innerHTML = `${D.links.length > 1 ? '<p><a href="#doi-soat">Bảng đối soát mọi khách</a></p>' : ''}<div class="page-h"><div><h1>Đối soát tháng ${thang()}</h1><p>${esc(l.name)} xem cùng bảng số này. ${xong} trên ${D.muc.length} mục đã khớp hoặc không phát sinh.</p></div><div class="k-l">${D.links.length > 1 ? `<div class="field"><label for="k-lk">Khách</label><select class="input" id="k-lk">${D.links.map((x: Any) => `<option value="${x.id}"${x.id === D.lk ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>` : ''}<div class="field"><label for="k-thang">Tháng</label><input class="input" type="month" id="k-thang" value="${D.ky}" min="${l.from.slice(0, 7)}"></div></div></div>
    <div class="k-g">${D.muc.map((x: Any) => `<section class="card" data-muc="${x.k}"><div class="card-h"><h2>${esc(x.l)}</h2>${pill(x)}</div><div class="card-b">${than(x)}${lech(x.lech)}${x.kq ? `${x.kq.note ? `<p class="k-rep">${esc(x.kq.note)}</p>` : ''}<p class="muted">${esc(x.kq.by)}, ${esc(when(x.kq.at))}</p>` : ''}${x.n ? `<p><a href="#viec" data-loc="${x.k}">Mở các bộ ${esc(x.l.toLowerCase())} ở Bàn việc</a></p>` : ''}<div class="k-canh" role="alert"></div>${nut(x)}</div></section>`).join('')}</div>`;
}
const muc = (k: string) => D.muc.find((x: Any) => x.k === k);
/* ---- Bảng tổng: mọi khách theo sáu mục, bấm một ô để mở đúng mục đó ---- */
const o = (x: Any, m: Any) => `<td data-l="${esc(G.muc[m.k])}"><a class="k-o ${m.st}" href="#doi-soat/${x.id}/${m.k}">${m.st === 'chua' && m.chua ? `${m.chua} chưa gửi` : m.st === 'chua' && m.lech ? `${m.lech} chỗ cần xem` : st6[m.st]}</a></td>`;
function veTong(el: HTMLElement) {
  const L = G.items.filter((x: Any) => !chiChua || !x.xong), xong = G.items.filter((x: Any) => x.xong).length;
  el.innerHTML = `<div class="page-h"><div><h1>Đối soát tháng ${thangVN(G.ky)}</h1><p>${xong} trên ${G.items.length} khách đã xong sáu mục.${G.con ? ` Đang tính ${G.con} khách.` : ''}</p></div><div class="field"><label for="k-tthang">Tháng</label><input class="input" type="month" id="k-tthang" value="${G.ky}"></div></div>
    <section class="card"><div class="k-l k-loc">${nhieuNguoi() ? chon('k-tng', 'Lọc theo người phụ trách', nguoiList(), ng) : ''}<label class="k-tick"><input type="checkbox" id="k-tchua"${chiChua ? ' checked' : ''}> Chỉ khách chưa xong</label></div><div class="tw"><table class="t k-tb"><thead><tr><th>Khách</th>${Object.values(G.muc).map((m) => `<th>${esc(m)}</th>`).join('')}</tr></thead><tbody>${L.map((x: Any) => `<tr><td class="k-ten"><a href="#doi-soat/${x.id}"><b>${esc(x.name)}</b></a></td>${x.ds ? x.ds.map((m: Any) => o(x, m)).join('') : `<td colspan="6" class="muted">${G.con ? 'Đang tính' : 'Chưa bắt đầu soát trong tháng này'}</td>`}</tr>`).join('') || '<tr><td colspan="7" class="empty">Không có khách nào.</td></tr>'}</tbody></table></div></section>`;
}
async function tong(el: HTMLElement) {
  const box = document.createElement('div'); el.replaceChildren(box); let n = 0;
  const tai = async () => { const t = ++n; for (let i = 0, cu = -1; i < 40; i++) { const d = await call('doi-soat-tong?' + new URLSearchParams({ ...(ky && { ky }), ...(ng && { nguoi: ng }) })); if (t !== n) return; G = d; ky = d.ky; veTong(box); if (!d.con || d.con === cu) return; cu = d.con; } };
  box.addEventListener('change', (e) => { const t = e.target as HTMLInputElement; if (t.id === 'k-tchua') { chiChua = t.checked; veTong(box); return; } if (t.id === 'k-tng') ng = t.value; else if (t.id === 'k-tthang' && t.value) ky = t.value; else return; void send(null, tai); });
  await tai();
}
export const doiSoat: Tab = {
  key: 'doi-soat', label: 'Đối soát', busy: () => !!mo,
  async show(el, arg) {
    const [id, m] = arg.split('/'); if (!id && ME.links.length > 1) return tong(el); if (id && id !== lk) { lk = id; mo = chu = chac = ''; }
    await load(); const box = document.createElement('div'); el.replaceChildren(box); ve(box); if (m) box.querySelector(`[data-muc="${CSS.escape(m)}"]`)?.scrollIntoView();
    const lai = async () => { await load(); ve(box); };
    const ghi = async (k: string, status: string, note = '') => {
      try { await call('doi-soat', { lk: D.lk, ky: D.ky, muc: k, status, note, mark: muc(k).mark, confirm: chac === k }); }
      catch (e) { const L = e as Loi; if (L.data?.code === 'CONFIRM') { chac = k; ve(box); box.querySelector(`[data-muc="${k}"] .k-canh`)!.innerHTML = `<div class="alert warn">${esc(L.message)}</div>`; return; } if (L.status === 409) await lai(); throw e; }
      mo = chu = chac = ''; await lai(); return status === 'khop' ? 'Đã xác nhận khớp' : status ? 'Đã báo khách chỗ lệch' : 'Đã bỏ kết quả';
    };
    box.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-loc],button'); if (!t) return; const x = t.dataset;
      if (x.loc) locViec({ kh: D.lk, lo: x.loc, tat: true });
      if (x.khop) void send(t as HTMLButtonElement, () => ghi(x.khop!, 'khop')); if (x.xoa) void send(t as HTMLButtonElement, () => ghi(x.xoa!, ''));
      if (x.mo) { mo = x.mo; chac = ''; chu = muc(mo).kq?.status === 'lech' ? muc(mo).kq.note : muc(mo).lech.map((y: Any) => `${y.t}: ${y.docs.map((d: Any) => d.no).join(', ')}.`).join('\n').slice(0, 1000); ve(box); $('k-lech').focus(); } if (x.bo !== undefined) { mo = chu = ''; ve(box); }
      if (x.giay) void import('./xem').then(({ xem }) => { const p = $('k-pg'); p.hidden = false; void xem(p, { name: x.ten!, mime: x.mime!, path: `tep-cong-ty/${x.giay}?lk=${D.lk}` }); p.scrollIntoView({ block: 'nearest' }); });
    });
    box.addEventListener('input', (e) => { const t = e.target as HTMLTextAreaElement; if (t.id === 'k-lech') chu = t.value; });
    box.addEventListener('change', (e) => { const t = e.target as HTMLInputElement; if (t.id === 'k-lk') { location.hash = '#doi-soat/' + t.value; return; } else if (t.id === 'k-thang' && t.value) ky = t.value; else return; mo = chu = chac = ''; void send(null, lai); });
    box.addEventListener('submit', (e) => { e.preventDefault(); const f = e.target as HTMLFormElement; void send(f.querySelector('.p'), () => ghi(f.dataset.lech!, 'lech', chu)); });
  },
};
