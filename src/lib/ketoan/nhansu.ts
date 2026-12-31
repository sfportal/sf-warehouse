// Thẻ Nhân sự của đơn vị kế toán: thêm người, phân quyền, giao khách, bàn giao khi nghỉ việc. Nối hộp Giao người phụ trách cho trang Khách hàng.
import { genPassword } from '../client';
import { $, call, can, esc, ME, NOI, send, toast, toi, when, type Any, type Tab } from './chung';
import { field, hop, on, pick, tick, val } from './hop';
let D: Any = { nguoi: [], links: [], giao: [] }, el: HTMLElement, dang = 0, tim = '', chonK = new Set<number>(), doi = false;
const load = async () => { D = await call('nhan-su'); }, nguoi = (id: number) => D.nguoi.find((p: Any) => p.id === id), chinh = (lk: number) => D.giao.find((g: Any) => g.link_id === lk && g.main), cua = (id: number, main = 1) => D.giao.filter((g: Any) => g.account_id === id && g.main === main).map((g: Any) => g.link_id);
const lai = async () => { await Promise.all([load(), toi()]); ve(); };
const ds = (bo = 0): [number, string][] => ME.nguoi.filter((p) => p.id !== bo).map((p) => [p.id, p.name]);
const link = () => `${location.origin}/ke-toan/login?ma=${encodeURIComponent(ME.code)}`;
const mk = () => `<div class="field"><label for="pw">Mật khẩu tạm</label><div class="pw"><input class="input" id="pw" value="${genPassword()}" autocomplete="new-password"><button type="button">Ẩn</button></div><small>Người này phải đổi mật khẩu ở lần đăng nhập đầu.</small></div>`;
/** Hộp thông tin đăng nhập để chép và gửi riêng cho nhân sự. Mật khẩu chỉ hiện một lần. */
const dua = (name: string, email: string, pw: string) => { const t = `Cổng kế toán Salefronts\nĐịa chỉ: ${link()}\nMã đơn vị: ${ME.code}\nEmail: ${email}\nMật khẩu tạm: ${pw}`; hop('Thông tin đăng nhập của ' + name, `<pre class="k-dn">${esc(t)}</pre><p class="muted">Gửi riêng cho người này. Mật khẩu không hiện lại sau khi đóng.</p>`, 'Chép và đóng', async () => { try { await navigator.clipboard.writeText(t); toast('Đã chép'); } catch { toast('Trình duyệt không cho chép. Hãy bôi đen nội dung để chép.', true); return false; } }, async () => {}); };
const quyenHtml = (q: string[]) => `<fieldset class="kt-f" id="k-quyen"><legend>Được làm gì</legend>${Object.entries(D.quyen as Record<string, string>).map(([k, l]) => `<label class="kt-ck"><input type="checkbox" value="${k}"${q.includes(k) ? ' checked' : ''}${D.cap.includes(k) ? '' : ' disabled'}><span>${esc(l)}</span></label>`).join('')}<p class="muted">Ai cũng xem được chứng từ của khách được giao.</p></fieldset>`;
const vaiList = (): [string, string][] => Object.entries(D.vai as Record<string, Any>).filter(([k]) => k !== 'chu' || !ME.quyen).map(([k, v]) => [k, v.l]);
/** Đổi vai trò thì đặt lại ô quyền theo vai trò đó; chủ đơn vị có mọi quyền nên ẩn ô quyền. */
const theoVai = (r: ParentNode) => { const v = (r.querySelector('select[id$=role]') as HTMLSelectElement).value; r.querySelector<HTMLElement>('#k-quyen')!.hidden = v === 'chu'; r.querySelectorAll<HTMLInputElement>('#k-quyen input').forEach((c) => { c.checked = D.vai[v].q.includes(c.value); }); };
const docQuyen = (r: ParentNode) => [...r.querySelectorAll<HTMLInputElement>('#k-quyen input:checked')].map((c) => c.value);

// Mã ô trong hộp thoại khác mã ô ở khung bên phải, vì hai nơi có thể cùng mở.
function them() {
  let moi: Any; const d = hop('Thêm nhân sự', `${field('m-hn', 'Họ tên', '', 'maxlength="120"')}${field('m-he', 'Email đăng nhập', '', 'type="email" autocomplete="off"')}${pick('m-role', 'Vai trò', vaiList(), 'soat')}${quyenHtml(D.vai.soat.q)}${mk()}`, 'Thêm nhân sự', async () => { moi = { name: val('m-hn'), email: val('m-he'), password: val('pw') }; const r = await call('nhan-su', { ...moi, role: val('m-role'), perms: docQuyen(d) }); dang = r.id; }, async () => { moCho(dang); await lai(); dua(moi.name, moi.email, moi.password); });
  d.querySelector('#m-role')!.addEventListener('change', () => theoVai(d));
}
/** Giao một hoặc nhiều khách. Mặc định giữ nguyên người phối hợp đang có. */
function giao(rows: Any[], after: () => Promise<unknown>) {
  if (!rows.length) return; const m = rows.length === 1 ? rows[0] : null, d = hop(m ? 'Giao khách ' + m.name : `Giao ${rows.length} khách`, `${m ? '' : `<p class="muted">${esc(rows.slice(0, 6).map((r) => r.name).join(', '))}${rows.length > 6 ? ` và ${rows.length - 6} khách khác` : ''}</p>`}${pick('gm', 'Người phụ trách chính', [['', 'Chưa giao'], ...ds()], m?.pt || '')}
    ${tick('gd', 'Đổi người phối hợp')}<fieldset class="kt-f" id="gp" hidden><legend>Người phối hợp, cùng xem và làm khách này</legend>${ds().map(([id, n]) => `<label class="kt-ck"><input type="checkbox" value="${id}"${m?.phu?.includes(id) ? ' checked' : ''}><span>${esc(n)}</span></label>`).join('')}</fieldset>`, 'Giao khách', async () => { await call('giao', { links: rows.map((r) => r.id), main: val('gm'), ...(on('gd') && { phu: [...d.querySelectorAll<HTMLInputElement>('#gp input:checked')].map((c) => +c.value) }) }); toast('Đã giao khách'); }, after);
  d.querySelector('#gd')!.addEventListener('change', () => { $('gp').hidden = !on('gd'); });
}
NOI.giao = giao;

const moCho = (id: number) => { dang = id; tim = ''; chonK = new Set(cua(id)); doi = false; };
const khachHtml = () => { const t = tim.toLowerCase(), phu = new Set(cua(dang, 0)); return D.links.filter((l: Any) => !t || (l.name + ' ' + l.code).toLowerCase().includes(t)).map((l: Any) => { const g = chinh(l.id), ai = g && g.account_id !== dang ? nguoi(g.account_id)?.name || 'người khác' : ''; return `<label class="kt-ck"><input type="checkbox" data-k="${l.id}"${chonK.has(l.id) ? ' checked' : ''}${can('giao') && !ME.via ? '' : ' disabled'}><span>${esc(l.name)}<small>${ai ? `Đang do ${esc(ai)} phụ trách` : g ? esc(l.code) : 'Chưa có người phụ trách'}${phu.has(l.id) ? ', người này phối hợp' : ''}</small></span></label>`; }).join('') || '<p class="muted">Không có khách nào khớp.</p>'; };
function chiTiet() {
  const p = nguoi(dang); if (!p) return '<p class="card empty">Bấm một người ở bảng để xem và đổi quyền, khách phụ trách.</p>'; const an = p.status !== 'Active', sua = p.sua && !ME.via, g = can('giao') && !ME.via;
  return `<form class="card" id="k-nv" novalidate><div class="card-h"><h2>${esc(p.name)}</h2><button type="button" class="btn sm" data-dong>Đóng</button></div><div class="card-b">${an ? '<p class="alert warn">Tài khoản đang khóa, không đăng nhập được.</p>' : ''}
    ${sua ? `${field('hn', 'Họ tên', p.name, 'maxlength="120"')}${pick('role', 'Vai trò', vaiList(), p.role)}${quyenHtml(p.quyen)}` : `<p>${esc(D.vai[p.role]?.l || '')}${p.quyen.length && p.role !== 'chu' ? ': ' + esc(p.quyen.map((k: string) => D.quyen[k]).join('; ')) : ''}</p>${D.full && !ME.via ? `<p class="muted">${p.id === ME.id ? 'Bạn không tự đổi quyền của mình.' : 'Người này có quyền hoặc khách mà bạn không có.'}</p>` : ''}`}
    ${an ? '' : `<fieldset class="kt-f"><legend>Phụ trách chính <b id="k-nk">${chonK.size}</b> khách</legend>${D.links.length > 6 ? `<input class="input" type="search" id="k-tk" placeholder="Tìm khách" aria-label="Tìm khách" value="${esc(tim)}">` : ''}<div class="k-cuon" id="k-kl">${khachHtml()}</div></fieldset>`}
    <div class="k-l">${sua || (g && !an) ? '<button class="btn p" type="submit">Lưu</button>' : ''}${g && ds(p.id).length && D.giao.some((x: Any) => x.account_id === p.id) ? '<button type="button" class="btn" data-chuyen>Chuyển hết cho người khác</button>' : ''}</div>
    ${sua ? `<div class="k-l k-phu"><button type="button" class="btn" data-mk>Đặt lại mật khẩu</button><button type="button" class="btn${an ? '' : ' d'}" data-khoa>${an ? 'Mở lại tài khoản' : 'Khóa tài khoản'}</button></div>` : ''}</div></form>`;
}
function ve() {
  const chua = D.links.filter((l: Any) => !chinh(l.id)), mot = ME.nguoi.length < 2, g = can('giao') && !ME.via; el.classList.toggle('k-mo', !!nguoi(dang));
  el.innerHTML = `<div class="page-h"><div><h1>Nhân sự</h1><p>${D.dang} trên ${D.max} người. Mã đơn vị để đăng nhập: <b>${esc(ME.code)}</b></p></div><div class="k-l">${g && !mot && chua.length ? `<button type="button" class="btn" data-chua>Giao ${chua.length} khách chưa có người</button>` : ''}${D.full && !ME.via ? '<button type="button" class="btn p" data-them>Thêm nhân sự</button>' : ''}</div></div>
    ${mot ? '<p class="alert info">Đơn vị đang có một người nên mọi khách thuộc về người đó. Thêm nhân sự rồi giao khách cho từng người.</p>' : ''}
    <div class="k-ns"><section class="card"><div class="tw"><table class="t k-tb"><thead><tr><th>Họ tên</th><th>Vai trò</th><th>Phụ trách</th><th>Việc đang chờ</th><th>Tình trạng</th></tr></thead><tbody>${D.nguoi.map((p: Any) => { const n = mot && p.status === 'Active' ? D.links.length : cua(p.id).length, h = cua(p.id, 0).length; return `<tr class="${p.id === dang ? 'on' : ''}"><td class="k-ten"><button type="button" class="k-nut" data-nv="${p.id}"><b>${esc(p.name)}</b></button>${p.email ? `<small class="muted">${esc(p.email)}</small>` : ''}</td><td data-l="Vai trò">${esc(D.vai[p.role]?.l || '')}</td><td data-l="Phụ trách">${n} khách${h ? `, phối hợp ${h}` : ''}</td><td data-l="Việc đang chờ">${p.viec}${p.tre ? `, <b class="k-tre">${p.tre} quá hạn</b>` : ''}</td><td data-l="Tình trạng">${p.status !== 'Active' ? '<span class="pill bad">Đã khóa</span>' : p.must_change ? '<span class="pill warn">Chưa đăng nhập lần nào</span>' : `<span class="pill ok">Đang làm</span>${p.last_login_at ? `<small class="muted">Vào ${esc(when(p.last_login_at))}</small>` : ''}`}</td></tr>`; }).join('')}</tbody></table></div></section><div id="k-ct">${chiTiet()}</div></div>`;
}
async function luu(f: HTMLFormElement) {
  const p = nguoi(dang), cu = new Set(cua(dang)), add = [...chonK].filter((k) => !cu.has(k)), bo = [...cu].filter((k) => !chonK.has(k as number));
  if (p.sua) await call('nhan-su', { id: p.id, name: val('hn'), role: val('role'), perms: docQuyen(f) }); if (add.length) await call('giao', { links: add, main: p.id }); if (bo.length) await call('giao', { links: bo, main: '' });
  await load(); await toi(); moCho(dang); ve(); scrollTo(0, 0); return 'Đã lưu ' + p.name;
}
const chuaLuu = () => doi && !confirm('Thay đổi của người đang mở chưa được lưu. Bỏ thay đổi?');
function bind() {
  el.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button'); if (!b) return; const x = b.dataset, p = nguoi(dang);
    if (x.nv) { if (chuaLuu()) return; moCho(+x.nv); ve(); $('k-ct').scrollIntoView({ block: 'nearest' }); } if (x.dong !== undefined) { if (chuaLuu()) return; dang = 0; doi = false; ve(); }
    if (x.them !== undefined) them(); if (x.chua !== undefined) giao(D.links.filter((l: Any) => !chinh(l.id)), async () => { if (dang) moCho(dang); await lai(); if (dang) { moCho(dang); ve(); } });
    if (x.mk !== undefined) { let pw = ''; hop('Đặt lại mật khẩu cho ' + p.name, mk() + '<p>Người này bị đăng xuất khỏi mọi máy.</p>', 'Đặt lại', async () => { pw = val('pw'); await call('nhan-su-mk', { id: p.id, password: pw }); }, async () => { await lai(); dua(p.name, p.email, pw); }); }
    if (x.chuyen !== undefined) hop('Chuyển hết khách của ' + p.name, `<p>${cua(p.id).length} khách phụ trách chính và ${cua(p.id, 0).length} khách phối hợp sang người nhận. Lịch sử soát cũ vẫn ghi tên ${esc(p.name)}.</p>${pick('gm', 'Người nhận', ds(p.id))}`, 'Chuyển khách', async () => { await call('ban-giao-khach', { from: p.id, to: val('gm') }); toast('Đã chuyển khách'); }, async () => { await load(); moCho(dang); ve(); });
    if (x.khoa !== undefined) { const an = p.status !== 'Active', n = D.giao.some((g: Any) => g.account_id === p.id); hop((an ? 'Mở lại tài khoản ' : 'Khóa tài khoản ') + p.name, an ? '<p>Người này đăng nhập lại được. Khách cũ không tự quay về, hãy giao lại.</p>' : `<p>Người này bị đăng xuất ngay. Lịch sử soát cũ vẫn giữ tên.</p>${n ? pick('gm', 'Chuyển khách cho', [...ds(p.id), ['', 'Chưa giao ai']]) : ''}`, an ? 'Mở lại' : 'Khóa tài khoản', async () => { await call('nhan-su-khoa', { id: p.id, status: an ? 'Active' : 'Locked', ...(!an && n && { to: val('gm') }) }); toast(an ? 'Đã mở lại tài khoản' : 'Đã khóa tài khoản'); }, async () => { await lai(); moCho(dang); ve(); }); }
  });
  el.addEventListener('input', (e) => { const t = e.target as HTMLInputElement; if (t.id === 'k-tk') { tim = t.value; $('k-kl').innerHTML = khachHtml(); return; } if (t.dataset.k) { if (t.checked) chonK.add(+t.dataset.k); else chonK.delete(+t.dataset.k); $('k-nk').textContent = String(chonK.size); } if (t.id === 'role') theoVai(el); doi = true; });
  el.addEventListener('submit', (e) => { e.preventDefault(); const f = e.target as HTMLFormElement; void send(f.querySelector('.p'), () => luu(f)); });
}
export const nhanSu: Tab = { key: 'nhan-su', label: 'Nhân sự', an: () => !can('nhansu') && !can('giao'), busy: () => doi, async show(box) { if (el !== box) { el = box; bind(); } await load(); if (!nguoi(dang)) dang = 0; if (!doi) { if (dang) moCho(dang); ve(); } } };
