// Dựng bộ mẫu "Công ty TNHH Nông sản Mô Phỏng A, tháng 12/2026": 22 bộ chứng từ kèm bản PDF, có sẵn các lỗi hay gặp ngoài thực tế.
//   node scripts/ke-toan/tao-mau.mjs <HoSo_MoPhong_22Bo_T12-2026.pdf>
// Ra functions/_lib/samples/ke-toan-mo-phong.json và public/mau/ke-toan-mo-phong.bin (cùng định dạng gói tệp của scripts/mau-krongpac).
// Mọi tên, mã số thuế, căn cước, tài khoản đều là số giả; trang nào cũng in "MÔ PHỎNG, KHÔNG CÓ GIÁ TRỊ PHÁP LÝ".
import { readFileSync, writeFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';

const SEED = JSON.parse(readFileSync(new URL('../../functions/_lib/seed-state.json', import.meta.url)));
const GD = 'Nguyễn Mô Phỏng', KT = 'Trần Kế Toán Mẫu', TK = 'Phạm Thủ Kho Mẫu', at = (d, h) => `${d}T${h}:00.000Z`, day = (n) => `2026-12-${String(n).padStart(2, '0')}`;
let seq = 0; const docs = { openings: [], receipts: [], costs: [], outbounds: [], returns: [], disposals: [], adjustments: [] }, payments = [], files = [];
const mk = (kind, no, d, by, x) => { const doc = { id: 'MP' + ++seq, no, seq, date: d, status: 'POSTED', warehouseId: 'W1', createdBy: by, createdAt: at(d, '02:00'),
  history: [{ from: 'DRAFT', to: 'SUBMITTED', by, at: at(d, '02:05'), reason: '' }, { from: 'SUBMITTED', to: 'APPROVED', by: GD, at: at(d, '03:00'), reason: '' }, { from: 'APPROVED', to: 'POSTED', by: KT, at: at(d, '08:00'), reason: '' }], postedAt: at(d, '08:00'), postedBy: KT, ...x }; docs[kind].push(doc); return doc; };
let np = 0; const pay = (type, party, partyId, d, amount, method, doc, no, account = '') => payments.push({ id: 'MPP' + ++np, no, type, party, partyId, date: d, amount, method, account, note: (type === 'PAY' ? 'Trả tiền ' : 'Nhận tiền ') + doc.no, docIds: [doc.id], status: 'POSTED', createdBy: KT, createdAt: at(d, '08:30') });
const file = (kind, doc, cat, name, ...pages) => files.push({ kind, doc: doc.id, cat, name: name + '.pdf', at: doc.createdAt.slice(0, 19).replace('T', ' '), pages });

const vuon = [['Nguyễn Văn Mẫu Một', '000000000101', 2, '3,0'], ['Trần Thị Mẫu Hai', '000000000102', 3, '3,2'], ['Lê Văn Mẫu Ba', '000000000103', 4, '2,8'], ['Phạm Thị Mẫu Bốn', '00000000104', 5, '2,9'], ['Hoàng Văn Mẫu Năm', '000000000105', 6, '0,5'], ['Đỗ Văn Mẫu Sáu', '000000000106', 7, '']];
const suppliers = vuon.map(([name, idNo, thon, ha], i) => ({ id: 'S' + (i + 1), code: 'NV' + String(i + 1).padStart(3, '0'), name, kind: ha ? 'Nhà vườn' : 'Lái cá nhân', tax: '', idNo, bank: 'Ngân hàng Mô Phỏng 00000000' + String(101 + i).padStart(4, '0'), address: `Thôn ${thon}, xã Mô Phỏng, tỉnh Đắk Lắk`, area: ha, phone: '', status: 'Active', note: '' }))
  .concat([['CÔNG TY TNHH BAO BÌ MÔ PHỎNG E', '0000000005'], ['CÔNG TY TNHH VẬN TẢI MÔ PHỎNG F', '0000000006']].map(([name, tax], i) => ({ id: 'S' + (7 + i), code: 'DV00' + (i + 1), name, kind: 'Công ty', tax, idNo: '', bank: 'Ngân hàng Mô Phỏng 00000000020' + i, address: 'Tỉnh Đắk Lắk', phone: '', status: 'Active', note: '' })));
const customers = [['C1', 'KH-CN01', 'MO PHONG FRUIT IMPORT CO., LTD', 'Xuất khẩu', '', 'Pingxiang, Guangxi, China'], ['C2', 'KH-C', 'CÔNG TY TNHH CHẾ BIẾN MÔ PHỎNG C', 'Công ty', '0000000003', 'Tỉnh Đắk Lắk'], ['C3', 'KH-D', 'HỘ KINH DOANH MÔ PHỎNG D', 'Hộ kinh doanh', '000000000104', 'Tỉnh Đắk Lắk']]
  .map(([id, code, name, kind, tax, address]) => ({ id, code, name, kind, tax, address, country: id === 'C1' ? 'Trung Quốc' : 'Việt Nam', phone: '', status: 'Active' }));

// [ngày, nhà cung cấp, kg loại A, giá A, kg hàng dạt, trang phiếu nhập, trang bảng kê, các trang chứng từ tiền]
const NHAP = [[2, 1, 6100, 91000, 500, 1, 2, [3]], [3, 2, 6200, 90500, 520, 4, 5, [6]], [4, 3, 5900, 92000, 480, 7, 8, [9, 10, 11]], [7, 4, 6510, 90000, 510, 12, 13, [14]], [8, 6, 6000, 93000, 490, 15, 16, [17]], [9, 5, 5800, 91500, 500, 18, 19, [20]],
  [12, 1, 6050, 92500, 500, 21, 22, [23]], [13, 2, 6100, 108000, 510, 24, 25, [26]], [14, 6, 6000, 94000, 490, 27, 28, [29]], [17, 3, 6200, 93000, 500, 30, 31, [32]], [18, 4, 5950, 93500, 500, 34, 35, [36]], [19, 5, 6100, 94000, 500, 37, 38, [39]]];
const XUAT = [[5, 'MPCU1000011', 44, { vat: '0000301', vd: 11 }], [10, 'MPCU1000022', 53, { vat: '0000302', vd: 0 }], [15, 'MPCU1000033', 62, { vat: '0000303', vd: 0 }], [21, 'MPCU1000044', 71, { vat: '0000304', vd: 22, noPhyto: 1 }]];
const NOI = [[6, 2, 1500, 56000, '0000311', 79], [11, 3, 1400, 57000, '0000312', 81], [16, 2, 1500, 56000, '', 83], [22, 2, 1400, 56500, '0000313', 84]];
const bank = (s) => suppliers[s - 1].bank;
const jobs = [
  ...NHAP.map(([n, s, a, ga, b, p1, p2, tien], i) => [n, 0, () => {
    const k = String(i + 1).padStart(3, '0'), d = day(n), lot = (x) => `${x}${String(n).padStart(2, '0')}12-${suppliers[s - 1].code}`;
    const r = mk('receipts', 'NK' + k, d, TK, { supplierId: 'S' + s, deliverer: suppliers[s - 1].name, purchaseDoc: 'bk02', bkNo: 'BK' + k, invoiceNo: '', dueDate: d, note: '', lines: [{ lineNo: 1, productId: 'P1', lot: lot('A'), location: 'Kho mát', qty: a, price: ga, unit: 'Kg' }, { lineNo: 2, productId: 'P2', lot: lot('B'), location: 'Khu hàng dạt', qty: b, price: 45000, unit: 'Kg' }] });
    const all = a * ga + b * 45000; file('receipts', r, 'record', 'Phiếu nhập kho ' + r.no, p1); file('receipts', r, 'invoice', 'Bảng kê ' + r.bkNo, p2);
    if (tien.length === 3) { // NK003: chuyển khoản phần lớn, 7 triệu trả tiền mặt cùng ngày
      pay('PAY', 'supplier', 'S' + s, d, all - 7e6, 'Chuyển khoản', r, 'UNC-N03', bank(s)); pay('PAY', 'supplier', 'S' + s, d, 3e6, 'Tiền mặt', r, 'PC-N03-2'); pay('PAY', 'supplier', 'S' + s, d, 4e6, 'Tiền mặt', r, 'PC-N03-3');
      file('receipts', r, 'cash', 'Ủy nhiệm chi UNC-N03', tien[0]); file('receipts', r, 'cash', 'Phiếu chi tiền mặt PC-N03', tien[1], tien[2]);
    } else { const u = 'UNC-N' + String(i + 1).padStart(2, '0'); pay('PAY', 'supplier', 'S' + s, d, all, 'Chuyển khoản', r, u, bank(s)); file('receipts', r, 'cash', 'Ủy nhiệm chi ' + u, tien[0]); }
    if (i === 9) file('receipts', r, 'contract', 'Giấy ủy quyền nhận tiền', 33);
  }]),
  ...[[4, 'CP001', 7, '0000131', 'Thùng carton 5 lớp, 8.000 thùng', 140e6, 40, 'UNC-N13'], [21, 'CP002', 8, '0000207', 'Vận chuyển container lạnh, 4 chuyến', 96e6, 42, 'UNC-N14']].map(([n, no, s, inv, desc, amt, p, u]) => [n, 1, () => {
    const d = day(n), L = (lineNo, type, t, amount) => ({ lineNo, type, desc: t, amount, method: 'weight', params: {}, capitalize: false, sign: 1, alloc: {} });
    const first = docs.receipts[0].id, c = mk('costs', no, d, TK, { supplierId: 'S' + s, receiptId: first, receiptIds: [first], invoiceNo: inv, note: desc, lines: [L(1, n === 4 ? 'direct' : 'freight', desc, amt), L(2, 'vat', 'Thuế GTGT 8%', amt * 0.08)] });
    pay('PAY', 'supplier', 'S' + s, d, amt * 1.08, 'Chuyển khoản', c, u, bank(s)); file('costs', c, 'invoice', 'Hóa đơn ' + inv, p); file('costs', c, 'cash', 'Ủy nhiệm chi ' + u, p + 1);
  }]),
  ...XUAT.map(([n, cont, p, x], i) => [n, 2, () => {
    const d = day(n), no = 'XK00' + (i + 1), last = x.noPhyto ? 76 : p + 5, o = mk('outbounds', no, d, GD, { outType: 'Sales', customerId: 'C1', refNo: 'HD-MP-2026-01', containerNo: cont, dueDate: day(Math.min(31, n + 7)), note: 'Xuất khẩu sầu riêng tươi, giao tại cửa khẩu Hữu Nghị',
      exportInfo: { destCountry: 'Trung Quốc', contractNo: 'HD-MP-2026-01', incoterms: 'DAP', borderGate: 'Hữu Nghị', invoiceNo: 'CI-MP-0' + (i + 1), customsNo: '00000000000' + (i + 1), customsDate: d, bolNo: 'BL-MP-0' + (i + 1), phytoNo: x.noPhyto ? '' : 'KD-MP-0' + (i + 1), vatNo: x.vat, vatDate: day(x.vd || n), msvt: 'VN-DLOR-0001, VN-DLOR-0002', packCode: 'VN-DLPH-0001' }, lines: [{ lineNo: 1, productId: 'P1', qty: 18000, price: 109145, unit: 'Kg' }] });
    file('outbounds', o, 'contract', 'Phụ lục hợp đồng HD-MP-2026-01', p); file('outbounds', o, 'record', 'Phiếu xuất kho ' + no, p + 1); file('outbounds', o, 'commercial', 'Hóa đơn thương mại, phiếu đóng gói CI-MP-0' + (i + 1), p + 2, p + 3);
    file('outbounds', o, 'customs', 'Tờ khai hải quan', p + 4); file('outbounds', o, 'bol', 'Vận đơn BL-MP-0' + (i + 1), last); if (!x.noPhyto) file('outbounds', o, 'phyto', 'Giấy kiểm dịch KD-MP-0' + (i + 1), p + 6);
    file('outbounds', o, 'vat', 'Hóa đơn GTGT ' + x.vat, x.noPhyto ? 77 : p + 7); file('outbounds', o, 'cash', 'Giấy báo có GBC-X0' + (i + 1), x.noPhyto ? 78 : p + 8);
    pay('RECEIPT', 'customer', 'C1', day(n + 5), 18000 * 109145, 'Chuyển khoản', o, 'GBC-X0' + (i + 1));
  }]),
  ...NOI.map(([n, c, q, g, vat, p], i) => [n, 3, () => {
    const d = day(n), no = 'XK00' + (i + 5), o = mk('outbounds', no, d, GD, { outType: 'Sales', customerId: 'C' + c, refNo: '', vatNo: vat, ...(vat && { taxInfo: { vatDate: d } }), dueDate: d, note: '', lines: [{ lineNo: 1, productId: 'P2', qty: q, price: g, unit: 'Kg' }] });
    file('outbounds', o, 'record', 'Phiếu xuất kho ' + no, p); if (vat) file('outbounds', o, 'vat', 'Hóa đơn GTGT ' + vat, p + 1); pay('RECEIPT', 'customer', 'C' + c, d, q * g, 'Chuyển khoản', o, 'BC-X0' + (i + 5));
  }]),
];
jobs.sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach((j) => j[2]());

const s = structuredClone(SEED);
for (const k of ['categories', 'products', 'warehouses', 'suppliers', 'customers', 'locations', 'audit', 'recalcLogs', 'users']) s[k] = [];
const P = (id, code, name, spec) => ({ id, code, name, unit: 'Kg', altUnit: '', altFactor: '', category: 'Sầu riêng', vat: '0%', kind: '', spec, alias: '', status: 'Active', minStock: 0, trackLot: true, trackFifo: true, weightKg: 1, weightVal: 1, weightUnit: 'Kg', defSupplier: '', createdAt: at(day(1), '01:00'), createdBy: GD });
Object.assign(s, { categories: ['Sầu riêng'], products: [P('P1', 'SR-A', 'Sầu riêng tươi loại A', 'Hàng xuất khẩu'), P('P2', 'SR-B', 'Sầu riêng tươi hàng dạt', 'Bán chế biến')], suppliers, customers, docs, payments, derived: {},
  warehouses: [{ id: 'W1', code: 'KHO-MP', name: 'Kho sơ chế Mô Phỏng', status: 'Active', manager: TK, location: 'Thôn 1, xã Mô Phỏng, tỉnh Đắk Lắk' }],
  locations: ['Kho mát', 'Khu hàng dạt'].map((n, i) => ({ id: 'LOC' + (i + 1), code: n, name: n, zone: n, status: 'Active', createdBy: GD, warehouseId: 'W1' })),
  users: [['U1', GD, 'Giám đốc', 'Quản trị viên'], ['U2', KT, 'Kế toán', 'Kế toán'], ['U3', TK, 'Thủ kho', 'Thủ kho']].map(([id, name, title, role]) => ({ id, name, title, role, status: 'Active' })),
  meta: { seq, counters: { receipts: docs.receipts.length, costs: docs.costs.length, outbounds: docs.outbounds.length }, idn: 0, sampleEnd: '2026-12-31', keepDates: true },
  settings: { ...s.settings, company: 'Công ty TNHH Nông sản Mô Phỏng A', bizType: 'fresh', orgType: 'company', industries: ['durian-cn', 'domestic-fresh'], requireApproval: true, requireLocation: false, printInfo: { name: 'CÔNG TY TNHH NÔNG SẢN MÔ PHỎNG A', tax: '0000000001', phone: '', address: 'Thôn 1, xã Mô Phỏng, tỉnh Đắk Lắk', director: GD, accountant: KT } } });
delete s.currentUser;
export { s as S, files };

if (process.argv[2]) {
  const src = await PDFDocument.load(readFileSync(process.argv[2])), blobs = []; let off = 0;
  for (const f of files) {
    const out = await PDFDocument.create(); for (const p of await out.copyPages(src, f.pages.map((x) => x - 1))) out.addPage(p);
    out.setProducer('sf-warehouse'); out.setCreator('Bộ mẫu mô phỏng'); const b = Buffer.from(await out.save()); f.b = [off, b.length]; off += b.length; blobs.push(b); delete f.pages;
  }
  const head = Buffer.from(JSON.stringify({ files }));
  writeFileSync(new URL('../../public/mau/ke-toan-mo-phong.bin', import.meta.url), Buffer.concat([Buffer.from(String(head.length).padStart(8, '0')), head, ...blobs]));
  writeFileSync(new URL('../../functions/_lib/samples/ke-toan-mo-phong.json', import.meta.url), JSON.stringify(s));
  console.log(files.length, 'tệp,', Math.round(off / 1024), 'KB, tệp lớn nhất', Math.round(Math.max(...blobs.map((b) => b.length)) / 1024), 'KB');
}
