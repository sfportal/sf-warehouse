// Dữ liệu mô phỏng bốn đơn vị, tháng 10 đến tháng 12/2026. Tên, mã số thuế, CCCD, số chứng từ đều là giả.
// Mỗi kịch bản là danh sách sự việc thô (mua, chi phí, bán, trả hàng, thu chi). Máy mô phỏng nhập vào phần mềm theo vai trò,
// còn doi-chieu.mjs tự tính kết quả từ chính danh sách này, không dùng hàm nào của phần mềm.
const pad = (n, k = 2) => String(n).padStart(k, '0');
const day = (m, d) => '2026-' + pad(m) + '-' + pad(d);
const add = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const B = 'Chuyển khoản', C = 'Tiền mặt';
const id12 = (n) => '0660990' + pad(n, 5);
const sup = (id, name, kind, x = {}) => ({ id, code: id, name, kind, status: 'Active', phone: '0900000000', ...x });
const cus = (id, name, kind, x = {}) => ({ id, code: id, name, kind, status: 'Active', ...x });
const pr = (id, name, unit, vat, x = {}) => ({ id, code: id, name, unit, vat, status: 'Active', trackLot: true, category: 'Hàng hóa', kind: 'Hàng hóa', minStock: 0, ...x });

/* A. Công ty xuất khẩu sầu riêng: 12 container quý 4, mua của HTX, doanh nghiệp, lái và nhà vườn */
function xuatKhau() {
  const S = [sup('HTX1', 'HTX Sầu riêng Mẫu Một', 'Hợp tác xã', { tax: '6000000001', bank: 'VCB 001', msvt: 'VN-DLOR-0001' }), sup('DN1', 'Công ty CP Nông sản Mẫu Hai', 'Doanh nghiệp', { tax: '6000000002', bank: 'VCB 002', msvt: 'VN-DLOR-0002' }),
    sup('V1', 'Trần Thị Mẫu Hùng', 'Nhà vườn', { idNo: id12(1), address: 'Xã Mẫu, Đắk Lắk', landDoc: 'BM 000001', bank: 'ACB 1' }), sup('V2', 'Nguyễn Văn Mẫu Bảy', 'Nhà vườn', { idNo: id12(2), address: 'Xã Mẫu, Đắk Lắk' }),
    sup('V3', 'Lê Thị Mẫu Mai', 'Nhà vườn', { idNo: id12(3) }), sup('V4', 'Y Mẫu Thành', 'Nhà vườn', { idNo: id12(4), address: 'Buôn Mẫu, Đắk Lắk', landDoc: 'BM 000004', hardArea: true }),
    sup('L1', 'Phạm Quốc Mẫu Dũng', 'Lái cá nhân', { idNo: id12(5), address: 'Xã Mẫu, Đắk Lắk', bank: 'ACB 5' }), sup('DV1', 'Công ty Vận tải lạnh Mẫu', 'Dịch vụ', { tax: '6000000003' })];
  const K = [cus('TQ1', 'Guangxi Sample Fruit Co', 'Xuất khẩu', { country: 'Trung Quốc' }), cus('SI1', 'Công ty TNHH Siêu thị Mẫu', 'Nội địa', { tax: '0300000001' }), cus('LE1', 'Cửa hàng trái cây Cô Mẫu', 'Nội địa')];
  const P = [pr('RI6', 'Sầu riêng Ri6', 'Kg', '5%'), pr('DONA', 'Sầu riêng Dona', 'Kg', '5%'), pr('CDONG', 'Sầu riêng cấp đông múi', 'Kg', '8%')];
  const ev = [];
  for (let i = 1; i <= 12; i++) { // mỗi container 18 tấn: 13 tấn của HTX hoặc doanh nghiệp, 5,2 tấn của lái
    const d = add(day(10, 5), (i - 1) * 7), big = i % 2 ? 'HTX1' : 'DN1', pid = i % 3 ? 'RI6' : 'DONA', p1 = 61000 + i * 150, a = 'A' + i, l = 'L' + i;
    ev.push({ t: 'mua', id: a, date: d, s: big, lines: [[pid, 'C' + pad(i) + '-1', 13000, p1]], inv: '1C26T' + pad(100 + i, 5), files: 1 },
      { t: 'mua', id: l, date: d, s: 'L1', lines: [[pid, 'C' + pad(i) + '-2', 5200, p1 - 1500]], bk: 'BK' + d.slice(5, 7), files: 1 },
      { t: 'phi', id: 'F' + i, date: d, of: [a, l], lines: [['freight', 9100000, 'qty'], ['loading', 3640000, 'qty'], ['vat', 9500000 + i * 100000, 'qty']] },
      { t: 'chi', date: d, s: big, amt: 13000 * p1, how: B, of: [a] }, { t: 'chi', date: add(d, 1), s: 'L1', amt: 5200 * (p1 - 1500), how: B, of: [l] });
    const out = add(d, 2), cont = 'TEMU ' + pad(100000 + i * 37, 6) + '-' + (i % 10), ex = { msvt: 'VN-DLOR-0001', packCode: 'VN-DLCS-0001', contractNo: 'HDXK-' + pad(i), customsNo: '3070000' + pad(i, 4), bolNo: 'BL' + pad(77000 + i, 6), phytoNo: 'KD' + i, invoiceNo: 'CI-' + i };
    const o = { t: 'ban', id: 'X' + i, date: out, c: 'TQ1', lines: [[pid, 18000, 92000 + i * 100]], cont, ex };
    ex.customsDate = add(out, 1); ex.vatNo = '1C26X' + pad(i, 5); ex.vatDate = add(out, 1);
    if (i === 12) { delete ex.customsDate; delete ex.vatNo; delete ex.vatDate; } // container cuối chưa thông quan
    if (i === 11) { delete ex.vatNo; delete ex.vatDate; } // đã thông quan, quên lập hóa đơn
    if (i === 7) ex.vatDate = add(out, 9); // lập trễ
    ev.push(o); const v = 18000 * (92000 + i * 100);
    if (i <= 9) ev.push({ t: 'thu', date: add(out, 10), c: 'TQ1', amt: v, how: B, of: ['X' + i] }); else if (i === 10) ev.push({ t: 'thu', date: add(out, 5), c: 'TQ1', amt: 1e9, how: B, of: ['X10'] });
  }
  ev.push({ t: 'mua', id: 'N1', date: day(12, 27), s: 'V1', lines: [['RI6', 'V1-A', 50, 60000]], bk: 'BK12', files: 1 }, { t: 'mua', id: 'N2', date: day(12, 27), s: 'V1', lines: [['RI6', 'V1-B', 40, 70000]], bk: 'BK12', files: 1 }, // hai lần trong ngày: 3.000.000 + 2.800.000
    { t: 'chi', date: day(12, 27), s: 'V1', amt: 3200000, how: C, of: ['N1', 'N2'] }, { t: 'chi', date: day(12, 28), s: 'V1', amt: 2600000, how: B, of: ['N2'] },
    { t: 'mua', id: 'N3', date: day(12, 26), s: 'V2', lines: [['DONA', 'V2-A', 200, 62000]], bk: 'BK12' }, { t: 'chi', date: day(12, 26), s: 'V2', amt: 12400000, how: C, of: ['N3'] },
    { t: 'mua', id: 'N4', date: day(12, 26), s: 'V3', lines: [['RI6', 'V3-A', 82, 50000]] }, { t: 'chi', date: day(12, 26), s: 'V3', amt: 4100000, how: C, of: ['N4'] },
    { t: 'mua', id: 'N5', date: day(12, 25), s: 'V4', lines: [['RI6', 'V4-A', 370, 50000]], bk: 'BK12', files: 1 }, { t: 'chi', date: day(12, 25), s: 'V4', amt: 18500000, how: C, of: ['N5'] },
    { t: 'ban', id: 'ND1', date: day(12, 20), c: 'SI1', lines: [['RI6', 600, 78000]], vatNo: '1C26T00901', vatDate: day(12, 20) }, { t: 'ban', id: 'ND2', date: day(12, 26), c: 'LE1', lines: [['DONA', 150, 82000]] },
    { t: 'ban', id: 'ND3', date: day(12, 28), c: 'SI1', lines: [['RI6', 300, 78000]] }, { t: 'tra', id: 'TR1', date: day(12, 22), of: 'ND1', lines: [['RI6', 100]] },
    { t: 'thu', date: day(12, 24), c: 'SI1', amt: 39000000, how: B, of: ['ND1'] });
  return { code: 'KBXK', name: 'Công ty XNK Trái cây Mẫu', biz: 'fresh', settings: { industries: ['durian-cn', 'domestic-fresh'], csdgCode: 'VN-DLCS-0001' }, wh: [['K1', 'Kho lạnh đóng gói'], ['K2', 'Xưởng sơ chế']], S, K, P, ev,
    book: { prev: 28e9, other: 45e6, q: { carry: 2.1e8, dom: 3e6 } }, count: { damage: ['V2-A', 6], loss: ['V4-A', 4], wait: 1 } };
}

/* B. Hợp tác xã sản xuất và thu mua: doanh thu năm sát mốc 1 tỷ */
function hopTacXa() {
  const S = [1, 2, 3, 4, 5].map((i) => sup('TV' + i, 'Thành viên Mẫu ' + i, 'Thành viên HTX', { idNo: i === 4 ? '06609912' : id12(20 + i), address: i === 5 ? '' : 'Thôn ' + i + ', xã Mẫu', landDoc: i === 3 ? '' : 'BM 1000' + i, area: 1 + i * 0.3, planQty: 3000 + i * 500, bank: 'AGR ' + i }))
    .concat([sup('NG1', 'Hộ ngoài Mẫu Năm', 'Nhà vườn', { idNo: id12(30), address: 'Xã Mẫu', landDoc: 'BM 20001' }), sup('BB1', 'Công ty Bao bì Mẫu', 'Doanh nghiệp', { tax: '6000000010' })]);
  const K = [cus('CT1', 'Công ty CP Xuất khẩu Mẫu Ba', 'Nội địa', { tax: '0300000010' }), cus('HT2', 'HTX Dịch vụ Mẫu Tư', 'Nội địa'), cus('CH1', 'Sạp trái cây chợ Mẫu', 'Nội địa'), cus('TVM', 'Thành viên Mẫu 1', 'Thành viên HTX')];
  const P = [pr('RI6', 'Sầu riêng Ri6 VietGAP', 'Kg', '5%'), pr('BO34', 'Bơ 034', 'Kg', '5%'), pr('GION', 'Cây giống sầu riêng', 'Cây', 'KKKNT')], ev = [];
  for (let i = 1; i <= 15; i++) { const d = add(day(10, 3), (i - 1) * 5), tv = (i - 1) % 5 + 1, q = 900 + i * 20, p = 48000 + (i % 4) * 1000;
    ev.push({ t: 'mua', id: 'M' + i, date: d, s: 'TV' + tv, lines: [['RI6', 'TV' + tv + '-' + pad(i), q, p]], bk: i === 15 ? '' : 'BK' + d.slice(5, 7), files: tv !== 2 }, { t: 'chi', date: add(d, 2), s: 'TV' + tv, amt: q * p, how: B, of: ['M' + i] });
    if (i % 3 === 0) ev.push({ t: 'phi', id: 'F' + i, date: d, of: ['M' + i], lines: [['freight', 1200000, 'qty'], ['vat', 96000, 'qty']] });
  }
  ev.push({ t: 'mua', id: 'M20', date: day(12, 10), s: 'NG1', lines: [['BO34', 'NG-01', 180, 27777]], bk: 'BK12', files: 1 }, { t: 'chi', date: day(12, 10), s: 'NG1', amt: 180 * 27777, how: C, of: ['M20'] }, // 4.999.860
    { t: 'mua', id: 'M21', date: day(12, 11), s: 'NG1', lines: [['BO34', 'NG-02', 200, 25000]], bk: 'BK12', files: 1 }, { t: 'chi', date: day(12, 11), s: 'NG1', amt: 5000000, how: C, of: ['M21'] }, // đúng 5.000.000
    { t: 'mua', id: 'M22', date: day(12, 15), s: 'BB1', lines: [['GION', 'CG-01', 300, 60000]], inv: '1C26T00777' }, { t: 'chi', date: day(12, 15), s: 'BB1', amt: 18000000, how: B, of: ['M22'] });
  let n = 0; const sale = (d, c, l, x = {}) => ev.push({ t: 'ban', id: 'B' + (++n), date: d, c, lines: l, vatNo: '1C26H' + pad(n, 5), vatDate: d, ...x });
  for (let i = 0; i < 6; i++) sale(add(day(10, 18), i * 11), i % 2 ? 'HT2' : 'CT1', [['RI6', 1650, 69000 + i * 500]]);
  sale(day(12, 12), 'CH1', [['BO34', 170, 41000], ['RI6', 300, 75000]]); sale(day(12, 20), 'TVM', [['GION', 120, 85000]]); sale(day(12, 27), 'CT1', [['RI6', 1700, 72000]], { vatNo: '' });
  sale(day(12, 24), 'CT1', [['RI6', 1800, 71000]]);
  ev.push({ t: 'tra', id: 'TR1', date: day(12, 14), of: 'B7', lines: [['BO34', 20]] });
  for (let i = 1; i <= 5; i++) ev.push({ t: 'thu', date: add(day(10, 20), i * 12), c: i % 2 ? 'CT1' : 'HT2', amt: 90000000, how: B, of: [] });
  return { code: 'KBHTX', name: 'HTX Nông nghiệp Mẫu', biz: 'fresh', settings: { orgType: 'htx-ca', industries: ['domestic-fresh'] }, wh: [['K1', 'Nhà tập kết HTX']], S, K, P, ev, book: { prev: 8.5e8, other: 0 }, count: { damage: ['TV5-15', 8], loss: ['NG-02', 2], wait: 0 } };
}

/* C. Đại lý phân bón, thuốc BVTV */
function vatTu() {
  const S = [sup('NM1', 'Công ty CP Phân bón Mẫu', 'Công ty sản xuất', { tax: '0300000021', bank: 'VCB 21' }), sup('NM2', 'Công ty TNHH Thuốc BVTV Mẫu', 'Nhà phân phối / đại lý cấp 1', { tax: '0300000022', bank: 'VCB 22' }), sup('HKD', 'Hộ kinh doanh Vật tư Mẫu', 'Hộ kinh doanh', { tax: '8000000023', hardArea: true })];
  const K = [cus('DL2', 'Đại lý cấp 2 Mẫu Hòa', 'Đại lý cấp 2', { tax: '8000000031' }), cus('ND', 'Tổ hợp tác Mẫu Tiến', 'Nông dân, tổ hợp tác'), cus('TT', 'Trang trại Mẫu Phát', 'HTX, trang trại')];
  const P = [pr('NPK', 'Phân NPK 16-16-8', 'Bao', '5%', { ptype: 'Phân bón', regNo: 'QD-01', weightKg: 50 }), pr('URE', 'Phân Urê', 'Bao', '8%', { ptype: 'Phân bón', regNo: 'QD-02', weightKg: 50 }), pr('ABA', 'Thuốc trừ sâu Abamectin', 'Chai', '5%', { ptype: 'Thuốc bảo vệ thực vật', regNo: 'DK-01' }),
    pr('BEC', 'Béc tưới', 'Cái', '8%', { ptype: 'Vật tư, dụng cụ' }), pr('ONG', 'Ống tưới nhỏ giọt', 'Cuộn', '8%', { ptype: 'Vật tư, dụng cụ' }), pr('GIO', 'Hạt giống ngô', 'Gói', 'KKKNT', { ptype: 'Giống cây trồng' })], ev = [];
  let n = 0; const buy = (d, s, lines, x = {}) => { const id = 'N' + (++n); ev.push({ t: 'mua', id, date: d, s, lines: lines.map(([p, q, u, e]) => [p, p + '-' + pad(n), q, u, e]), inv: '1C26T' + pad(500 + n, 5), ...x }); return id; };
  const paid = (d, s, amt, how, of) => ev.push({ t: 'chi', date: d, s, amt, how, of });
  for (let i = 0; i < 6; i++) { const d = add(day(10, 6), i * 12), a = buy(d, 'NM1', [['NPK', 400, 610000 + i * 4000, '2028-06-30'], ['URE', 200, 520000, '2028-03-31']]); ev.push({ t: 'phi', id: 'F' + i, date: d, of: [a], lines: [['freight', 6000000, 'weight'], ['discount', 3000000, 'value'], ['vat', 12500000 + i * 100000, 'value']] });
    if (i < 5) paid(add(d, 15), 'NM1', 250000000, B, []); }
  const t1 = buy(day(10, 9), 'NM2', [['ABA', 500, 84000, '2026-12-20']]), t2 = buy(day(11, 20), 'NM2', [['ABA', 600, 86000, '2028-11-30']]); paid(day(11, 25), 'NM2', 42000000, B, [t1]);
  const h1 = buy(day(12, 1), 'HKD', [['BEC', 1000, 5000]]), h2 = buy(day(12, 2), 'HKD', [['BEC', 999, 5000]]), h3 = buy(day(12, 3), 'HKD', [['ONG', 40, 450000]], { inv: '' }); // 5.000.000 · 4.995.000 · 18.000.000
  paid(day(12, 1), 'HKD', 5000000, C, [h1]); paid(day(12, 2), 'HKD', 4995000, C, [h2]); paid(day(12, 3), 'HKD', 9000000, C, [h3]); paid(day(12, 5), 'HKD', 9000000, B, [h3]);
  buy(day(12, 8), 'NM1', [['GIO', 300, 38000]]); let m = 0; const sell = (d, c, lines, x = {}) => ev.push({ t: 'ban', id: 'X' + (++m), date: d, c, lines, vatNo: '1C26B' + pad(m, 5), vatDate: d, ...x });
  for (let i = 0; i < 8; i++) sell(add(day(10, 14), i * 9), i % 2 ? 'TT' : 'DL2', [['NPK', 230, 668000 + i * 2000], ['URE', 110, 575000]]);
  sell(day(12, 12), 'ND', [['ABA', 450, 112000], ['BEC', 600, 9000]]); sell(day(12, 26), 'ND', [['ONG', 12, 610000], ['GIO', 100, 52000]], { vatNo: '' }); sell(day(12, 28), 'DL2', [['BEC', 300, 8800], ['NPK', 20, 690000]], { vatNo: '' });
  ev.push({ t: 'tra', id: 'TR1', date: day(12, 16), of: 'X9', lines: [['BEC', 50]] }, { t: 'thu', date: day(11, 1), c: 'DL2', amt: 300000000, how: B, of: ['X1'] }, { t: 'thu', date: day(12, 1), c: 'TT', amt: 217000000, how: B, of: [] }, { t: 'thu', date: day(12, 12), c: 'ND', amt: 4000000, how: C, of: ['X9'] });
  return { code: 'KBVT', name: 'Đại lý Vật tư nông nghiệp Mẫu', biz: 'input', settings: { licFert: 'GP-01', licPest: 'GP-02' }, wh: [['K1', 'Kho vật tư']], S, K, P, ev, book: { prev: 3e9, other: 12e6 }, count: { damage: ['ABA-07', 24], loss: ['BEC-10', 7], wait: 1 } };
}

/* D. Nhà phân phối hàng tiêu dùng, chạy qua mốc 01/01/2027 */
function tieuDung() {
  const S = [sup('NM1', 'Công ty CP Thực phẩm Mẫu', 'Nhà sản xuất', { tax: '0300000041', bank: 'VCB 41' }), sup('NM2', 'Công ty TNHH Hóa mỹ phẩm Mẫu', 'Nhà phân phối', { tax: '0300000042', bank: 'VCB 42' }), sup('HK', 'Hộ kinh doanh Gạo Mẫu', 'Hộ kinh doanh', { tax: '8000000043' })];
  const K = [cus('ST', 'Siêu thị Mẫu Minh Phát', 'Siêu thị, cửa hàng tiện lợi', { tax: '0300000051' }), cus('TH', 'Tạp hóa Cô Mẫu Ba', 'Cửa hàng tạp hóa'), cus('DL', 'Đại lý Mẫu Hòa Bình', 'Đại lý, nhà bán sỉ', { tax: '8000000052' })];
  const P = [pr('NTG', 'Nước tương 500ml', 'Chai', '8%'), pr('MIG', 'Mì gói thùng 30', 'Thùng', '8%'), pr('NRC', 'Nước rửa chén 750ml', 'Chai', '8%', { noExpiry: true }), pr('GAO', 'Gạo ST25 túi 5kg', 'Túi', '5%'), pr('MUO', 'Muối i-ốt 1kg', 'Gói', 'KKKNT', { noExpiry: true }), pr('BIA', 'Bia lon thùng 24', 'Thùng', '10%')], ev = [];
  let n = 0, m = 0; const buy = (d, s, lines, x = {}) => { const id = 'N' + (++n); ev.push({ t: 'mua', id, date: d, s, lines: lines.map(([p, q, u, e]) => [p, p + '-' + pad(n), q, u, e]), inv: '1C26T' + pad(700 + n, 5), ...x }); return id; }, sell = (d, c, lines, x = {}) => ev.push({ t: 'ban', id: 'X' + (++m), date: d, c, lines, vatNo: '1C26D' + pad(m, 5), vatDate: d, ...x });
  for (let i = 0; i < 4; i++) { const d = add(day(10, 2), i * 20), a = buy(d, 'NM1', [['NTG', 22000, 17500 + i * 100, '2027-1' + i % 3 + '-30'], ['MIG', 9000, 82000 + i * 500, '2027-06-30'], ['MUO', 5000, 4200]]), b = buy(d, 'NM2', [['NRC', 12000, 19800], ['BIA', 2500, 262000, '2027-08-31']]);
    ev.push({ t: 'phi', id: 'F' + i, date: d, of: [a, b], lines: [['freight', 24000000, 'value'], ['vat', 128000000, 'value']] }, { t: 'chi', date: add(d, 10), s: 'NM1', amt: 1000000000, how: B, of: [] }, { t: 'chi', date: add(d, 12), s: 'NM2', amt: 800000000, how: B, of: [] }); }
  const g = buy(day(12, 15), 'HK', [['GAO', 300, 148000, '2027-06-15']]); ev.push({ t: 'chi', date: day(12, 15), s: 'HK', amt: 4400000, how: C, of: [g] }, { t: 'chi', date: day(12, 16), s: 'HK', amt: 40000000, how: B, of: [g] }); // mua 44,4 triệu, trả một phần tiền mặt nhỏ vẫn vượt ngưỡng
  for (let i = 0; i < 11; i++) sell(add(day(10, 6), i * 7), ['ST', 'DL'][i % 2], [['NTG', 7000, 23500], ['MIG', 3000, 99000 + i * 200], ['NRC', 3500, 26500], ['BIA', 800, 305000], ['MUO', 1200, 6000]].filter((_, j) => i < 10 || j !== 1));
  sell(day(12, 22), 'TH', [['GAO', 40, 172000], ['MUO', 100, 6500]]); ev.push({ t: 'tra', id: 'TR1', date: day(12, 26), of: 'X12', lines: [['GAO', 5]] });
  sell('2026-12-30', 'ST', [['NTG', 400, 23500], ['MIG', 300, 101000]], { vatNo: '', late: 1 }); sell('2026-12-31', 'TH', [['NRC', 700, 27000]], { vatNo: '', late: 1 });
  sell('2027-01-02', 'DL', [['MIG', 250, 101500], ['GAO', 10, 172000]], { vatNo: '', late: 1 }); sell('2027-01-04', 'TH', [['NTG', 200, 24000], ['BIA', 15, 306000]], { vatNo: '', late: 1 });
  for (let i = 1; i <= 8; i++) ev.push({ t: 'thu', date: add(day(10, 16), i * 8), c: i % 2 ? 'ST' : 'DL', amt: 700000000, how: B, of: [] });
  return { code: 'KBTD', name: 'Nhà phân phối Hàng tiêu dùng Mẫu', biz: 'fmcg', settings: {}, wh: [['K1', 'Kho trung tâm']], S, K, P, ev, now: '2027-01-04T09:00:00+07:00', book: { prev: 2.9e9, other: 0 }, count: { damage: ['NTG-07', 36], loss: ['MUO-05', 12], wait: 0 } };
}
export const KICH_BAN = [xuatKhau(), hopTacXa(), vatTu(), tieuDung()];
