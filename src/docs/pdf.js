// Kết xuất chứng từ ra PDF (A4 dọc) ngay trong trình duyệt: Phiếu nhập kho, Phiếu xuất kho, Vận đơn, Biên bản giao nhận hàng.
// Các mẫu này không có quy định bắt buộc: bố cục chung gồm tên doanh nghiệp góc trái trên, số phiếu / ngày lập / kho và địa chỉ kho góc phải,
// tiêu đề, thông tin chứng từ, bảng hàng hóa, tổng, số tiền bằng chữ, chữ ký (có ô đặt CCCD cạnh chữ ký khi cần chụp ảnh lưu).
// Build: npm run build:pdf → public/app/doc-pdf.js (nạp khi bấm nút).
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { moneyWords } from '../bk02/pdf.js';
export { moneyWords };

const W = 595, H = 842, M = 36;
const INK = rgb(0, 0, 0), GREY = rgb(0.38, 0.38, 0.38), LINE = rgb(0.25, 0.25, 0.25), SHADE = rgb(0.94, 0.94, 0.94), DASH = rgb(0.55, 0.55, 0.55);

/**
 * spec = {
 *   docTitle, title, subtitle,
 *   company: {name, tax, address, phone},
 *   right: [[nhãn, giá trị]],                 // góc phải: số phiếu, ngày lập, kho, địa chỉ kho
 *   sections: [{ h?, rows: [[nhãn, giá trị, toàn dòng?]] }],
 *   paras: [chuỗi],                            // đoạn văn (biên bản)
 *   table: { cols: [{h, w, a}], rows: [[...]], total: [...] | null },
 *   words: chuỗi số tiền bằng chữ | '',
 *   after: [chuỗi],                            // đoạn văn sau bảng
 *   place, date,                               // "…, ngày … tháng … năm …"
 *   signs: [{ t, sub, name, idNo, idBox }],    // idBox: vẽ ô đặt CCCD cạnh chữ ký
 *   footer
 * }
 */
export async function makeDocPdf(spec) {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [rB, bB] = await Promise.all(['/assets/fonts/BeVietnamPro-Regular.ttf', '/assets/fonts/BeVietnamPro-Bold.ttf'].map((u) => fetch(u).then((r) => { if (!r.ok) throw new Error('Không tải được font ' + u); return r.arrayBuffer(); })));
  const R = await pdf.embedFont(rB, { subset: true }), B = await pdf.embedFont(bB, { subset: true });
  pdf.setTitle(spec.docTitle || spec.title); pdf.setAuthor((spec.company && spec.company.name) || ''); pdf.setCreator('Salefronts SF Warehouse');

  let page, y;
  const text = (s, x, yy, { f = R, size = 9, color = INK, align = 'left', w = 0 } = {}) => {
    s = String(s ?? ''); const tw = f.widthOfTextAtSize(s, size);
    const xx = align === 'center' ? x + (w - tw) / 2 : align === 'right' ? x + w - tw : x;
    page.drawText(s, { x: xx, y: yy, size, font: f, color });
  };
  const wrap = (s, f, size, w) => {
    const out = [];
    for (const para of String(s ?? '').split('\n')) {
      const words = para.split(/\s+/).filter(Boolean); let cur = '';
      for (const wd of words) {
        const t = cur ? cur + ' ' + wd : wd;
        if (f.widthOfTextAtSize(t, size) <= w) { cur = t; continue; }
        if (cur) out.push(cur);
        let piece = wd;
        while (f.widthOfTextAtSize(piece, size) > w && piece.length > 1) { let k = piece.length; while (k > 1 && f.widthOfTextAtSize(piece.slice(0, k), size) > w) k--; out.push(piece.slice(0, k)); piece = piece.slice(k); }
        cur = piece;
      }
      out.push(cur);
    }
    return out.length ? out : [''];
  };
  const hline = (x1, x2, yy, t = 0.6) => page.drawLine({ start: { x: x1, y: yy }, end: { x: x2, y: yy }, thickness: t, color: LINE });
  const vline = (x, y1, y2, t = 0.6) => page.drawLine({ start: { x, y: y1 }, end: { x, y: y2 }, thickness: t, color: LINE });
  const CW = W - 2 * M;
  const co = spec.company || {};

  const newPage = (first) => {
    page = pdf.addPage([W, H]); y = H - M;
    if (!first) { text((spec.title || '') + ' – tiếp theo', M, y - 4, { f: B, size: 9 }); text(spec.right && spec.right[0] ? spec.right[0].join(' ') : '', M, y - 4, { size: 9, align: 'right', w: CW }); y -= 18; return; }
    // Góc trái: doanh nghiệp / HTX
    const lw = 300, rw = 205, rx = W - M - rw;
    let ly = y;
    wrap(co.name || '……………………………………', B, 11, lw).forEach((l) => { text(l, M, ly, { f: B, size: 11 }); ly -= 14; });
    for (const [k, v] of [['MST', co.tax], ['Địa chỉ', co.address], ['Điện thoại', co.phone]]) {
      if (!v) continue; wrap(k + ': ' + v, R, 8.5, lw).forEach((l) => { text(l, M, ly, { size: 8.5, color: GREY }); ly -= 11; });
    }
    // Góc phải: số phiếu, ngày lập, kho, địa chỉ kho
    let ry = y;
    for (const [k, v] of spec.right || []) {
      const lab = k + ': ', lwid = R.widthOfTextAtSize(lab, 9);
      const ls = wrap(v || '……………', B, 9, rw - lwid);
      text(lab, rx, ry, { size: 9 }); ls.forEach((l, j) => text(l, rx + lwid, ry - j * 11, { f: B, size: 9 })); ry -= 11 * ls.length + 2;
    }
    y = Math.min(ly, ry) - 14;
    text(spec.title, 0, y, { f: B, size: 16, align: 'center', w: W }); y -= 16;
    if (spec.subtitle) { text(spec.subtitle, 0, y, { size: 9.5, color: GREY, align: 'center', w: W }); y -= 12; }
    y -= 8;
  };
  const need = (h) => { if (y - h < M + 20) newPage(false); };

  newPage(true);

  for (const p of spec.paras || []) { const ls = wrap(p, R, 9.5, CW); need(ls.length * 12.5); ls.forEach((l) => { text(l, M, y, { size: 9.5 }); y -= 12.5; }); y -= 4; }
  // Thông tin chứng từ: nhãn – giá trị, hai cột (dòng dài chiếm cả hàng)
  for (const sec of spec.sections || []) {
    if (sec.h) { need(30); text(sec.h, M, y, { f: B, size: 10 }); y -= 14; }
    const half = CW / 2 - 8; let col = 0, rowH = 0;
    const flush = () => { if (col) { y -= rowH; col = 0; rowH = 0; } };
    for (const [k, v, full] of sec.rows) {
      if (v == null || v === '') continue;
      const w = full ? CW : half; if (full) flush();
      const lab = k + ': ', lwid = R.widthOfTextAtSize(lab, 9);
      const ls = wrap(String(v), B, 9, w - lwid), h = ls.length * 11.5 + 2;
      need(h);
      const x = M + (full ? 0 : col * (half + 16));
      text(lab, x, y, { size: 9, color: GREY }); ls.forEach((l, j) => text(l, x + lwid, y - j * 11.5, { f: B, size: 9 }));
      if (full) { y -= h; continue; }
      rowH = Math.max(rowH, h); col++; if (col === 2) flush();
    }
    flush(); y -= 6;
  }

  // Bảng hàng hóa
  const T = spec.table;
  if (T) {
    y -= 4;
    const tw0 = T.cols.reduce((s, c) => s + c.w, 0), k = CW / tw0;
    const cols = T.cols.map((c) => ({ ...c, w: c.w * k }));
    cols.reduce((x, c) => { c.x = x; return x + c.w; }, M);
    const FS = 8.5, LH = 10.5, PAD = 4;
    const head = () => {
      const ls = cols.map((c) => wrap(c.h, B, 8, c.w - 2 * PAD)), h = Math.max(...ls.map((l) => l.length)) * 9.5 + 10;
      page.drawRectangle({ x: M, y: y - h, width: CW, height: h, color: SHADE });
      hline(M, M + CW, y); hline(M, M + CW, y - h);
      cols.forEach((c, i) => { const st = y - (h - ls[i].length * 9.5) / 2 - 7.5; ls[i].forEach((l, j) => text(l, c.x + PAD, st - j * 9.5, { f: B, size: 8, align: 'center', w: c.w - 2 * PAD })); vline(c.x, y - h, y); });
      vline(M + CW, y - h, y); y -= h;
    };
    need(60); head();
    const row = (vals, bold) => {
      const cells = cols.map((c, i) => wrap(vals[i] ?? '', bold ? B : R, FS, c.w - 2 * PAD));
      const h = Math.max(...cells.map((l) => l.length)) * LH + 2 * PAD - 1;
      if (y - h < M + 20) { newPage(false); head(); }
      cols.forEach((c, i) => cells[i].forEach((l, j) => text(l, c.x + PAD, y - PAD - 7 - j * LH, { f: bold ? B : R, size: FS, align: c.a || 'left', w: c.w - 2 * PAD })));
      cols.forEach((c) => vline(c.x, y - h, y)); vline(M + CW, y - h, y); hline(M, M + CW, y - h, bold ? 0.8 : 0.4); y -= h;
    };
    if (!T.rows.length) row(cols.map((_, i) => (i === 1 ? 'Chưa có dòng hàng' : '')));
    T.rows.forEach((r) => row(r));
    if (T.total) row(T.total, true);
    y -= 16;
  }
  if (spec.words) { const ls = wrap('Số tiền bằng chữ: ' + spec.words, R, 9.5, CW); need(ls.length * 12); ls.forEach((l, j) => { text(l, M, y, { size: 9.5, f: j === 0 ? R : R }); y -= 12; }); y -= 2; }
  for (const p of spec.after || []) { const ls = wrap(p, R, 9, CW); need(ls.length * 11.5); ls.forEach((l) => { text(l, M, y, { size: 9, color: GREY }); y -= 11.5; }); y -= 2; }

  // Ngày tháng và chữ ký
  const signs = spec.signs || [];
  const hasBox = signs.some((s) => s.idBox);
  need(hasBox ? 200 : 130);
  y -= 6;
  const dateTxt = (spec.place ? spec.place + ', ' : '') + (spec.date ? 'ngày ' + spec.date.slice(8, 10) + ' tháng ' + spec.date.slice(5, 7) + ' năm ' + spec.date.slice(0, 4) : 'ngày …… tháng …… năm ……');
  text(dateTxt, M + CW / 2, y, { size: 9.5, align: 'center', w: CW / 2 }); y -= 18;
  const n = Math.max(1, signs.length), sw = CW / n;
  const top = y;
  signs.forEach((s, i) => {
    const x = M + i * sw; let yy = top;
    wrap(s.t, B, 9.5, sw - 6).forEach((l) => { text(l, x, yy, { f: B, size: 9.5, align: 'center', w: sw }); yy -= 11.5; });
    text(s.sub || '(Ký, ghi rõ họ tên)', x, yy, { size: 8, color: GREY, align: 'center', w: sw }); yy -= 10;
    const nameY = yy - 58;
    if (s.name) text(s.name, x, nameY, { f: B, size: 9.5, align: 'center', w: sw });
    if (s.idNo !== undefined) text('CCCD: ' + (s.idNo || '…………………………'), x, nameY - 13, { size: 8.5, align: 'center', w: sw });
    if (s.idBox) {
      // Ô đặt thẻ CCCD cạnh chữ ký khi chụp ảnh lưu hồ sơ (tỉ lệ thẻ 85,6 × 54 mm)
      const bw = Math.min(sw - 24, 132), bh = bw * 54 / 85.6, bx = x + (sw - bw) / 2, by = nameY - 22 - bh;
      page.drawRectangle({ x: bx, y: by, width: bw, height: bh, borderColor: DASH, borderWidth: 0.7, borderDashArray: [3, 2] });
      text('Đặt CCCD vào đây', bx, by + bh / 2 + 2, { size: 7.5, color: DASH, align: 'center', w: bw });
      text('khi chụp ảnh lưu hồ sơ', bx, by + bh / 2 - 8, { size: 7.5, color: DASH, align: 'center', w: bw });
    }
  });
  y = top - (hasBox ? 200 : 110);
  if (spec.footer) { const ls = wrap(spec.footer, R, 8, CW); if (y - ls.length * 10 < M) newPage(false); ls.forEach((l) => { text(l, M, y, { size: 8, color: GREY }); y -= 10; }); }

  const np = pdf.getPageCount();
  pdf.getPages().forEach((p, i) => { page = p; text((spec.title || '') + ' · Trang ' + (i + 1) + '/' + np, 0, 18, { size: 7.5, color: GREY, align: 'center', w: W }); });
  return pdf.save();
}
