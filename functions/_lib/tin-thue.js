// Tin thuế từ trang của cơ quan nhà nước: lấy danh sách văn bản, lọc phần liên quan, gắn gợi ý theo chủ đề.
// Lịch: thứ Ba, thứ Năm, thứ Bảy từ 6 giờ (giờ Việt Nam). Mỗi kỳ, mỗi nguồn chỉ lấy thành công một lần; nguồn lỗi thì giữ tin cũ và thử lại sau mỗi giờ.
// Kết quả dùng chung cho mọi doanh nghiệp, mỗi nguồn một dòng trong tenant_integrations (tenant_id = 0, kind = 'tin-thue:<nguồn>') nên không cần migration.
// Nội dung tải về là dữ liệu bên ngoài: chỉ lấy chữ, chỉ nhận liên kết https trên đúng tên miền của nguồn. Gợi ý là câu cố định viết sẵn ở đây, không suy ra từ trang.
import { claim, vnNow, addDays } from './prefs.js';

/* gh: trang không trả lời máy chủ Cloudflare (mã 530), chỉ lịch GitHub Actions đọc được rồi gửi vào qua deliver() */
export const SOURCES = [
  { id: 'vb', name: 'Hệ thống văn bản, Cổng Thông tin điện tử Chính phủ', host: 'vanban.chinhphu.vn', gh: true, home: 'https://vanban.chinhphu.vn/he-thong-van-ban?classid=1&mode=1',
    urls: ['3', '4', '6'].map((t) => 'https://vanban.chinhphu.vn/he-thong-van-ban?classid=1&mode=1&typegroupid=' + t), parse: parseTable },
  { id: 'cs', name: 'Xây dựng chính sách, pháp luật, Cổng Thông tin điện tử Chính phủ', host: 'xaydungchinhsach.chinhphu.vn', home: 'https://xaydungchinhsach.chinhphu.vn/thue.html',
    urls: ['thue', 'giam-thue', 'thue-gia-tri-gia-tang', 'thue-thu-nhap-doanh-nghiep', 'hoa-don-dien-tu', 'doanh-nghiep'].map((x) => 'https://xaydungchinhsach.chinhphu.vn/' + x + '.html'), parse: parseArticles },
  { id: 'cb', name: 'Công báo điện tử, văn bản của Bộ Tài chính', host: 'congbao.chinhphu.vn', gh: true, home: 'https://congbao.chinhphu.vn/van-ban-dang-cong-bao/bo-tai-chinh-c10.htm',
    urls: ['https://congbao.chinhphu.vn/van-ban-dang-cong-bao/bo-tai-chinh-c10.htm'], parse: parseGazette },
];

const ALL = ['fresh', 'input', 'fmcg'];
/** Chủ đề: từ khóa nhận diện, ngành liên quan, việc nên làm và lưu ý. org 'htx': chỉ hợp tác xã. */
export const TOPICS = [
  { id: 'hoadon', t: 'Hóa đơn, chứng từ', re: /hóa đơn|hoá đơn|chứng từ điện tử/, for: ALL, act: 'Đối chiếu thời điểm lập và nội dung bắt buộc trên hóa đơn với cách đơn vị đang làm.', note: 'Lập sai thời điểm hoặc không lập hóa đơn đều bị phạt theo số lượng hóa đơn.', go: 'tax/hoadon', gl: 'Mở Hóa đơn' },
  { id: 'gtgt', t: 'Thuế GTGT', re: /giá trị gia tăng|gtgt/, for: ALL, act: 'Rà thuế suất đang ghi ở danh mục sản phẩm và trên phần mềm hóa đơn.', note: 'Xem kỹ ngày có hiệu lực: hàng giao trước và sau ngày đó có thể khác thuế suất.', go: 'tax/thuesuat', gl: 'Mở Thuế suất' },
  { id: 'hoan', t: 'Hoàn thuế', re: /hoàn thuế/, for: ['fresh'], act: 'Rà hồ sơ từng container trước khi gửi đề nghị hoàn.', note: 'Thiếu tờ khai, chứng từ thanh toán hoặc hóa đơn đầu vào thì container đó dễ bị loại khỏi kỳ hoàn.', go: 'tax/hoanthue', gl: 'Mở Hoàn thuế' },
  { id: 'tndn', t: 'Thuế TNDN', re: /thu nhập doanh nghiệp|tndn/, for: ALL, act: 'Xem doanh thu năm của đơn vị đang ở mốc nào, và khoản chi nào cần thêm chứng từ.', note: 'Quy định có thể áp dụng cho cả kỳ tính thuế của năm, kể cả khi văn bản ban hành cuối năm.', go: 'tax/doanhthu', gl: 'Mở Ngưỡng doanh thu' },
  { id: 'tienmat', t: 'Thanh toán không tiền mặt', re: /không dùng tiền mặt/, for: ALL, act: 'Kiểm tra các khoản trả tiền mặt cho người bán trong tháng.', note: 'Khoản mua vượt ngưỡng mà trả tiền mặt có thể bị loại khỏi chi phí.', go: 'tax/tienmat', gl: 'Mở Tiền mặt' },
  { id: 'xnk', t: 'Xuất nhập khẩu, hải quan', re: /thuế xuất khẩu|thuế nhập khẩu|biểu thuế|xuất khẩu, nhập khẩu|xuất, nhập khẩu|hàng hóa xuất khẩu|xuất nhập khẩu|hải quan|xuất xứ hàng hóa/, for: ['fresh'], act: 'Hỏi lại đơn vị khai hải quan xem mã hàng và chứng từ xuất xứ của lô sắp đi có đổi không.', note: 'Hồ sơ hải quan ảnh hưởng trực tiếp tới hóa đơn xuất khẩu 0% và hồ sơ hoàn thuế.', go: 'ops/export', gl: 'Mở Xuất khẩu' },
  { id: 'htx', t: 'Hợp tác xã', re: /hợp tác xã/, for: ALL, org: 'htx', act: 'Đọc phần áp dụng cho hợp tác xã, báo ban giám đốc và kế toán.', note: 'Giao dịch với thành viên và với người ngoài có thể được quy định khác nhau.', go: 'htx', gl: 'Mở Báo cáo HTX' },
  { id: 'hkd', t: 'Hộ kinh doanh', re: /hộ kinh doanh|cá nhân kinh doanh/, for: ALL, act: 'Hỏi lại người bán, khách hàng là hộ kinh doanh: họ có phải dùng hóa đơn điện tử không.', note: 'Hộ phải lập hóa đơn thì đơn vị cần lấy hóa đơn của hộ, không thay bằng bảng kê.', go: 'm/suppliers', gl: 'Mở Nhà cung cấp' },
  { id: 'phat', t: 'Xử phạt', re: /(xử phạt|mức phạt).*(thuế|hóa đơn|thương mại|hải quan|thực phẩm|trồng trọt|bảo vệ thực vật|kế toán)/, for: ALL, act: 'Xem mức phạt mới và rà các lỗi đơn vị hay gặp.', note: 'Mức phạt với tổ chức thường khác mức với cá nhân, xem kỹ phần đối tượng áp dụng.', go: 'tax', gl: 'Mở Việc cần làm' },
  { id: 'ttdb', t: 'Thuế tiêu thụ đặc biệt', re: /tiêu thụ đặc biệt/, for: ['fmcg'], act: 'Hỏi nhà cung cấp bảng giá mới và tính lại giá bán.', note: 'Đơn vị phân phối thường không trực tiếp nộp thuế này nhưng giá mua vào có thể tăng.', go: 'm/products', gl: 'Mở Sản phẩm' },
  { id: 'tncn', t: 'Thuế TNCN', re: /thu nhập cá nhân|tncn/, for: ALL, act: 'Kế toán kiểm tra phần khấu trừ khi trả lương, trả công cho người lao động thời vụ.', note: 'Giữ đủ CCCD và hợp đồng của người nhận tiền.', go: '', gl: '' },
  { id: 'khai', t: 'Khai thuế, nộp thuế', re: /quản lý thuế|khai thuế|nộp thuế|mã số thuế|đăng ký thuế|lĩnh vực thuế/, for: ALL, act: 'Đối chiếu mẫu tờ khai và hạn nộp với lịch đang theo dõi.', note: 'Hạn trong phần mềm chỉ đổi khi bản cập nhật ghi rõ, kế toán cần kiểm tra khi có văn bản mới.', go: 'tax/lich', gl: 'Mở Lịch nộp thuế' },
  { id: 'ketoan', t: 'Kế toán', re: /kế toán|báo cáo tài chính/, for: ALL, act: 'Hỏi kế toán hoặc đơn vị dịch vụ xem mẫu sổ, báo cáo có phải đổi không.', note: 'Thay đổi về kế toán thường áp dụng theo năm tài chính.', go: 'r/nxt', gl: 'Mở Sổ nhập xuất tồn' },
  { id: 'txng', t: 'Truy xuất nguồn gốc', re: /truy xuất nguồn gốc|mã số vùng trồng|cơ sở đóng gói/, for: ALL, act: 'Kiểm tra mặt hàng của đơn vị có thuộc diện áp dụng không và hồ sơ lô hàng đã đủ chưa.', note: 'Ghi đủ LOT, ngày nhập và nhà cung cấp thì mới truy được về nơi mua.', go: 'trace', gl: 'Mở Truy xuất nguồn gốc' },
  { id: 'nongsan', t: 'Nông sản, thực phẩm', re: /nông sản|trái cây|sầu riêng|an toàn thực phẩm|kiểm dịch thực vật/, for: ['fresh', 'fmcg'], act: 'Xem giấy tờ nào của kho, cơ sở chế biến cần bổ sung hoặc gia hạn.', note: 'Cơ quan quản lý ở tỉnh có thể có hướng dẫn riêng.', go: 'hoso', gl: 'Mở Hồ sơ pháp lý' },
  { id: 'vattu', t: 'Phân bón, thuốc BVTV', re: /phân bón|thuốc bảo vệ thực vật|giống cây trồng/, for: ['input'], act: 'Rà danh mục hàng đang bán và giấy phép buôn bán.', note: 'Hàng bị loại khỏi danh mục được phép thì cần ngừng bán và hỏi nhà cung cấp cách thu hồi.', go: 'm/products', gl: 'Mở Sản phẩm' },
  { id: 'dnnvv', t: 'Doanh nghiệp nhỏ và vừa', re: /doanh nghiệp nhỏ|doanh nghiệp siêu nhỏ|đăng ký doanh nghiệp|hỗ trợ doanh nghiệp/, for: ALL, act: 'Kiểm tra đơn vị có thuộc đối tượng được hỗ trợ hoặc phải cập nhật thông tin không.', note: 'Điều kiện thường tính theo doanh thu và số lao động đóng bảo hiểm.', go: 'tax/doanhthu', gl: 'Mở Ngưỡng doanh thu' },
];
const TAX = /thuế/;
/* Lĩnh vực riêng không phải của kho nông sản, vật tư, hàng tiêu dùng: chỉ hiện khi bấm xem tất cả */
const FAR = /ô tô|xe điện|xăng|dầu khí|xổ số|ngân hàng|tín dụng|hàng không|chứng khoán|khoáng sản|viễn thông|tài sản mã hóa|casino|trò chơi|đường sắt|đường bộ|đường thủy|xuất nhập cảnh|xuất cảnh|đất phi nông nghiệp|bất động sản|kiểm toán viên|vàng miếng/;
/* Văn bản sửa nhiều luật một lúc: có một trong các chủ đề chính thì vẫn giữ dù nhắc tới lĩnh vực riêng */
const CORE = /thu nhập doanh nghiệp|thu nhập cá nhân|giá trị gia tăng|hóa đơn|hợp tác xã|quản lý thuế/;
/* Tin hoạt động, không phải quy định */
const EVENT = /^\W*(khẩn trương|quốc hội (xem xét|tiến hành|thảo luận)|thủ tướng|trực tiếp|giải đáp)/;

/* ---- Đọc trang ---- */
const NAMED = new Map(Object.entries({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', hellip: '...', lsquo: "'", rsquo: "'", ldquo: '"', rdquo: '"' }));
const cp = (n, all) => (n >= 32 && n < 0x110000 && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : n === 9 || n === 10 || n === 13 ? ' ' : all);
const decode = (s) => s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|([a-z]{2,8}));/gi, (all, d, h, n) => (d ? cp(+d, all) : h ? cp(parseInt(h, 16), all) : NAMED.get(n.toLowerCase()) || all));
// Trang văn bản đôi khi gõ lẫn chữ Kirin trông giống chữ La-tinh (NĐ-CР): đổi lại để so khớp số ký hiệu
const CYR = 'АВЕКМНОРСТХаеорсх', LAT = 'ABEKMHOPCTXaeopcx';
/** Chữ thuần: bỏ thẻ, giải mã ký tự, gọn khoảng trắng. Trang vẫn phải esc() khi hiện. */
export const plain = (h) => decode(String(h || '').replace(/<[^>]*>/g, ' ')).normalize('NFC').replace(/[АВЕКМНОРСТХаеорсх]/g, (c) => LAT[CYR.indexOf(c)]).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff\s]+/g, ' ').trim();
const clean = (html) => String(html || '').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript)\b[\s\S]*?<\/\1\s*>/gi, ' ');
/** Liên kết hợp lệ: https, đúng tên miền của nguồn. */
export function link(href, base, host) {
  try { const u = new URL(decode(href), base); if (u.protocol === 'http:') u.protocol = 'https:'; return u.protocol === 'https:' && u.hostname === host && !u.port && !u.username && u.href.length < 600 ? u.href.split('#')[0] : ''; } catch { return ''; }
}
const NO = /\d{1,4}\/20\d\d\/[\p{L}0-9]+(?:-[\p{L}0-9]+)*/u;
const DMY = /\b(\d{1,2})[/-](\d{1,2})[/-](20\d\d)\b/g;
const valid = (s) => { const t = Date.parse(s + 'T00:00:00Z'); return !isNaN(t) && new Date(t).toISOString().slice(0, 10) === s; };
const dates = (s) => [...s.matchAll(DMY)].map((m) => m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0')).filter(valid);
const cut = (s) => (s.length > 400 ? s.slice(0, 397).replace(/\s+\S*$/, '') + '...' : s);
const HREF = /(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)')/i, TITLE = /(?:^|\s)title\s*=\s*(?:"([^"]*)"|'([^']*)')/i;
const anchors = (html) => [...html.matchAll(/<a\b([^>]{0,3000})>([\s\S]{0,6000}?)<\/a>/gi)].map((m) => {
  const h = m[1].match(HREF) || [], t = m[1].match(TITLE) || [], a = plain(t[1] || t[2] || ''), b = plain(m[2]);
  return { i: m.index, href: h[1] || h[2] || '', t: a.length > b.length ? a : b };
});
/** Bảng văn bản: mỗi dòng có số ký hiệu, ngày ban hành, trích yếu, liên kết docid. */
export function parseTable(html, url, host) {
  const out = [];
  for (const row of clean(html).split(/<tr\b/i).slice(1)) {
    const a = anchors(row).map((x) => ({ ...x, u: /docid=\d+/i.test(x.href) ? link(x.href, url, host) : '' })).filter((x) => x.u); if (!a.length) continue;
    const cells = row.split(/<t[dh]\b[^>]*>/i).slice(1).map(plain), no = (cells.join(' ').match(NO) || [''])[0], t = a.map((x) => x.t.replace(no, '').replace(DMY, '').trim()).filter((x) => x.length > 3).reduce((m, x) => (x.length > m.length ? x : m), ''), d = dates(cells.join(' '))[0] || '';
    if (t && d) out.push({ no, t: cut(t), u: a[0].u, d, eff: '' });
  }
  return out;
}
const byUrl = (list) => { const m = new Map(); for (const a of list) { if (!a.u) continue; const o = m.get(a.u); if (!o) m.set(a.u, { ...a }); else if (a.t.length > o.t.length) o.t = a.t; } return [...m.values()]; };
/** Bài viết: ngày đăng nằm trong địa chỉ, dạng …-119YYMMDDhhmm….htm */
export function parseArticles(html, url, host) {
  return byUrl(anchors(clean(html)).map((a) => ({ ...a, u: /-119\d{9,}\.htm/.test(a.href) ? link(a.href, url, host) : '' }))).map((a) => {
    const m = a.u.match(/-119(\d\d)(\d\d)(\d\d)\d+\.htm/), d = m ? '20' + m[1] + '-' + m[2] + '-' + m[3] : ''; return { no: (a.t.match(NO) || [''])[0], t: cut(a.t), u: a.u, d, eff: '' }; }).filter((x) => x.t.length > 15 && valid(x.d));
}
/** Công báo: mỗi văn bản một khối, sau liên kết là ngày ban hành rồi ngày hiệu lực. */
export function parseGazette(html, url, host) {
  const h = clean(html), L = byUrl(anchors(h).map((a) => ({ ...a, u: /\/van-ban\/[^"']+-\d+(\/\d+)?\.htm/.test(a.href) ? link(a.href, url, host) : '' })));
  return L.map((a, i) => { const s = plain(h.slice(a.i, i + 1 < L.length ? L[i + 1].i : a.i + 4000)), ds = dates(s);
    const e = s.match(/hiệu lực\s*:?\s*(\d{1,2}[/-]\d{1,2}[/-]20\d\d)/i); return { no: (a.t.match(NO) || s.match(NO) || [''])[0], t: cut(a.t), u: a.u, d: ds[0] || '', eff: e ? dates(e[1])[0] || '' : '' }; }).filter((x) => x.t.length > 15 && x.d);
}

/* ---- Lọc và gắn chủ đề ---- */
export function topicsOf(t) { const s = t.toLowerCase(); return (FAR.test(s) && !CORE.test(s)) || EVENT.test(s) ? [] : TOPICS.filter((x) => x.re.test(s)).map((x) => x.id); }
export const kindOf = (t) => (/^\W*(dự thảo|đề xuất|lấy ý kiến|góp ý)|dự thảo (nghị định|thông tư|luật|nghị quyết)/i.test(t) ? 'duthao' : /văn bản hợp nhất|vbhn/i.test(t) ? 'hopnhat' : '');
const KEEP = 120, MAX = 60;
/** seen: ngày phần mềm thấy tin lần đầu (lần đọc đầu tiên thì lấy ngày của tin, để không báo mới cả danh sách).
 * Tin mới của một nguồn gộp vào tin cũ của chính nguồn đó, bỏ phần không liên quan và quá 120 ngày. */
export function mergeOne(old, fresh, day) {
  const m = new Map(), from = addDays(day, -KEEP), till = addDays(day, 1), seen = new Map(old.map((x) => [x.u, x.seen]));
  for (const x of [...fresh, ...old]) {
    if (m.has(x.u) || !x.d || x.d < from || x.d > till) continue;
    const top = topicsOf(x.t); if (!top.length && !TAX.test(x.t.toLowerCase())) continue;
    m.set(x.u, { no: x.no, t: x.t, u: x.u, d: x.d, eff: x.eff || '', top, k: kindOf(x.t + ' ' + x.no), seen: seen.get(x.u) || (old.length ? day : x.d) });
  }
  return [...m.values()].sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0)).slice(0, MAX);
}
/** Gộp các nguồn để hiện: một văn bản đăng ở cả Hệ thống văn bản và Công báo là một mục, lấy ngày hiệu lực ở nơi có ghi. Bài giới thiệu vẫn là mục riêng. */
export function mergeAll(bySrc) {
  const m = new Map();
  for (const s of SOURCES) for (const x of bySrc[s.id] || []) {
    const key = x.no && s.id !== 'cs' ? x.no.toUpperCase() : x.u, o = m.get(key);
    if (o) { if (x.eff && !o.eff) o.eff = x.eff; } else m.set(key, { ...x, src: s.id });
  }
  return [...m.values()].sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
}

/* ---- Lịch và lưu ---- */
/** Kỳ gần nhất đã đến: thứ Ba, Năm, Bảy từ 6 giờ sáng. */
export function slotOf(now) { const { day, hour } = vnNow(now); let d = hour >= 6 ? day : addDays(day, -1); while (![2, 4, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay())) d = addDays(d, -1); return d; }
export function nextSlot(slot) { let d = addDays(slot, 1); while (![2, 4, 6].includes(new Date(d + 'T00:00:00Z').getUTCDay())) d = addDays(d, 1); return d; }
const KIND = 'tin-thue:';
/** {nguồn: {items, slot, at, err}} */
async function readAll(db) {
  let rows; try { rows = (await db.prepare("SELECT kind, config FROM tenant_integrations WHERE tenant_id = 0 AND kind LIKE 'tin-thue:%'").all()).results || []; }
  catch (e) { if (/no such table/i.test(String(e && e.message))) return {}; throw e; }
  const out = {}; for (const s of SOURCES) { const r = rows.find((x) => x.kind === KIND + s.id); let v = null; try { v = r && JSON.parse(r.config); } catch { /* dòng hỏng: coi như chưa có */ } if (v && Array.isArray(v.items)) out[s.id] = v; }
  return out;
}
const LIMIT = 3e6;
export async function getPage(url, host, get) {
  const r = await get(url, { headers: { Accept: 'text/html', 'Accept-Language': 'vi', 'User-Agent': 'Mozilla/5.0 (compatible; TinThue/1.0)' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
  if (r.url && new URL(r.url).hostname !== host) throw new Error('Trang chuyển sang địa chỉ khác');
  if (!r.ok) throw new Error('Trang trả mã ' + r.status);
  if (+(r.headers.get('Content-Length') || 0) > LIMIT) throw new Error('Trang quá lớn');
  const t = await r.text(); if (t.length > LIMIT) throw new Error('Trang quá lớn'); return t;
}
async function fetchSource(s, get) {
  const res = await Promise.allSettled(s.urls.map(async (u) => { const L = s.parse(await getPage(u, s.host, get), u, s.host); if (!L.length) throw new Error('Không đọc được danh sách, trang có thể đã đổi cách trình bày'); return L; }));
  const items = res.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])), bad = res.find((r) => r.status === 'rejected');
  return { items, err: bad ? reason(bad.reason) : '' };
}
const reason = (e) => (e && (e.name === 'TimeoutError' || e.name === 'AbortError') ? 'Trang không trả lời kịp' : /^(Trang|Không đọc)/.test(String(e && e.message)) ? e.message : 'Không kết nối được');
/** Nguồn chưa lấy được trong kỳ hiện tại. */
const pending = (v, slot) => SOURCES.filter((s) => (v[s.id] || {}).slot !== slot);
async function save(db, s, p, g, slot, day, now) {
  const next = { items: mergeOne(p.items, g.items, day), slot: g.err ? p.slot || '' : slot, at: g.items.length ? new Date(now).toISOString() : p.at || '', err: g.err };
  await db.prepare(`INSERT INTO tenant_integrations (tenant_id, kind, config, updated_at) VALUES (0, ?, ?, datetime('now'))
    ON CONFLICT(tenant_id, kind) DO UPDATE SET config = excluded.config, updated_at = excluded.updated_at`).bind(KIND + s.id, JSON.stringify(next)).run();
}
/** Nhận trang do lịch GitHub Actions đọc hộ: pages = {địa chỉ: nội dung, hoặc null khi không đọc được}. Chỉ dùng địa chỉ có trong SOURCES. Trả null khi sai dạng. */
export async function deliver(db, id, pages, now = Date.now()) {
  const s = SOURCES.find((x) => x.id === id); if (!s || !pages || typeof pages !== 'object') return null;
  const got = new Map(Object.entries(pages));
  const g = await fetchSource(s, async (u) => { const t = got.get(u); if (typeof t !== 'string') throw new Error('Trang không trả lời'); return new Response(t); });
  await save(db, s, (await readAll(db))[s.id] || { items: [] }, g, slotOf(now), vnNow(now).day, now);
  return { id: s.id, read: g.items.length, err: g.err };
}
/** Đến kỳ thì lấy một nguồn. Mỗi nguồn mỗi giờ tối đa một lượt, xong kỳ thì thôi, nên gọi thừa không tải thêm. Trả true khi còn nguồn nên gọi tiếp ngay. */
export async function refresh(db, { now = Date.now(), get = fetch } = {}) {
  const slot = slotOf(now), v = await readAll(db), { day, hour } = vnNow(now), todo = pending(v, slot).filter((s) => !s.gh);
  for (const [i, s] of todo.entries()) {
    if (!(await claim(db, 0, 'tin-thue-luot:' + s.id, day + 'T' + hour))) continue;
    await save(db, s, v[s.id] || { items: [] }, await fetchSource(s, get), slot, day, now);
    return i < todo.length - 1;
  }
  return false;
}
/** Dữ liệu cho trang Tin thuế. */
export async function newsFor(db, now = Date.now()) {
  const v = await readAll(db), slot = slotOf(now), todo = pending(v, slot), wait = todo.map((s) => s.id);
  return { items: mergeAll(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.items]))), slot, next: nextSlot(slot), due: todo.some((s) => !s.gh),
    sources: SOURCES.map((s) => { const x = v[s.id] || {}; return { id: s.id, name: s.name, home: s.home, at: x.at || '', err: wait.includes(s.id) ? x.err || '' : '' }; }),
    topics: TOPICS.map(({ re, ...x }) => x) };
}
