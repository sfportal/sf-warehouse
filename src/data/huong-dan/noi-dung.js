// Nội dung trang hướng dẫn sử dụng (/super/huong-dan). Mỗi nhóm ngành dựng từ cùng một bộ việc, chỗ nào khác ngành thì đổi lời.
// Bước: [tiêu đề, giải thích, ảnh, vùng cần chỉ]. Ảnh và vùng có trong anh.json (scripts/huong-dan/chup.mjs chụp từ phần mềm thật).
// ai: vai trò làm việc này. Chữ trong ngoặc kép “…” là đúng chữ trên màn hình.
import ANH from './anh.json' with { type: 'json' };

export const VAI = {
  chu: ['Chủ, quản trị', 'Quản trị viên', 'Khai báo ban đầu, cấp tài khoản, xem tình hình chung.'],
  ql: ['Quản lý', 'Quản lý', 'Duyệt phiếu, theo dõi công nợ và cảnh báo.'],
  tm: ['Thu mua', 'Thu mua', 'Lập phiếu nhập và chi phí đi kèm.'],
  kho: ['Thủ kho', 'Thủ kho', 'Giữ hàng thật khớp với số trên máy.'],
  kd: ['Kinh doanh', 'Kinh doanh', 'Lập phiếu xuất, theo dõi giao hàng.'],
  kt: ['Kế toán', 'Kế toán', 'Ghi sổ, thu chi, đối chiếu công nợ, soát thuế.'],
  ht: ['Nhân viên thực địa', 'Vai trò hiện trường', 'Nhập phiếu và chụp chứng từ trên điện thoại.'],
};

const NG = {
  'trai-cay': { ten: 'Trái cây tươi, nông sản', ngan: 'Trái cây tươi', hop: 'Vựa, công ty thu mua trái cây bán trong nước hoặc xuất khẩu.', chon: ['Trái cây tươi, nông sản sau chế biến', 'Doanh nghiệp, hộ kinh doanh'], ho: 'trai-cay' },
  'nha-may': { ten: 'Nhà máy chế biến', ngan: 'Nhà máy', hop: 'Mua nguyên liệu, đưa vào xưởng, nhập thành phẩm rồi bán.', chon: ['Trái cây tươi, nông sản sau chế biến', 'Doanh nghiệp, hộ kinh doanh'], ho: 'trai-cay' },
  'vat-tu': { ten: 'Phân bón, thuốc BVTV', ngan: 'Phân, thuốc BVTV', hop: 'Đại lý, cửa hàng bán phân bón, thuốc bảo vệ thực vật, vật tư nông nghiệp.', chon: ['Phân bón, thuốc BVTV, vật tư nông nghiệp', 'Doanh nghiệp, hộ kinh doanh'], ho: 'fmcg' },
  fmcg: { ten: 'Hàng tiêu dùng nhanh (FMCG)', ngan: 'FMCG', hop: 'Nhà phân phối thực phẩm, đồ uống, hóa mỹ phẩm, đồ gia dụng.', chon: ['Hàng tiêu dùng nhanh (FMCG)', 'Doanh nghiệp, hộ kinh doanh'], ho: 'fmcg' },
  htx: { ten: 'Hợp tác xã', ngan: 'Hợp tác xã', hop: 'Hợp tác xã sản xuất, thu mua, hoặc làm cả hai.', chon: ['Trái cây tươi, nông sản sau chế biến', 'Hợp tác xã sản xuất, thu mua, hoặc cả hai'], ho: 'trai-cay' },
};
export const NHOM = Object.entries(NG).map(([id, x]) => ({ id, ten: x.ten, ngan: x.ngan }));

/** Bộ hướng dẫn của một nhóm ngành. */
export function soan(g) {
  const N = NG[g], T = N.ho === 'fmcg', V = g === 'vat-tu', F = g === 'fmcg', H = g === 'htx', M = g === 'nha-may', TC = g === 'trai-cay', X = M || H || TC;
  const c = (...o) => o.find((x) => x && x[0]) ?.[1] ?? ''; // c([điều kiện, chữ], …, [1, mặc định])
  const kh = c([F, 'cửa hàng, siêu thị, đại lý'], [V, 'đại lý, cửa hàng, nông dân'], [M, 'siêu thị, công ty phân phối'], [1, 'vựa, công ty trong nước hoặc khách nước ngoài']);
  const cp = F ? 'Chi phí mua hàng' : 'Chi phí thu mua', ncc = H ? 'Thành viên, nhà cung cấp' : 'Nhà cung cấp', hd = T ? 'Nhận hàng nhập kho' : 'Phiếu cân thu mua', ban = T ? 'Đơn bán, giao hàng' : 'Phiếu xuất, giao hàng';
  const vt = T ? ['Bán hàng hiện trường', 'Thủ kho hiện trường'] : ['Thu mua hiện trường', 'Giao hàng hiện trường'];

  const viec = [
    /* ---------- Thiết lập ---------- */
    { id: 'chon-nganh', nhom: 'tl', t: 'Chọn ngành và loại hình', ai: ['chu'], menu: 'Cài đặt › Thiết lập ban đầu', mo: 'Làm đầu tiên. Ngành quyết định menu, ô nhập trên phiếu và các cảnh báo.', b: [
      ['Mở “Thiết lập ban đầu”', 'Trang này liệt kê mọi thứ cần khai. Mục nào xong, phần mềm tự đánh dấu xanh.', 'thiet-lap', 'menu'],
      ['Chọn ngành kinh doanh', `Bấm ô “${N.chon[0]}”.` + (M ? ' Nhà máy dùng ô này, kèm module Sản xuất bật khi tạo doanh nghiệp hoặc ở Cài đặt › Cấu hình.' : H ? ' Hợp tác xã chọn ngành theo mặt hàng chính. Nếu chủ yếu bán vật tư cho thành viên thì chọn ngành vật tư.' : ''), 'thiet-lap', 'nganh'],
      ['Chọn loại hình đơn vị', H ? '“Hợp tác xã sản xuất” khi thành viên tự trồng rồi giao. “Hợp tác xã thu mua” khi mua của cả thành viên và người ngoài. Làm cả hai thì chọn ô thứ ba.' : 'Chọn “Doanh nghiệp, hộ kinh doanh”. Hợp tác xã xem hướng dẫn riêng ở nhóm Hợp tác xã.', 'thiet-lap', 'loaihinh'],
      ...(T ? [] : [[M ? 'Tích mặt hàng cụ thể' : 'Tích mặt hàng cụ thể', M ? 'Vào Cài đặt › Cấu hình, tích “Khác” hoặc nhóm nguyên liệu gần nhất.' : 'Vào Cài đặt › Cấu hình. Xuất sầu riêng sang Trung Quốc thì tích ô đó để mở phần theo dõi hồ sơ xuất khẩu.', 'cau-hinh', 'mathang']]),
    ], xong: 'Menu bên trái đổi theo ngành vừa chọn.', loi: [['Chọn nhầm ngành thì sao?', 'Ngành đã lưu thì không đổi được, vì menu, ô nhập và cảnh báo đi theo ngành. Đọc kỹ ba ô trước khi chọn. Lỡ chọn sai lúc chưa nhập dữ liệu thì nhờ quản trị hệ thống tạo lại doanh nghiệp.']] },
    { id: 'thong-tin', nhom: 'tl', t: 'Khai thông tin và cách duyệt phiếu', ai: ['chu'], menu: 'Cài đặt › Thiết lập ban đầu', mo: 'Thông tin này in lên phiếu nhập, phiếu xuất và biên bản giao nhận.', b: [
      ['Điền thông tin doanh nghiệp', 'Tên, mã số thuế, địa chỉ, điện thoại, người đại diện, kế toán trưởng. Bấm “Lưu thông tin”.', 'thiet-lap', 'congty'],
      ['Chọn cách duyệt phiếu', 'Có phê duyệt: người lập, người duyệt và người ghi sổ tách riêng. Không phê duyệt: người có quyền ghi sổ làm thẳng từ bản nháp.', 'thiet-lap', 'duyet'],
      ['Xem mục nào còn thiếu', 'Thanh trên cùng đếm số mục bắt buộc đã xong. Đủ hết thì bắt đầu lập phiếu được.', 'thiet-lap', 'dem'],
    ], xong: 'Mục “Thông tin doanh nghiệp” và “Quy trình duyệt” có dấu xanh.', loi: [['Chỉ có một, hai người làm?', 'Chọn không phê duyệt cho gọn. Khi có thêm người thì bật lại.']] },
    { id: 'kho', nhom: 'tl', t: 'Khai kho và vị trí', ai: ['chu', 'kho'], menu: 'Danh mục › Kho, Vị trí kho', mo: M ? 'Nhà máy nên có ít nhất hai kho: nguyên liệu và thành phẩm.' : 'Mỗi kho tính tồn và giá vốn riêng, hàng kho này không bù cho kho khác.', b: [
      ['Mở danh mục Kho', 'Bấm “Thêm kho”, hoặc “Sửa” ở kho có sẵn.', 'kho', 'menu'],
      ['Đặt mã và tên kho', M ? 'Ví dụ KHO-NL cho kho nguyên liệu, KHO-TP cho kho thành phẩm.' : T ? 'Ví dụ KHO-TONG cho kho tổng, KHO-CH cho kho cửa hàng.' : 'Mã ngắn, không dấu, dễ đọc. Mã sẽ hiện ở mọi bảng tồn.', 'kho', 'ten'],
      ['Ghi địa điểm rồi lưu', 'Địa chỉ kho in ở góc phải phiếu. Thiếu địa chỉ thì mục thiết lập chưa được tính là xong.', 'kho', 'diachi'],
      ['Khai vị trí trong kho', 'Vào Danh mục › Vị trí kho. ' + c([V, 'Thuốc BVTV nên có khu riêng, tách khỏi phân bón và giống.'], [F, 'Chia theo dãy hoặc nhóm hàng, hóa mỹ phẩm để xa thực phẩm.'], [M, 'Chia khu tiếp nhận, kho mát, khu thành phẩm.'], [1, 'Ví dụ khu tiếp nhận, kho mát 1, kho mát 2, khu hàng dạt.']), 'vi-tri', 'them'],
    ], xong: 'Kho hiện trong ô chọn kho của phiếu nhập.', loi: [['Có bắt buộc chọn vị trí không?', 'Tùy bạn. Bật ở Cài đặt › Cấu hình, mục “Bắt buộc nhập vị trí lưu kho khi nhập kho”.']] },
    { id: 'san-pham', nhom: 'tl', t: 'Khai sản phẩm', ai: ['chu', 'kho'], menu: 'Danh mục › Sản phẩm', mo: 'Khai kỹ một lần, các phiếu sau chỉ cần chọn.', b: [
      ['Đặt mã và tên', c([V, 'Tên nên có hoạt chất, hàm lượng và quy cách, ví dụ “Abamectin 36 g/l EC (chai 450 ml)”.'], [F, 'Tên nên có dung tích hoặc khối lượng, ví dụ “Sữa tươi tiệt trùng hộp 180 ml”.'], [M, 'Tách mã nguyên liệu và mã thành phẩm, ví dụ NL-XOAI-1 và TP-XOAISAY.'], [1, 'Tách mã theo giống và loại, ví dụ SR-DONA-A và SR-DONA-B, vì giá mua khác nhau.']), 'san-pham', 'ten'],
      ['Chọn nhóm và đơn vị tính', c([F, 'Chọn đơn vị nhỏ nhất bạn bán: hộp, chai, gói.'], [V, 'Chọn đơn vị nhỏ nhất bạn bán: chai, gói, bao.'], [M, 'Nguyên liệu tính bằng Kg, thành phẩm tính bằng Thùng.'], [1, 'Hàng cân thì chọn Kg.']), 'san-pham', 'nhom'],
      ...(T ? [['Khai quy đổi thùng ra lẻ', 'Đơn vị quy đổi là Thùng, rồi ghi một thùng có bao nhiêu ' + (F ? 'hộp, chai.' : 'chai, gói.') + ' Khi nhập phiếu gõ theo thùng, tồn tự tính ra lẻ.', 'san-pham', 'quydoi']] : []),
      ...(F ? [['Quét mã vạch', 'Đặt con trỏ vào ô rồi quét bằng máy, hoặc gõ dãy số dưới mã vạch.', 'san-pham', 'vach']] : []),
      ...(V ? [['Ghi số đăng ký và hạn giấy phép', 'Phần mềm nhắc khi giấy phép lưu hành sắp hết hạn hoặc khi còn thiếu số.', 'san-pham', 'dangky'], ['Ghi hoạt chất, nhóm độc', 'Dùng khi tra cứu và xếp kho. Phân bón thì để trống nhóm độc.', 'san-pham', 'nhandoc']] : []),
      ...(T ? [['Khai hạn dùng theo tháng', 'Khi nhập kho chỉ cần ghi ngày sản xuất, hạn dùng của lô tự điền.' + (F ? ' Đồ gia dụng, giấy thì chọn “Không có hạn dùng”.' : ''), 'san-pham', 'handung']] : []),
      ['Đặt tồn tối thiểu rồi lưu', 'Tồn xuống tới mức này thì Bảng tổng quan nhắc nhập thêm. Không cần thì để 0.', 'san-pham', 'toithieu'],
    ], xong: 'Sản phẩm hiện trong ô chọn của phiếu nhập và phiếu xuất.', loi: [['Có vài trăm mặt hàng?', 'Tải lên từ Excel: Nhập kho › Tải lên nhập kho, chọn thẻ sản phẩm, tải tệp mẫu về điền rồi tải lên.'], ['Đổi đơn vị tính sau này được không?', 'Không nên đổi khi đã có phiếu, vì số lượng cũ vẫn hiểu theo đơn vị cũ. Hãy tạo mã mới.']] },
    { id: 'nguoi-ban', nhom: 'tl', t: H ? 'Khai thành viên và người bán' : 'Khai nhà cung cấp', ai: ['chu', 'kho'], menu: 'Danh mục › ' + ncc, mo: H ? 'Thành viên được khai như một nhà cung cấp, loại “Thành viên HTX”.' : T ? 'Người bán có hóa đơn GTGT nên mã số thuế là quan trọng nhất.' : 'Loại người bán quyết định dùng Bảng kê 02 hay hóa đơn.', b: [
      ['Đặt mã và tên', H ? 'Mã nên theo số thứ tự thành viên, ví dụ NV001.' : 'Mã ngắn, dễ nhớ. Tên ghi đúng như trên giấy tờ.', 'nha-cung-cap', 'ten'],
      ['Chọn loại', H ? 'Thành viên thì chọn “Thành viên HTX”. Người ngoài chọn nhà vườn, lái hoặc doanh nghiệp. Báo cáo chia hai phần dựa vào ô này.' : T ? 'Nhà sản xuất, nhà phân phối, nhà nhập khẩu.' : 'Nhà vườn, lái cá nhân thì phiếu nhập tự chọn Bảng kê 02. Doanh nghiệp thì tự chọn hóa đơn.', 'nha-cung-cap', 'loai'],
      ['Ghi giấy tờ', T ? 'Mã số thuế để đối chiếu hóa đơn đầu vào.' : 'Người bán cá nhân ghi số căn cước và địa chỉ. Hai ô này in lên Bảng kê 02.', 'nha-cung-cap', 'giayto'],
      ...(T ? [] : [['Ghi mã số vùng trồng', 'Vườn có mã thì khai ở đây. Phiếu xuất khẩu tự lấy mã từ lô nguồn.', 'nha-cung-cap', 'msvt']]),
      ...(H ? [['Ghi diện tích và sản lượng đăng ký', 'Báo cáo thành viên so số đã giao với số đăng ký này.', 'nha-cung-cap', 'dientich']] : []),
      ['Ghi tài khoản ngân hàng', 'Phiếu chi tự điền tài khoản này, đỡ gõ sai.', 'nha-cung-cap', 'nganhang'],
    ], xong: 'Tên người bán hiện trong ô chọn trên phiếu nhập.', loi: [['Gặp người bán mới ngay tại vườn hoặc tại kho?', 'Trên điện thoại bấm dấu + cạnh ô người bán để thêm nhanh, bổ sung giấy tờ sau.']] },
    { id: 'khach', nhom: 'tl', t: 'Khai khách hàng', ai: ['chu', 'kho'], menu: 'Danh mục › Khách hàng', mo: 'Khách mua của bạn: ' + kh + '.', b: [
      ['Đặt mã và tên', 'Ghi đúng tên trên hóa đơn.', 'khach-hang', 'ten'],
      ['Chọn loại khách', T ? 'Phân loại để lọc công nợ theo nhóm khách.' : M ? 'Khách trong nước chọn “Nội địa”, khách nước ngoài chọn “Xuất khẩu”.' : 'Chọn “Xuất khẩu” thì phiếu xuất có thêm khung thông tin xuất khẩu.' + (H ? ' Thành viên mua vật tư của HTX chọn “Thành viên HTX”.' : ''), 'khach-hang', 'loai'],
      ['Ghi mã số thuế, địa chỉ, điện thoại', 'Dùng khi in biên bản giao nhận và đối chiếu hóa đơn.', 'khach-hang', 'giayto'],
      ['Bấm “Lưu”', 'Hạn thanh toán không khai ở đây mà ghi trên từng phiếu xuất.', 'khach-hang', 'luu'],
    ], xong: 'Tên khách hiện trong ô chọn trên phiếu xuất.', loi: [] },
    { id: 'tai-khoan', nhom: 'tl', t: 'Cấp tài khoản cho nhân viên', ai: ['chu'], menu: 'Cài đặt › Phân quyền, rồi trang Nhân sự & tài khoản', mo: 'Mỗi người một tài khoản. Đừng dùng chung, vì phần mềm ghi tên người làm trên từng phiếu.', b: [
      ['Xem các vai trò có sẵn', 'Thủ kho, Kế toán, Thu mua, Kinh doanh, Quản lý… Mỗi vai trò là một nhóm quyền, sửa được.', 'vai-tro', 'bang'],
      ['Tạo vai trò cho người dùng điện thoại', `Vào Nhập liệu hiện trường, bấm “Tạo vai trò” cho ${vt.map((x) => '“' + x + '”').join(' và ')}.`, 'hien-truong-qt', 'quantri'],
      ['Chọn nhân sự và vai trò', 'Ở trang Nhân sự & tài khoản, bấm “+ Cấp tài khoản”. Người chưa có tên thì nhập mới ngay tại đó.', 'tai-khoan', 'vaitro'],
      ['Nhập email, gửi mật khẩu tạm', 'Gửi cho nhân viên ba thứ: mã doanh nghiệp, email, mật khẩu tạm.', 'tai-khoan', 'email'],
      ['Gửi link cho người làm ngoài kho', 'Người dùng điện thoại mở link có đuôi /hien-truong. Link này chỉ có màn nhập liệu.', 'hien-truong-qt', 'quantri'],
    ], xong: 'Nhân viên đăng nhập được và chỉ thấy phần việc của mình.', loi: [['Một người kiêm hai việc?', 'Bấm “Tạo vai trò mới”, tích đủ quyền cần dùng rồi gán cho người đó.'], ['Nhân viên nghỉ việc?', 'Khóa tài khoản ở trang Nhân sự & tài khoản. Phiếu cũ vẫn giữ tên người lập.']] },
    { id: 'canh-bao', nhom: 'tl', t: 'Đặt mức cảnh báo', ai: ['chu'], menu: 'Cài đặt › Cấu hình', mo: 'Đặt đúng mức thì Bảng tổng quan mới nhắc đúng lúc.', b: [
      ['Đặt ngưỡng tồn lâu', c([V, 'Gợi ý 180 ngày cho phân, thuốc.'], [F, 'Gợi ý 60 đến 90 ngày.'], [M, 'Gợi ý 15 ngày, vì nguyên liệu tươi chỉ giữ được ngắn. Thành phẩm sẽ bị nhắc theo cùng mức này.'], [1, 'Gợi ý 5 đến 10 ngày cho trái cây tươi.']), 'cau-hinh', 'tonlau'],
      ...(T ? [['Đặt số ngày báo trước khi hết hạn', V ? 'Mặc định 90 ngày.' : 'Mặc định 90 ngày. Hàng hạn ngắn như sữa chua thì nên để 30.', 'cau-hinh', 'canhhan']] : []),
      ...(V ? [['Ghi giấy chứng nhận đủ điều kiện buôn bán', 'Hai loại riêng cho phân bón và thuốc BVTV. Có ngày hết hạn thì phần mềm nhắc trước.', 'cau-hinh', 'giayphep']] : []),
      ...(TC || H ? [['Ghi mã cơ sở đóng gói', 'Chỉ cần khi xuất sầu riêng sang Trung Quốc. Thuê nơi khác đóng gói thì để trống và khai ở nhà cung cấp.', 'cau-hinh', 'csdg']] : []),
      ['Chọn cách xử lý phiếu lùi ngày', '“Cảnh báo và cho phép” khi hay nhập bù. “Chặn” khi đã chốt sổ và không muốn số cũ thay đổi.', 'cau-hinh', 'luingay'],
      ['Thêm nhóm hàng, đơn vị tính', 'Thêm những nhóm, đơn vị bạn cần trước khi khai sản phẩm.', 'cau-hinh', 'nhom'],
    ], xong: 'Bảng tổng quan nhắc theo mức vừa đặt.', loi: [] },
    { id: 'thong-bao', nhom: 'tl', t: 'Bật và chọn thông báo trên điện thoại', ai: ['chu', 'ql', 'kt'], menu: 'Tổng quan › Thiết lập thông báo', dt: 1, mo: 'Quản lý biết ngay việc nhân viên vừa làm ở văn phòng và ngoài hiện trường, kể cả khi khóa màn hình.', b: [
      ['Bật trên điện thoại', 'Android mở bằng Chrome, bấm “Bật thông báo” rồi Cho phép. iPhone cần iOS 16.4 trở lên: mở bằng Safari, bấm Chia sẻ, chọn “Thêm vào MH chính”, mở SF Kho từ màn hình chính rồi mới bật. Mỗi điện thoại bật một lần.', 'thong-bao', 'may'],
      ['Chọn loại tin', '“Nhận đủ” để theo sát mọi việc. “Chỉ việc cần xử lý” để chỉ nhận phiếu chờ duyệt, phiếu bị trả về hoặc đảo. Bật, tắt từng loại cũng được, phần mềm lưu ngay.', 'thong-bao', 'loai'],
      ['Đặt giờ tổng hợp cuối ngày', 'Mỗi ngày một tin gồm nhập, bán, giao, thu chi' + (M ? ', sản xuất' : '') + ' và việc còn chờ. Quản lý được bật sẵn lúc 18:00, kế toán tự bật nếu cần.', 'thong-bao', 'tonghop'],
      ['Đặt giờ yên lặng', 'Trong khoảng này điện thoại không báo, tin vẫn nằm trong chuông.', 'thong-bao', 'yen'],
      ['Bấm “Kiểm tra thông báo”', 'Phần mềm kiểm từng khâu, gửi một tin thử và chỉ rõ chỗ cần sửa.', 'thong-bao', 'thu'],
      ['Xem bản tổng hợp', 'Bấm vào tin tổng hợp hoặc nút “Tổng hợp hôm nay” trên Bảng tổng quan. Bấm từng dòng để mở danh sách tương ứng.', 'tong-hop', 'can'],
    ], xong: 'Bấm “Kiểm tra thông báo”, dòng “Máy đã nhận tin gửi thử” có dấu xanh.', loi: [['Đã bật mà không thấy báo?', 'Bấm “Kiểm tra thông báo”. Thường do máy đang ở chế độ Không làm phiền, đang tiết kiệm pin, hoặc vừa đăng xuất, đổi mật khẩu. Đăng nhập lại là nhận tiếp.'], ['Muốn biết nhân viên đã bật chưa?', 'Mở thẻ “Nhân sự” trên trang Thông báo. Người chưa bật chỉ thấy tin khi đang mở phần mềm.']] },
    { id: 'ton-dau', nhom: 'tl', t: 'Nhập tồn đầu kỳ', ai: ['kho', 'kt'], menu: 'Tồn kho › Tồn đầu kỳ', mo: 'Làm một lần, khi kho đã có hàng trước ngày bắt đầu dùng phần mềm.', b: [
      ['Đếm hàng thật trước', 'Ghi ra giấy từng lô: tên hàng, số lượng, ngày nhập, giá mua.', 'ton-dau', 'menu'],
      ['Chọn ngày đầu kỳ và kho', 'Thường là ngày đầu tháng bắt đầu dùng. Mỗi kho lập một phiếu.', 'ton-dau', 'kho'],
      ['Mỗi lô một dòng', 'Ghi LOT, ngày nhập gốc, số lượng, đơn giá. Đừng gộp nhiều lô thành một số tổng, vì phần mềm lấy hàng theo ngày nhập.', 'ton-dau', 'dong'],
      ['Lưu rồi gửi duyệt', 'Kế toán ghi sổ xong thì tồn mới hiện.', 'ton-dau', 'luu'],
    ], xong: 'Trang Tồn kho khớp với tờ giấy đếm.', loi: [['Không nhớ giá mua?', 'Lấy giá trên hóa đơn gần nhất. Để 0 thì lãi gộp sau này sẽ cao hơn thực tế.'], ...(T ? [['Hạn dùng của hàng tồn đầu ghi ở đâu?', 'Phiếu tồn đầu kỳ không có ô hạn dùng. Ghi hạn vào mã LOT, ví dụ SUA-HSD0627.']] : [])] },

    /* ---------- Nhập ---------- */
    { id: 'nhan-hang', nhom: 'nhap', t: hd + ' trên điện thoại', ai: ['ht', ...(T ? ['kho'] : ['tm'])], menu: 'Link /hien-truong › ' + hd, dt: 1, mo: T ? 'Kiểm hàng tới đâu nhập tới đó, chụp hóa đơn ngay tại kho.' : 'Cân tại vườn hoặc tại kho. Phần mềm tự cộng các lần cân và trừ bì.', b: [
      ['Chọn ' + (T ? 'nhà cung cấp' : H ? 'thành viên hoặc người bán' : 'người bán'), 'Gặp người mới thì bấm dấu + để thêm nhanh.', 'dt-nhan', 'nguoiban'],
      ['Chọn kho nhận', M ? 'Nguyên liệu vào kho nguyên liệu.' : 'Chọn đúng nơi hàng sẽ nằm.', 'dt-nhan', 'kho'],
      ...(T ? [['Ghi số và ngày hóa đơn GTGT', 'Lấy từ hóa đơn giao kèm hàng. Ô số hóa đơn là bắt buộc.', 'dt-nhan', 'hoadon'], ['Ghi số lượng, đơn giá', 'Ghi số đếm thật, không chép số trên phiếu giao.', 'dt-nhan', 'soluong'], ['Ghi LOT, ngày sản xuất, hạn dùng', 'Lấy từ nhãn. LOT để trống thì máy tự đặt. Hàng cần hạn dùng mà bỏ trống thì không gửi được.', 'dt-nhan', 'han']]
        : [['Gõ từng lần cân', 'Gõ số rồi bấm +. Cân nhầm thì bấm dấu x cạnh số đó. Cuối cùng ghi trừ bì, tạp chất.', 'dt-nhan', 'can'], ['Ghi đơn giá', 'Máy gợi ý giá lần mua gần nhất. Nhớ sửa theo giá hôm nay.', 'dt-nhan', 'gia']]),
      ['Chụp chứng từ', T ? 'Bắt buộc: hóa đơn GTGT và phiếu giao hàng. Nên chụp thêm nhãn có hạn dùng.' : 'Bắt buộc: ảnh phiếu cân, lô hàng và ảnh biên bản giao nhận kèm căn cước người bán.', 'dt-nhan', 'anh'],
      ['Bấm “Gửi về”', 'Phiếu nằm ở mục chờ duyệt của văn phòng. Chưa đủ ảnh thì bấm “Lưu nháp” để làm tiếp.', 'dt-nhan', 'gui'],
    ], xong: 'Màn hình báo “Đã gửi về văn phòng” kèm số phiếu.', loi: [['Mất sóng giữa chừng?', 'Phần đã gõ được giữ trên máy, mở lại là làm tiếp. Ảnh chưa gửi có thể phải chụp lại nếu tắt trang.'], ['Gửi nhầm số?', 'Báo quản lý bấm “Trả về nháp”, sửa rồi gửi lại.']] },
    { id: 'phieu-nhap', nhom: 'nhap', t: 'Lập phiếu nhập trên máy tính', ai: ['tm', 'kho'], menu: 'Nhập kho › Phiếu nhập', mo: T ? 'Dùng khi nhận hàng tại văn phòng hoặc nhập bù từ giấy.' : 'Dùng khi nhập bù từ phiếu cân giấy hoặc mua của lái có hóa đơn.', b: [
      ['Mở phiếu mới', 'Bấm “Tạo mới” ở góc trên rồi chọn phiếu nhập.', 'nhap', 'menu'],
      ['Chọn ngày và kho nhập', 'Nhập bù thì chọn đúng ngày trên giấy, đừng để ngày hôm nay.', 'nhap', 'tren'],
      ['Chọn ' + (H ? 'thành viên hoặc người bán' : 'nhà cung cấp'), 'Gõ mã hoặc tên để lọc. Chưa có thì tạo ngay trong ô chọn.', 'nhap', 'ncc'],
      T ? ['Ghi hóa đơn GTGT', 'Số và ngày hóa đơn của nhà cung cấp.', 'nhap', 'hoadon'] : ['Kiểm tra chứng từ mua', 'Người bán cá nhân dùng Bảng kê 02, doanh nghiệp dùng hóa đơn. Máy tự chọn theo loại người bán.', 'nhap', 'chungtu'],
      ['Ghi hạn thanh toán', 'Để trống thì khoản nợ này bị tính là đến hạn ngay ngày nhập.', 'nhap', 'hantt'],
      ['Nhập từng dòng hàng', T ? 'Sản phẩm, vị trí, ngày sản xuất, hạn dùng, số lượng, đơn giá.' : 'Sản phẩm, vị trí, số lượng, đơn giá. LOT để trống thì máy tự đặt.', 'nhap', 'hang'],
      ['Đính kèm hồ sơ', T ? 'Hai ô bắt buộc: hóa đơn GTGT đầu vào và phiếu giao hàng.' : 'Ô bắt buộc được tô màu: hợp đồng, biên bản giao nhận, hóa đơn hoặc bảng kê, và phiếu chi tiền mặt nếu có.', 'nhap', 'tep'],
      ['Lưu nháp hoặc gửi duyệt', 'Lưu nháp để làm tiếp. Gửi duyệt khi đã đủ.', 'nhap', 'gui'],
    ], xong: 'Phiếu có số và chuyển sang “Chờ duyệt”. Tồn kho chưa đổi cho tới khi ghi sổ.', loi: [['Thiếu hồ sơ có gửi được không?', 'Được. Phiếu bị đánh dấu thiếu hồ sơ, bổ sung sau cũng được.']] },
    { id: 'chi-phi', nhom: 'nhap', t: 'Cộng chi phí vào giá vốn', ai: ['tm'], menu: 'Nhập kho › ' + cp, mo: 'Tiền xe, bốc xếp' + (T ? '' : ', công cắt') + ' được chia vào giá vốn của lô, nên lãi gộp mới đúng.', b: [
      ['Mở phiếu chi phí mới', 'Phiếu nhập phải ghi sổ trước thì mới chọn được.', 'chi-phi', 'menu'],
      ['Chọn phiếu nhập', 'Một chuyến xe chở nhiều lô thì chọn lần lượt nhiều phiếu.', 'chi-phi', 'phieu'],
      ['Ghi loại chi phí và số tiền', 'Mỗi khoản một dòng: vận chuyển, bốc xếp, đóng gói.', 'chi-phi', 'khoan'],
      ['Xem cách chia', 'Chia theo số lượng, trọng lượng hoặc giá trị. Bảng bên dưới cho thấy mỗi lô gánh bao nhiêu.', 'chi-phi', 'phanbo'],
      ['Gửi duyệt', 'Ghi sổ xong thì đơn giá vốn của lô tăng lên.', 'chi-phi', 'gui'],
    ], xong: 'Phần chênh lệch hiện chữ “Cân”.', loi: [['Tiền xe giao hàng cho khách có ghi ở đây không?', 'Có, nhưng chọn loại “Chi phí bán hàng”. Khoản đó không vào giá vốn.']] },
    { id: 'duyet', nhom: 'nhap', t: 'Duyệt và ghi sổ', ai: ['ql', 'kt'], menu: 'Nhập kho hoặc Xuất kho, phiếu có nhãn “Chờ duyệt”', mo: 'Áp dụng cho mọi loại phiếu. Chỉ phiếu đã ghi sổ mới làm đổi tồn kho và công nợ.', b: [
      ['Lọc phiếu chờ duyệt', 'Số đỏ cạnh mục Nhập kho, Xuất kho là số phiếu chưa ghi sổ. Chọn trạng thái “Chờ duyệt” để lọc.', 'danh-sach', 'loc'],
      ['Mở phiếu, so với ảnh', 'Đối chiếu số lượng, đơn giá, tên người bán với ảnh chụp chứng từ.', 'duyet', 'tt'],
      ['Quản lý bấm “Phê duyệt”', 'Đúng rồi thì duyệt.', 'duyet', 'duyet'],
      ['Sai thì bấm “Trả về nháp”', 'Người lập sửa rồi gửi lại. Đừng tự sửa thay.', 'duyet', 'tra'],
      ['Kế toán bấm “Ghi sổ”', 'Người có cả hai quyền dùng “Duyệt & ghi sổ” cho nhanh.', 'duyet', 'gop'],
    ], xong: 'Phiếu có nhãn “Đã ghi sổ”, tồn kho và công nợ đổi theo.', loi: [['Ghi sổ rồi mới thấy sai?', 'Phiếu đã ghi sổ không sửa được. Bấm “Đảo chứng từ”, ghi lý do, rồi lập phiếu mới.'], ['Không thấy nút duyệt?', 'Tài khoản chưa có quyền “Phê duyệt” hoặc “Ghi sổ”. Nhờ chủ doanh nghiệp cấp.']] },

    /* ---------- Xưởng (nhà máy; trái cây tươi, hợp tác xã khi bật module Sản xuất) ---------- */
    ...(X ? [
      { id: 'cong-thuc', nhom: 'xuong', t: 'Lập công thức, định mức', ai: ['ql', 'kt'], menu: 'Sản xuất › Công thức, định mức', mo: (M ? '' : 'Chỉ dùng khi đơn vị có bóc múi, cấp đông, sấy và đã bật module Sản xuất. ') + 'Ghi một mẻ chuẩn cần gì, ra bao nhiêu, hao hụt bao nhiêu là bình thường. Cần quyền Duyệt, Ghi sổ hoặc Cấu hình. Từ khó có dấu (i) bên cạnh, chạm vào để đọc giải thích.', b: [
        ['Đặt tên, ghi mức lệch cho phép', 'Dùng quá định mức trong khoảng này vẫn coi là bình thường. Chưa biết thì để 5%.', 'cong-thuc', 'tren'],
        ['Chọn thành phẩm và số lượng của mẻ chuẩn', 'Ví dụ 30 thùng. Mẻ thật to hay nhỏ hơn thì phần mềm nhân theo tỉ lệ.', 'cong-thuc', 'tp'],
        ['Ghi từng nguyên liệu, phụ gia, bao bì', 'Cân trước và sau sơ chế rồi ghi hai số, phần mềm tính ra hao hụt: 100 kg trái còn 64 kg ruột là 36%.', 'cong-thuc', 'nl'],
        ['Xem ô “Cân bằng khối lượng” rồi lưu', 'Báo lệch nhiều là ghi thiếu nước hoặc sai hao hụt.', 'cong-thuc', 'kq'],
      ], xong: 'Công thức có số CT và chọn được khi tạo phiếu sản xuất.', loi: [['Chưa biết hao hụt bao nhiêu?', 'Làm một mẻ không công thức, cân đủ đầu vào đầu ra, rồi mở phiếu chọn Thêm việc › “Lưu thành công thức”.'], ['Sửa công thức có làm đổi mẻ cũ?', 'Không. Mỗi lần đổi số là một bản mới, mẻ đã lập giữ bản lúc lập.']] },
      { id: 'mo-me', nhom: 'xuong', t: 'Mở phiếu sản xuất', ai: ['kho', 'ql'], menu: 'Sản xuất', mo: 'Mỗi mẻ một phiếu. Mẻ kéo dài nhiều ngày vẫn dùng một phiếu. Không thấy mục này thì chủ doanh nghiệp bật module Sản xuất ở Cài đặt › Cấu hình, bật rồi không tắt được.', b: [
        ['Bấm “Tạo phiếu sản xuất”', 'Chọn công thức thì phần mềm tính sẵn lượng cần cấp. Chưa có công thức thì chọn “Làm theo mẻ trước” hoặc tự ghi thành phẩm.', 'mo-me', 'ct'],
        ['Chọn ngày và kho lấy nguyên liệu', 'Thành phẩm có thể về kho khác, chọn ở bước nhập thành phẩm.', 'mo-me', 'tren'],
        ['Nhập số lượng thành phẩm muốn làm', 'Giá bán dự kiến dùng để chia chi phí khi một mẻ ra nhiều loại hàng.', 'mo-me', 'tp'],
        ['Xem bảng cần cấp', 'Mặt hàng nào kho không đủ thì báo thiếu bao nhiêu.', 'mo-me', 'can'],
      ], xong: 'Phiếu có số SX và ở bước 1.', loi: [['Chưa biết ra bao nhiêu?', 'Mẻ không công thức thì để trống số lượng. Mẻ có công thức cần số lượng để tính lượng cần cấp.']] },
      { id: 'xuat-xuong', nhom: 'xuong', t: 'Đưa nguyên liệu vào mẻ', ai: ['kho'], menu: 'Sản xuất, mở phiếu', mo: 'Ghi sau khi xưởng làm xong cũng được, dựa trên phiếu ghi tay tại xưởng.', b: [
        ['Bấm “Đưa nguyên liệu vào”', 'Đưa nhiều đợt thì nhập nhiều lần, mỗi lần một ngày.', 'xuat-xuong', 'ngay'],
        ['Ghi số lượng theo cân thật', 'Mẻ có công thức thì số điền sẵn là định mức, phải sửa theo cân thật mới thấy hao hụt. Nước ghi ở cuối hộp.', 'xuat-xuong', 'hang'],
        ['Chọn đúng lô đã dùng', 'Truy xuất nguồn gốc dựa vào ô này.', 'xuat-xuong', 'lo'],
      ], xong: 'Tồn nguyên liệu giảm. Giá trị chuyển sang phần đang sản xuất, chưa tính là đã bán.', loi: [['Xưởng trả lại nguyên liệu thừa?', 'Mở phiếu, bấm “Trả hàng thừa”. Hàng về đúng lô cũ, đúng giá cũ.'], ['Đã xuất cho xưởng trên điện thoại?', 'Mở phiếu, chọn “Gắn phiếu xuất xưởng có sẵn”.']] },
      { id: 'thanh-pham', nhom: 'xuong', t: 'Nhập thành phẩm về kho', ai: ['kho'], menu: 'Sản xuất, mở phiếu', mo: 'Hàng về kho bán được ngay theo giá tạm.', b: [
        ['Chọn ngày và kho nhận', 'Phần mềm nhớ kho của lần nhập trước.', 'thanh-pham', 'kho'],
        ['Nhập số lượng ra', 'Phụ phẩm có theo dõi tồn thì thêm một dòng.', 'thanh-pham', 'dong'],
        ['Xem lại mã lô, hạn dùng', 'Mã lô tự đặt theo số phiếu. Hạn dùng tự tính nếu sản phẩm đã khai số tháng.', 'thanh-pham', 'lo'],
      ], xong: 'Kho nhận tăng đúng số lượng, có lô riêng của mẻ.', loi: [['Về kho nhiều đợt?', 'Bấm “Thêm đợt” trong khung Thành phẩm về kho.']] },
      { id: 'gia-thanh', nhom: 'xuong', t: 'Nhập chi phí, chốt giá thành', ai: ['kt'], menu: 'Sản xuất, mở phiếu', mo: 'Kế toán làm khi đã có bảng lương, hóa đơn điện, bao bì.', b: [
        ['Bấm “Chi phí”', 'Ghi từng khoản kèm số chứng từ. Hỏng do sự cố ghi riêng, không cộng vào giá thành.', 'gia-thanh', 'cp'],
        ['Xem khung giá thành', 'So giá thành từng thành phẩm với giá bán.', 'gia-thanh', 'gia'],
        ['Bấm “Hoàn tất”', 'Giá tạm đổi thành giá thật, giá vốn các phiếu đã bán tính lại theo.', 'gia-thanh', 'xong'],
      ], xong: 'Phiếu ghi “Xong”. Báo cáo sản xuất có mẻ này.', loi: [['Có chi phí về sau khi đã chốt?', 'Phần mềm báo giá thành lệch và có nút tính lại.']] },
      { id: 'so-dinh-muc', nhom: 'xuong', t: 'So thực tế với định mức', ai: ['ql', 'kt'], menu: 'Sản xuất, mở phiếu', mo: 'Dùng cho mẻ làm theo công thức. Định mức tính theo số hàng thật đã về kho, không theo kế hoạch.', b: [
        ['Đọc ô “Nguyên liệu so với định mức”', 'Dấu cộng là dùng nhiều hơn, kèm số tiền.', 'so-dinh-muc', 'o'],
        ['Xem từng mặt hàng', 'Cột Hao hụt ghi định mức trước, thực tế sau. Nhãn đỏ là vượt quá mức lệch cho phép.', 'so-dinh-muc', 'bang'],
        ['Bấm “Hoàn tất” và quyết định phần vượt', 'Vượt do sự cố thì chọn tách ra khỏi giá thành. Vượt vì định mức đặt quá chặt thì không tách mà sửa công thức.', 'so-dinh-muc', 'xong'],
      ], xong: 'Báo cáo sản xuất có bảng “So với định mức” cộng theo từng mặt hàng.', loi: [['Mới về một phần hàng thì sao?', 'Dưới 90% kế hoạch, phần mềm còn so theo kế hoạch để khỏi báo vượt oan.'], ['Mặt hàng nào cũng vượt ở mọi mẻ?', 'Thường do định mức đặt quá chặt. Mở công thức, xem hao hụt thật của năm mẻ gần nhất rồi sửa lại.']] },
    ] : []),

    /* ---------- Bán ---------- */
    { id: 'ban-dt', nhom: 'ban', t: ban + ' trên điện thoại', ai: ['ht', 'kd'], menu: 'Link /hien-truong › ' + ban, dt: 1, mo: 'Bán cho ' + kh.replace(' hoặc khách nước ngoài', '') + ', giao xong chụp phiếu có chữ ký.', b: [
      ['Chọn khách', 'Khách mới thì bấm dấu + để thêm nhanh.', 'dt-ban', 'khach'],
      ['Chọn hàng, số lượng, đơn giá', T ? 'Quét mã vạch hoặc chọn trong danh sách.' : 'Chọn sản phẩm rồi ghi số lượng, đơn giá.', 'dt-ban', 'hang'],
      ['Nhìn khung tồn', 'Khung xanh cho biết còn bao nhiêu và lô nào sẽ xuất trước.' + (T ? ' Có lô hết hạn trong kho thì khung cũng báo.' : ' Khung đỏ là vượt tồn.'), 'dt-ban', 'ton'],
      ['Chụp phiếu giao có chữ ký', 'Ô này bắt buộc. Không có chữ ký thì khó đòi tiền khi khách nói chưa nhận.', 'dt-ban', 'anh'],
      ['Bấm “Gửi về”', 'Văn phòng duyệt, ghi sổ và theo dõi tiền.', 'dt-ban', 'gui'],
    ], xong: 'Phiếu xuất hiện ở văn phòng với tên người lập.', loi: [['Khách trả tiền mặt tại chỗ?', 'Chọn hình thức thu “Tiền mặt” để kế toán biết. Kế toán vẫn phải lập phiếu thu thì nợ mới hết.']] },
    { id: 'phieu-xuat', nhom: 'ban', t: TC || H ? 'Lập phiếu xuất, đóng container' : 'Lập phiếu xuất bán', ai: ['kd', 'kho'], menu: 'Xuất kho › Phiếu xuất', mo: 'Chỉ chọn hàng và số lượng. Lô và giá vốn do phần mềm tự tính.', b: [
      ['Chọn ngày, kho và loại “Bán hàng”', M ? 'Bán thành phẩm thì chọn kho thành phẩm.' : 'Kho nào giao thì chọn kho đó.', 'xuat', 'tren'],
      ['Chọn khách hàng', TC || H ? 'Khách loại “Xuất khẩu” sẽ có thêm khung thông tin xuất khẩu sau khi lưu.' : 'Gõ mã hoặc tên để lọc.', 'xuat', 'khach'],
      ...(TC || H ? [['Ghi số container, số seal', 'Nhờ số container mà sau này xem được lãi lỗ từng chuyến. Bán trong nước thì để trống.', 'xuat', 'cont']] : []),
      ...(T ? [['Ghi số hóa đơn GTGT bán ra', 'Chưa xuất hóa đơn thì để trống, bổ sung sau.', 'xuat', 'hoadon']] : []),
      ['Ghi hạn thanh toán', 'Để trống thì phần mềm tính 7 ngày kể từ ngày xuất.', 'xuat', 'hantt'],
      ['Chọn hàng và số lượng', 'Cột tồn khả dụng cho biết còn bao nhiêu. Xuất vượt tồn thì không ghi sổ được.', 'xuat', 'hang'],
      ['Nhập giá bán', 'Thiếu giá thì phiếu vẫn ghi sổ được, nhưng doanh thu và nợ sẽ thiếu.', 'xuat', 'gia'],
      ['Bấm “Xem trước phân bổ FIFO”', 'Cho biết sẽ lấy lô nào và giá vốn dự kiến.' + (T ? ' Phần mềm lấy lô nhập trước, không phải lô hết hạn trước, nên hãy xem kỹ hạn dùng.' : ''), 'fifo', 'bang'],
      ['Gửi duyệt', 'Hồ sơ còn thiếu thì đính kèm sau.', 'xuat', 'gui'],
    ], xong: 'Ghi sổ xong thì tồn giảm và khách có một khoản nợ mới.', loi: [['Báo thiếu hàng dù kho còn?', 'Thường do phiếu nhập chưa ghi sổ, hoặc hàng nằm ở kho khác.'], ['Muốn xem riêng phiếu bán hoặc phiếu xuất nội bộ?', 'Ở danh sách Phiếu xuất, chọn ô “Loại”.']] },
    { id: 'giao-hang', nhom: 'ban', t: 'In phiếu và theo dõi giao hàng', ai: ['kd', 'kho'], menu: 'Xuất kho › Theo dõi giao nhận', mo: 'Biết chuyến nào đang đi, chuyến nào có vấn đề.', b: [
      ['In phiếu xuất, biên bản giao nhận', 'Mở phiếu đã lưu, tới khung “In chứng từ”. Tải PDF hoặc gửi sang Ký số.', T ? 'da-ghi' : 'da-ghi@fmcg', 'in'],
      ['Ghi xe, tài xế, giờ dự kiến', 'Khung “Giao hàng” cập nhật được cả khi phiếu đã ghi sổ.', 'da-ghi', 'giao'],
      ['Xem tất cả các chuyến', 'Bấm vào từng ô trạng thái để lọc.', 'giao-nhan', 'o'],
      ['Đổi trạng thái ngay trên bảng', 'Chưa giao, đang vận chuyển, đã giao, có vấn đề.', 'giao-nhan', 'bang'],
      ['Đính kèm phiếu có chữ ký', 'Khách ký xong thì chụp và đưa vào khung “Tệp đính kèm”.', T ? 'da-ghi' : 'da-ghi@fmcg', 'tep'],
    ], xong: 'Chuyến hàng chuyển sang “Đã giao” và phiếu có đủ hồ sơ.', loi: [] },
    ...(TC || H ? [{ id: 'xuat-khau', nhom: 'ban', t: 'Theo dõi hồ sơ xuất khẩu', ai: ['kd', 'kt'], menu: 'Xuất kho › Hồ sơ xuất khẩu', mo: 'Biết container nào còn thiếu giấy trước khi xe ra cửa khẩu.', b: [
      ['Xem bao nhiêu đơn còn thiếu', 'Ô “Còn thiếu” là số đơn chưa đủ giấy tờ.', 'xuat-khau', 'o'],
      ['Xem từng container thiếu gì', 'Cột “Còn thiếu” ghi tên từng loại: hợp đồng, tờ khai, kiểm dịch, vận đơn.', 'xuat-khau', 'bang'],
      ['Bấm số phiếu để bổ sung', 'Điền thông tin và đính kèm tệp ngay trên phiếu xuất, kể cả khi đã ghi sổ.', 'xuat-khau', 'bang'],
    ], xong: 'Thanh tiến độ của container đầy.', loi: [['Không thấy mục này trong menu?', 'Vào Cài đặt › Cấu hình, tích “Xuất khẩu sầu riêng sang Trung Quốc”.']] }] : []),
    { id: 'tra-hang', nhom: 'ban', t: 'Khách trả hàng', ai: ['kd', 'kho'], menu: 'Hoàn và hủy hàng › Hoàn hàng', mo: 'Hàng trả về đúng lô cũ, giữ nguyên ngày nhập và giá vốn.', b: [
      ['Chọn phiếu xuất gốc', 'Chỉ chọn được phiếu đã ghi sổ.', 'hoan', 'goc'],
      ['Ghi lý do', 'Ghi cụ thể: hỏng bao bì, giao nhầm, khách đổi ý.', 'hoan', 'lydo'],
      ['Ghi số lượng trả theo từng lô', 'Không vượt quá cột “Còn hoàn được”.', 'hoan', 'dong'],
      ['Gửi duyệt', 'Ghi sổ xong thì tồn tăng lại.', 'hoan', 'gui'],
    ], xong: 'Tồn của lô gốc tăng lại đúng số khách trả.', loi: [['Hàng trả về bị hỏng, không bán được?', 'Vẫn lập phiếu hoàn trước, sau đó lập phiếu hủy cho số hỏng.']] },

    /* ---------- Tiền ---------- */
    { id: 'tra-tien', nhom: 'tien', t: H ? 'Trả tiền thành viên, người bán' : 'Trả tiền nhà cung cấp', ai: ['kt', 'ql'], menu: 'Công nợ › Phải trả nhà cung cấp', mo: 'Mỗi phiếu nhập đã ghi sổ tạo một khoản phải trả.', b: [
      ['Xem còn nợ ai', 'Bảng xếp theo số còn nợ. Bấm vào tên để xem từng phiếu.', 'phai-tra', 'bang'],
      ['Bấm “Lập phiếu chi”', 'Bấm từ trang của người bán thì tên và số tiền tự điền.', 'phai-tra', 'lap'],
      ['Kiểm tra người nhận và số tiền', 'Số tiền mặc định là toàn bộ còn nợ, sửa được khi trả một phần.', 'phieu-chi', 'ai'],
      ['Chọn hình thức, tài khoản', 'Trả tiền mặt thì phiếu nhập đòi thêm chứng từ thanh toán tiền mặt. Mua của một người từ 5 triệu đồng trong ngày thì phần mềm nhắc chuyển khoản.', 'phieu-chi', 'cach'],
      ['Chọn phiếu cần trả rồi lưu', 'Không chọn phiếu nào thì tiền trừ vào phiếu cũ nhất trước.', 'phieu-chi', 'phieu'],
    ], xong: 'Số còn nợ giảm ngay. Phiếu chi không cần ghi sổ thêm.', loi: [['Lập sai phiếu chi?', 'Vào Thu chi › Phiếu thu / chi, bấm “Hủy phiếu” rồi lập lại. Phiếu hủy vẫn còn dấu vết.']] },
    { id: 'thu-tien', nhom: 'tien', t: 'Thu tiền khách', ai: ['kt', 'ql'], menu: 'Công nợ › Phải thu khách hàng', mo: 'Nhìn cột quá hạn trước, rồi mới tới số nợ lớn.', b: [
      ['Xem ai còn nợ, ai quá hạn', 'Bấm vào tên khách để xem từng phiếu và hạn trả.', 'phai-thu', 'bang'],
      ['Tiền về thì bấm “Lập phiếu thu”', 'Cách điền giống phiếu chi: khách, số tiền, hình thức, phiếu được trả.', 'phai-thu', 'lap'],
    ], xong: 'Cột “Đã thu” tăng, khách hết quá hạn.', loi: [['Muốn tiền về tự hiện trong phần mềm?', 'Kết nối SePay ở Thu chi › Giao dịch ngân hàng. Mỗi giao dịch vẫn cần kế toán đối chiếu.']] },
    ...(T ? [] : [{ id: 'bang-ke', nhom: 'tien', t: 'Lập Bảng kê 02 cuối tháng', ai: ['kt'], menu: 'Thuế › Bảng kê 02', mo: 'Gom mọi phiếu mua của người bán không có hóa đơn.', b: [
      ['Chọn tháng', 'Chỉ phiếu đã ghi sổ mới vào bảng.', 'bang-ke', 'thang'],
      ['Soát tên, căn cước, địa chỉ', 'Thiếu thì sửa ở danh mục người bán, bảng tự cập nhật.', 'bang-ke', 'bang'],
      ['Tải PDF hoặc gửi sang Ký số', 'Kế toán đối chiếu mẫu biểu trước khi nộp.', 'bang-ke', 'pdf'],
    ], xong: 'Có tệp PDF của tháng, đủ căn cước từng người bán.', loi: [] }]),
    ...(TC || H ? [{ id: 'lai-lo', nhom: 'tien', t: 'Xem lãi lỗ từng container', ai: ['chu', 'kt', 'ql'], menu: 'Báo cáo › Lãi lỗ theo container', mo: 'Doanh thu trừ giá vốn, chi phí bán hàng và hao hụt cân.', b: [
      ['Mở báo cáo', 'Chỉ có những phiếu xuất ghi số container.', 'container', 'menu'],
      ['So sánh từng chuyến', 'Chuyến lãi thấp thì xem cột giá vốn và chi phí bán hàng trước.', 'container', 'bang'],
    ], xong: 'Biết chuyến nào lãi, chuyến nào lỗ và vì sao.', loi: [['Lãi cao bất thường?', 'Kiểm tra xem đã nhập chi phí thu mua và chi phí bán hàng cho chuyến đó chưa.']] }] : []),

    /* ---------- Kho ---------- */
    { id: 'xem-ton', nhom: 'giu', t: 'Xem tồn, tìm lô', ai: ['kho', 'kd', 'ql'], menu: 'Tồn kho › Tồn kho, LOT / FIFO Layer', mo: 'Trả lời nhanh: còn bao nhiêu, nằm ở đâu, nhập ngày nào.', b: [
      ['Lọc theo kho, nhóm hàng', 'Gõ một phần tên cũng tìm được.', 'ton-kho', 'loc'],
      ['Xem số tồn và giá trị', M ? 'Nguyên liệu và thành phẩm nằm ở hai kho khác nhau.' : 'Bấm vào dòng để xem các lô bên trong.', 'ton-kho', 'bang'],
      ['Tìm một lô cụ thể', 'Vào LOT / FIFO Layer để xem vị trí, ngày nhập, đã xuất bao nhiêu.', 'lot', 'bang'],
      ['Tra nhanh trên điện thoại', 'Mở thẻ “Tra tồn” ở màn hiện trường.', 'dt-traton', 'tim'],
    ], xong: 'Chỉ đúng chỗ lô hàng đang nằm.', loi: [] },
    ...(T ? [{ id: 'han-dung', nhom: 'giu', t: 'Canh hạn dùng', ai: ['kho', 'ql'], menu: 'Tồn kho › Hạn dùng theo LOT', mo: 'Nên xem mỗi sáng. Phần mềm lấy lô nhập trước chứ không lấy lô hết hạn trước.', b: [
      ['Xem bốn ô đầu trang', 'Đã hết hạn, sắp hết hạn, chưa ghi hạn, còn hạn. Bấm vào ô để lọc.', 'han-dung', 'o'],
      ['Xử lý từ trên xuống', 'Lô hết hạn sớm nhất nằm đầu bảng, kèm kho và vị trí.', 'han-dung', 'bang'],
      V && ['Đọc cảnh báo cột Kho hàng ở Bảng tổng quan', 'Ghi thêm sản phẩm nào hết hạn giấy phép lưu hành.', 'tong-quan', 'canhbao'],
      ['Lô đã hết hạn thì tách ra và hủy', V ? 'Lập phiếu hủy, ghi rõ lý do. Thuốc BVTV hết hạn phải xử lý theo quy định về chất thải nguy hại.' : 'Lập phiếu hủy hàng, ghi rõ lý do.', 'huy', 'dong'],
    ].filter(Boolean), xong: 'Không còn lô hết hạn nào nằm chung với hàng bán.', loi: [['Muốn bán lô sắp hết hạn trước?', 'Phần mềm chưa tự làm. Trên phiếu xuất, đổi ô LOT từ “Tự động theo FIFO” sang đúng lô đó.']] }] : []),
    { id: 'kiem-ke', nhom: 'giu', t: 'Kiểm kê và sửa số lệch', ai: ['kho', 'ql', 'kt'], menu: 'Kiểm kê', mo: 'Nên làm mỗi tháng, hoặc mỗi tuần với hàng dễ hao. Phiếu kiểm kê chưa làm đổi tồn, duyệt xong mới lập phiếu xử lý.', b: [
      ['Ghi sổ hết phiếu trong ngày trước', 'Còn phiếu treo thì số trên máy chưa đúng để so.', 'danh-sach', 'loc'],
      ['Bấm “Lập phiếu kiểm kê”, chọn kho và ngày chốt', 'Phần mềm liệt kê từng lô còn tồn đến hết ngày chốt.', 'kiem-ke-ds', 'lap'],
      ['Nhập số đếm được, chọn nguyên nhân cho lô lệch', 'Hao hụt, hỏng, mất hoặc ghi sổ nhầm. Chưa rõ thì chọn “Chưa rõ, chờ xử lý”.', 'kiem-ke', 'dong'],
      ['Gửi quản lý duyệt', 'Người đếm không nên tự duyệt phiếu của mình.', 'kiem-ke', 'gui'],
      ['Bấm “Lập phiếu xử lý” sau khi duyệt', 'Hàng hỏng vào phiếu hủy, phần lệch còn lại vào phiếu điều chỉnh. Hai phiếu này ở dạng nháp, vẫn duyệt và ghi sổ như thường.', 'kiem-ke-duyet', 'xuly'],
      ['In biên bản kiểm kê', 'Khung “Giấy tờ” có sẵn mẫu để thủ kho và kế toán ký.', 'kiem-ke-duyet', 'giay'],
    ], xong: 'Số trên máy khớp với số đếm, có biên bản kèm theo.', loi: [['Đếm sai, muốn sửa lại?', 'Phiếu chờ duyệt thì bấm “Trả về đếm lại”.'], ['Lệch lặp lại nhiều lần ở một kho?', 'Xem Báo cáo › Sổ nhập xuất tồn để dò phiếu, rồi kiểm tra cân và người giao nhận.']] },
    { id: 'huy-hang', nhom: 'giu', t: 'Hủy hàng hỏng', ai: ['kho', 'ql'], menu: 'Hoàn và hủy hàng › Hủy hàng', mo: c([T, 'Dùng cho hàng rách, ướt, hết hạn.'], [1, 'Dùng cho hàng dập, thối, hao cân.']), b: [
      ['Ghi lý do hủy', 'Ô này bắt buộc.', 'huy', 'lydo'],
      ['Chọn đúng lô và số lượng', 'Phần mềm cho biết lô còn bao nhiêu.', 'huy', 'dong'],
      ['Đính kèm giấy tờ và ảnh', 'Bốn giấy tờ: biên bản kiểm kê, biên bản xác định giá trị, quyết định hủy, biên bản hủy. Mẫu in có sẵn ở khung “In chứng từ” sau khi lưu phiếu. Thiếu thì phần mềm nhắc, không chặn.', 'huy', 'tep'],
      ['Gửi duyệt', 'Ghi sổ xong thì tồn giảm và giá trị hủy được tính vào chi phí.', 'huy', 'gui'],
    ], xong: 'Lô hỏng không còn trong số tồn bán được.', loi: [] },

    /* ---------- Thuế ---------- */
    { id: 'viec-thue', nhom: 'thue', t: 'Soát việc thuế cần làm', ai: ['kt', 'ql'], menu: 'Thuế › Việc cần làm', mo: 'Phần mềm tự soát chứng từ của đơn vị và chỉ ra chỗ thiếu.', b: [
      ['Đọc danh sách việc', 'Nhãn “Cần xử lý” làm trước, rồi tới “Cần bổ sung”.', 'thue', 'viec'],
      ['Bấm “Mở” ở từng dòng', 'Tới đúng trang để sửa.', 'thue', 'viec'],
      ['Xem hạn nộp sắp tới', 'Khung bên phải ghi còn bao nhiêu ngày.', 'thue', 'han'],
    ], xong: 'Việc đã xong chuyển xuống dòng “mục đã ổn” ở cuối khung.', loi: [['Không thấy mục Thuế trong menu?', 'Vai trò cần quyền Công nợ & thu chi, Phê duyệt hoặc Ghi sổ.']] },
    { id: 'tien-mat', nhom: 'thue', t: 'Kiểm tra tiền mặt theo người bán', ai: ['kt', 'ql'], menu: 'Thuế › Tiền mặt', mo: 'Mua của một người từ 5 triệu đồng trong một ngày mà trả tiền mặt thì chi phí có thể bị loại.', b: [
      ['Chọn tháng cần xem', 'Phần mềm cộng mọi lần mua trong ngày của từng người.', 'tien-mat', 'loc'],
      ['Xem dòng “Có rủi ro”', 'Bấm số phiếu để mở chứng từ. Kế toán quyết định cách xử lý khoản đã chi.', 'tien-mat', 'bang'],
      ['Lần sau trả qua ngân hàng', 'Hộp “Lập phiếu chi” nhắc ngay khi chọn “Tiền mặt”.', 'phieu-chi', 'cach'],
    ], xong: 'Biết rõ khoản nào có thể bị loại trước khi quyết toán.', loi: T ? [] : [['Người bán ở địa bàn khó khăn?', 'Tích “Nơi ở thuộc địa bàn khó khăn” trong hồ sơ nhà cung cấp. Miễn chuyển khoản chỉ áp dụng cho người bán trên bảng kê.']] },
    { id: 'doi-thue', nhom: 'thue', t: 'Đổi thuế suất 8% sang 10%', ai: ['kt'], menu: 'Thuế › Thuế suất', mo: 'Mức 8% áp dụng đến hết ngày 31/12/2026. Hàng giao ngày nào thì theo mức của ngày đó.', b: [
      ['Kiểm tra danh sách sản phẩm', T ? 'Bỏ chọn mặt hàng không thuộc diện đổi. Hàng ở mức 5% hoặc không chịu thuế nằm ở bảng dưới.' : 'Nông sản đang ở mức 5% hoặc không chịu thuế nằm ở bảng dưới, không bị đổi.', 'thue-suat', 'bang'],
      ['Bấm nút duyệt ở góc trên', 'Duyệt trước ngày 01/01/2027 thì đến ngày đó phần mềm tự đổi. Chứng từ đã lập giữ nguyên.', 'thue-suat', 'duyet'],
    ], xong: 'Sản phẩm mang nhãn đã duyệt hoặc đã đổi.', loi: [['Hàng giao năm 2026 nhưng sang 2027 mới lập hóa đơn?', 'Vẫn lập theo mức 8%, vì tính theo ngày giao hàng. Lập trễ có thể bị phạt.']] },
    { id: 'so-hoa-don', nhom: 'thue', t: 'Ghi số hóa đơn cho phiếu xuất', ai: ['kt'], menu: 'Thuế › Hóa đơn', mo: 'Phần mềm chỉ ghi lại số hóa đơn, không phát hành hóa đơn điện tử.', b: [
      ['Xem phiếu nào trễ', 'Bấm ô “Đã trễ” để chỉ xem phiếu trễ. Bán trong nước lập trong ngày giao. Xuất khẩu chậm nhất ngày làm việc sau khi thông quan.', 'so-hoa-don', 'o'],
      ['Nhập số và ngày lập', 'Lập hóa đơn trên phần mềm hóa đơn trước, rồi chép số vào đây.', 'so-hoa-don', 'bang'],
      ['Bấm “Lưu số hóa đơn”', 'Nút nằm cuối màn hình. Số đã dùng cho phiếu khác thì phần mềm chặn.', 'so-hoa-don', 'luu'],
    ], xong: 'Phiếu biến mất khỏi danh sách.', loi: [] },
    { id: 'tin-thue', nhom: 'thue', t: 'Xem tin thuế mới từ trang nhà nước', ai: ['kt', 'ql'], menu: 'Thuế › Tin thuế mới', mo: 'Phần mềm đọc ba trang của Chính phủ vào thứ Ba, thứ Năm, thứ Bảy, lọc tin theo ngành và loại hình của đơn vị.', b: [
      ['Chọn nhóm tin', 'Liên quan: áp dụng cho đơn vị. Dự thảo: chưa áp dụng, chỉ theo dõi. Tất cả: gồm cả tin ít liên quan.', 'tin-thue', 'loc'],
      ['Đọc khuyến nghị', 'Việc nên làm, lưu ý và số liệu của đơn vị đang vướng. Bấm “Mở văn bản gốc” để đọc trên trang Chính phủ trước khi áp dụng.', 'tin-thue', 'khuyen'],
      ['Xem tình trạng nguồn tin', 'Trang nào chưa đọc được thì phần mềm giữ tin cũ và thử lại sau mỗi giờ.', 'tin-thue', 'nguon'],
    ], xong: 'Bấm “Đánh dấu đã đọc” để tin không còn nhãn “Mới” trên máy này.', loi: [['Có tin của Cục Thuế không?', 'Trang của Cục Thuế không cho phần mềm đọc tự động. Mở gdt.gov.vn bằng liên kết trong khung Nguồn tin.']] },
    { id: 'lich-thue', nhom: 'thue', t: 'Xem lịch nộp thuế', ai: ['kt', 'ql'], menu: 'Thuế › Lịch nộp thuế', mo: 'Hạn trùng ngày nghỉ đã dời sang ngày làm việc kế tiếp.', b: [
      ['Chọn khai theo quý hoặc theo tháng', 'Doanh thu năm trước không quá 50 tỷ thì được chọn khai theo quý.', 'lich-thue', 'ky'],
      ['Xem hạn cả năm', 'Dòng được tô là kỳ khai thuế gần nhất. Hạn đã qua nằm ở cuối, bấm để mở.', 'lich-thue', 'lich'],
      ['Làm danh sách chuẩn bị', 'Khung “Chuẩn bị cho hạn” cho biết còn phiếu nào chưa ghi sổ, chưa có số hóa đơn.', 'lich-thue', 'chuanbi'],
    ], xong: 'Đủ chứng từ trước hạn.', loi: [] },
    ...(T ? [] : [{ id: 'ho-so-bk', nhom: 'thue', t: 'Soát hồ sơ người bán trên Bảng kê 02', ai: ['kt'], menu: 'Thuế › Hồ sơ Bảng kê 02', mo: 'Người bán thiếu giấy tờ thì chi phí mua hàng có thể bị loại.', b: [
      ['Xem ai còn thiếu', 'Mỗi người có điểm theo căn cước, địa chỉ, giấy tờ đất, phiếu cân, thanh toán.', 'ho-so-bk', 'bang'],
      ['Bấm “Hồ sơ” để bổ sung', 'Điền vào hồ sơ người bán, điểm tự cập nhật.', 'ho-so-bk', 'bang'],
    ], xong: 'Người bán đủ điểm trước khi lập Bảng kê 02.', loi: [] }]),
    ...(TC || H ? [{ id: 'hoan-thue', nhom: 'thue', t: 'Chuẩn bị hồ sơ hoàn thuế xuất khẩu', ai: ['kt'], menu: 'Thuế › Hoàn thuế', mo: 'Trang này hiện khi đơn vị có hàng xuất khẩu.', b: [
      ['Chọn quý', 'Ba ô phía trên cho biết thuế đầu vào, phần đã đủ hồ sơ và còn thiếu bao nhiêu để đủ 300 triệu.', 'hoan-thue', 'o'],
      ['Mở container còn thiếu', 'Bấm tên container, hoặc chọn trong khung “Giấy tờ theo container”, để xem thiếu giấy tờ nào.', 'hoan-thue', 'bang'],
    ], xong: 'Container đủ giấy tờ được tính vào số đề nghị hoàn.', loi: [] }] : []),
    { id: 'doanh-thu', nhom: 'thue', t: 'Theo dõi ngưỡng doanh thu', ai: ['kt', 'ql'], menu: 'Thuế › Ngưỡng doanh thu', mo: 'Doanh thu cả năm quyết định thuế suất thu nhập doanh nghiệp.', b: [
      ['Xem còn cách mốc bao xa', 'Các mốc 1, 3, 10 và 50 tỷ đồng.', 'doanh-thu', 'moc'],
      ['Nhập doanh thu ngoài phần mềm', 'Lãi ngân hàng, thu nhập khác và tổng doanh thu năm trước theo báo cáo.', 'doanh-thu', 'ngoai'],
    ], xong: 'Bảng thuế dự kiến tính theo số vừa nhập.', loi: [] },

    /* ---------- Xem số ---------- */
    { id: 'tong-quan', nhom: 'xem', t: 'Đọc Bảng tổng quan', ai: ['chu', 'ql', 'kt'], menu: 'Tổng quan', mo: 'Năm phút mỗi sáng là đủ.', b: [
      ['Chọn khoảng thời gian', '7 ngày để xem việc trong tuần, 30 ngày để xem xu hướng.', 'tong-quan', 'ky'],
      ['Nhìn các ô số', 'Doanh thu, lãi gộp, tồn kho, nợ phải thu. Bấm vào ô để xem chi tiết.', 'tong-quan', 'o'],
      ['Đọc cảnh báo', 'Màu đỏ xử lý trước. Bấm vào từng dòng để mở đúng danh sách cần sửa.', 'tong-quan', 'canhbao'],
      ['Xem thẻ thông báo', 'Cho biết máy này đã bật thông báo chưa. Bấm “Tổng hợp hôm nay” để xem nhanh việc trong ngày và việc còn chờ.', 'tong-quan', 'thongbao'],
    ], xong: 'Biết hôm nay cần xử lý việc gì.', loi: [['Số thấp hơn thực tế?', 'Bảng chỉ tính phiếu đã ghi sổ. Bấm “Gồm chứng từ nháp” để xem số tạm tính.']] },
    { id: 'so-kho', nhom: 'xem', t: 'Xem Sổ nhập xuất tồn', ai: ['kt', 'ql', 'kho'], menu: 'Báo cáo › Sổ nhập xuất tồn', mo: 'Đầu kỳ, nhập, xuất, hoàn, hủy, cuối kỳ của từng mặt hàng.', b: [
      ['Chọn thẻ cần xem', '“Tổng hợp theo sản phẩm” để chốt tháng. “Tồn cuối kỳ” để xem tồn tại một ngày đã qua.', 'so-kho', 'tab'],
      ['Chọn khoảng ngày và kho', 'Để trống thì tính từ đầu đến nay.', 'so-kho', 'loc'],
      ['Đối chiếu số cuối kỳ', 'So với số đếm thật và với sổ kế toán.', 'so-kho', 'bang'],
    ], xong: 'Cuối kỳ khớp với trang Tồn kho.', loi: [['Không thấy nút xuất Excel?', 'Quyền xuất dữ liệu đang tắt cho doanh nghiệp. Liên hệ Salefronts để bật.']] },
    ...(H ? [{ id: 'thanh-vien', nhom: 'xem', t: 'Xem giao dịch với thành viên', ai: ['chu', 'kt'], menu: 'Báo cáo › Giao dịch với thành viên', mo: 'Tách phần của thành viên và phần bên ngoài.', b: [
      ['Xem bốn ô tổng', 'Mua của thành viên, mua bên ngoài, bán cho thành viên, bán bên ngoài.', 'thanh-vien', 'o'],
      ['Xem từng thành viên', 'Đã giao bao nhiêu kg, đạt bao nhiêu so với đăng ký, HTX còn nợ bao nhiêu.', 'thanh-vien', 'bang'],
      ['Dùng khi họp cuối năm', 'Cột tỷ trọng để tham khảo khi chia thu nhập. Tỷ lệ chia thật theo điều lệ của hợp tác xã.', 'thanh-vien', 'bang'],
    ], xong: 'Có số liệu từng thành viên để đối chiếu.', loi: [['Thành viên không hiện trong bảng?', 'Kiểm tra ô “Loại” của người đó đã là “Thành viên HTX” chưa.']] }] : []),
    { id: 'truy-xuat', nhom: 'xem', t: 'Truy xuất nguồn gốc theo đơn hàng', ai: ['kd', 'kho', 'ql'], menu: 'Truy xuất nguồn gốc', mo: 'Có ở mọi ngành. Từ đơn đã giao dò ngược về người bán và giấy tờ, từ một lô dò xuôi ra khách đã nhận.', b: [
      ['Tìm đơn hoặc lô', 'Gõ số phiếu, tên khách, số hóa đơn hoặc mã lô.', 'truy-xuat-tim', 'tim'],
      ['Xem đường đi của hàng', M ? 'Người bán, lô nguyên liệu, mẻ sản xuất, lô đã giao, khách hàng.' : 'Người bán, lô nhập, lô đã giao, khách hàng.', 'truy-xuat', 'duong'],
      ['Xác nhận lô đã giao', 'Nếu phiếu xuất chưa chỉ rõ lô, nguồn gốc đang suy theo thứ tự nhập trước xuất trước. Hỏi lại kho rồi xác nhận.', 'truy-xuat', 'xacnhan'],
      ['Gửi cho khách', '“Gửi cho khách” mở bản không có giá, không lộ tên người bán. Cuối trang có “Bộ giấy gửi khách”: bỏ chọn giấy không cần rồi bấm “Tải bộ giấy”.', 'truy-xuat', 'khach'],
    ], xong: 'Có bản truy xuất PDF và bộ giấy tờ đi kèm.', loi: [['Có hàng cần thu hồi?', 'Tìm theo mã lô. Phần mềm liệt kê khách đã nhận, số điện thoại, số lượng.']] },
    { id: 'ho-so', nhom: 'xem', t: 'Theo dõi hồ sơ pháp lý', ai: ['chu', 'ql', 'kt'], menu: 'Hồ sơ pháp lý', mo: 'Phần mềm nhắc giấy nên có theo ngành. Thiếu giấy vẫn làm việc bình thường.', b: [
      ['Trả lời năm câu hỏi', 'Để chỉ hiện giấy liên quan tới cách kinh doanh của đơn vị.', 'ho-so', 'hoi'],
      ['Bổ sung từng giấy', 'Bấm “Bổ sung”, ghi số, ngày hết hạn, chụp hoặc tải tệp.', 'ho-so', 'ds'],
      ['Xem theo sản phẩm, nhà cung cấp, lô', 'Mỗi thẻ một nhóm giấy. Phiếu của lô ghi kết quả từng chỉ tiêu, bấm “Tất cả đạt” cho nhanh. Danh mục giấy thêm hoặc ẩn được.', 'ho-so', 'tab'],
    ], xong: 'Ô “Hết hạn, sắp hết hạn” đếm đúng giấy cần gia hạn trong 90 ngày.', loi: [['Danh mục này có đủ theo luật không?', 'Đây là gợi ý chung. Hỏi người phụ trách pháp lý trước khi nộp hồ sơ.']] },
    { id: 'doi-soat', nhom: 'xem', t: 'Đối soát cuối tháng', ai: ['kt', 'chu'], menu: 'Báo cáo › Đối soát tháng', mo: 'Kiểm các cặp số phải khớp trước khi gửi số liệu.', b: [
      ['Xem các cặp số', 'Dòng “Lệch” phải xử lý. Dòng “Cần xem” là còn thiếu chứng từ.', 'doi-soat', 'cap'],
      ['Chốt số', 'Phần mềm lưu số tại thời điểm chốt. Sau này số đổi thì báo lại.', 'doi-soat', 'chot'],
    ], xong: 'Tháng ghi ngày và người chốt.', loi: [['Chốt rồi còn sửa phiếu được không?', 'Được. Chốt số không khóa sổ, chỉ giúp phát hiện số đã đổi.']] },
    { id: 'phieu-cua-toi', nhom: 'xem', t: 'Xem lại phiếu của tôi trên điện thoại', ai: ['ht'], menu: 'Link /hien-truong › Của tôi', dt: 1, mo: 'Kiểm tra phiếu đã gửi và bổ sung ảnh còn thiếu.', b: [
      ['Mở thẻ “Của tôi”', 'Có các phiếu bạn lập trong 30 ngày.', 'dt-cuatoi', 'tab'],
      ['Xem dòng chữ “Thiếu”', 'Bấm vào phiếu, chọn loại ảnh rồi bấm “Bổ sung ảnh”.', 'dt-cuatoi', 'ds'],
    ], xong: 'Phiếu không còn dòng “Thiếu”.', loi: [] },
  ];

  const co = new Set(viec.map((v) => v.id));
  const loc = (a) => a.filter((x) => x && co.has(x[x.length - 1]));
  const ho = { ...ANH };
  const anh = {}; // tên ảnh dùng trong nhóm này → [tệp, rộng, cao, vùng, ảnh của ngành khác?]
  for (const v of viec) for (const b of v.b) { if (anh[b[2]]) continue; const k = [b[2].replace('@', '.'), b[2] + '.' + g, b[2] + '.' + N.ho, b[2] + '.trai-cay', b[2] + '.nha-may'].find((x) => ho[x]); if (!k) throw new Error('Thiếu ảnh ' + b[2] + ' cho ' + g); const a = ho[k]; anh[b[2]] = { f: k, w: a.w, h: a.h, m: a.m, khac: k.endsWith('.' + g) ? '' : NG[k.split('.')[1]].ngan }; }

  return {
    id: g, ten: N.ten, hop: N.hop, chon: N.chon, viec, anh,
    nhom: [['tl', 'Thiết lập ban đầu'], ['nhap', T ? 'Nhập hàng' : 'Thu mua, nhập kho'], ['xuong', M ? 'Trong xưởng' : 'Sản xuất, nếu có'], ['ban', 'Bán và giao hàng'], ['tien', 'Tiền và công nợ'], ['giu', 'Giữ kho'], ['thue', 'Thuế và tuân thủ'], ['xem', 'Xem số liệu']].filter(([k]) => viec.some((v) => v.nhom === k)),
    // Luồng chính: vai trò, việc, kết quả, id việc
    luong: loc([
      ['ht', T ? 'Nhận hàng, chụp hóa đơn' : H ? 'Cân hàng thành viên giao' : M ? 'Cân nguyên liệu' : 'Cân hàng tại vườn', 'Phiếu nhập chờ duyệt', 'nhan-hang'],
      ['ql', 'Duyệt, kế toán ghi sổ', 'Tồn kho tăng, có nợ phải trả', 'duyet'],
      ['tm', T ? 'Cộng tiền xe, bốc xếp' : 'Cộng tiền xe, công cắt', 'Giá vốn đúng', 'chi-phi'],
      M && ['kho', 'Đưa nguyên liệu vào mẻ', 'Tồn nguyên liệu giảm', 'xuat-xuong'],
      M && ['kho', 'Nhập thành phẩm', 'Tồn thành phẩm tăng', 'thanh-pham'],
      M && ['kt', 'Nhập chi phí, chốt giá thành', 'Giá vốn thật của từng loại', 'gia-thanh'],
      ['kd', TC || H ? 'Xuất bán, đóng container' : 'Lập phiếu xuất bán', 'Tồn giảm, có nợ phải thu', 'phieu-xuat'],
      ['kho', 'Giao hàng, lấy chữ ký', 'Đủ hồ sơ giao', 'giao-hang'],
      ['kt', H ? 'Trả thành viên, thu tiền khách' : 'Trả người bán, thu tiền khách', 'Công nợ giảm', 'thu-tien'],
    ]),
    // Thiết lập nên chọn: mục, giá trị gợi ý, lý do, id việc
    cai: loc([
      ['Ngành kinh doanh', N.chon[0], 'Quyết định menu và ô nhập trên phiếu', 'chon-nganh'],
      ['Loại hình đơn vị', N.chon[1], H ? 'Mở báo cáo giao dịch với thành viên' : 'Không có thành viên góp hàng', 'chon-nganh'],
      ['Duyệt phiếu', 'Có phê duyệt, nếu từ ba người trở lên', 'Người lập không tự ghi sổ', 'thong-tin'],
      ['Kho', c([M, 'Kho nguyên liệu và kho thành phẩm'], [T, 'Kho tổng và từng cửa hàng'], [1, 'Mỗi xưởng, mỗi điểm thu mua một kho']), 'Mỗi kho tính tồn riêng', 'kho'],
      ['Vị trí', c([V, 'Khu thuốc BVTV tách riêng'], [F, 'Theo dãy hoặc nhóm hàng'], [M, 'Khu tiếp nhận, kho mát, khu thành phẩm'], [1, 'Khu tiếp nhận, từng kho mát, khu hàng dạt']), 'Tìm lô nhanh khi xuất', 'kho'],
      ['Đơn vị tính', c([F, 'Hộp, chai, gói, có quy đổi ra Thùng'], [V, 'Chai, gói, bao, có quy đổi ra Thùng'], [M, 'Nguyên liệu Kg, thành phẩm Thùng'], [1, 'Kg']), T ? 'Nhập thùng, bán lẻ' : 'Khớp với cách cân, đếm', 'san-pham'],
      T && ['Hạn dùng', 'Khai số tháng ở từng sản phẩm', 'Hạn của lô tự điền khi nhập', 'san-pham'],
      ['Tồn lâu', c([V, '180 ngày'], [F, '60 đến 90 ngày'], [M, '15 ngày'], [1, '5 đến 10 ngày']), 'Nhắc hàng nằm quá lâu', 'canh-bao'],
      V && ['Giấy chứng nhận buôn bán', 'Ghi số và ngày hết hạn', 'Nhắc trước khi hết hạn', 'canh-bao'],
      ['Vai trò điện thoại', vt.join(', '), 'Người ngoài kho chỉ thấy phần nhập liệu', 'tai-khoan'],
    ]),
    // Việc theo vai trò: khi nào, làm gì, id việc
    vai: {
      chu: loc([['Lần đầu', 'Chọn ngành, loại hình', 'chon-nganh'], ['Lần đầu', 'Khai thông tin, cách duyệt phiếu', 'thong-tin'], ['Lần đầu', 'Cấp tài khoản cho nhân viên', 'tai-khoan'], ['Mỗi sáng', 'Đọc Bảng tổng quan', 'tong-quan'], (TC || H) && ['Sau mỗi chuyến', 'Xem lãi lỗ container', 'lai-lo'], H && ['Cuối vụ, cuối năm', 'Xem giao dịch với thành viên', 'thanh-vien']]),
      ql: loc([['Mỗi sáng', 'Đọc cảnh báo', 'tong-quan'], ['Trong ngày', 'Duyệt phiếu chờ', 'duyet'], T && ['Mỗi sáng', 'Canh hạn dùng', 'han-dung'], X && [M ? 'Khi có hàng mới' : 'Khi có sản xuất', 'Lập công thức, định mức', 'cong-thuc'], X && ['Xong mẻ', 'So thực tế với định mức', 'so-dinh-muc'], ['Mỗi tuần', 'Xem nợ quá hạn', 'thu-tien'], ['Cuối tháng', 'Duyệt phiếu kiểm kê', 'kiem-ke'], ['Mỗi tuần', 'Soát việc thuế cần làm', 'viec-thue']]),
      tm: loc([['Khi mua hàng', T ? 'Lập phiếu nhập' : 'Cân hàng, gửi phiếu', T ? 'phieu-nhap' : 'nhan-hang'], !T && ['Khi mua có hóa đơn, nhập bù', 'Lập phiếu nhập trên máy tính', 'phieu-nhap'], ['Sau khi phiếu ghi sổ', 'Cộng tiền xe, bốc xếp', 'chi-phi']]),
      kho: loc([['Khi hàng về', 'Lập phiếu nhập', 'phieu-nhap'], X && [M ? 'Mỗi mẻ' : 'Khi có sản xuất', 'Mở phiếu sản xuất', 'mo-me'], X && ['Khi đưa hàng vào xưởng', 'Đưa nguyên liệu vào mẻ', 'xuat-xuong'], X && ['Xong mẻ', 'Nhập thành phẩm', 'thanh-pham'], ['Khi soạn hàng', 'Tìm lô, xem vị trí', 'xem-ton'], ['Khi xe đi', 'In phiếu, cập nhật giao hàng', 'giao-hang'], T && ['Mỗi sáng', 'Canh hạn dùng', 'han-dung'], ['Khi có hàng hỏng', 'Lập phiếu hủy', 'huy-hang'], ['Cuối tháng', 'Kiểm kê', 'kiem-ke']]),
      kd: loc([['Trước khi nhận đơn', 'Xem còn hàng không', 'xem-ton'], ['Khi có đơn', 'Lập phiếu xuất', 'phieu-xuat'], ['Khi giao', 'Theo dõi giao hàng', 'giao-hang'], (TC || H) && ['Trước khi xe chạy', 'Soát hồ sơ xuất khẩu', 'xuat-khau'], ['Khi khách trả', 'Lập phiếu hoàn', 'tra-hang']]),
      kt: loc([['Trong ngày', 'Ghi sổ phiếu đã duyệt', 'duyet'], ['Khi trả tiền', 'Lập phiếu chi', 'tra-tien'], ['Khi tiền về', 'Lập phiếu thu', 'thu-tien'], !T && ['Cuối tháng', 'Lập Bảng kê 02', 'bang-ke'], ['Trong ngày', 'Ghi số hóa đơn cho phiếu xuất', 'so-hoa-don'], ['Mỗi tuần', 'Soát việc thuế cần làm', 'viec-thue'], !T && ['Cuối tháng', 'Soát hồ sơ người bán', 'ho-so-bk'], ['Cuối tháng', 'Chốt Sổ nhập xuất tồn', 'so-kho'], ['Trước hạn khai', 'Xem lịch nộp thuế', 'lich-thue'], X && ['Xong mẻ', 'Nhập chi phí, chốt giá thành', 'gia-thanh'], H && ['Cuối vụ, cuối năm', 'Đối chiếu từng thành viên', 'thanh-vien']]),
      ht: loc([['Khi nhận hàng', T ? 'Nhận hàng, chụp hóa đơn' : 'Cân hàng, chụp phiếu cân', 'nhan-hang'], ['Khi giao hàng', 'Lập phiếu, lấy chữ ký', 'ban-dt'], ['Cuối ngày', 'Bổ sung ảnh còn thiếu', 'phieu-cua-toi']]),
    },
  };
}
