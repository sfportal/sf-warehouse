// Nhật ký thay đổi của ứng dụng. Thêm mục mới lên đầu mỗi khi phát hành phiên bản.
export type Release = { version: string; date: string; title: string; changes: string[] };

export const CHANGELOG: Release[] = [
  {
    version: '2.20.1',
    date: '2026-12-15',
    title: 'Bộ dữ liệu mẫu cho ngành phân bón, thuốc BVTV; cập nhật mẫu sầu riêng',
    changes: [
      'Bộ mẫu mới "Đại lý phân bón, thuốc BVTV": 16 sản phẩm có số đăng ký, hoạt chất, nhóm độc, hạn dùng; 2 kho; 6 nhà cung cấp; 12 đại lý, cửa hàng, nông dân; 30 ngày nhập, bán, công nợ; LOT sắp và đã hết hạn, giấy chứng nhận sắp hết hạn; tài khoản và phiếu nhập liệu hiện trường đang chờ duyệt.',
      'Bộ mẫu sầu riêng: thêm ngành kinh doanh, mã vùng trồng, mã CSĐG, vai trò và tài khoản thu mua hiện trường, phiếu cân có từng lần cân, phiếu hiện trường chờ duyệt.',
      'Ngày trong bộ mẫu tự dời theo ngày nạp để Bảng tổng quan 30 ngày luôn có số liệu.',
    ],
  },
  {
    version: '2.20.0',
    date: '2026-12-15',
    title: 'Nhập liệu hiện trường trên điện thoại cho cả 2 ngành',
    changes: [
      'Màn hình mới Tổng quan → Nhập liệu hiện trường, làm cho điện thoại: ô lớn, ít ô, chụp ảnh chứng từ ngay trên máy; 3 tab Nhập mới, Của tôi, Tra tồn.',
      'Quyền mới "Nhập liệu hiện trường (điện thoại)" và vai trò mẫu theo ngành (Thu mua / Giao hàng hiện trường; Bán hàng / Thủ kho hiện trường), tạo bằng một nút. Tài khoản chỉ có quyền hiện trường đăng nhập là vào thẳng màn này.',
      'Trái cây, nông sản: phiếu cân thu mua tại vườn, cộng nhiều lần cân, trừ bì, gợi ý đơn giá, thêm nhanh người bán kèm CCCD, bắt buộc ảnh phiếu cân và biên bản kèm CCCD; các lần cân lưu vào phiếu.',
      'Phân bón, thuốc BVTV: đơn bán / giao hàng có tồn khả dụng, LOT xuất trước, hạn dùng và cảnh báo hàng hết hạn; nhận hàng nhập kho với số hóa đơn GTGT, LOT, ngày SX, hạn dùng tự điền, ảnh hóa đơn và phiếu giao.',
      'Phiếu đang nhập được giữ trên máy khi tải lại trang hoặc mất sóng; LOT để trống tự sinh theo mã người bán và ngày; gửi về thì tự chuyển Chờ duyệt (nếu bật phê duyệt) và tải ảnh lên đúng nhóm hồ sơ.',
      'Trang hướng dẫn: thêm mục Chọn ngành kinh doanh và chương Nhập liệu hiện trường trên điện thoại.',
    ],
  },
  {
    version: '2.19.0',
    date: '2026-12-15',
    title: 'Chọn ngành kinh doanh: trái cây, nông sản hoặc phân bón, thuốc BVTV',
    changes: [
      'Thiết lập ban đầu và Cấu hình có mục Ngành kinh doanh với 2 lựa chọn: Trái cây tươi, nông sản sau chế biến (như hiện nay) hoặc Phân bón, thuốc BVTV, vật tư nông nghiệp. Doanh nghiệp cũ mặc định là trái cây, nông sản; dữ liệu và giao diện không đổi.',
      'Ngành phân bón, thuốc BVTV: ẩn hồ sơ xuất khẩu, container, Bảng kê 02 (vẫn hiện nếu đã có dữ liệu cũ). Phiếu nhập ghi số hóa đơn GTGT, số đơn đặt hàng; phiếu xuất ghi số hóa đơn GTGT bán ra. Loại nhà cung cấp, khách hàng theo ngành (công ty sản xuất, nhà phân phối, đại lý cấp 2, cửa hàng, nông dân…).',
      'Tệp đính kèm theo ngành: phiếu nhập bắt buộc hóa đơn GTGT đầu vào và phiếu giao hàng, thêm nhóm CO/CQ, chứng nhận hợp quy; phiếu xuất bán bắt buộc phiếu giao hàng và hóa đơn GTGT bán ra.',
      'Sản phẩm vật tư có thêm loại vật tư, số đăng ký / QĐ lưu hành và hạn, hoạt chất, nhà sản xuất, nhóm độc, hạn dùng theo tháng (tự điền hạn dùng LOT khi nhập).',
      'Bảng tổng quan riêng: doanh thu, mua vào, tồn kho theo giá trị; khách mua hàng; hàng sắp / đã hết hạn; lãi gộp theo khách hàng; mua vào theo nhà cung cấp. Cảnh báo LOT hết hạn, sắp hết hạn, tồn trên 180 ngày, xuất bán hàng đã hết hạn, sản phẩm thiếu số đăng ký hoặc hết hạn lưu hành, giấy chứng nhận đủ điều kiện buôn bán sắp hết hạn, phiếu nhập thiếu số hóa đơn GTGT.',
      'REST API và MCP: trả thêm businessType, thông tin sản phẩm vật tư, nhãn và tệp bắt buộc theo ngành.',
    ],
  },
  {
    version: '2.18.0',
    date: '2026-12-15',
    title: 'Tài liệu tích hợp API & MCP cho bên thứ ba',
    changes: [
      'Trang công khai /developers cho đối tác tích hợp: mô hình API theo từng doanh nghiệp (mỗi key thuộc một doanh nghiệp, chỉ thấy dữ liệu doanh nghiệp đó), 5 bước bắt đầu, xác thực, phạm vi quyền, giới hạn kho và tốc độ, quy ước (mã, phân trang, ngày, tiền, chống tạo trùng, trạng thái chứng từ), bảng mã lỗi, danh sách đầy đủ REST API kèm tham số và lệnh curl, cấu trúc dữ liệu gửi lên, ví dụ curl / Node.js / Python, cài MCP cho Claude Code, Claude Desktop, Cursor, VS Code và danh sách tool MCP, bảo mật, câu hỏi thường gặp. Danh sách API và tool lấy từ mã nguồn nên luôn đúng phiên bản đang chạy.',
      'Trang Quản trị → API & MCP có nút "Tài liệu cho đối tác" để gửi đường dẫn cho bên thứ ba.',
      'Superadmin: danh sách doanh nghiệp hiện số API key đang hoạt động, số lần gọi API / MCP 30 ngày qua và lần dùng gần nhất của từng doanh nghiệp; ô tổng "Dùng API & MCP".',
    ],
  },
  {
    version: '2.17.2',
    date: '2026-12-14',
    title: 'Tạo nhanh nhóm sản phẩm, đơn vị tính ngay trong ô chọn',
    changes: [
      'Form thêm / sửa sản phẩm (kể cả khi tạo nhanh sản phẩm từ phiếu nhập, xuất): ô Nhóm sản phẩm và Đơn vị tính có ô gõ để tìm và nút "+ Thêm … mới" ở cuối danh sách; gõ tên rồi Enter là thêm và chọn luôn, không phải sang Quản trị → Cấu hình. Gõ trùng nhóm đã có thì chọn nhóm có sẵn. Các ô chọn khác trong form (Thuế suất, Nhà cung cấp mặc định…) cũng tìm nhanh được.',
    ],
  },
  {
    version: '2.17.1',
    date: '2026-12-14',
    title: 'Thêm nhóm sản phẩm ngay trong form sản phẩm',
    changes: [
      'Form thêm / sửa sản phẩm có ô "gõ tên nhóm mới" ngay dưới Nhóm sản phẩm: doanh nghiệp chưa có nhóm nào (danh sách chỉ có "— chọn —") gõ tên nhóm rồi Lưu là nhóm được tạo và gán cho sản phẩm. Danh sách nhóm vẫn quản lý ở Quản trị → Cấu hình.',
    ],
  },
  {
    version: '2.17.0',
    date: '2026-12-10',
    title: 'Ô chọn có tìm nhanh, tạo nhanh danh mục ngay trên phiếu',
    changes: [
      'Trên các phiếu nhập, xuất, hoàn, hủy, điều chỉnh, chi phí, tồn đầu kỳ: ô chọn Nhà cung cấp, Khách hàng, Kho, Sản phẩm, Vị trí kho (và ô chọn có nhiều lựa chọn) có ô gõ để tìm theo mã hoặc tên, gõ không dấu vẫn khớp; dùng phím mũi tên lên / xuống và Enter để chọn, Esc để đóng.',
      'Chưa có trong danh mục: bấm "+ Tạo … mới" ở cuối danh sách (hoặc Enter khi không tìm thấy). Hộp tạo mở sẵn mã gợi ý tiếp theo (VD NVMT020 → NVMT021) và tên vừa gõ; vị trí kho tự gán kho đang chọn. Lưu xong tự chọn vào phiếu, không mất nội dung phiếu đang nhập. Cần quyền Danh mục.',
    ],
  },
  {
    version: '2.16.0',
    date: '2026-12-09',
    title: 'Không mất nội dung đang nhập, nút Lưu luôn trong tầm tay',
    changes: [
      'Đang lập hoặc sửa phiếu (nhập, xuất, chi phí, hoàn, hủy, điều chỉnh, tồn đầu kỳ) hay đang điền Thiết lập ban đầu mà bấm sang menu khác, bấm liên kết, nút Quay lại của trình duyệt, tải lại hoặc đóng tab: hệ thống hỏi "Rời trang khi chưa lưu?" với hai lựa chọn Ở lại tiếp tục nhập hoặc Rời trang, bỏ thay đổi. Không hỏi khi chưa nhập gì hoặc đã lưu.',
      'Form dài: khi cuộn xuống và các nút trên đầu trang bị khuất, thanh thao tác nổi ở đáy màn hình hiện số phiếu, nhãn "Chưa lưu" khi có thay đổi, các nút Lưu nháp / Gửi duyệt / Duyệt & ghi sổ / Ghi sổ… và nút lên đầu trang.',
    ],
  },
  {
    version: '2.15.2',
    date: '2026-12-06',
    title: 'Sắp xếp lại menu trái theo trình tự công việc',
    changes: [
      'Menu trái xếp theo việc làm hằng ngày: Tổng quan (Bảng tổng quan, Kho lưu trữ, Thiết lập ban đầu) → Nhập kho → Xuất kho → Hoàn & Hủy → Tồn kho → Công nợ → Báo cáo → Ký số; Danh mục, Quản trị, Công cụ ở cuối.',
      'Nhóm "Kho hàng" tách thành hai: "Tồn kho" (Tồn kho, LOT / FIFO Layer, Tồn đầu kỳ, Điều chỉnh tồn) và "Danh mục" (Sản phẩm, Kho, Vị trí kho, Nhà cung cấp, Khách hàng). "Lãi lỗ theo container" chuyển sang nhóm Báo cáo. Trong Xuất kho, Theo dõi giao nhận và Hồ sơ xuất khẩu đứng trước Tải lên xuất kho.',
    ],
  },
  {
    version: '2.15.1',
    date: '2026-12-06',
    title: 'Sửa giao diện tệp đính kèm và Kho lưu trữ',
    changes: [
      'Khung Tệp đính kèm: tên tệp dài (ảnh chụp từ điện thoại, Zalo) không còn tràn sang ô bên cạnh, tự rút gọn và hiện đủ khi rê chuột.',
      'Kho lưu trữ: bảng gọn hơn, không vỡ cột; tên tệp, chứng từ, đối tác hiện tối đa 2 dòng; dung lượng hiện dưới tên tệp, ngày chứng từ hiện dưới số phiếu.',
    ],
  },
  {
    version: '2.15.0',
    date: '2026-12-06',
    title: 'Kho lưu trữ chứng từ',
    changes: [
      'Trang "Kho lưu trữ" ở menu trái (nhóm Tổng quan): hiển thị toàn bộ tệp đã tải lên hệ thống, gồm tệp đính kèm của phiếu nhập, phiếu xuất, chi phí, hoàn, hủy và hồ sơ Ký số, mới nhất lên đầu.',
      'Tra cứu tức thì khi gõ: tên tệp, số phiếu, đối tác, nhóm tệp, người tải, số hóa đơn, container, seal, mã kiểm tra ký số; gõ không dấu vẫn khớp. Lọc theo nguồn, loại chứng từ, nhóm tệp, người tải, khoảng ngày.',
      'Mỗi dòng có nút Mở (xem trên trình duyệt) và Tải (tải về máy), bấm số phiếu để mở chứng từ gốc. Ô tổng quan cho biết số tệp, dung lượng, số chứng từ có tệp, số hồ sơ ký số và lối tắt tới danh sách phiếu còn thiếu hồ sơ.',
    ],
  },
  {
    version: '2.14.0',
    date: '2026-12-02',
    title: 'Thiết lập ban đầu và hướng dẫn thao tác trên giao diện',
    changes: [
      'Trang "Thiết lập ban đầu" (menu Tổng quan): 7 mục bắt buộc (thông tin doanh nghiệp / HTX, ngành hàng, quy trình duyệt, kho và địa chỉ kho, sản phẩm, nhà cung cấp, khách hàng) và các mục tùy chọn (tài khoản nhân sự, vị trí kho, tồn đầu kỳ, CSĐG / MSVT với ngành sầu riêng, người ký trên chứng từ, ngân hàng, ký số, API & MCP). Tự đánh dấu mục đã xong theo dữ liệu thật, có nút "Làm ngay" và "Bỏ qua" cho mục tùy chọn; nhập thông tin doanh nghiệp và chọn quy trình duyệt ngay trên trang. Bảng tổng quan nhắc khi còn mục bắt buộc.',
      'Hướng dẫn thao tác trên giao diện (chỉ laptop / máy tính, màn hình từ 1024px): tô sáng từng phần và chỉ chỗ cần bấm; người dùng bấm đúng chỗ để đi tiếp, có Quay lại, Tiếp và Bỏ qua (phím Esc). Ba hướng dẫn: Làm quen giao diện, Lập phiếu nhập từng bước, Lập phiếu xuất từng bước. Lần đầu đăng nhập có lời mời xem hướng dẫn, bấm Bỏ qua để không hiện lại.',
      'Nút "? Hướng dẫn" trên thanh trên thành menu: hướng dẫn thao tác, thiết lập ban đầu, trang hướng dẫn đầy đủ. Thông tin doanh nghiệp nhập ở Thiết lập ban đầu dùng luôn cho các mẫu in chứng từ.',
    ],
  },
  {
    version: '2.13.0',
    date: '2026-12-02',
    title: 'In Phiếu nhập kho, Phiếu xuất kho, Vận đơn, Biên bản giao nhận',
    changes: [
      'Phiếu nhập và phiếu xuất có khung "In chứng từ": tải PDF hoặc gửi sang Ký số các mẫu Phiếu nhập kho, Phiếu xuất kho, Vận đơn, Biên bản giao nhận hàng hóa. Góc trái tên doanh nghiệp / HTX (MST, địa chỉ, điện thoại), góc phải số phiếu, ngày lập, kho và địa chỉ kho; đủ thông tin đối tác, hàng hóa, LOT, vị trí, NSX – HSD, số lượng, đơn giá, thành tiền, số tiền bằng chữ, phương tiện, container / seal, chữ ký người lập, người giao / nhận, thủ kho, kế toán trưởng, giám đốc.',
      'Biên bản giao nhận, phiếu nhập (người giao hàng), phiếu xuất (người nhận) và vận đơn có dòng CCCD và ô "Đặt CCCD vào đây" cạnh chữ ký để chụp ảnh lưu hồ sơ.',
      'Nhắc trên phiếu và trong Tệp đính kèm: hợp đồng mua bán, đơn đặt hàng, biên bản giao nhận phải soạn, ký đủ trước khi giao dịch; biên bản giao nhận chụp kèm CCCD đặt cạnh chữ ký.',
    ],
  },
  {
    version: '2.12.3',
    date: '2026-11-30',
    title: 'Sửa ô "Vào nhanh" bị cắt ở danh sách doanh nghiệp (Superadmin)',
    changes: [
      'Danh sách doanh nghiệp: bảng rộng hơn khung khi email chủ doanh nghiệp dài nên cột thao tác bị cắt, ô "Vào nhanh" mất mũi tên chọn. Cột thao tác nay cố định độ rộng, email xuống dòng tại dấu @ (nhiều chủ thì mỗi người một dòng), nhãn "Hoạt động" không bị ngắt dòng.',
    ],
  },
  {
    version: '2.12.2',
    date: '2026-11-30',
    title: 'Sửa biểu tượng cảnh báo hồ sơ bị phóng to',
    changes: [
      'Khung "Còn thiếu hồ sơ bắt buộc" trong Tệp đính kèm: biểu tượng cờ bị phóng to chiếm cả khung, nay về đúng cỡ 18px. Thêm quy tắc chung để mọi biểu tượng không có kích thước riêng đều giữ cỡ 18px, tránh lỗi tương tự ở các khung khác.',
    ],
  },
  {
    version: '2.12.1',
    date: '2026-11-30',
    title: 'API & MCP cho hồ sơ, Bảng kê 02, thông tin xuất khẩu; sửa lỗi tải tệp mẫu nhập kho',
    changes: [
      'REST API: GET /api/v1/compliance liệt kê phiếu nhập / xuất còn thiếu tệp đính kèm bắt buộc hoặc thông tin xuất khẩu (kèm thống kê nhóm thiếu); GET /api/v1/bk02?month= trả Bảng kê 02 mẫu 02/TNDN (quyền Công nợ); PUT /api/v1/documents/outbounds/<số phiếu>/export-info ghi thông tin xuất khẩu (quyền tạo phiếu, có ghi nhật ký). Chi tiết chứng từ kèm danh sách tệp đính kèm (metadata, đường dẫn), nhóm bắt buộc còn thiếu và thông tin xuất khẩu. Nhà cung cấp có thêm trường msvt, csdg.',
      'MCP: thêm tool list_missing_documents, get_bk02, update_export_info; get_document và upsert_partner cập nhật theo các trường mới.',
      'Sửa lỗi bấm "Tải tệp mẫu" ở Tải lên nhập kho không ra tệp (thiếu mô tả cột Vị trí trong sheet hướng dẫn). Lỗi được ghi nhận tự động ở mục Lỗi hệ thống.',
      'Trang Hướng dẫn cập nhật: tệp đính kèm bắt buộc, Bảng kê 02 mẫu 02/TNDN và ký số, thông tin xuất khẩu, tìm kiếm Ctrl+K, API & MCP, theo dõi hệ thống của Superadmin.',
    ],
  },
  {
    version: '2.12.0',
    date: '2026-11-30',
    title: 'Cảnh báo thiếu hồ sơ, bảng kê mẫu 02/TNDN, thông tin xuất khẩu',
    changes: [
      'Cảnh báo thiếu hồ sơ đính kèm bắt buộc. Phiếu nhập: hợp đồng mua bán, biên bản giao nhận, hóa đơn / bảng kê, và chứng từ thanh toán tiền mặt khi có trả tiền mặt (hoặc người bán cá nhân dùng bảng kê 02 chưa có phiếu chi chuyển khoản). Phiếu xuất bán: hợp đồng mua bán, vận đơn, biên bản giao nhận, hóa đơn GTGT; phiếu xuất khẩu thêm hóa đơn thương mại, tờ khai hải quan, giấy kiểm dịch thực vật.',
      'Khung Tệp đính kèm đánh dấu nhóm "bắt buộc", tô màu nhóm còn trống và liệt kê nhóm còn thiếu (cả khi chứng từ chưa lưu). Danh sách phiếu nhập, phiếu xuất có bộ lọc "Thiếu hồ sơ bắt buộc" và nhãn "thiếu N hồ sơ" trên từng phiếu. Bảng tổng quan cảnh báo số phiếu đã ghi sổ còn thiếu, bấm để mở danh sách đã lọc.',
      'Bảng kê 02 (PDF và Excel) làm lại theo mẫu 02/TNDN: mẫu số và căn cứ ban hành góc trái, tiêu đề "Bảng kê thu mua hàng hóa, dịch vụ không có hóa đơn", tên doanh nghiệp, MST, địa chỉ, số điện thoại, nơi tổ chức thu mua; bảng 10 cột đánh số (ngày mua; tên, địa chỉ, số căn cước, số điện thoại người bán; tên hàng, số lượng, đơn giá, tổng giá thanh toán; ghi chú), dòng tổng, chữ ký người lập bảng kê và người đại diện doanh nghiệp, phần ghi chú theo mẫu.',
      'Phiếu xuất khẩu có khung "Thông tin xuất khẩu": mã số vùng trồng (tự lấy từ nhà cung cấp của LOT nguồn), mã cơ sở đóng gói (tự lấy từ Cấu hình), nước nhập khẩu, số hợp đồng ngoại thương, Incoterms, cửa khẩu, số tờ khai hải quan, số vận đơn / booking, số giấy kiểm dịch thực vật, số C/O, số hóa đơn thương mại, số hóa đơn GTGT, số phiếu kiểm nghiệm. Mục bắt buộc còn trống được tô màu và cảnh báo; lưu được cả khi phiếu đã ghi sổ, có ghi nhật ký.',
      'Tệp đính kèm phiếu xuất khẩu có thêm nhóm giấy kiểm dịch thực vật, C/O, phiếu kiểm nghiệm. Hồ sơ sầu riêng tự đánh dấu "Đã có" khi đã ghi số chứng từ tương ứng ở khung Thông tin xuất khẩu.',
      'Màn hình Hồ sơ xuất khẩu dùng cho mọi doanh nghiệp có đơn xuất khẩu (không chỉ ngành sầu riêng): cột MSVT và cột "Còn thiếu" gộp thông tin, tệp và hồ sơ bắt buộc.',
    ],
  },
  {
    version: '2.11.2',
    date: '2026-11-30',
    title: 'PDF bảng kê ngay trên phiếu nhập',
    changes: [
      'Phiếu nhập dùng Bảng kê 02 có thêm nút "Tải PDF bảng kê" và "Gửi sang Ký số": tạo bảng kê theo mẫu cho riêng phiếu đó (ngày lập theo ngày nhập, số bảng kê lấy từ phiếu), dùng được cả khi phiếu còn nháp. Phiếu dùng hóa đơn không hiện các nút này.',
    ],
  },
  {
    version: '2.11.1',
    date: '2026-11-30',
    title: 'Tự chọn chứng từ mua theo loại nhà cung cấp',
    changes: [
      'Phiếu nhập: chọn nhà cung cấp cá nhân (nhà vườn, lái cá nhân) thì "Chứng từ mua" tự chọn Bảng kê 02; doanh nghiệp, hợp tác xã, hộ kinh doanh, lái doanh nghiệp có pháp nhân / MST thì tự chọn Hóa đơn, chứng từ của người bán. Đổi nhà cung cấp thì tự chọn lại; người dùng đã tự đổi thì giữ nguyên và hiện ghi chú gợi ý.',
      'Nhà cung cấp có thêm loại Hộ kinh doanh, Doanh nghiệp, Hợp tác xã. Nhà cung cấp chưa chọn loại được đoán theo tên (Công ty, HTX, DNTN…) và MST.',
    ],
  },
  {
    version: '2.11.0',
    date: '2026-11-30',
    title: 'Xuất PDF Bảng kê 02 và gửi ký số, tệp đính kèm theo nhóm',
    changes: [
      'Bảng kê 02: nút "Tải PDF" tạo bảng kê thu mua hàng hóa không có hóa đơn theo mẫu (khổ A4 ngang, quốc hiệu, thông tin doanh nghiệp, MST, nơi thu mua, người phụ trách, bảng 10 cột có dòng tổng, số tiền bằng chữ, chữ ký người lập và giám đốc, số trang); nhúng font tiếng Việt; thông tin đơn vị nhớ cho lần sau; mẫu số và căn cứ ban hành in góc trên chỉnh được.',
      'Bảng kê 02: nút "Gửi sang Ký số" tạo PDF rồi lưu vào Ký số → Hồ sơ ký số (loại "Bảng kê 02") và mở thẳng trình ký để đặt chữ ký, con dấu và ký số.',
      'Tệp đính kèm chọn được ngay khi tạo chứng từ mới, không cần bấm Lưu nháp trước: tệp chờ trong trình duyệt và tự tải lên khi lưu nháp, gửi duyệt hoặc ghi sổ.',
      'Tệp đính kèm chia theo nhóm, mỗi nhóm tối đa 3 tệp, mỗi tệp tối đa 1 MB. Phiếu nhập: hợp đồng mua bán, chứng từ thanh toán tiền mặt, biên bản giao nhận, hóa đơn / bảng kê, ảnh hàng hóa và phiếu cân, khác. Phiếu xuất: hợp đồng mua bán, vận đơn, biên bản giao nhận, hóa đơn GTGT, hóa đơn thương mại, tờ khai hải quan, khác. Kéo thả tệp vào đúng nhóm. Tệp đính kèm trước đây nằm ở nhóm "Khác".',
    ],
  },
  {
    version: '2.10.0',
    date: '2026-11-29',
    title: 'Mở API cho hệ thống khác và MCP server cho AI, có phân quyền theo API key',
    changes: [
      'Trang mới "API & MCP" (quản trị viên, menu tài khoản): tạo API key theo doanh nghiệp, đặt tên, chọn phạm vi quyền (đọc dữ liệu kho, công nợ, tạo phiếu nháp, sửa danh mục), giới hạn theo kho, thời hạn, giới hạn số yêu cầu mỗi phút; sửa, thu hồi, xóa key; xem nhật ký từng lượt gọi (thời gian, key, đường dẫn hoặc tool, mã kết quả, IP).',
      'Key chỉ hiện một lần khi tạo, máy chủ chỉ lưu mã băm SHA-256. Key thu hồi hoặc hết hạn ngừng hoạt động ngay; doanh nghiệp bị tạm ngưng thì mọi key cũng bị chặn. Tạo, sửa, thu hồi key được ghi vào nhật ký tài khoản.',
      'REST API /api/v1 (header Authorization: Bearer <key>): tổng quan, sản phẩm, kho, khách hàng, nhà cung cấp, tồn kho (theo sản phẩm, kho, LOT, vị trí, hoặc tại một ngày), LOT/FIFO layer (lọc sắp hết hạn, tồn lâu), chứng từ, chi tiết phiếu xuất kèm phân bổ FIFO, giá vốn, lãi gộp, sổ kho, tìm nhanh, công nợ phải thu / phải trả, phiếu thu chi. Đặc tả OpenAPI tại /api/v1/openapi.json để nhập vào Postman, n8n, Make.',
      'Ghi qua API: tạo phiếu nhập, phiếu xuất ở trạng thái Nháp hoặc Chờ duyệt (không bao giờ tự ghi sổ), kiểm tra hợp lệ như trên ứng dụng, cảnh báo xuất vượt tồn, chống tạo trùng bằng externalRef / Idempotency-Key; thêm hoặc cập nhật sản phẩm, khách hàng, nhà cung cấp theo mã. Mọi thay đổi ghi vào Nhật ký thay đổi với người thao tác "API · tên key".',
      'MCP server tại /mcp (Streamable HTTP) cho Claude, ChatGPT, Cursor, VS Code: 17 tool (tổng quan kho, tìm nhanh, sản phẩm, kho, đối tác, tồn kho, LOT, chứng từ, sổ kho, công nợ, phiếu thu chi, tạo phiếu nhập/xuất nháp, thêm/sửa danh mục). AI chỉ thấy tool đúng với quyền của key. Trang API & MCP có sẵn lệnh thêm vào Claude Code và tệp cấu hình MCP.',
      'Tồn kho, LOT, giá vốn trả qua API và MCP tính bằng đúng engine FIFO của ứng dụng web (sinh tự động từ app.js khi build, CI kiểm tra luôn khớp).',
      'Sửa lỗi: tạo chứng từ hoặc danh mục mới trên dữ liệu mẫu có thể bị trùng id với bản ghi cũ; nay id mới luôn được kiểm tra không trùng.',
    ],
  },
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
