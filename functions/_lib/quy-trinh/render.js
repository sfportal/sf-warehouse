// Ghép nội dung (content-*.js) vào khung (khung.html) thành một trang HTML. Hàm thuần, không đọc dữ liệu doanh nghiệp.
import { NGANH } from './content-nganh.js';
import { NXT, NO } from './content-so.js';
import { MO_RONG, VAI, NHIP, TU, DA_XONG, THAM_KHAO } from './content-chung.js';
import { canh, bieuTuong, bia } from './hinh.js';

const UU = { 1: 'Nên làm trước', 2: 'Làm tiếp theo', 3: 'Khi quy mô lớn' };
export const TRANG = [['tong-quan', 'Tổng quan'], ...NGANH.map((n) => [n.id, n.ten]), [NXT.id, NXT.ten], [NO.id, NO.ten], ['mo-rong', 'Tính năng nên có thêm'], ['roadmap', 'Roadmap'], ['vai', 'Ai làm gì, khi nào'], ['tu', 'Từ lạ trên màn hình']];

const NOI_BO = ['mo-rong', 'roadmap']; // chỉ Superadmin xem

/** Chữ thường → HTML: **đậm**, `mã`, [chữ](#trang). */
const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<span class="code">$1</span>').replace(/\[(.+?)\]\((#[\w/-]+)\)/g, '<a href="$2">$1</a>');
const MAU = { '+': 'up', '-': 'dn', '~': 'wn', '!': 'wn' };
const tach = (s) => (MAU[s[0]] ? [MAU[s[0]], s.slice(1)] : ['', s]);
const mau = (s) => { const [c, t] = tach(String(s)); return c ? `<span class="${c}">${x(t)}</span>` : x(t); };
const dl = (rows, cls = '') => `<dl${cls ? ` class="${cls}"` : ''}>${rows.map(([a, b]) => `<dt>${x(a)}</dt><dd>${x(b)}</dd>`).join('')}</dl>`;
const bang = ([h, ...r]) => `<div class="tw"><table class="mt"><thead><tr>${h.map((c) => `<th scope="col">${x(c)}</th>`).join('')}</tr></thead><tbody>${r.map((c) => `<tr>${c.map((v) => `<td>${mau(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
/** Bảng lớn, xếp thành khối trên điện thoại nên mỗi ô mang theo tên cột. */
const bangTo = ([h, ...r]) => `<table class="stack"><thead><tr>${h.map((c) => `<th scope="col">${x(c)}</th>`).join('')}</tr></thead><tbody>${r.map((c) => `<tr>${c.map((v, i) => `<td>${i ? `<span class="tr">${x(h[i])}: </span>` : ''}${mau(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

function phone(s) {
  const o = (f) => `<div class="fi${f[2] ? ' bg' : ''}"><small>${x(f[0])}</small><div>${x(f[1])}</div></div>`;
  let h = '';
  for (let i = 0; i < s.f.length; i++) { // hai ô số đứng cạnh nhau thì xếp chung một hàng
    if (s.f[i][2] && s.f[i + 1] && s.f[i + 1][2]) { h += `<div class="g2">${o(s.f[i])}${o(s.f[++i])}</div>`; } else h += o(s.f[i]);
  }
  const tab = s.list ? (/Tra tồn/.test(s.tt) ? 2 : 1) : 0;
  return `<div class="ph"><div class="phh"><b>Hiện trường</b><span>Đang có mạng</span></div><div class="pt">${['Nhập mới', 'Của tôi', 'Tra tồn'].map((t, i) => `<span${i === tab ? ' class="on"' : ''}>${t}</span>`).join('')}</div><div class="pc"><b class="h">${x(s.tt)}</b>${s.scan ? '<div class="gb">Quét mã vạch</div>' : ''}${h}`
    + (s.list || []).map((l) => `<div class="ls"><span><b>${x(l[0])}</b>${mau(l[2])}</span><span><b>${x(l[1])}</b></span></div>`).join('')
    + (s.net ? `<div class="net">${x(s.net)}</div>` : '') + (s.ph || []).map((p) => `<div class="phg">📷 ${x(p)}</div>`).join('') + (s.b ? `<div class="mb">${x(s.b)}</div>` : '') + '</div></div>';
}
function desk(s) {
  const al = [].concat(s.al || []).map((a) => { const [c, t] = tach(a); return `<div class="al ${c}">${x(t)}</div>`; }).join('');
  return `<div class="ds"><div class="dh"><b>${x(s.tt)}</b>${s.pill ? `<span class="pl ${s.pill[1]}">${x(s.pill[0])}</span>` : ''}</div><div class="db">${al}`
    + (s.kp ? `<div class="kp">${s.kp.map((k) => `<div><small>${x(k[0])}</small><b>${x(k[1])}</b></div>`).join('')}</div>` : '')
    + (s.f ? `<div class="kv">${s.f.map((f) => `<div><span>${x(f[0])}</span><b>${mau(f[1])}</b></div>`).join('')}</div>` : '')
    + (s.tb ? bang(s.tb) : '')
    + (s.b ? `<div class="bs">${s.b.map((b) => (b[0] === '*' ? `<span class="p">${x(b.slice(1))}</span>` : `<span>${x(b)}</span>`)).join('')}</div>` : '') + '</div></div>';
}
const giay = (tt, f) => `<div class="pp"><b>${x(tt)}</b><dl>${f.map(([a, b]) => `<div><dt>${x(a)}</dt><dd>${x(b)}</dd></div>`).join('')}</dl></div>`;
const man = (s) => (s.k === 'phone' ? phone(s) : s.k === 'giay' ? giay(s.tt, s.f) : desk(s));

function tram(trang, t, i, noiBo) {
  const { nv, ql } = t;
  const mayMo = '<button type="button" class="pm" data-m="giay" aria-expanded="false">Xem màn hình trên máy</button>';
  return `<article class="st" id="${trang}-${i + 1}"><div class="proc"><div class="pic">${canh(t.pic[0], t.pic[1], t.pic[2], 'Hình minh họa: ' + x(t.t))}</div>`
    + `<div><h3>${i + 1}. ${x(t.t)}</h3><p>${x(t.d)}</p>${dl(t.dl)}<div class="so3">${['Tồn kho', 'Phải trả', 'Phải thu'].map((k, j) => `<b>${k}</b><span>${x(t.so[j])}</span>`).join('')}</div>`
    + (noiBo && t.ext && t.ext.length ? `<div class="ext"><b>Nên có thêm</b>${t.ext.map((k) => `<a href="#mo-rong/${k}">${x(MO_RONG[k].t)}</a>`).join('')}</div>` : '') + '</div></div>'
    + `<div class="fld"><p class="cl">Nhân viên thực địa</p><p class="rw"><b>${x(nv.who)}</b><br><span class="wh">${x(nv.where)}</span></p>`
    + (nv.paper ? `<div data-m="giay"><p class="mh">Trong ca: ghi lên giấy</p>${giay('Phiếu ghi tay · ' + t.t, nv.paper)}<p class="mh">Cuối ngày: nhập vào máy</p><p class="nt">${x(nv.eod)}</p></div>${mayMo}` : '')
    + man(nv.scr) + dl([['Bắt buộc', nv.must], ['Nên có', nv.nice], ['Máy tự làm', nv.auto]], 'inf') + '</div>'
    + `<div class="mgr"><p class="cl">Quản lý</p><p class="rw"><b>${x(ql.who)}</b><br>${x(ql.where)}</p>${man(ql.scr)}`
    + dl([['Theo dõi', ql.watch], ['Cài trước', ql.setup], ['Lưu ý', ql.care]], 'inf') + (ql.giay ? `<div data-m="giay">${dl([['Khi ghi giấy', ql.giay]], 'inf')}</div>` : '') + '</div></article>';
}
const CHE_DO = '<div class="md" role="group" aria-label="Cách ghi số liệu"><button type="button" data-mode="ngay" aria-pressed="true">Nhập máy ngay tại chỗ</button><button type="button" data-mode="giay" aria-pressed="false">Ghi giấy, nhập cuối ngày</button></div>';
const cacTram = (id, ds, noiBo) => `<section class="band stations"><div class="wide"><nav-x class="jump">${ds.map((t, i) => `<button type="button" data-to="${id}-${i + 1}">${i + 1}. ${x(t.t)}</button>`).join('')}</nav-x><div class="hd"><b>Quy trình</b><b class="f">Nhân viên thực địa</b><b class="m">Quản lý</b></div>${ds.map((t, i) => tram(id, t, i, noiBo)).join('')}</div></section>`.replaceAll('nav-x', 'div');
const main = (id, html) => `<main data-page="${id}"${id === 'tong-quan' ? '' : ' hidden'}>${html}</main>`;

const tongQuan = (noiBo) => main('tong-quan', `<section class="sun band hero"><div class="in"><div class="top"><h1>Quy trình quản lý kho, từ lúc nhận hàng tới lúc thu tiền</h1><p>Bốn loại kho và hợp tác xã, mỗi nơi một đường đi riêng nhưng chung một cách ghi sổ. Từng bước có ba phần: việc cần làm, màn hình của nhân viên, màn hình của quản lý.</p></div></div><div class="herowrap">${bia()}</div></section>`
  + `<section class="flesh band"><div class="in"><h2>Bạn quản lý loại kho nào?</h2><div class="tabs">${NGANH.map((n) => `<a href="#${n.id}">${bieuTuong(n.icon)}<span><b>${x(n.ten)}</b>${x(n.mo)}</span></a>`).join('')}</div></div></section>`
  + `<section class="husk band"><div class="in"><h2>Bốn việc loại kho nào cũng phải làm</h2><ol class="flow"><li><b>Ghi tại chỗ</b>Nhân viên lập phiếu trên điện thoại, chụp ảnh giấy tờ, gửi về.</li><li><b>Duyệt</b>Quản lý xem ảnh và số lượng. Sai thì trả về nháp.</li><li><b>Ghi sổ</b>Kế toán ghi sổ. Từ lúc này tồn kho và công nợ mới đổi.</li><li class="fin"><b>Đối chiếu</b>So sổ với kho và với tiền, mỗi ngày, mỗi tuần, mỗi tháng.</li></ol>`
  + `<h2 style="margin-top:52px">Phần dùng chung</h2><div class="pgs"><a href="#${NXT.id}"><b>${x(NXT.ten)}</b>Phiếu nào làm tồn đổi, xem báo cáo nào, chốt kỳ ra sao</a><a href="#${NO.id}"><b>${x(NO.ten)}</b>Nợ sinh ra từ đâu, trừ thế nào, nhắc ai trước</a>${noiBo ? '<a href="#mo-rong"><b>Tính năng nên có thêm</b>' + Object.keys(MO_RONG).length + ' đề xuất để quản lý và giám sát chặt hơn</a><a href="#roadmap"><b>Roadmap</b>Đã làm xong gì, đề xuất làm gì tiếp theo. Chỉ Superadmin thấy.</a>' : ''}<a href="#vai"><b>Ai làm gì, khi nào</b>Phân quyền và việc mỗi ngày, mỗi tuần, mỗi tháng</a></div></div></section>`
  + `<section class="band"><div class="in"><h2>Cách đọc trang này</h2><div class="three"><p><b>Hai cách ghi số liệu</b>Mỗi quy trình có nút chuyển giữa “Nhập máy ngay tại chỗ” và “Ghi giấy, nhập cuối ngày”. Cách sau có sẵn mẫu giấy.</p>${noiBo ? '<p><b>Đã có và nên có thêm</b>Khung liền là tính năng đang chạy trong sf-warehouse. Khung nét đứt là đề xuất, phần mềm chưa có.</p>' : ''}<p><b>Số liệu là ví dụ</b>Tên, số lượng và giá tiền do người viết đặt ra để dễ hình dung.</p></div></div></section>`);

const nganh = (n, noiBo) => main(n.id, `<section class="flesh band"><div class="in"><h1>${x(n.ten)}</h1><p class="lead">${x(n.dan)}</p><ol class="fall" aria-label="Số lượng hàng qua từng bước">${n.cot.map(([k, t, p]) => `<li style="--p:${p}"><span class="kg">${x(k)}</span><i></i><b>${x(t)}</b></li>`).join('')}</ol>`
  + `<div class="luu"><b>Trước khi bắt đầu</b>${x(n.luu)} Trong Cấu hình, chọn ngành kinh doanh: <b style="display:inline">${x(n.nganh)}</b>.</div>${n.chon ? bangTo(n.chon) : ''}${CHE_DO}${noiBo ? '<div class="lgd"><span><i></i>Đang có trong phần mềm</span><span><i class="e"></i>Nên có thêm, chưa có</span></div>' : ''}</div></section>${cacTram(n.id, n.tram, noiBo)}`);

const nxt = (noiBo) => main(NXT.id, `<section class="flesh band"><div class="in"><h1>${x(NXT.h)}</h1><p class="lead">${x(NXT.dan)}</p><div class="play"><div class="tg" id="tg">${NXT.thu.map(([so, t, c, q], i) => `<button type="button" aria-pressed="${i < 3}"><b>${so}</b><span>${x(t)}, ${['xuat', 'huy'].includes(c) ? 'trừ' : 'cộng'} ${q.toLocaleString('vi-VN')}</span><em></em></button>`).join('')}</div>`
  + `<div><div class="sum" aria-live="polite">${[['dau', 'Đầu kỳ'], ['nhap', 'Cộng nhập'], ['hoan', 'Cộng hoàn'], ['xuat', 'Trừ xuất'], ['huy', 'Trừ hủy'], ['cuoi', 'Cuối kỳ']].map(([k, t]) => `<div><span>${t}</span><b id="s-${k}"></b></div>`).join('')}</div><p id="s-say"></p></div></div></div></section>`
  + `<section class="band"><div class="in"><h2>Chứng từ nào làm đổi tồn kho</h2>${bangTo(NXT.bang)}</div></section>`
  + `<section class="sun band"><div class="in"><h2>Hàng nhập trước thì xuất trước</h2><p class="lead">Bạn chỉ chọn mặt hàng và số lượng. Phần mềm tự lấy lô cũ nhất, và giá vốn đi theo đúng giá của lô đó. Kéo thanh để thử.</p><div class="fifo"><div><label for="q"><b>Xuất bao nhiêu kg?</b></label><input id="q" type="range" min="0" max="4500" step="100" value="1800"><p class="big" id="qk"></p><p id="qs"></p></div><div id="lots"></div></div></div></section>`
  + `<section class="band"><div class="in"><h2>Muốn biết điều này thì mở báo cáo nào</h2>${bangTo(NXT.baocao)}${CHE_DO}</div></section>${cacTram(NXT.id, NXT.tram, noiBo)}`);

const no = (noiBo) => main(NO.id, `<section class="flesh band"><div class="in"><h1>${x(NO.h)}</h1><p class="lead">${x(NO.dan)}</p><div class="dl2">${NO.hai.map(([t, s, r]) => `<div><h3>${x(t)}</h3><p>${x(s)}</p>${dl(r)}</div>`).join('')}</div></div></section>`
  + `<section class="sun band"><div class="in"><h2>Khách trả tiền thì trừ vào phiếu nào?</h2><p class="lead">Không chọn phiếu cụ thể thì phần mềm trừ phiếu cũ nhất trước. Ví dụ hôm nay là 14/12, khách đang có ba phiếu chưa trả. Kéo thanh để thử.</p><div class="fifo"><div><label for="tra"><b>Khách trả bao nhiêu?</b></label><input id="tra" type="range" min="0" max="35000000" step="1000000" value="15000000"><p class="big" id="trk"></p><p id="trs" aria-live="polite"></p></div><div id="nos"></div></div>${CHE_DO}</div></section>${cacTram(NO.id, NO.tram, noiBo)}`);

function moRong() {
  const ds = Object.entries(MO_RONG), nhom = [...new Set(ds.map(([, f]) => f.nhom))], ten = Object.fromEntries(NGANH.map((n) => [n.id, n.ngan]));
  return main('mo-rong', `<section class="flesh band"><div class="in"><h1>Tính năng nên có thêm để quản lý, giám sát chặt hơn</h1><p class="lead">Đây là đề xuất, sf-warehouse hiện chưa có. Mỗi mục ghi rõ hôm nay đang làm thế nào, thêm vào thì khác gì. Thứ tự ưu tiên là đánh giá của người viết, bạn nên chỉnh theo thực tế của mình.</p>`
    + `<div class="flt" role="group" aria-label="Lọc theo loại kho"><button type="button" data-ng="*" aria-pressed="true">Tất cả</button>${NGANH.map((n) => `<button type="button" data-ng="${n.id}" aria-pressed="false">${x(n.ngan)}</button>`).join('')}</div></div></section><section class="band"><div class="in">`
    + nhom.map((g) => `<div class="grp"><h2>${x(g)}</h2><div class="fs">${ds.filter(([, f]) => f.nhom === g).sort((a, b) => a[1].uu - b[1].uu).map(([k, f]) => `<article id="f-${k}" data-n="${f.ng.join(' ')}"><h3>${x(f.t)}</h3><div class="meta"><span class="u${f.uu}">${UU[f.uu]}</span><span>${f.ng[0] === '*' ? 'Mọi loại kho' : f.ng.map((i) => ten[i]).join(', ')}</span></div>${dl([['Hôm nay', f.nay], ['Thêm vào', f.sau], ['Lợi ích', f.lo]])}</article>`).join('')}</div></div>`).join('') + '</div></section>');
}
const roadmap = () => main('roadmap', `<section class="flesh band"><div class="in"><h1>Roadmap sf-warehouse</h1><p class="lead">Phần sắp tới là đề xuất, xếp theo mức cần thiết, chưa chốt ngày. Bấm vào từng mục để xem hôm nay đang làm thế nào và thêm vào thì khác gì.</p></div></section>`
  + `<section class="husk band"><div class="in"><h2>Sắp tới</h2><div class="nh">${[1, 2, 3].map((u) => `<div><b>${UU[u]}</b><ul>${Object.entries(MO_RONG).filter(([, f]) => f.uu === u).map(([k, f]) => `<li><a href="#mo-rong/${k}" style="color:inherit">${x(f.t)}</a></li>`).join('')}</ul></div>`).join('')}</div></div></section>`
  + `<section class="flesh band"><div class="in"><h2>Học gì từ phần mềm khác</h2><p class="lead">Tra từ trang giới thiệu của từng hãng ngày 26/12/2026, chưa dùng thử từng phần mềm.</p><div class="fs" style="margin-top:24px">${THAM_KHAO.map((p) => `<article><h3>${x(p.ten)}</h3>${dl([['Điểm mạnh', p.manh], ['Không làm theo', p.bo]])}<p><b>Đưa vào roadmap:</b> ${p.hoc.map((k) => `<a href="#mo-rong/${k}" style="color:inherit">${x(MO_RONG[k].t)}</a>`).join(', ')}</p><p>Nguồn: ${p.nguon.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener" style="color:inherit">${x(t)}</a>`).join(', ')}</p></article>`).join('')}</div></div></section>`
  + `<section class="band"><div class="in"><h2>Đã phát hành</h2>${bangTo([['Bản', 'Nội dung', 'Có gì mới'], ...DA_XONG])}</div></section>`);
const vai = () => main('vai', `<section class="husk band"><div class="in"><h1>Nhịp làm việc của người quản lý</h1><div class="nh">${NHIP.map(([t, l]) => `<div><b>${t}</b><ul>${l.map((v) => `<li>${x(v)}</li>`).join('')}</ul></div>`).join('')}</div></div></section>`
  + `<section class="band"><div class="in"><h2>Ai làm gì</h2><p class="lead">Đây là các vai trò có sẵn. Quản trị viên đổi được quyền của từng vai trò ở mục Phân quyền. Nên giữ người lập, người duyệt và người ghi sổ là ba người khác nhau.</p>${bangTo(VAI)}</div></section>`);
const tu = (noiBo) => main('tu', `<section class="band"><div class="in"><h1>Từ lạ hay gặp trên màn hình</h1><div class="gl">${TU.map(([a, b]) => `<div><b>${x(a)}</b><p>${x(noiBo ? b : b.replace(', xem trang tính năng nên có thêm', ''))}</p></div>`).join('')}</div></div></section>`);

/** khung: nội dung khung.html. ban: phiên bản ứng dụng ghi ở chân trang. noiBo: bản cho Superadmin, có thêm Roadmap, Tính năng nên có thêm và khung đề xuất ở từng bước. */
export function dungTrang(khung, ban = '', noiBo = false) {
  const trang = TRANG.filter(([i]) => noiBo || !NOI_BO.includes(i));
  const sw = NGANH.map((n) => n.id), dau = `<header class="bar"><a id="home" href="#tong-quan">Tổng quan</a><b id="cur"></b><div class="sw" id="sw" role="navigation" aria-label="Đổi loại kho">${NGANH.map((n) => `<a href="#${n.id}">${x(n.ngan)}</a>`).join('')}</div><button type="button" id="fbOpen">Góp ý</button><details id="menu"><summary>Mục lục</summary><div>${trang.map(([i, t]) => `<a href="#${i}">${x(t)}</a>`).join('')}</div></details></header>`;
  const than = dau + tongQuan(noiBo) + NGANH.map((n) => nganh(n, noiBo)).join('') + nxt(noiBo) + no(noiBo) + (noiBo ? moRong() + roadmap() : '') + vai() + tu(noiBo)
    + `<div role="navigation" class="pn band" aria-label="Trang trước, trang sau"><div class="in"><a id="prev"></a><a id="next"></a></div></div><footer class="husk band"><div class="in"><p>Dựng theo mã nguồn của sf-warehouse${ban ? ', bản ' + x(ban) : ''}. Tên, số lượng và giá tiền trên trang là ví dụ, không lấy từ dữ liệu thật.</p></div></footer>`;
  const gan = { PAGES: trang, SW: sw, TRAM: [...sw, NXT.id, NO.id], THU: { nxt: NXT.thu, no: NO.thu } };
  let html = khung.replace('<!--NOI-DUNG-->', () => than);
  for (const [k, v] of Object.entries(gan)) html = html.replace(new RegExp(`/\\*${k}\\*/(\\[\\]|\\{\\})`), () => JSON.stringify(v));
  return html;
}
