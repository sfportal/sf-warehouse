// Chụp màn hình thật cho trang /super/huong-dan, dùng dữ liệu ví dụ (states.mjs). Chạy lại khi giao diện phần mềm đổi:
//   npm run build
//   npx wrangler d1 migrations apply sf-warehouse --local --persist-to /tmp/hd && npx wrangler pages dev --port 8799 --persist-to /tmp/hd --binding SETUP_KEY=ma-thu
//   node scripts/huong-dan/chup.mjs [ngành,ngành] [ảnh,ảnh]     (cần Playwright)
// Ảnh ra public/super/huong-dan/ (nằm sau đăng nhập Superadmin), tọa độ vùng cần chỉ ra src/data/huong-dan/anh.json.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import sharp from 'sharp';
import { NGANH } from './states.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const B = process.env.SITE || 'http://127.0.0.1:8799', OUT = 'public/super/huong-dan/', MAP = 'src/data/huong-dan/anh.json';
const [onlyG, onlyS] = [2, 3].map((i) => (process.argv[i] ? process.argv[i].split(',') : null));
const SUP = { email: 's@mau.vn', password: 'matkhau123' };
const TC = ['trai-cay'], HO = ['trai-cay', 'fmcg'], MOI = Object.keys(NGANH);

// Vùng cần chỉ: chuỗi CSS, hoặc 'nhãn:…' (ô nhập), 'khung:…' (bảng có tiêu đề), 'nút:…', 'menu'. Nhiều vùng thì gộp lại.
const f = (...a) => a.map((x) => 'nhãn:' + x);
const SAVE = ['.modal .mf .btn.p'];
const open = (h, wait) => async (p) => { await p.evaluate((x) => { location.hash = '#/' + x; }, h); await p.waitForTimeout(wait || 350); };
/** Mở phiếu mới rồi điền sẵn: fn chạy trong trang, nhận chứng từ ED.doc */
const phieu = (kind, fn) => async (p, g) => { await open('doc/' + kind + '/new')(p); await p.evaluate(([s, a]) => { (0, eval)('(' + s + ')')(ED.doc, a); render(); }, [fn.toString(), g]); };

/** Phiếu kiểm kê mẫu: lô đầu hỏng, lô hai hao, còn lại khớp. */
const kiemKe = async (p, st) => { const id = await p.evaluate((st) => {
  const w = S.warehouses[0].id, lines = COUNTS.bookLines(w, todayISO()).slice(0, 6); lines.forEach((l, i) => { l.counted = l.book - (i === 0 ? 5 : i === 1 ? 2 : 0); l.cause = i === 0 ? 'hong' : i === 1 ? 'hao' : ''; });
  S.counts = [{ id: 'KKMAU', no: 'KK001', date: todayISO(), warehouseId: w, status: st, lines, createdBy: 'Trần Quốc Huy', createdAt: new Date().toISOString(), ...(st === 'APPROVED' ? { submittedBy: 'Trần Quốc Huy', approvedBy: 'Lê Thu Hà' } : {}) }]; return 'KKMAU'; }, st);
  await open('count/' + id)(p); };

/** Phiếu sản xuất mẫu của nhà máy. b: 0 vừa mở, 1 đã đưa nguyên liệu, 3 đã nhập thành phẩm và chi phí. */
const me28 = (p, b) => p.evaluate((b) => {
  S.settings.production = { at: new Date().toISOString(), by: 'Mẫu' }; for (const k in S.docs) S.docs[k] = S.docs[k].filter((d) => d.prodId !== 'SXMAU'); rebuildAll(S); const L = allLayers(S).filter((x) => x.productId === 'P1' && x.warehouseId === 'W1' && x.remaining > 100).sort((x, y) => y.remaining - x.remaining)[0], q = Math.min(2000, Math.floor(L.remaining)), n = Math.round(q * .15 / 10), d = todayISO();
  const s = { id: 'SXMAU', no: 'SX028', date: d, warehouseId: 'W1', status: 'OPEN', due: '', note: 'Xoài sấy dẻo', outs: [{ productId: 'P5', qty: n, price: 1800000 }], plan: [{ productId: 'P1', qty: q }], costs: [], byproducts: [], logs: [], method: 'price', createdBy: 'Phạm Văn Nam', createdAt: new Date().toISOString(), history: [] };
  const w = S.products.find((x) => x.id === 'P5'), ct = { id: 'CTMAU', no: 'CT001', name: 'Xoài sấy dẻo thùng 10 kg', note: 'Sấy 62°C, 14 giờ', status: 'Active', ver: 1, allow: 5, loss: 0, outs: [{ productId: 'P5', qty: 30 }], lines: [{ productId: 'P1', kind: 'nl', qty: 300, loss: 84, for: '' }], extras: [], costs: [{ type: 'Nhân công', amount: 6000000 }, { type: 'Điện, nước, gas', amount: 3200000 }], createdBy: 'Lê Thu Hà', createdAt: new Date().toISOString(), history: [] };
  S.recipes = w ? [ct] : []; if (w && b > 0) { s.recipeId = ct.id; s.std = NORM.snap(ct); }
  S.productions = [s]; const post = (k, x) => { const y = createDoc(S, k, x, 'Phạm Văn Nam'); y.status = 'POSTED'; rebuildAll(S); };
  if (b > 0) post('outbounds', { date: d, warehouseId: 'W1', outType: 'Production', prodId: s.id, refNo: s.no, lines: [{ productId: 'P1', qty: q, pickLot: L.lot }] });
  if (b > 2) { s.costs = [{ type: 'Nhân công', amount: 6000000, ref: 'Bảng lương' }, { type: 'Điện, nước, gas', amount: 3500000, ref: 'HĐ điện' }]; post('adjustments', { date: d, warehouseId: 'W2', prodId: s.id, reason: 'Nhập thành phẩm SX028', lines: [{ adj: 'inc', type: 'IN', productId: 'P5', lot: 'SX028-TP-XOAISAY', qty: n, unitCost: 1300000 }] }); }
}, b);

const dien = async (p, o) => { for (const [k, v] of Object.entries(o)) await p.evaluate(([k, v]) => { const e = document.querySelector('[data-pd="' + k + '"]'); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, [k, v]); };

const SHOTS = {
  'thiet-lap': { g: MOI, h: 2300, do: open('setup'), m: { menu: 'menu', dem: ['.db-kpis'], batbuoc: ['khung:1. Mục bắt buộc'], nganh: ['#setup-biz .biz-grid:first-of-type'], loaihinh: ['#setup-biz .biz-grid:last-of-type'], congty: ['#setup-company'], duyet: ['#setup-approval'], tuychon: ['khung:2. Mục tùy chọn'] } },
  'san-pham': { g: MOI, h: 1000, do: async (p, g) => { await open('m/products')(p); await p.evaluate((id) => mfModal('products', id), { 'nha-may': 'P5', 'vat-tu': 'P7', fmcg: 'P7' }[g] || 'P1'); },
    m: { menu: 'menu', ten: f('Mã sản phẩm', 'Tên sản phẩm'), nhom: f('Nhóm sản phẩm', 'Đơn vị tính'), quydoi: f('Đơn vị quy đổi', 'ĐVT quy đổi', '1 ĐVT quy đổi', 'Hệ số quy đổi'), vach: f('Mã vạch'), toithieu: f('Tồn tối thiểu'), dangky: f('Số đăng ký', 'Hạn giấy phép'), nhandoc: f('Hoạt chất', 'Nhóm độc'), handung: f('Hạn dùng (tháng'), khonghan: f('Không có hạn dùng'), luu: SAVE } },
  'nha-cung-cap': { g: ['trai-cay', 'fmcg', 'vat-tu', 'htx'], h: 1000, do: async (p) => { await open('m/suppliers')(p); await p.evaluate(() => mfModal('suppliers', 'S1')); },
    m: { menu: 'menu', ten: f('Mã nhà cung cấp', 'Mã NCC', 'Tên'), loai: f('Loại'), giayto: f('Số căn cước', 'CCCD', 'Số CCCD', 'Mã số thuế', 'MST'), diachi: f('Địa chỉ'), nganhang: f('Tài khoản', 'Ngân hàng', 'Số tài khoản'), msvt: f('Mã số vùng trồng'), dientich: f('Diện tích', 'Sản lượng đăng ký'), luu: SAVE } },
  'khach-hang': { g: ['trai-cay', 'fmcg', 'vat-tu', 'nha-may'], h: 900, do: async (p) => { await open('m/customers')(p); await p.evaluate(() => mfModal('customers', 'C1')); },
    m: { menu: 'menu', ten: f('Mã khách hàng', 'Tên'), loai: f('Loại'), giayto: f('Mã số thuế', 'MST', 'Địa chỉ', 'Điện thoại'), luu: SAVE } },
  kho: { g: ['trai-cay', 'nha-may'], do: async (p) => { await open('m/warehouses')(p); await p.evaluate(() => mfModal('warehouses', 'W1')); }, m: { menu: 'menu', ten: f('Mã kho', 'Tên kho'), diachi: f('Địa điểm', 'Địa chỉ'), luu: SAVE } },
  'vi-tri': { g: HO, do: open('m/locations'), m: { menu: 'menu', them: ['nút:Thêm vị trí kho'], bang: ['.main table'] } },
  'vai-tro': { g: HO, h: 1000, do: open('admin/roles'), m: { menu: 'menu', bang: ['.main table'], them: ['nút:Tạo vai trò mới'] } },
  'hien-truong-qt': { g: HO, h: 1500, do: open('field'), m: { menu: 'menu', viec: ['.fd-tiles'], quantri: ['khung:Dành cho quản trị viên'] } },
  'tai-khoan': { g: TC, url: '/admin/accounts', do: async (p) => { await p.click('#addBtn'); await p.waitForTimeout(300); await p.fill('#fEmail', 'thukho@congty-mau.vn'); await p.locator('#fPw').evaluate((e) => { e.value = 'mat-khau-tam'; e.type = 'text'; }); }, m: { nguoi: ['.field:has(#fUser)'], vaitro: ['.field:has(#fRole)', '.field:has(#fUser)'], email: ['.field:has(#fEmail)', '.field:has(#fPw)'], luu: ['#dOk'] } },
  'ton-dau': { g: HO, do: phieu('openings', (d, g) => { d.date = '2026-12-01'; d.lines[0] = Object.assign(d.lines[0], g === 'fmcg' ? { productId: 'P5', lot: 'TP-GAO-1101', originalDate: '2026-11-01', qty: 80, price: 105000 } : { productId: 'P1', lot: 'TON-0112', originalDate: '2026-11-29', qty: 1200, price: 92000 }); }),
    m: { menu: 'menu', kho: f('Kỳ (ngày', 'Kho'), dong: ['.main table'], luu: ['nút:Lưu nháp', 'nút:Gửi duyệt'] } },
  'cau-hinh': { g: MOI, h: 1900, do: open('admin/settings'), m: { menu: 'menu', luingay: f('Chứng từ lùi ngày'), duyet: f('Bắt buộc phê duyệt'), vitri: f('Bắt buộc nhập vị trí'), tonlau: f('Ngưỡng cảnh báo tồn lâu'), nhom: ['khung:Nhóm sản phẩm', 'khung:Đơn vị tính'], mathang: ['.ind-grid'], csdg: f('Mã số cơ sở đóng gói'), giayphep: f('Số giấy chứng nhận', 'Hạn giấy chứng nhận'), canhhan: f('Cảnh báo LOT sắp hết hạn') } },
  // Điện thoại
  'dt-nhan': { g: MOI, dt: 1750, do: async (p, g) => { await p.evaluate((g) => { const T = g === 'fmcg' || g === 'vat-tu', w = S.warehouses[0].id, d = todayISO();
      UI.fd = { tab: 'new', flow: T ? 'recv' : 'buy', f: T ? { date: d, warehouseId: w, supplierId: 'S4', invoiceNo: '0001234', invoiceDate: d, note: '', lines: [g === 'fmcg' ? { productId: 'P7', qty: 480, price: '6200', lot: 'SUA-180-2612', mfgDate: '2026-12-10', expDate: '2027-06-10' } : { productId: 'P7', qty: 80, price: '92000', lot: 'ABA-2612', mfgDate: '2026-11-20', expDate: '2028-11-20' }] } : { date: d, warehouseId: w, supplierId: 'S2', pay: 'Chuyển khoản', note: '', lines: [{ productId: 'P1', qty: '', price: g === 'nha-may' ? '15000' : '95000', weighs: ['98.5', '102', '95.5', '104'], tare: '6' }] }, done: null }; render(); }, g); },
    m: { nguoiban: ['.fd-pick'], kho: ['nhãnfd:Kho'], hoadon: ['nhãnfd:Số hóa đơn', 'nhãnfd:Ngày hóa đơn'], sanpham: ['nhãnfd:Sản phẩm'], can: ['.fd-f:has(.fd-wl)', 'nhãnfd:Trừ bì'], soluong: ['nhãnfd:Số lượng', 'nhãnfd:Đơn giá'], gia: ['nhãnfd:Đơn giá'], han: ['nhãnfd:Số LOT', 'nhãnfd:Ngày sản xuất', 'nhãnfd:Hạn dùng'], anh: ['khung:Ảnh chứng từ'], gui: ['.fd-bar'] } },
  'dt-ban': { g: [...HO, 'vat-tu', 'nha-may'], dt: 1450, do: async (p, g) => { await p.evaluate((g) => { UI.fd = { tab: 'new', flow: 'sell', f: { date: todayISO(), warehouseId: g === 'nha-may' ? 'W2' : 'W1', customerId: g === 'trai-cay' ? 'C4' : 'C3', pay: 'Công nợ', note: '', lines: [{ fmcg: { productId: 'P6', qty: 12, price: '42000' }, 'vat-tu': { productId: 'P7', qty: 10, price: '118000' }, 'nha-may': { productId: 'P5', qty: 20, price: '1800000' } }[g] || { productId: 'P2', qty: 200, price: '52000' }] }, done: null }; render(); }, g); },
    m: { khach: ['.fd-pick'], hang: ['nhãnfd:Sản phẩm', 'nhãnfd:Số lượng', 'nhãnfd:Đơn giá'], ton: ['.fd-av'], anh: ['khung:Ảnh chứng từ'], gui: ['.fd-bar'] } },
  'dt-cuatoi': { g: HO, dt: 915, do: async (p) => { await p.evaluate(() => { const n = me().name; S.docs.receipts.slice(-3).forEach((d) => { d.createdBy = n; }); S.docs.outbounds.slice(-2).forEach((d) => { d.createdBy = n; }); UI.fd = { tab: 'mine', flow: null, f: null, done: null }; render(); }); await p.waitForTimeout(500); }, m: { tab: ['.fd-tabs'], ds: ['.fd-doc'] } },
  'dt-traton': { g: HO, dt: 915, do: async (p) => { await p.evaluate(() => { UI.fd = { tab: 'stock', flow: null, f: null, done: null }; render(); }); }, m: { tim: ['.fd-search', '.fd-scan'], lot: ['.fd-stk'] } },
  // Nhập
  nhap: { g: MOI, w: 1640, h: 1450, do: async (p, g) => { await phieu('receipts', (d, g) => { const T = g === 'fmcg' || g === 'vat-tu'; d.supplierId = T ? 'S4' : 'S1'; if (T) { d.invoiceNo = '1C26TMA 0000123'; d.invoiceDate = d.date; d.dueDate = '2027-01-27'; } else { d.purchaseDoc = 'bk02'; d.deliverer = 'Trần Thị Hùng'; }
      const loc = (S.locations.find((l) => l.warehouseId === d.warehouseId) || {}).code || ''; Object.assign(d.lines[0], { location: loc }, { fmcg: { productId: 'P7', lot: 'SUA-180-2612', mfgDate: '2026-12-10', expDate: '2027-06-10', qty: 480, price: 6200 }, 'vat-tu': { productId: 'P7', lot: 'ABA-2612', mfgDate: '2026-11-20', expDate: '2028-11-20', qty: 80, price: 92000 }, 'nha-may': { productId: 'P1', qty: 2000, price: 15000 } }[g] || { productId: 'P1', qty: 1250, price: 95000 }); })(p, g); },
    m: { menu: 'menu', tren: f('Ngày nhập', 'Kho nhập'), ncc: f('Nhà cung cấp'), chungtu: f('Chứng từ mua', 'Số bảng kê'), hoadon: f('Số hóa đơn', 'Ngày hóa đơn'), hantt: f('Hạn thanh toán'), hang: ['khung:Chi tiết hàng nhập'], tep: ['.att-panel'], gui: ['nút:Lưu nháp', 'nút:Gửi duyệt'] } },
  'chi-phi': { g: HO, h: 1300, do: phieu('costs', (d) => { const r = S.docs.receipts.filter((x) => x.status === 'POSTED').slice(-1)[0]; d.receiptIds = [r.id]; d.receiptId = r.id; d.lines = [Object.assign(d.lines[0] || {}, { type: 'freight', amount: 1800000, method: 'qty' })]; }),
    m: { menu: 'menu', phieu: ['nhãnf:Các phiếu nhập'], khoan: ['.cost-box .row'], phanbo: ['.cost-box .tw'], gui: ['nút:Lưu nháp', 'nút:Gửi duyệt'] } },
  duyet: { g: HO, do: async (p) => { const id = await p.evaluate(() => S.docs.receipts.find((d) => d.status === 'SUBMITTED').id); await open('doc/receipts/' + id)(p); }, m: { menu: 'menu', buoc: ['.steps', '.stp', '.page-h small'], duyet: ['nút:Phê duyệt'], tra: ['nút:Trả về nháp'], gop: ['nút:Duyệt & ghi sổ'], tt: ['khung:Thông tin phiếu nhập'] } },
  'danh-sach': { g: HO, do: open('list/receipts'), m: { menu: 'menu', loc: ['.filters'], bang: ['.main table'] } },
  'da-ghi': { g: HO, h: 3900, do: async (p) => { const id = await p.evaluate(() => { const n = {}; allAllocs(S).forEach((a) => { n[a.outboundId] = (n[a.outboundId] || 0) + 1; }); return S.docs.outbounds.filter((d) => d.status === 'POSTED' && d.outType === 'Sales').sort((a, b) => n[a.id] - n[b.id])[0].id; }); await open('doc/outbounds/' + id, 700)(p); }, m: { menu: 'menu', dao: ['nút:Đảo chứng từ'], in: ['khung:In chứng từ'], giao: ['.dlv-panel'], tep: ['.att-panel'] } },
  // Xuất
  xuat: { g: MOI, h: 1300, do: phieu('outbounds', (d, g) => { d.warehouseId = g === 'nha-may' ? 'W2' : 'W1'; d.outType = 'Sales'; d.customerId = g === 'fmcg' ? 'C8' : g === 'vat-tu' ? 'C1' : g === 'nha-may' ? 'C2' : 'C1'; if (g === 'trai-cay' || g === 'htx') { d.containerNo = 'TGHU 812345-6'; d.sealNo = 'VN1234567'; } d.dueDate = '2027-01-10'; d.lines[0] = Object.assign(d.lines[0], { fmcg: { productId: 'P6', qty: 12, price: 42000 }, 'vat-tu': { productId: 'P7', qty: 20, price: 118000 }, 'nha-may': { productId: 'P5', qty: 100, price: 1800000 } }[g] || { productId: 'P1', qty: 5000, price: 110000 }); }),
    m: { menu: 'menu', tren: f('Ngày xuất', 'Kho xuất', 'Loại xuất'), khach: f('Khách hàng'), cont: f('Số container', 'Số seal', 'Chênh lệch cân'), hoadon: f('Số hóa đơn GTGT'), hantt: f('Hạn thanh toán'), hang: ['khung:Chi tiết hàng xuất'], gia: ['khung:Giá bán'], tep: ['.att-panel'], xem: ['nút:Xem trước phân bổ FIFO'], gui: ['nút:Lưu nháp', 'nút:Gửi duyệt'] } },
  fifo: { g: HO, do: async (p, g) => { await phieu('outbounds', (d, g) => { d.warehouseId = 'W1'; d.customerId = 'C1'; Object.assign(d.lines[0], g === 'fmcg' ? { productId: 'P6', qty: 12, price: 42000 } : { productId: 'P1', qty: 5000, price: 110000 }); })(p, g); await p.click('[data-act="docDo"][data-a="preview"]'); await p.waitForTimeout(400); }, m: { bang: ['.modal', '.drawer'] } },
  'mo-me': { g: ['nha-may'], h: 900, do: async (p) => { await me28(p, 0); await open('prod')(p); await p.evaluate(() => { ACT.pdNew({}); }); await dien(p, { rc: 'CTMAU' }); await dien(p, { wh: 'W1', 'outs.0.qty': '30', 'outs.0.price': '1800000', note: 'Xoài sấy dẻo' }); }, m: { menu: 'menu', ct: f('Công thức'), can: ['#pdPlan'], tren: f('Ngày bắt đầu', 'Kho lấy', 'Dự kiến xong'), tp: ['.modal .pd-l'], luu: SAVE } },
  'cong-thuc': { g: ['nha-may'], h: 1250, do: async (p) => { await me28(p, 0); await open('prod/recipe/CTMAU')(p); }, m: { menu: 'menu', tren: ['khung:Thông tin công thức'], tp: ['khung:Thành phẩm của một mẻ'], nl: ['khung:Nguyên liệu, phụ gia'], kq: ['.db-kpis'], luu: ['nút:Lưu công thức'] } },
  'so-dinh-muc': { g: ['nha-may'], h: 1250, do: async (p) => { await me28(p, 3); await open('prod/SXMAU')(p); }, m: { menu: 'menu', o: ['.db-kpis'], bang: ['khung:Nguyên liệu, phụ gia'], xong: ['nút:Hoàn tất'] } },
  'gia-thanh': { g: ['nha-may'], h: 1950, do: async (p) => { await me28(p, 3); await open('prod/SXMAU')(p); }, m: { menu: 'menu', cp: ['nút:Chi phí'], xong: ['nút:Hoàn tất'], gia: ['khung:Giá thành', 'khung:Giá tạm'], giay: ['khung:Giấy tờ của mẻ'] } },
  'truy-xuat': { g: HO, h: 1000, do: async (p) => { const id = await p.evaluate(() => S.docs.outbounds.filter((d) => d.status === 'POSTED' && d.outType === 'Sales').slice(-1)[0].id); await open('trace/o/' + id)(p); }, m: { menu: 'menu', duong: ['khung:Đường đi của hàng'], nguon: ['khung:Nguồn hàng chi tiết'], khach: ['nút:Gửi cho khách'], xacnhan: ['nút:Xác nhận lô đã giao', 'nút:Gửi cho khách'] } },
  'truy-xuat-tim': { g: HO, do: open('trace'), m: { menu: 'menu', tim: ['#page .filters', '#page .panel'], bang: ['.main table'] } },
  'ho-so': { g: HO, h: 1400, do: open('hoso'), m: { menu: 'menu', o: ['.db-kpis', '.kpis'], tab: ['#page .tabs'], ds: ['khung:Giấy tờ của doanh nghiệp'], hoi: ['khung:Năm câu hỏi'] } },
  'doi-soat': { g: HO, h: 1200, do: open('doisoat'), m: { menu: 'menu', cap: ['khung:Các cặp số'], chot: ['nút:Chốt số', 'nút:Chốt lại'] } },
  'xuat-xuong': { g: ['nha-may'], h: 850, do: async (p) => { await me28(p, 0); await open('prod/SXMAU')(p); await p.evaluate(() => { ACT.pdIn({ a: 'SXMAU' }); }); await dien(p, { 'rows.0.productId': 'P1', 'rows.0.qty': '2000' }); }, m: { menu: 'menu', ngay: f('Ngày đưa vào'), hang: ['.modal .pd-l'], lo: f('Lô'), luu: SAVE } },
  'thanh-pham': { g: ['nha-may'], h: 850, do: async (p) => { await me28(p, 1); await open('prod/SXMAU')(p); await p.evaluate(() => { ACT.pdOut({ a: 'SXMAU' }); }); await dien(p, { 'rows.0.qty': '30', 'rows.0.exp': '2027-12-30' }); }, m: { menu: 'menu', kho: f('Ngày về kho', 'Về kho nào'), dong: ['.modal .pd-l'], lo: f('Mã lô', 'Hạn dùng'), luu: SAVE } },
  'giao-nhan': { g: HO, do: async (p) => { await p.evaluate(() => { ['done', 'transit', 'done', 'issue', 'done'].forEach((s, i) => { [S.docs.outbounds, S.docs.receipts].forEach((L, j) => { const d = L.filter((x) => x.status === 'POSTED').slice(-1 - i)[0]; if (d) d.delivery = { status: j && s === 'issue' ? 'done' : s }; }); }); }); await open('ops/delivery')(p); }, m: { menu: 'menu', o: ['.db-kpis'], bang: ['.main table'] } },
  'xuat-khau': { g: TC, do: open('ops/export', 700), m: { menu: 'menu', o: ['.db-kpis'], bang: ['.main table'] } },
  // Tiền
  'phai-tra': { g: HO, do: open('debt/payable'), m: { menu: 'menu', o: ['.db-kpis', '.kpis', '.main .g4', '.main .g3'], bang: ['.main table'], lap: ['nút:Lập phiếu chi'] } },
  'phieu-chi': { g: HO, do: async (p) => { await open('debt/payable')(p); await p.evaluate(() => { const x = S.suppliers.map((v) => [v.id, DEBT.ledgerOf('supplier', v.id).bal]).sort((u, v) => v[1] - u[1])[0][0]; ACT.payNew({ a: 'PAY', b: x }); }); await p.waitForTimeout(300); }, m: { ai: f('Trả cho', 'Ngày', 'Số tiền'), cach: f('Hình thức', 'Tài khoản'), phieu: f('Thanh toán cho chứng từ'), luu: SAVE } },
  'phai-thu': { g: [...HO, 'nha-may'], do: open('debt/receivable'), m: { menu: 'menu', o: ['.db-kpis', '.kpis', '.main .g4', '.main .g3'], bang: ['.main table'], lap: ['nút:Lập phiếu thu'] } },
  'bang-ke': { g: TC, do: open('debt/bk02'), m: { menu: 'menu', thang: ['.main .ph'], bang: ['.main table'], pdf: ['nút:Tải PDF', 'nút:Gửi sang Ký số'] } },
  container: { g: TC, do: open('debt/container'), m: { menu: 'menu', o: ['.db-kpis', '.kpis', '.main .g4', '.main .g3'], bang: ['.main table'] } },
  // Kho
  'ton-kho': { g: [...HO, 'nha-may', 'vat-tu'], do: open('stock'), m: { menu: 'menu', loc: ['.filters'], bang: ['.main table'] } },
  lot: { g: HO, do: open('layers'), m: { menu: 'menu', loc: ['.filters'], bang: ['.main table'] } },
  'han-dung': { g: ['fmcg', 'vat-tu'], do: open('expiry'), m: { menu: 'menu', o: ['.db-kpis'], bang: ['.main table'] } },
  'kiem-ke-ds': { g: HO, do: open('count'), m: { menu: 'menu', lap: ['nút:Lập phiếu kiểm kê'] } },
  'kiem-ke': { g: HO, h: 1000, do: async (p) => { await kiemKe(p, 'DRAFT'); }, m: { menu: 'menu', dong: ['khung:Chênh lệch theo LOT'], gui: ['nút:Gửi duyệt'] } },
  'kiem-ke-duyet': { g: HO, h: 1000, do: async (p) => { await kiemKe(p, 'APPROVED'); }, m: { menu: 'menu', xuly: ['nút:Lập phiếu xử lý'], giay: ['khung:Giấy tờ'] } },
  huy: { g: HO, h: 1000, do: phieu('disposals', (d, g) => { d.warehouseId = 'W1'; d.reason = g === 'fmcg' ? 'Sữa chua hết hạn dùng' : 'Trái dập, thối khi phân loại'; const p = g === 'fmcg' ? 'P8' : 'P1', L = allLayers(S).find((x) => x.productId === p && x.warehouseId === 'W1' && x.remaining > 5); Object.assign(d.lines[0], { productId: p, lot: L ? L.lot : '', qty: g === 'fmcg' ? 48 : 35 }); }), m: { menu: 'menu', lydo: f('Lý do hủy', 'Kho'), dong: ['khung:Hàng cần hủy'], tep: ['.att-panel'], gui: ['nút:Lưu nháp', 'nút:Gửi duyệt'] } },
  hoan: { g: HO, h: 1000, do: async (p) => { await open('doc/returns/new')(p); await p.evaluate(() => { const o = S.docs.outbounds.filter((d) => d.status === 'POSTED' && d.outType === 'Sales').slice(-1)[0], e = document.querySelector('[data-e="h.outboundId"]'); e.value = o.id; e.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(300); await p.evaluate(() => { ED.doc.reason = 'Khách trả hàng lỗi bao bì'; if (ED.doc.lines[0]) ED.doc.lines[0].qty = 2; render(); }); }, m: { menu: 'menu', goc: f('Phiếu xuất gốc'), lydo: f('Lý do hoàn'), dong: ['.main table'], gui: ['nút:Lưu nháp', 'nút:Gửi duyệt'] } },
  // Thuế
  thue: { g: HO, h: 1000, do: open('tax'), m: { menu: 'menu', viec: ['khung:Tự kiểm'], han: ['khung:Hạn nộp'] } },
  'tien-mat': { g: HO, do: open('tax/tienmat'), m: { menu: 'menu', loc: ['#page .panel .ph'], bang: ['.main table'] } },
  'thue-suat': { g: HO, do: async (p) => { await p.evaluate(() => { if (!S.products.some((x) => x.vat === '8%')) S.products.slice(-2).forEach((x) => { x.vat = '8%'; }); }); await open('tax/thuesuat')(p); }, m: { menu: 'menu', bang: ['.main table'], duyet: ['nút:Duyệt', 'nút:Đổi sang'] } },
  'so-hoa-don': { g: HO, do: async (p) => { await p.evaluate(() => { const L = S.docs.outbounds.filter((d) => d.status === 'POSTED' && d.outType === 'Sales').sort((a, b) => a.date < b.date ? 1 : -1); L.forEach((d, i) => { if (i < 4) { delete d.vatNo; delete d.taxInfo; if (d.exportInfo) delete d.exportInfo.vatNo; } else d.taxInfo = { vatNo: '1C26TMA' + String(i).padStart(4, '0'), vatDate: d.date }; }); }); await open('tax/hoadon')(p); }, m: { menu: 'menu', o: ['.kpis', '.main .g3', '.db-kpis'], bang: ['.main table'], luu: ['nút:Lưu số hóa đơn'] } },
  // Cần có sẵn tin trong bảng tenant_integrations (tenant_id = 0) hoặc máy ra được ba trang chinhphu.vn
  'tin-thue': { g: HO, h: 1000, do: async (p) => { await open('tax/tin')(p); await p.waitForSelector('.tx-news button', { timeout: 60000 }); }, m: { menu: 'menu', loc: ['#page .db-per'], khuyen: ['khung:Khuyến nghị'], nguon: ['khung:Nguồn tin'] } },
  'lich-thue': { g: HO, h: 1000, do: open('tax/lich'), m: { menu: 'menu', ky: ['.page-h .seg', '#page .seg', 'nút:Khai theo quý'], lich: ['.tx-cal'], chuanbi: ['khung:Chuẩn bị'] } },
  'ho-so-bk': { g: TC, do: open('tax/bangke'), m: { menu: 'menu', bang: ['.main table'] } },
  'hoan-thue': { g: TC, h: 1000, do: open('tax/hoanthue'), m: { menu: 'menu', o: ['.kpis', '.main .g3', '.db-kpis'], bang: ['khung:Các container'] } },
  'doanh-thu': { g: HO, h: 1000, do: open('tax/doanhthu'), m: { menu: 'menu', moc: ['#page .panel'], ngoai: ['khung:Doanh thu ngoài'] } },
  // Xem số
  'tong-quan': { g: MOI, h: 1700, do: async (p) => { await open('dashboard', 700)(p); await p.evaluate(() => { UI.modal = null; render(); }); }, m: { menu: 'menu', ky: ['nút:7 ngày', 'nút:Toàn bộ'], o: ['.db-kpis'], canhbao: ['.db-alerts'], thongbao: ['.nh-bar'] } },
  // Trình duyệt chụp ảnh chặn thông báo sẵn, nên đặt lại như điện thoại chưa bật.
  'thong-bao': { g: TC, w: 412, h: 1900, do: async (p) => { await p.evaluate(() => { localStorage.setItem('sf.push.off', '1'); Object.defineProperty(Notification, 'permission', { get: () => 'default', configurable: true }); }); await open('nhac', 700)(p); await p.evaluate(() => render()); }, m: { may: ['khung:Trên máy này'], thu: ['nút:Kiểm tra thông báo'], loai: ['khung:Loại tin'], tonghop: ['khung:Tổng hợp cuối ngày'], yen: ['khung:Giờ yên lặng'] } },
  'tong-hop': { g: TC, w: 412, h: 900, do: open('nhac/today', 900), m: { can: ['khung:Cần xử lý'], ngay: ['khung:Trong ngày'] } },
  'so-kho': { g: HO, do: async (p) => { await open('r/nxt')(p); await p.locator('.tabs button', { hasText: 'Tổng hợp theo sản phẩm' }).click(); await p.waitForTimeout(300); }, m: { menu: 'menu', tab: ['.tabs'], loc: ['.filters'], bang: ['.main table'] } },
  'thanh-vien': { g: ['htx'], do: open('htx'), m: { menu: 'menu', o: ['.db-kpis'], bang: ['.main table'] } },
};

/** Đo vùng: gộp các hình chữ nhật tìm thấy, trả [x, y, rộng, cao] theo phần nghìn của ảnh. */
const measure = (m) => {
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 ? r : null; }, all = (q, r) => [...(r || document).querySelectorAll(q)];
  const root = document.querySelector('.modal') || document, out = {}, miss = [];
  const find = (q) => {
    if (q === 'menu') return all('.side a.on, .nav a.on').filter(vis).slice(0, 1);
    const i = q.indexOf(':'), k = q.slice(0, i), v = q.slice(i + 1).toLowerCase(), st = (e) => e.textContent.replace(/\*/g, '').trim().toLowerCase().startsWith(v);
    if (k === 'nhãn' || k === 'nhãnf') return all('.f', root).filter((e) => { const l = e.querySelector('label'); return l && st(l) && vis(e); }).slice(0, k === 'nhãnf' ? 1 : 2);
    if (k === 'nhãnfd') return all('.fd-f').filter((e) => { const l = e.querySelector('span'); return l && st(l) && vis(e); }).slice(0, 1);
    if (k === 'khung') return all('.panel').filter((e) => { const h = e.querySelector('h2'); return h && st(h) && vis(e); }).slice(0, 1);
    if (k === 'nút') return all('button, a.btn', root).filter((e) => st(e) && vis(e)).slice(0, 1);
    return all(q).filter(vis).slice(0, 1);
  };
  for (const [k, qs] of Object.entries(m)) {
    const rs = (Array.isArray(qs) ? qs : [qs]).flatMap(find).map(vis).filter(Boolean); if (!rs.length) { miss.push(k); continue; }
    const W = innerWidth, H = innerHeight, x = Math.max(0, Math.min(...rs.map((r) => r.left))), y = Math.max(0, Math.min(...rs.map((r) => r.top))), X = Math.min(W, Math.max(...rs.map((r) => r.right))), Y = Math.min(H, Math.max(...rs.map((r) => r.bottom)));
    if (Y - y < 3) { miss.push(k + ' (ngoài ảnh)'); continue; }
    out[k] = [x / W, y / H, (X - x) / W, (Y - y) / H].map((n) => Math.round(n * 1000));
  }
  return { out, miss };
};

mkdirSync(OUT, { recursive: true });
const map = existsSync(MAP) ? JSON.parse(readFileSync(MAP, 'utf8')) : {}, browser = await chromium.launch({ args: ['--lang=vi-VN'], env: { ...process.env, LANGUAGE: 'vi_VN', LANG: 'vi_VN.UTF-8' } });
const CTX = { locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', deviceScaleFactor: 1.25 };
await fetch(B + '/api/auth/setup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ setupKey: 'ma-thu', ...SUP }) });
async function nganh(g) {
  const c = await browser.newContext({ ...CTX, viewport: { width: 1360, height: 850 } }); await c.route(/googleapis|cdnjs|gstatic/, (r) => r.abort());
  const J = async (u, d) => { const r = await c.request.post(B + u, { data: d }); if (!r.ok()) throw new Error(u + ' ' + r.status() + ' ' + (await r.text()).slice(0, 200)); return r.json(); };
  await J('/api/super/login', SUP);
  const [mau, bien] = NGANH[g], code = 'HD-' + g.toUpperCase(), who = { tenant: code, email: 'chu-' + g + '@mau.vn', password: 'matkhau123' };
  let t = (await (await c.request.get(B + '/api/super/tenants')).json()).tenants.find((x) => x.code === code);
  if (!t) t = await J('/api/super/tenants', { code, name: 'Mẫu', ownerEmail: who.email, password: who.password, mustChange: false });
  await J('/api/super/tenants/' + t.id + '/sample', { sample: mau, confirm: 'NAP-MAU' }); await c.request.post(B + '/api/super/logout', { data: {} }); await J('/api/auth/login', who);
  const p = await c.newPage(); p.on('pageerror', (e) => console.log(g, 'LỖI TRANG', e.message)); p.on('dialog', (d) => d.accept());
  const ready = async () => { await p.waitForFunction(() => document.querySelector('.nav a, .fd-tabs'), null, { timeout: 15000 }); await p.waitForTimeout(500); };
  await p.goto(B + '/'); await ready();
  const s = bien(await p.evaluate(() => JSON.parse(JSON.stringify(S)))); 
  // Máy chủ không nhận dữ liệu ví dụ của vài ngành (đổi ngành, sửa phiếu đã ghi sổ), nên tải lại trang là phải đặt lại.
  const dat = (q) => q.evaluate((x) => { S = x; rebuildAll(S); ACT.tourLater && ACT.tourLater(); render(); }, s);
  await p.evaluate((x) => { S = x; rebuildAll(S); save(); ACT.tourLater(); }, s); await p.waitForTimeout(2200);
  const list = Object.entries(SHOTS).filter(([k, x]) => x.g.includes(g) && (!onlyS || onlyS.includes(k)));
  let at = '/';
  for (const [k, x] of list) {
    try {
      let q = p, tmp;
      await p.setViewportSize(x.dt ? { width: 412, height: x.dt } : { width: x.w || 1360, height: x.h || 850 });
      if (x.khach) { tmp = await browser.newContext({ ...CTX, viewport: { width: 1360, height: 850 } }); q = await tmp.newPage(); await q.route(/googleapis|cdnjs|gstatic/, (r) => r.abort()); }
      const to = x.url || (x.dt ? '/hien-truong' : '/');
      if (x.url || at !== to) { await q.goto(B + to); if (x.url) await q.waitForTimeout(900); else { await ready(); await dat(q); } }
      if (!x.khach) at = x.url ? '' : to;
      if (!x.url) await q.evaluate(() => { ACT.tourLater && ACT.tourLater(); UI.drawer = []; UI.modal = null; ED = null; location.hash = '#/dashboard'; scrollTo(0, 0); });
      if (!x.url) await q.waitForTimeout(120);
      await x.do(q, g); await q.waitForTimeout(250);
      await q.evaluate(() => { document.activeElement && document.activeElement.blur(); const on = document.querySelector('.nav a.on'); if (on) on.scrollIntoView({ block: 'nearest' }); document.querySelectorAll('.toast, .sync-bar, #tour-offer').forEach((e) => e.remove()); });
      const { out, miss } = await q.evaluate(measure, x.m), size = q.viewportSize(), ten = k + '.' + g;
      await sharp(await q.screenshot({ animations: 'disabled', caret: 'hide' })).webp({ quality: 55, effort: 4 }).toFile(OUT + ten + '.webp');
      map[ten] = { w: size.width, h: size.height, m: out }; if (miss.length) console.log(`${ten} không thấy: ${miss.join(', ')}`); if (tmp) await tmp.close();
    } catch (e) { at = ''; console.log(`${k}.${g} HỎNG ${e.message.split('\n')[0]}`); }
  }
  console.log(g, list.length, 'ảnh'); await c.close();
}
await Promise.all(MOI.filter((g) => !onlyG || onlyG.includes(g)).map(nganh)); await browser.close();
mkdirSync('src/data/huong-dan', { recursive: true });
writeFileSync(MAP, '{\n' + Object.keys(map).sort().map((k) => JSON.stringify(k) + ':' + JSON.stringify(map[k])).join(',\n') + '\n}\n');
