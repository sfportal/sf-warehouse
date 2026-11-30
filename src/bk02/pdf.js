// Tạo PDF "Bảng kê thu mua hàng hóa, dịch vụ không có hóa đơn" theo Mẫu số 02/TNDN (Thông tư 20/2026/TT-BTC) ngay trong trình duyệt.
// Build: npm run build:pdf → public/app/bk02-pdf.js (nạp khi bấm nút, không làm chậm trang).
// Font Be Vietnam Pro (OFL) nhúng vào PDF để hiển thị đủ tiếng Việt.
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

const W = 842, H = 595, M = 32; // A4 ngang, lề 32pt
const INK = rgb(0, 0, 0), GREY = rgb(0.35, 0.35, 0.35), LINE = rgb(0.25, 0.25, 0.25);

/* ---------- Đọc số tiền bằng chữ ---------- */
const DIGIT = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
function read3(n, full) {
  const h = Math.floor(n / 100), t = Math.floor((n % 100) / 10), u = n % 10, out = [];
  if (full || h) out.push(DIGIT[h] + ' trăm');
  if (t === 0) { if (u && (full || h)) out.push('lẻ'); }
  else if (t === 1) out.push('mười');
  else out.push(DIGIT[t] + ' mươi');
  if (u) {
    if (u === 1 && t > 1) out.push('mốt');
    else if (u === 5 && t > 0) out.push('lăm');
    else if (u === 4 && t > 1) out.push('tư');
    else out.push(DIGIT[u]);
  }
  return out.join(' ');
}
export function moneyWords(v) {
  let n = Math.round(Math.abs(+v || 0));
  if (!n) return 'Không đồng';
  const units = ['', ' nghìn', ' triệu', ' tỷ', ' nghìn tỷ', ' triệu tỷ'], parts = [];
  for (let i = 0; n > 0; i++) {
    const g = n % 1000; n = Math.floor(n / 1000);
    if (g) parts.unshift(read3(g, n > 0) + units[i]);
  }
  const s = parts.join(' ').replace(/\s+/g, ' ').trim();
  return s.charAt(0).toUpperCase() + s.slice(1) + ' đồng';
}

const fmt = (n, d = 0) => (+n || 0).toLocaleString('vi-VN', { maximumFractionDigits: d, minimumFractionDigits: 0 });
const dmy = (iso) => (iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '');

export async function makeBk02Pdf(d) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [rB, bB] = await Promise.all(['/assets/fonts/BeVietnamPro-Regular.ttf', '/assets/fonts/BeVietnamPro-Bold.ttf'].map((u) => fetch(u).then((r) => { if (!r.ok) throw new Error('Không tải được font ' + u); return r.arrayBuffer(); })));
  const R = await pdf.embedFont(rB, { subset: true }), B = await pdf.embedFont(bB, { subset: true });
  pdf.setTitle('Bảng kê thu mua hàng hóa, dịch vụ không có hóa đơn (02/TNDN) – ' + (d.headDate ? dmy(d.headDate) : 'tháng ' + d.month.slice(5) + '/' + d.month.slice(0, 4)));
  pdf.setAuthor(d.company.name || ''); pdf.setCreator('Salefronts SF Warehouse'); pdf.setSubject('Mẫu số 02/TNDN');

  let page, y;
  const text = (s, x, yy, { f = R, size = 9, color = INK, align = 'left', w = 0 } = {}) => {
    s = String(s ?? '');
    const tw = f.widthOfTextAtSize(s, size);
    const xx = align === 'center' ? x + (w - tw) / 2 : align === 'right' ? x + w - tw : x;
    page.drawText(s, { x: xx, y: yy, size, font: f, color });
  };
  const wrap = (s, f, size, w) => {
    const words = String(s ?? '').split(/\s+/).filter(Boolean), lines = [];
    let cur = '';
    for (const wd of words) {
      const t = cur ? cur + ' ' + wd : wd;
      if (f.widthOfTextAtSize(t, size) <= w) { cur = t; continue; }
      if (cur) lines.push(cur);
      let piece = wd;
      while (f.widthOfTextAtSize(piece, size) > w && piece.length > 1) {
        let k = piece.length; while (k > 1 && f.widthOfTextAtSize(piece.slice(0, k), size) > w) k--;
        lines.push(piece.slice(0, k)); piece = piece.slice(k);
      }
      cur = piece;
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  };
  const hline = (x1, x2, yy, t = 0.6) => page.drawLine({ start: { x: x1, y: yy }, end: { x: x2, y: yy }, thickness: t, color: LINE });
  const vline = (x, y1, y2, t = 0.6) => page.drawLine({ start: { x, y: y1 }, end: { x, y: y2 }, thickness: t, color: LINE });

  // Cột theo mẫu 02/TNDN: (1) Ngày | Người bán: (2) Tên (3) Địa chỉ (4) Số căn cước (5) SĐT | Hàng hóa, dịch vụ: (6) Tên (7) Số lượng (8) Đơn giá (9) Tổng | (10) Ghi chú
  const cols = [
    { k: 'date', w: 64, a: 'center', h: 'Ngày tháng năm mua hàng' },
    { k: 'name', w: 108, h: 'Tên người bán' },
    { k: 'address', w: 116, h: 'Địa chỉ' },
    { k: 'idNo', w: 78, a: 'center', h: 'Số căn cước' },
    { k: 'phone', w: 66, a: 'center', h: 'Số điện thoại (nếu có)' },
    { k: 'item', w: 110, h: 'Tên hàng hóa, dịch vụ' },
    { k: 'qty', w: 60, a: 'right', h: 'Số lượng, trọng lượng' },
    { k: 'price', w: 56, a: 'right', h: 'Đơn giá' },
    { k: 'amt', w: 80, a: 'right', h: 'Tổng giá thanh toán' },
    { k: 'note', w: 38, a: 'center', h: 'Ghi chú' },
  ];
  const TW = cols.reduce((s, c) => s + c.w, 0), X0 = (W - TW) / 2;
  cols.reduce((x, c) => { c.x = x; return x + c.w; }, X0);
  const G1 = [1, 4], G2 = [5, 8]; // cột thuộc nhóm "Người bán" và "Hàng hóa, dịch vụ mua vào"
  const inG = (i) => (i >= G1[0] && i <= G1[1]) || (i >= G2[0] && i <= G2[1]);
  const span = (a, b) => cols[b].x + cols[b].w - cols[a].x;

  const tableHead = () => {
    const top = y, g1 = top - 16, bot = top - 48, nb = bot - 13;
    hline(X0, X0 + TW, top); hline(cols[G1[0]].x, cols[G1[1]].x + cols[G1[1]].w, g1); hline(cols[G2[0]].x, cols[G2[1]].x + cols[G2[1]].w, g1);
    hline(X0, X0 + TW, bot); hline(X0, X0 + TW, nb);
    cols.forEach((c, i) => vline(c.x, nb, inG(i) && i !== G1[0] && i !== G2[0] ? g1 : top));
    vline(X0 + TW, nb, top);
    text('Người bán', cols[G1[0]].x, g1 + 5, { f: B, size: 8.5, align: 'center', w: span(G1[0], G1[1]) });
    text('Hàng hóa, dịch vụ mua vào', cols[G2[0]].x, g1 + 5, { f: B, size: 8.5, align: 'center', w: span(G2[0], G2[1]) });
    cols.forEach((c, i) => {
      const areaTop = inG(i) ? g1 : top, ls = wrap(c.h, B, 8, c.w - 6), lh = 9.5;
      const mid = (areaTop + bot) / 2, start = mid + ((ls.length - 1) * lh) / 2 - 3;
      ls.forEach((l, j) => text(l, c.x + 3, start - j * lh, { f: B, size: 8, align: 'center', w: c.w - 6 }));
      text(String(i + 1), c.x, nb + 3.5, { size: 7.5, color: GREY, align: 'center', w: c.w });
    });
    y = nb;
  };

  const hd = d.headDate || d.date || '';
  const dateWords = (iso) => iso ? 'Ngày ' + iso.slice(8, 10) + ' tháng ' + iso.slice(5, 7) + ' năm ' + iso.slice(0, 4) : 'Ngày ……. tháng …… năm ……';
  const newPage = (first) => {
    page = pdf.addPage([W, H]);
    y = H - M;
    if (first) {
      // Góc trên bên trái: mẫu số và căn cứ ban hành
      const lw = 300;
      text(d.formCode || 'Mẫu số: 02/TNDN', X0, y, { f: B, size: 9.5, align: 'center', w: lw });
      wrap(d.formNote || '', R, 8, lw).forEach((l, j) => text(l, X0, y - 12 - j * 10, { size: 8, color: GREY, align: 'center', w: lw }));
      text('BẢNG KÊ THU MUA HÀNG HÓA, DỊCH VỤ', 0, y - 48, { f: B, size: 13, align: 'center', w: W });
      text('KHÔNG CÓ HÓA ĐƠN', 0, y - 64, { f: B, size: 13, align: 'center', w: W });
      text('(' + (d.headDate ? dateWords(d.headDate) : 'Tháng ' + d.month.slice(5) + ' năm ' + d.month.slice(0, 4)) + ')' + (d.bkNo ? '   Số: ' + d.bkNo : ''), 0, y - 79, { size: 9.5, align: 'center', w: W });
      const info = [['Tên doanh nghiệp', d.company.name, B], ['Mã số thuế', d.company.tax], ['Địa chỉ', d.company.address], ['Số điện thoại', d.company.phone], ['Địa chỉ nơi tổ chức thu mua', d.buyPlace]];
      let yy = y - 100;
      for (const [k, v, f] of info) {
        const lab = '- ' + k + ': ';
        text(lab, X0, yy, { size: 9.5 });
        text(v || '…………………………………………………………', X0 + R.widthOfTextAtSize(lab, 9.5), yy, { f: v && f ? f : R, size: 9.5 });
        yy -= 13.5;
      }
      y = yy - 4;
    } else {
      text('Bảng kê thu mua hàng hóa, dịch vụ không có hóa đơn (Mẫu số 02/TNDN) – tiếp theo', X0, y - 4, { f: B, size: 9.5 });
      y -= 14;
    }
    tableHead();
  };

  newPage(true);
  const FS = 8.5, LH = 10.5, PAD = 4;
  d.rows.forEach((r) => {
    const vals = { date: dmy(r.date), name: r.name, address: r.address, idNo: r.idNo, phone: r.phone || '', item: r.item, qty: fmt(r.qty, 3) + (r.unit ? ' ' + r.unit : ''), price: fmt(r.price), amt: fmt(r.amt), note: r.docNo || '' };
    const cells = cols.map((c) => wrap(vals[c.k], R, c.k === 'note' ? 7.5 : FS, c.w - 2 * PAD));
    const hgt = Math.max(...cells.map((l) => l.length)) * LH + 2 * PAD - 2;
    if (y - hgt < M + 24) newPage(false);
    cols.forEach((c, j) => cells[j].forEach((l, k) => text(l, c.x + PAD, y - PAD - 7 - k * LH, { size: c.k === 'note' ? 7.5 : FS, align: c.a || 'left', w: c.w - 2 * PAD })));
    for (const c of cols) vline(c.x, y - hgt, y);
    vline(X0 + TW, y - hgt, y); hline(X0, X0 + TW, y - hgt, 0.4);
    y -= hgt;
  });
  if (!d.rows.length) { const hgt = 22; text('Không có hàng mua không hóa đơn', X0, y - 14, { size: 9, color: GREY, align: 'center', w: TW }); vline(X0, y - hgt, y); vline(X0 + TW, y - hgt, y); hline(X0, X0 + TW, y - hgt); y -= hgt; }
  if (y - 20 < M + 24) newPage(false);
  const tq = d.rows.reduce((s, r) => s + (+r.qty || 0), 0), tv = d.rows.reduce((s, r) => s + (+r.amt || 0), 0);
  text('Tổng', cols[1].x, y - 13, { f: B, size: 9, align: 'center', w: span(1, 5) });
  text(fmt(tq, 3), cols[6].x + PAD, y - 13, { f: B, size: 8.5, align: 'right', w: cols[6].w - 2 * PAD });
  text(fmt(tv), cols[8].x + PAD, y - 13, { f: B, size: 8.5, align: 'right', w: cols[8].w - 2 * PAD });
  for (const i of [0, 1, 6, 7, 8, 9]) vline(cols[i].x, y - 20, y);
  vline(X0 + TW, y - 20, y); hline(X0, X0 + TW, y - 20, 0.8);
  y -= 20;

  // Chữ ký
  if (y - 130 < M) newPage(false);
  y -= 20;
  const left = X0 + 60, lw = 240, right = X0 + TW - 340, rw = 340;
  text(dateWords(d.date), right, y, { size: 9.5, align: 'center', w: rw });
  y -= 18;
  text('Người lập bảng kê', left, y, { f: B, size: 10, align: 'center', w: lw });
  text('Người đại diện hoặc người được ủy quyền của doanh nghiệp', right, y, { f: B, size: 10, align: 'center', w: rw });
  y -= 12;
  text('(Ký, ghi rõ họ tên)', left, y, { size: 8.5, color: GREY, align: 'center', w: lw });
  text('(Ký tên, đóng dấu)', right, y, { size: 8.5, color: GREY, align: 'center', w: rw });
  const sigY = y - 66;
  if (d.preparer) text(d.preparer, left, sigY, { f: B, size: 10, align: 'center', w: lw });
  if (d.director) text(d.director, right, sigY, { f: B, size: 10, align: 'center', w: rw });
  y = sigY - 22;
  const note = '- Căn cứ vào số thực tế các hàng hóa, dịch vụ mà doanh nghiệp mua của người bán không có hóa đơn, lập bảng kê khai theo thứ tự thời gian mua, doanh nghiệp ghi đầy đủ các chỉ tiêu trên bảng kê, tổng hợp bảng kê hàng tháng.';
  if (y < M + 30) { newPage(false); y -= 10; }
  text('Ghi chú:', X0, y, { f: B, size: 8.5 }); y -= 11;
  wrap(note, B, 8, TW).forEach((l) => { text(l, X0, y, { f: B, size: 8 }); y -= 10; });
  const n = pdf.getPageCount();
  pdf.getPages().forEach((p, i) => { page = p; text('Trang ' + (i + 1) + '/' + n, 0, 16, { size: 8, color: GREY, align: 'center', w: W }); });
  return pdf.save();
}
