// Tạo PDF "Bảng kê thu mua hàng hóa mua vào không có hóa đơn" (Bảng kê 02 trong ứng dụng) ngay trong trình duyệt.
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
  pdf.setTitle('Bảng kê thu mua hàng hóa không có hóa đơn – tháng ' + d.month.slice(5) + '/' + d.month.slice(0, 4));
  pdf.setAuthor(d.company.name || ''); pdf.setCreator('Salefronts SF Warehouse'); pdf.setSubject('Bảng kê 02');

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
      // từ quá dài: cắt theo ký tự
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

  // Cột: STT | Ngày | Tên người bán | Địa chỉ | CCCD | Tên mặt hàng | Số lượng | Đơn giá | Tổng giá thanh toán | Ghi chú
  const cols = [
    { k: 'stt', w: 28, a: 'center', h: 'STT' },
    { k: 'date', w: 64, a: 'center', h: 'Ngày tháng năm mua hàng' },
    { k: 'name', w: 112, h: 'Tên người bán' },
    { k: 'address', w: 128, h: 'Địa chỉ' },
    { k: 'idNo', w: 84, a: 'center', h: 'Số CCCD' },
    { k: 'item', w: 114, h: 'Tên mặt hàng' },
    { k: 'qty', w: 58, a: 'right', h: 'Số lượng (kg)' },
    { k: 'price', w: 54, a: 'right', h: 'Đơn giá (đ)' },
    { k: 'amt', w: 76, a: 'right', h: 'Tổng giá thanh toán (đ)' },
    { k: 'note', w: 60, a: 'center', h: 'Ghi chú' },
  ];
  const TW = cols.reduce((s, c) => s + c.w, 0), X0 = (W - TW) / 2;
  cols.reduce((x, c) => { c.x = x; return x + c.w; }, X0);
  const nums = ['(1)', '(2)', '(3)', '(4)', '(5)', '(6)', '(7)', '(8)', '(9)', '(10)'];

  const tableHead = () => {
    const top = y, g1 = top - 16, bot = top - 46, nb = bot - 13;
    hline(X0, X0 + TW, top); hline(cols[2].x, cols[4].x + cols[4].w, g1); hline(cols[5].x, cols[8].x + cols[8].w, g1); hline(X0, X0 + TW, bot); hline(X0, X0 + TW, nb);
    for (const c of cols) vline(c.x, nb, ([3, 4, 6, 7, 8].includes(cols.indexOf(c)) ? g1 : top));
    vline(X0 + TW, nb, top);
    text('Người bán', cols[2].x, g1 + 5, { f: B, size: 8.5, align: 'center', w: cols[2].w + cols[3].w + cols[4].w });
    text('Hàng hóa mua vào', cols[5].x, g1 + 5, { f: B, size: 8.5, align: 'center', w: cols[5].w + cols[6].w + cols[7].w + cols[8].w });
    cols.forEach((c, i) => {
      const grouped = i >= 2 && i <= 8, areaTop = grouped ? g1 : top, ls = wrap(c.h, B, 8, c.w - 6), lh = 9.5;
      const mid = (areaTop + bot) / 2, start = mid + ((ls.length - 1) * lh) / 2 - 3;
      ls.forEach((l, j) => text(l, c.x + 3, start - j * lh, { f: B, size: 8, align: 'center', w: c.w - 6 }));
      text(nums[i], c.x, nb + 3.5, { size: 7.5, color: GREY, align: 'center', w: c.w });
    });
    y = nb;
  };

  const newPage = (first) => {
    page = pdf.addPage([W, H]);
    y = H - M;
    if (first) {
      text(d.formCode || '', W - M - 260, y, { f: B, size: 9, align: 'right', w: 260 });
      if (d.formNote) text(d.formNote, W - M - 260, y - 11, { size: 7.5, color: GREY, align: 'right', w: 260 });
      text('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', 0, y - 30, { f: B, size: 10.5, align: 'center', w: W });
      text('Độc lập - Tự do - Hạnh phúc', 0, y - 44, { f: B, size: 10, align: 'center', w: W });
      hline(W / 2 - 70, W / 2 + 70, y - 48, 0.5);
      text('BẢNG KÊ THU MUA HÀNG HÓA, DỊCH VỤ MUA VÀO KHÔNG CÓ HÓA ĐƠN', 0, y - 70, { f: B, size: 13, align: 'center', w: W });
      text('(' + (d.headDate ? 'Ngày ' + d.headDate.slice(8, 10) + ' tháng ' + d.headDate.slice(5, 7) + ' năm ' + d.headDate.slice(0, 4) : 'Tháng ' + d.month.slice(5) + ' năm ' + d.month.slice(0, 4)) + (d.bkNo ? ' · Số: ' + d.bkNo : '') + ')', 0, y - 84, { size: 9.5, align: 'center', w: W });
      const info = [
        ['Tên doanh nghiệp', d.company.name], ['Mã số thuế', d.company.tax],
        ['Địa chỉ', d.company.address], ['Địa chỉ nơi tổ chức thu mua', d.buyPlace], ['Người phụ trách thu mua', d.buyer],
      ];
      let yy = y - 106;
      for (let i = 0; i < info.length; i++) {
        const [k, v] = info[i];
        if (i === 0) { text('- ' + k + ': ', X0, yy, { size: 9.5 }); text(v || '……………………………', X0 + R.widthOfTextAtSize('- ' + k + ': ', 9.5), yy, { f: B, size: 9.5 }); continue; }
        if (i === 1) { text(k + ': ' + (v || '…………………'), X0 + TW - 220, y - 106, { size: 9.5, w: 220, align: 'right' }); yy -= 14; continue; }
        text('- ' + k + ': ' + (v || '……………………………………………'), X0, yy, { size: 9.5 }); yy -= 14;
      }
      y = yy - 4;
    } else {
      text('Bảng kê thu mua hàng hóa không có hóa đơn – tháng ' + d.month.slice(5) + '/' + d.month.slice(0, 4) + ' (tiếp theo)', X0, y - 4, { f: B, size: 9.5 });
      y -= 14;
    }
    tableHead();
  };
  const footerNumbers = () => {
    const n = pdf.getPageCount();
    pdf.getPages().forEach((p, i) => { page = p; text('Trang ' + (i + 1) + '/' + n, 0, 16, { size: 8, color: GREY, align: 'center', w: W }); });
  };

  newPage(true);
  const FS = 8.5, LH = 10.5, PAD = 4;
  d.rows.forEach((r, i) => {
    const vals = { stt: String(i + 1), date: dmy(r.date), name: r.name, address: r.address, idNo: r.idNo, item: r.item, qty: fmt(r.qty, 3), price: fmt(r.price), amt: fmt(r.amt), note: r.docNo || '' };
    const cells = cols.map((c) => wrap(vals[c.k], R, FS, c.w - 2 * PAD));
    const hgt = Math.max(...cells.map((l) => l.length)) * LH + 2 * PAD - 2;
    if (y - hgt < M + 24) newPage(false);
    cols.forEach((c, j) => cells[j].forEach((l, k) => text(l, c.x + PAD, y - PAD - 7 - k * LH, { size: FS, align: c.a || 'left', w: c.w - 2 * PAD })));
    for (const c of cols) vline(c.x, y - hgt, y);
    vline(X0 + TW, y - hgt, y); hline(X0, X0 + TW, y - hgt, 0.4);
    y -= hgt;
  });
  if (!d.rows.length) { const hgt = 22; text('Không có hàng mua không hóa đơn trong tháng', X0, y - 14, { size: 9, color: GREY, align: 'center', w: TW }); vline(X0, y - hgt, y); vline(X0 + TW, y - hgt, y); hline(X0, X0 + TW, y - hgt); y -= hgt; }
  // Dòng tổng
  if (y - 20 < M + 24) newPage(false);
  const tq = d.rows.reduce((s, r) => s + (+r.qty || 0), 0), tv = d.rows.reduce((s, r) => s + (+r.amt || 0), 0);
  text('Tổng cộng', cols[0].x, y - 13, { f: B, size: 9, align: 'center', w: cols[0].w + cols[1].w + cols[2].w + cols[3].w + cols[4].w + cols[5].w });
  text(fmt(tq, 3), cols[6].x + PAD, y - 13, { f: B, size: 8.5, align: 'right', w: cols[6].w - 2 * PAD });
  text(fmt(tv), cols[8].x + PAD, y - 13, { f: B, size: 8.5, align: 'right', w: cols[8].w - 2 * PAD });
  for (const i of [0, 6, 7, 8, 9]) vline(cols[i].x, y - 20, y);
  vline(X0 + TW, y - 20, y); hline(X0, X0 + TW, y - 20, 0.8);
  y -= 20;

  // Tổng giá trị, bằng chữ, chữ ký
  const need = 150;
  if (y - need < M) { newPage(false); y += 0; }
  y -= 18;
  text('- Tổng giá trị hàng hóa mua vào: ', X0, y, { size: 9.5 }); text(fmt(tv) + ' đồng', X0 + R.widthOfTextAtSize('- Tổng giá trị hàng hóa mua vào: ', 9.5), y, { f: B, size: 9.5 });
  y -= 14;
  const words = wrap('- Số tiền bằng chữ: ' + moneyWords(tv) + '.', R, 9.5, TW);
  words.forEach((l) => { text(l, X0, y, { size: 9.5 }); y -= 13; });
  y -= 8;
  const dt = d.date || new Date().toISOString().slice(0, 10);
  const right = X0 + TW - 300;
  text((d.place ? d.place + ', ' : '') + 'ngày ' + dt.slice(8, 10) + ' tháng ' + dt.slice(5, 7) + ' năm ' + dt.slice(0, 4), right, y, { size: 9.5, align: 'center', w: 300 });
  y -= 18;
  const left = X0 + 40;
  text('NGƯỜI LẬP BẢNG KÊ', left, y, { f: B, size: 10, align: 'center', w: 260 });
  text('GIÁM ĐỐC DOANH NGHIỆP', right, y, { f: B, size: 10, align: 'center', w: 300 });
  y -= 12;
  text('(Ký, ghi rõ họ tên)', left, y, { size: 8.5, color: GREY, align: 'center', w: 260 });
  text('(Ký, ghi rõ họ tên, đóng dấu)', right, y, { size: 8.5, color: GREY, align: 'center', w: 300 });
  const sigY = y - 70;
  if (d.preparer) text(d.preparer, left, sigY, { f: B, size: 10, align: 'center', w: 260 });
  if (d.director) text(d.director, right, sigY, { f: B, size: 10, align: 'center', w: 300 });
  y = sigY - 18;
  if (y > M + 10) {
    const note = 'Ghi chú: Bảng kê lập cho hàng hóa mua trực tiếp của người sản xuất, cá nhân không kinh doanh không có hóa đơn. Người lập bảng kê và Giám đốc doanh nghiệp chịu trách nhiệm về tính chính xác, trung thực của số liệu.';
    wrap(note, R, 7.5, TW).forEach((l) => { if (y > M) { text(l, X0, y, { size: 7.5, color: GREY }); y -= 9.5; } });
  }
  footerNumbers();
  return pdf.save();
}
