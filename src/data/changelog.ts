// Nhật ký thay đổi của ứng dụng. Thêm mục mới lên đầu mỗi khi phát hành phiên bản.
export type Release = { version: string; date: string; title: string; changes: string[] };

export const CHANGELOG: Release[] = [
  {
    version: '2.9.0',
    date: '2026-11-29',
    title: 'Ký số hồ sơ: editor đặt chữ ký, con dấu và lưu trữ hồ sơ đã ký (bản demo)',
    changes: [
      'Nhóm menu mới "Ký số": Hồ sơ ký số, Chữ ký số, Mẫu chữ ký & con dấu. Dữ liệu tách riêng theo từng doanh nghiệp.',
      'Hồ sơ ký số: tải PDF lên (tối đa 25 MB), lọc theo trạng thái, tìm theo tên, loại, người ký, mã kiểm tra; xem trước, tải bản gốc và bản đã ký; nhật ký từng hồ sơ (tải lên, ký, tải xuống, IP, thời gian).',
      'Editor ký: kéo thả ô chữ ký và con dấu trên từng trang, đổi kích thước, tự ghi người ký, ngày ký, mã kiểm tra dưới chữ ký; lưu vị trí để ký sau.',
      'Chữ ký số chuẩn PAdES (ETSI.CAdES.detached, SHA-256, RSA 2048), đọc được bằng Adobe, Foxit. Hình chữ ký và con dấu được in vào trang trước khi ký nên cũng được chữ ký số bảo vệ. Hồ sơ đã ký bị khóa, không xóa được.',
      'Chữ ký số demo tự tạo (chứng thư thử nghiệm, không có giá trị pháp lý) hoặc nhập tệp .p12/.pfx. Khóa bí mật chỉ nằm trong trình duyệt (không xuất được), máy chủ chỉ lưu chứng thư công khai; có tệp sao lưu .p12 để ký trên máy khác.',
      'Mẫu chữ ký vẽ tay hoặc tải ảnh, con dấu từ ảnh chụp/scan có xóa nền trắng; quản trị viên chia sẻ con dấu cho cả doanh nghiệp.',
      'Trang kiểm tra công khai /kiem-tra-ky-so/: kiểm tra toàn vẹn nội dung, giá trị chữ ký, hiệu lực chứng thư, đối chiếu với bản lưu trữ theo mã kiểm tra.',
      'Lớp ký đã tách riêng để nối API ký từ xa của nhà cung cấp được cấp phép (VNPT SmartCA, Viettel MySign, FPT CA) mà không đổi editor và kho hồ sơ.',
    ],
  },
  {
    version: '2.8.0',
    date: '2026-11-29',
    title: 'Tìm kiếm thông minh, nhật ký lỗi hệ thống, CI/CD, nhật ký phiên bản cho Superadmin',
    changes: [
      'Tìm kiếm thông minh trên thanh trên (bấm ô tìm kiếm, Ctrl+K / ⌘+K hoặc phím /): tìm cùng lúc chức năng, thao tác nhanh (tạo phiếu nhập, xuất, chi phí, phiếu thu, phiếu chi), chứng từ theo số phiếu, số hóa đơn, số container, đối tác, LOT, biển số xe; phiếu thu chi; khách hàng, nhà cung cấp theo mã, tên, SĐT, MST, MSVT; sản phẩm; LOT. Gõ không dấu vẫn ra, tô sáng chữ khớp, chọn bằng phím mũi tên và Enter.',
      'Lọc nhanh bằng tiền tố trong ô tìm kiếm: pn: phiếu nhập, px: phiếu xuất, ct: mọi chứng từ, kh: khách hàng, ncc: nhà cung cấp, sp: sản phẩm, lot: LOT, cn: chức năng. Khi chưa gõ, hiện mục mở gần đây, thao tác nhanh và chứng từ chờ xử lý.',
      'Nhật ký lỗi hệ thống (Superadmin → Hệ thống & phiên bản): tự ghi lỗi JavaScript trên trình duyệt người dùng và lỗi máy chủ 5xx kèm trang, doanh nghiệp, người dùng, phiên bản, commit; gộp lỗi trùng và đếm số lần; xem chi tiết stack, đánh dấu đã xử lý hoặc mở lại. Không ghi dữ liệu kho hay mật khẩu.',
      'CI/CD: GitHub Actions build, kiểm tra cú pháp Functions và script ứng dụng, chạy test backend; sau khi Cloudflare Pages triển khai, job "Kiểm tra sau triển khai" chờ production chạy đúng commit, kiểm tra database, migration mới nhất và các API chính. Trang Superadmin hiển thị kết quả các lượt CI, lịch sử triển khai theo commit và danh sách migration database.',
      'API kiểm tra sức khỏe /api/health: phiên bản, commit, trạng thái database, migration mới nhất.',
      'Nhật ký phiên bản (ghi rõ từng thay đổi của mỗi bản) chuyển vào trang Superadmin, chỉ Superadmin xem. Trang của doanh nghiệp đổi tên thành "Lịch sử dữ liệu", chỉ còn bản lưu và khôi phục dữ liệu.',
    ],
  },
  {
    version: '2.7.0',
    date: '2026-11-29',
    title: 'Ngân hàng SePay, giao nhận hàng, ngành hàng và hồ sơ xuất khẩu sầu riêng',
    changes: [
      'Giao dịch ngân hàng (Công nợ → Giao dịch ngân hàng): kết nối SePay thu chi bằng API key, xem tiền vào / tiền ra, gợi ý khách hàng hoặc nhà cung cấp theo nội dung chuyển khoản, số chứng từ, số tài khoản, số tiền; đối chiếu một bấm tạo phiếu thu / phiếu chi và trừ công nợ; bỏ qua giao dịch không liên quan; một giao dịch chỉ đối chiếu một lần.',
      'Giao nhận hàng trên phiếu nhập, phiếu xuất, hoàn hàng: trạng thái, hình thức, nhà xe, biển số / container, tài xế, giờ dự kiến và thực tế, cước; không bắt buộc, sửa được cả khi đã ghi sổ; trang Theo dõi giao nhận đổi trạng thái ngay trên bảng; cảnh báo chuyến có vấn đề hoặc trễ.',
      'Ngành hàng (Cấu hình): chọn nhiều ngành. Chọn "Xuất khẩu sầu riêng sang Trung Quốc" bật hồ sơ pháp lý theo từng đơn xuất khẩu với 16 mục (MSVT, CSĐG, kiểm nghiệm BVTV, Cadimi, vàng O, truy xuất, nhãn, kiểm dịch, C/O form E, hợp đồng, invoice, tờ khai, hóa đơn 0%, thanh toán ngân hàng…); tự kiểm tra MSVT theo LOT xuất FIFO, CSĐG và thanh toán chuyển khoản; trang Hồ sơ xuất khẩu và cảnh báo trên Bảng tổng quan.',
      'Nhà cung cấp có thêm Mã số vùng trồng (MSVT) và Mã cơ sở đóng gói.',
    ],
  },
  {
    version: '2.6.0',
    date: '2026-11-29',
    title: 'Cảnh báo và phân tích, tệp đính kèm chứng từ',
    changes: [
      'Bảng tổng quan có khung "Cảnh báo & phân tích" theo 4 nhóm: Kinh doanh, Kế toán & thuế, Dòng tiền & công nợ, Kho hàng; mỗi cảnh báo có mức độ và dẫn tới trang chi tiết.',
      'Kinh doanh: container lỗ hoặc biên dưới 3%, biên lãi giảm, giá mua tăng nhanh hơn giá bán, phụ thuộc một khách hàng, nguồn hàng tập trung, hao hụt cân vượt 80 kg.',
      'Kế toán & thuế: phiếu chi tiền mặt từ 20 triệu, tỷ trọng mua không hóa đơn (bảng kê 02), người bán thiếu CCCD/địa chỉ, thiếu số bảng kê hoặc số hóa đơn, chứng từ chưa ghi sổ quá 2 ngày, phiếu xuất chưa có giá hoặc số container.',
      'Dòng tiền: nợ quá hạn hai chiều, cân đối phải trả và phải thu đến hạn trong 7 ngày, tiền trả thừa. Kho: LOT tồn quá hạn và sắp đến hạn, hàng dưới tồn tối thiểu.',
      'Tab "Cảnh báo & giao dịch" hiển thị cùng bộ cảnh báo.',
      'Tệp đính kèm cho mọi chứng từ (phiếu nhập, chi phí, phiếu xuất, hoàn, hủy, điều chỉnh, tồn đầu kỳ): tối đa 3 ảnh hoặc PDF, mỗi tệp tối đa 1 MB, ảnh lớn tự nén; kéo thả được; ghi nhật ký khi thêm hoặc xóa; chứng từ đã ghi sổ chỉ quản trị viên được xóa tệp.',
    ],
  },
  {
    version: '2.5.0',
    date: '2026-11-29',
    title: 'Bảng tổng quan kinh doanh, Superadmin vào nhanh, nhật ký đầy đủ',
    changes: [
      'Bảng tổng quan mới: chọn nhanh 7 ngày, 30 ngày, tháng này hoặc toàn bộ; thẻ chỉ số doanh thu, lãi gộp, mua vào, container đã xuất, tồn kho, phải thu, phải trả, có so sánh với kỳ trước.',
      'Biểu đồ mua vào và xuất bán theo ngày, kết quả kinh doanh (doanh thu, giá vốn, chi phí bán hàng, lãi gộp), lãi gộp theo container, công nợ lớn nhất, tồn kho theo sản phẩm, nguồn hàng mua vào.',
      'Danh sách việc cần xử lý (chứng từ chờ duyệt, nợ quá hạn, hàng sắp hết, LOT tồn lâu) và hoạt động gần đây.',
      'Menu bên trái giữ nguyên vị trí cuộn khi chọn chức năng.',
      'Superadmin: ô "Vào nhanh" ở từng doanh nghiệp mở thẳng Bảng tổng quan, phiếu nhập, phiếu xuất, công nợ, nhật ký, tài khoản hoặc phiên bản (phiên 8 giờ, có thanh báo đang vào bằng quyền Superadmin).',
      'Nhật ký thay đổi: máy chủ đóng dấu người thao tác cho mọi bản ghi, không cho xóa hay sửa nhật ký cũ, tự ghi nhận khi có thay đổi dữ liệu mà thiếu nhật ký; hiển thị cả đăng nhập, đăng xuất, đổi mật khẩu, cấp tài khoản, khôi phục dữ liệu.',
    ],
  },
  {
    version: '2.4.0',
    date: '2026-11-28',
    title: 'Giao diện mới và trang Hướng dẫn',
    changes: [
      'Giao diện mới tông tím Salefronts: menu trái sáng, chữ và nút lớn hơn, dễ bấm trên máy tính bảng.',
      'Nút "Tạo mới" trên thanh trên cùng: lập phiếu nhập, chi phí, phiếu xuất, phiếu thu / chi bằng một lần bấm.',
      'Bảng tổng quan có các ô bắt đầu nhanh: Mua hàng, Xuất hàng, Công nợ, Chờ duyệt / ghi sổ, Hướng dẫn.',
      'Trang Hướng dẫn (/guide): quy trình từng bước từ thu mua, xuất container, duyệt ghi sổ đến công nợ; vai trò từng loại tài khoản; ảnh minh họa phóng to được.',
    ],
  },
  {
    version: '2.3.0',
    date: '2026-11-28',
    title: 'Công nợ, bảng kê 02 và lãi lỗ theo container',
    changes: [
      'Nhà cung cấp có loại: Nhà vườn, Lái cá nhân, Lái doanh nghiệp, Dịch vụ; lưu CCCD và tài khoản ngân hàng.',
      'Phiếu nhập ghi chứng từ mua (Bảng kê 02 hoặc hóa đơn), số bảng kê, hạn thanh toán.',
      'Phiếu xuất có giá bán từng dòng, số container, số seal, chênh lệch cân và hạn thanh toán.',
      'Phân hệ Công nợ: phải trả nhà cung cấp, phải thu khách hàng, phiếu thu / chi (hủy thay vì xóa), bảng kê 02 theo tháng (tải Excel), lãi lỗ theo container.',
      'Chi phí thu mua có thể gắn với container để tính chi phí bán hàng; quyền mới "Công nợ & thu chi".',
    ],
  },
  {
    version: '2.2.0',
    date: '2026-11-28',
    title: 'Nhiều doanh nghiệp và Superadmin',
    changes: [
      'Mỗi doanh nghiệp có dữ liệu kho, nhân sự, tài khoản và lịch sử dữ liệu riêng, tách biệt hoàn toàn.',
      'Đăng nhập doanh nghiệp gồm mã doanh nghiệp, email và mật khẩu; trình duyệt nhớ mã doanh nghiệp cho lần sau.',
      'Cổng Superadmin (/super): tạo doanh nghiệp với mã, tên, email chủ doanh nghiệp và mật khẩu tạm; sửa tên, tạm ngừng / mở lại, đặt lại mật khẩu chủ doanh nghiệp.',
      'Dữ liệu hiện có chuyển thành doanh nghiệp SALEFRONTS; Owner đầu tiên trở thành Superadmin.',
    ],
  },
  {
    version: '2.1.0',
    date: '2026-11-28',
    title: 'Tài khoản Owner và nhận diện Salefronts',
    changes: [
      'Thêm loại tài khoản Owner: không gắn với nhân sự nào, luôn có toàn quyền, chỉ Owner mới sửa hoặc thu hồi được Owner.',
      'Trang thiết lập lần đầu chỉ tạo tài khoản Owner (bỏ ô chọn loại tài khoản); trang Nhân sự & tài khoản có mục Chủ sở hữu.',
      'Đổi logo và tên hiển thị sang Salefronts (thanh bên, trang đăng nhập, biểu tượng trình duyệt).',
    ],
  },
  {
    version: '2.0.0',
    date: '2026-11-28',
    title: 'Astro, đăng nhập email và quản lý phiên bản',
    changes: [
      'Chuyển giao diện sang Astro; giữ nguyên toàn bộ quy trình kho FIFO (nhập, xuất, duyệt, ghi sổ, đảo chứng từ, báo cáo).',
      'Đăng nhập bằng email và mật khẩu; phiên đăng nhập lưu an toàn trên máy chủ, tự khóa tạm khi đăng nhập sai nhiều lần.',
      'Trang Nhân sự & tài khoản: cấp tài khoản, đặt lại mật khẩu, khóa/mở khóa, đổi vai trò.',
      'Máy chủ kiểm tra quyền khi lưu: tài khoản chỉ xem không sửa được dữ liệu; chỉ quản trị viên được đổi người dùng, phân quyền, cấu hình.',
      'Bỏ ô chọn "Đăng nhập" dùng chung: mỗi người chỉ thao tác dưới tài khoản của mình.',
      'Trang Phiên bản: số phiên bản, nhật ký thay đổi, lịch sử dữ liệu với tạo bản lưu, tải về và khôi phục.',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-11-28',
    title: 'Chạy trên Cloudflare',
    changes: [
      'Chuyển từ Supabase sang Cloudflare Pages + Functions + D1.',
      'Tự sao lưu dữ liệu mỗi giờ; chặn ghi đè khi hai người lưu cùng lúc.',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-10-27',
    title: 'Bản đầu tiên',
    changes: ['Ứng dụng quản lý tồn kho FIFO theo LOT và vị trí kho (bản WM-demo).'],
  },
];
