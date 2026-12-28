// Tính năng nên có thêm, vai trò, từ lạ. Mỗi khóa trong MO_RONG được các trạm trỏ tới bằng trường ext và chỉ hiện ở trang roadmap của Superadmin.
// uu: 1 nên làm trước, 2 làm tiếp, 3 khi quy mô lớn. ng: ngành cần nhất ('*' là tất cả). kho: ước lượng công sức.
export const MO_RONG = {
  /* Nhóm giám sát */
  fefo: { nhom: 'Hàng hóa và hạn dùng', uu: 1, ng: ['fmcg', 'bvtv', 'trai-cay'], t: 'Xuất theo hạn dùng, chặn lô hết hạn', nay: 'Phần mềm lấy lô nhập trước, chỉ cảnh báo khi lô hết hạn.', sau: 'Lô gần hết hạn được lấy trước. Lô đã hết hạn không lên được phiếu bán.', lo: 'Quản lý biết chắc không có hàng hết hạn tới tay khách.' },
  hold: { nhom: 'Hàng hóa và hạn dùng', uu: 1, ng: ['*'], t: 'Giữ lô chờ kiểm', nay: 'Muốn giữ hàng nghi ngờ thì dặn miệng hoặc dán giấy lên kệ.', sau: 'Bấm “Giữ lô”, ghi lý do. Lô đó không bị lấy ra bán cho tới khi có người mở.', lo: 'Hàng chưa đạt không lọt ra ngoài khi thủ kho đổi ca.' },
  kiemke: { nhom: 'Hàng hóa và hạn dùng', uu: 1, ng: ['*'], t: 'Phiếu kiểm kê trên điện thoại', nay: 'Có trang Kiểm kê trên máy tính: nhập số đếm từng lô, máy tính lệch và lập phiếu xử lý. Chưa đếm được bằng cách quét mã trên điện thoại.', sau: 'Quét kệ bằng điện thoại, nhập số đếm ngay tại chỗ, số tự vào phiếu kiểm kê.', lo: 'Thấy ngay kho nào lệch, ai đếm, lần đếm trước ra sao.' },
  chuyen: { nhom: 'Hàng hóa và hạn dùng', uu: 2, ng: ['*'], t: 'Phiếu chuyển kho, chuyển vị trí', nay: 'Chuyển giữa hai kho phải làm một phiếu giảm và một phiếu tăng.', sau: 'Một phiếu có kho đi, kho đến, người giao, người nhận. Lô và ngày nhập giữ nguyên.', lo: 'Hàng đang trên đường không bị mất dấu.' },
  nhiet: { nhom: 'Hàng hóa và hạn dùng', uu: 2, ng: ['trai-cay', 'nha-may'], t: 'Nhật ký nhiệt độ kho lạnh', nay: 'Ghi sổ giấy treo ở cửa kho.', sau: 'Nhập trên điện thoại hoặc nối cảm biến. Vượt ngưỡng thì báo quản lý.', lo: 'Có bằng chứng khi khách khiếu nại hàng hỏng.' },
  nhomdoc: { nhom: 'Hàng hóa và hạn dùng', uu: 2, ng: ['bvtv'], t: 'Cảnh báo xếp chung nhóm độc', nay: 'Thủ kho tự nhớ khu nào chứa nhóm nào.', sau: 'Khai nhóm độc được phép cho từng vị trí. Chọn sai chỗ thì máy nhắc.', lo: 'Mở báo cáo là biết kho có đang xếp sai không.' },
  canhbaolech: { nhom: 'Hàng hóa và hạn dùng', uu: 2, ng: ['*'], t: 'Cảnh báo điều chỉnh bất thường', nay: 'Quản lý tự lọc phiếu điều chỉnh để tìm điểm lạ.', sau: 'Báo khi một kho, một người hoặc một mặt hàng bị điều chỉnh quá mức đặt trước.', lo: 'Phát hiện thất thoát sớm, không đợi cuối tháng.' },
  /* Nhóm mua và sản xuất */
  lenh: { nhom: 'Mua hàng và sản xuất', uu: 1, ng: ['nha-may'], t: 'Lệnh sản xuất và định mức', nay: 'Phiếu mẻ ghi giấy. Nguyên liệu và thành phẩm là hai phiếu rời nhau.', sau: 'Mở lệnh, xuất nguyên liệu theo định mức, đóng lệnh thì thành phẩm vào kho với lô mới.', lo: 'Biết mẻ nào đang làm, tốn hơn định mức bao nhiêu. Bản sf-warehouse-v2 đã có phần này, có thể mang sang.' },
  giathanh: { nhom: 'Mua hàng và sản xuất', uu: 1, ng: ['nha-may'], t: 'Tự tính giá thành từng mẻ', nay: 'Kế toán tính tay rồi gõ đơn giá vào phiếu tăng tồn.', sau: 'Tiền nguyên liệu, công, điện, bao bì dồn vào mẻ, chia ra từng thùng.', lo: 'So giá thành giữa các mẻ và giữa các ca.' },
  haohut: { nhom: 'Mua hàng và sản xuất', uu: 2, ng: ['nha-may', 'trai-cay'], t: 'Báo cáo hao hụt theo mẻ, ca, nhà cung cấp', nay: 'Chỉ có chênh lệch cân khi giao cho khách.', sau: 'So kg vào với kg ra ở từng bước, tô đỏ chỗ vượt mức.', lo: 'Biết hao ở đâu và do ai cung cấp.' },
  qc: { nhom: 'Mua hàng và sản xuất', uu: 1, ng: ['*'], t: 'Phiếu kiểm chất lượng khi nhận', nay: 'Viết vào ghi chú, mỗi người viết một kiểu.', sau: 'Bảng kiểm theo ngành: độ chín, tạp chất, thùng móp, nhãn, hạn dùng. Không đạt thì tự giữ lô.', lo: 'Chấm điểm được từng nhà cung cấp.' },
  can: { nhom: 'Mua hàng và sản xuất', uu: 3, ng: ['trai-cay', 'nha-may'], t: 'Nối cân điện tử', nay: 'Đọc số trên cân rồi gõ tay.', sau: 'Số cân chạy thẳng vào phiếu, không sửa được bằng tay.', lo: 'Bớt sai số và bớt nghi ngờ giữa hai bên mua bán.' },
  dathang: { nhom: 'Mua hàng và sản xuất', uu: 2, ng: ['fmcg', 'bvtv'], t: 'Gợi ý đặt hàng và đơn đặt mua', nay: 'Có nhãn “Sắp hết” theo mức tối thiểu cố định.', sau: 'Tính theo tốc độ bán, ra số nên đặt, lập đơn mua và so với số thực nhận.', lo: 'Bớt đứt hàng và bớt vốn nằm trong kho.' },
  hoadonvao: { nhom: 'Mua hàng và sản xuất', uu: 1, ng: ['fmcg', 'bvtv'], t: 'Đọc hóa đơn điện tử thành phiếu nhập', nay: 'Gõ tay từng dòng hàng từ hóa đơn, hoặc điền tệp mẫu rồi tải lên.', sau: 'Tải tệp XML của hóa đơn lên. Máy điền nhà cung cấp, mặt hàng, số lượng, đơn giá, thuế. Người nhận chỉ bổ sung LOT và hạn dùng.', lo: 'Bớt gõ sai, số trên phiếu khớp với hóa đơn.' },
  goivitri: { nhom: 'Mua hàng và sản xuất', uu: 3, ng: ['*'], t: 'Gợi ý vị trí cất hàng', nay: 'Thủ kho tự chọn vị trí khi nhập.', sau: 'Đặt quy tắc theo nhóm hàng, hàng lạnh, nhóm độc. Máy gợi ý vị trí phù hợp còn trống.', lo: 'Người mới vào kho cũng cất đúng chỗ.' },
  /* Nhóm kiểm soát */
  hainguoi: { nhom: 'Duyệt và kiểm soát', uu: 1, ng: ['*'], t: 'Người lập và người duyệt phải khác nhau', nay: 'Ai có đủ quyền thì tự lập rồi tự duyệt được.', sau: 'Bật một công tắc trong Cấu hình là máy chặn. Phiếu giá trị lớn cần hai người duyệt.', lo: 'Giảm rủi ro gian lận mà không thêm việc giấy tờ.' },
  chan: { nhom: 'Duyệt và kiểm soát', uu: 1, ng: ['*'], t: 'Chặn ghi sổ khi thiếu hồ sơ', nay: 'Máy đếm giấy còn thiếu nhưng vẫn cho ghi sổ.', sau: 'Chọn loại giấy bắt buộc phải có. Cho qua thì phải ghi lý do và người chịu trách nhiệm.', lo: 'Hồ sơ đủ ngay từ đầu, không đi tìm lại khi bị kiểm tra.' },
  khoaky: { nhom: 'Duyệt và kiểm soát', uu: 1, ng: ['*'], t: 'Khóa sổ theo kỳ', nay: 'Có chặn phiếu lùi ngày, nhưng phiếu cũ vẫn đảo được.', sau: 'Khóa tháng đã chốt. Muốn mở lại thì chủ doanh nghiệp duyệt.', lo: 'Số báo cáo tháng trước không tự đổi.' },
  duyetchi: { nhom: 'Duyệt và kiểm soát', uu: 1, ng: ['*'], t: 'Duyệt phiếu chi trước khi trả tiền', nay: 'Phiếu chi có hiệu lực ngay khi lưu.', sau: 'Phiếu chi vượt mức đặt trước phải chờ duyệt, có thông báo trên điện thoại.', lo: 'Tiền ra khỏi tài khoản luôn có người thứ hai xem.' },
  uyquyen: { nhom: 'Duyệt và kiểm soát', uu: 2, ng: ['*'], t: 'Hạn duyệt và ủy quyền duyệt', nay: 'Phiếu chờ duyệt có thông báo, nhưng quản lý đi vắng thì phiếu nằm chờ.', sau: 'Đặt số giờ phải duyệt xong. Quá hạn thì nhắc lại hoặc chuyển người khác. Ủy quyền được theo ngày.', lo: 'Xe chờ ở cổng không phải đợi một người.' },
  baocao: { nhom: 'Duyệt và kiểm soát', uu: 2, ng: ['*'], t: 'Báo cáo tự gửi mỗi ngày', nay: 'Quản lý phải mở phần mềm mới thấy số.', sau: 'Cuối ngày gửi một bản tóm tắt: nhập, xuất, tồn, phiếu treo, nợ quá hạn, việc cần xử lý.', lo: 'Nắm tình hình trong một phút, không cần đăng nhập.' },
  /* Nhóm bán hàng và công nợ */
  hanmuc: { nhom: 'Bán hàng và công nợ', uu: 1, ng: ['*'], t: 'Hạn mức nợ của khách', nay: 'Nhân viên bán chịu bao nhiêu cũng được.', sau: 'Đặt số nợ tối đa và số ngày tối đa. Vượt thì phiếu xuất phải chờ quản lý.', lo: 'Chặn nợ xấu từ lúc bán, không đợi tới lúc đòi.' },
  trahang: { nhom: 'Bán hàng và công nợ', uu: 1, ng: ['fmcg', 'bvtv'], t: 'Hàng trả về tự giảm công nợ', nay: 'Phiếu hoàn chỉ cộng lại hàng vào kho, nợ của khách giữ nguyên.', sau: 'Ghi sổ phiếu hoàn thì nợ khách giảm theo. Trả hàng cho nhà cung cấp cũng vậy.', lo: 'Sổ kho và sổ nợ luôn khớp nhau.' },
  tuoino: { nhom: 'Bán hàng và công nợ', uu: 1, ng: ['*'], t: 'Bảng tuổi nợ 30, 60, 90 ngày', nay: 'Chỉ biết tổng số quá hạn.', sau: 'Chia nợ theo số ngày quá hạn, ghi lần nhắc gần nhất và ngày khách hẹn.', lo: 'Biết gọi khách nào trước.' },
  doichieu: { nhom: 'Bán hàng và công nợ', uu: 2, ng: ['*'], t: 'Biên bản đối chiếu công nợ', nay: 'Kế toán tự soạn bằng Word hoặc Excel.', sau: 'Bấm một nút ra biên bản có phát sinh, đã trả, còn nợ. Gửi link cho khách xác nhận.', lo: 'Có chữ ký xác nhận nợ mỗi tháng.' },
  nodichvu: { nhom: 'Bán hàng và công nợ', uu: 2, ng: ['*'], t: 'Công nợ nhà xe, bốc xếp', nay: 'Chi phí thu mua vào giá hàng, nhưng không thành khoản phải trả.', sau: 'Chọn nhà xe trên phiếu chi phí, nợ nhà xe tự xuất hiện trong Phải trả.', lo: 'Không quên và không trả trùng tiền cước.' },
  bangia: { nhom: 'Bán hàng và công nợ', uu: 2, ng: ['*'], t: 'Bảng giá, giá sàn, giá mua tối đa', nay: 'Nhân viên tự gõ giá, máy chỉ nhắc giá lần trước và báo khi bán dưới giá vốn.', sau: 'Giá theo nhóm khách và theo ngày. Ngoài khung thì phải xin duyệt.', lo: 'Giữ được biên lãi khi có nhiều người bán.' },
  giucho: { nhom: 'Bán hàng và công nợ', uu: 2, ng: ['*'], t: 'Đơn đặt hàng và giữ chỗ tồn kho', nay: 'Khách đặt trước thì ghi ra ngoài. Hai người có thể hứa bán cùng một lô.', sau: 'Lập đơn đặt hàng, máy giữ số lượng cho đơn đó. Tới ngày giao thì chuyển thành phiếu xuất.', lo: 'Biết còn bao nhiêu hàng thật sự nhận bán thêm được.' },
  nhacno: { nhom: 'Bán hàng và công nợ', uu: 2, ng: ['*'], t: 'Tự gửi nhắc nợ cho khách', nay: 'Máy báo cho quản lý biết khoản quá hạn, còn nhắc khách thì phải tự gọi.', sau: 'Soạn sẵn tin nhắc trước hạn và quá hạn, kèm số nợ từng phiếu. Kế toán bấm gửi hoặc hẹn lịch.', lo: 'Khách nào cũng được nhắc đúng ngày.' },
  ketoan: { nhom: 'Bán hàng và công nợ', uu: 2, ng: ['*'], t: 'Chuyển số liệu sang phần mềm kế toán', nay: 'Xuất CSV rồi kế toán sửa cột cho khớp với phần mềm của mình.', sau: 'Chọn MISA hoặc Fast, máy xuất đúng tệp mẫu để nhập phiếu mua, phiếu bán, thu chi. Đánh dấu phiếu nào đã chuyển.', lo: 'Không phải làm lại sổ kế toán, sf-warehouse chỉ lo phần kho và công nợ.' },
  dongtien: { nhom: 'Bán hàng và công nợ', uu: 3, ng: ['*'], t: 'Lịch tiền vào, tiền ra', nay: 'Xem Phải thu và Phải trả ở hai trang rồi tự cộng theo ngày.', sau: 'Một lịch theo tuần: tiền sắp thu, sắp trả, số dư dự kiến. Tuần nào thiếu thì tô đỏ.', lo: 'Biết trước lúc cần vay hoặc cần thúc khách.' },
  tuyen: { nhom: 'Bán hàng và công nợ', uu: 3, ng: ['fmcg'], t: 'Tuyến giao hàng trong ngày', nay: 'Theo dõi từng đơn, chưa gom theo xe.', sau: 'Gom đơn theo xe và tuyến, tài xế thấy thứ tự điểm giao.', lo: 'Biết xe đang ở điểm nào, còn mấy đơn.' },
  /* Nhóm hợp tác xã */
  cantru: { nhom: 'Hợp tác xã', uu: 1, ng: ['htx'], t: 'Cấn trừ tiền vật tư vào tiền hàng', nay: 'Một hộ nằm ở hai sổ: Phải trả tiền hàng và Phải thu tiền vật tư. Kế toán lập hai phiếu rồi tự trừ.', sau: 'Nối hai hồ sơ thành một thành viên. Một phiếu quyết toán trừ thẳng tiền vật tư, chỉ chi phần còn lại.', lo: 'Thành viên thấy rõ được nhận bao nhiêu và vì sao.' },
  kygui: { nhom: 'Hợp tác xã', uu: 2, ng: ['htx'], t: 'Nhận hàng bán hộ thành viên', nay: 'Hàng nhận về được ghi là mua đứt, nợ sinh ra ngay theo đơn giá trên phiếu.', sau: 'Nhận hàng chưa chốt giá. Bán xong mới tính tiền cho hộ, trừ phí dịch vụ của HTX.', lo: 'Đúng cách làm của nhiều HTX, không phải sửa giá về sau.' },
  kehoachvu: { nhom: 'Hợp tác xã', uu: 2, ng: ['htx'], t: 'Kế hoạch vụ theo thành viên', nay: 'Mỗi thành viên có một số sản lượng đăng ký, vụ mới thì sửa đè.', sau: 'Lưu riêng từng vụ: cây trồng, ngày dự kiến thu, sản lượng. Cộng lại theo tuần để nhận đơn.', lo: 'Biết trước tuần nào thiếu hàng, cần mua ngoài bao nhiêu.' },
  vongop: { nhom: 'Hợp tác xã', uu: 2, ng: ['htx'], t: 'Sổ vốn góp của thành viên', nay: 'Hồ sơ thành viên có diện tích và sản lượng, chưa có vốn góp.', sau: 'Ghi số vốn phải góp, đã góp, ngày góp, phần rút. In được danh sách và phiếu xác nhận.', lo: 'Có sẵn số liệu khi chia thu nhập và khi thành viên ra khỏi HTX.' },
  chiathunhap: { nhom: 'Hợp tác xã', uu: 3, ng: ['htx'], t: 'Bảng chia thu nhập cuối năm', nay: 'Có tỷ trọng giao dịch của từng thành viên, phần chia tính bằng Excel.', sau: 'Nhập số tiền chia và tỷ lệ theo điều lệ: theo giao dịch, công sức, vốn góp. Máy ra số tiền từng người và bảng ký nhận.', lo: 'Số liệu công khai, đại hội thành viên dễ thông qua.' },
  /* Nhóm truy xuất và ngành */
  trangqr: { nhom: 'Truy xuất và chuẩn ngành', uu: 1, ng: ['trai-cay', 'htx', 'nha-may'], t: 'Trang truy xuất cho người mua quét QR', nay: 'Có mã số vùng trồng và hồ sơ theo LOT, nhưng chỉ người trong công ty xem được.', sau: 'Mỗi LOT có một trang công khai: nơi trồng, ngày thu hoạch, ngày đóng gói, giấy chứng nhận. Chủ doanh nghiệp chọn phần nào được hiện. Xuất được dữ liệu để khai lên hệ thống của Bộ.', lo: 'Sẵn sàng khi khách hoặc cơ quan quản lý hỏi nguồn gốc.' },
  nhatkyvuon: { nhom: 'Truy xuất và chuẩn ngành', uu: 2, ng: ['trai-cay', 'htx'], t: 'Nối nhật ký canh tác vào LOT', nay: 'Nhật ký vườn là ảnh hoặc tệp đính kèm, máy không đọc được nội dung.', sau: 'Lấy nhật ký từ phần mềm ghi chép vườn. Khi nhận hàng, máy báo nếu vườn chưa đủ ngày cách ly thuốc.', lo: 'Chặn hàng có nguy cơ tồn dư từ lúc cân, không đợi tới lúc kiểm nghiệm.' },
  truyxuat: { nhom: 'Truy xuất và chuẩn ngành', uu: 2, ng: ['*'], t: 'Truy xuất hai chiều và thu hồi', nay: 'Báo cáo FIFO Layer đi từ lô ra phiếu xuất, đọc từng dòng.', sau: 'Nhập mã lô ra ngay danh sách khách đã nhận, số điện thoại, số lượng, và biên bản thu hồi.', lo: 'Có sự cố thì biết phải gọi ai trong vài phút.' },
  tem: { nhom: 'Truy xuất và chuẩn ngành', uu: 2, ng: ['*'], t: 'In tem lô có mã QR', nay: 'Quét được mã có sẵn, chưa in được tem.', sau: 'Ghi sổ phiếu nhập là in tem lô, dán lên thùng hoặc kệ.', lo: 'Quét tem là biết lô, hạn dùng, vị trí.' },
  danhmuc: { nhom: 'Truy xuất và chuẩn ngành', uu: 2, ng: ['bvtv'], t: 'Đối chiếu danh mục thuốc được phép dùng', nay: 'Tự tra danh mục rồi sửa từng sản phẩm.', sau: 'Tải danh mục mới lên, máy đánh dấu thuốc không còn trong danh mục mà kho vẫn còn.', lo: 'Biết ngay phải ngừng bán mặt hàng nào.' },
  nhatkyban: { nhom: 'Truy xuất và chuẩn ngành', uu: 2, ng: ['bvtv'], t: 'Sổ bán thuốc theo người mua', nay: 'Ghi cây trồng, diện tích vào ghi chú.', sau: 'Có ô riêng cho người mua, cây trồng, lời dặn liều lượng, và báo cáo in được.', lo: 'Mở ra là có khi đoàn kiểm tra hỏi.' },
};

export const VAI = [['Vai trò', 'Việc chính', 'Không được làm'],
  ['Thu mua hiện trường', 'Lập phiếu cân tại vườn, chụp ảnh, gửi về', 'Duyệt, ghi sổ'],
  ['Thủ kho hiện trường', 'Nhận hàng vật tư, FMCG, nhập LOT và hạn dùng', 'Duyệt, ghi sổ'],
  ['Bán hàng, giao hàng hiện trường', 'Lập phiếu giao, chụp chữ ký khách', 'Duyệt, ghi sổ'],
  ['Thủ kho', 'Danh mục, phiếu nhập, xuất, hoàn, hủy, điều chỉnh, tồn đầu kỳ', 'Duyệt, ghi sổ'],
  ['Thu mua', 'Phiếu nhập, chi phí thu mua', 'Ghi sổ'],
  ['Kinh doanh', 'Phiếu xuất, phiếu hoàn', 'Ghi sổ'],
  ['Quản lý', 'Duyệt hoặc trả phiếu về nháp, xem báo cáo', 'Ghi sổ'],
  ['Kế toán', 'Ghi sổ, đảo chứng từ, phiếu thu, phiếu chi, đối chiếu ngân hàng', 'Duyệt'],
  ['Kiểm toán, Chỉ xem', 'Xem số liệu', 'Sửa bất cứ thứ gì'],
  ['Quản trị viên, Chủ sở hữu', 'Cấu hình, phân quyền, mọi việc còn lại', 'Không giới hạn, nên chỉ giao cho một hai người']];

export const NHIP = [
  ['Mỗi ngày', ['Duyệt và ghi sổ hết phiếu trong ngày', 'Xem Cảnh báo & phân tích trên Bảng tổng quan', 'Xem đơn giao trễ, lô sắp hết hạn', 'So tiền mặt trong két với phiếu thu, phiếu chi']],
  ['Mỗi tuần', ['Đếm thử vài mặt hàng, so với sổ', 'Xem Tuổi tồn kho, đẩy bán hàng nằm lâu', 'Gọi khách quá hạn', 'Xem phiếu hủy, phiếu điều chỉnh và lý do']],
  ['Mỗi tháng', ['Kiểm kê, ghi sổ phiếu điều chỉnh', 'Xuất Tổng hợp theo sản phẩm và công nợ', 'Đối chiếu công nợ với khách, nhà cung cấp', 'Xem giấy phép, số đăng ký sắp hết hạn', 'Rà lại quyền của từng tài khoản']]];

export const TU = [
  ['Lô (LOT)', 'Một đợt hàng cùng nguồn, cùng ngày, theo dõi chung bằng một mã.'],
  ['FIFO', 'Hàng vào trước thì xuất trước. Phần mềm tự chọn lô theo cách này.'],
  ['FEFO', 'Hàng hết hạn trước thì xuất trước. sf-warehouse chưa có.'],
  ['Layer', 'Một lớp hàng trong kho: số lượng, ngày nhập và giá vốn của riêng một lần nhập.'],
  ['Ghi sổ', 'Chốt phiếu. Từ lúc này tồn kho, giá vốn và công nợ mới đổi.'],
  ['Đảo chứng từ', 'Hủy tác dụng của một phiếu đã ghi sổ. Phiếu cũ vẫn còn để tra lại.'],
  ['Trả về nháp', 'Đưa phiếu chờ duyệt về cho người lập sửa.'],
  ['Tồn khả dụng', 'Số hàng thật sự còn để bán.'],
  ['Giá vốn', 'Tiền đã bỏ ra để có số hàng vừa bán, gồm giá mua và chi phí thu mua.'],
  ['Chi phí thu mua', 'Cước xe, bốc xếp, chia vào giá của lô hàng.'],
  ['Phải trả', 'Tiền ta còn nợ nhà cung cấp.'],
  ['Phải thu', 'Tiền khách còn nợ ta.'],
  ['Ứng trước', 'Tiền trả dư, để dành trừ vào phiếu sau.'],
  ['Bảng kê 02', 'Bảng ghi hàng mua của cá nhân không có hóa đơn.'],
  ['Hóa đơn GTGT', 'Hóa đơn giá trị gia tăng do bên bán xuất.'],
  ['HSD, NSX', 'Hạn sử dụng và ngày sản xuất.'],
  ['CO/CQ', 'Giấy chứng nhận xuất xứ và giấy chứng nhận chất lượng.'],
  ['Seal', 'Kẹp niêm phong cửa container, mỗi cái một số.'],
  ['Mã số vùng trồng', 'Mã cấp cho vườn đủ điều kiện xuất khẩu.'],
  ['Số đăng ký', 'Mã của thuốc bảo vệ thực vật được phép lưu hành.'],
  ['Hoạt chất', 'Thành phần chính tạo tác dụng của thuốc.'],
  ['Nhóm độc', 'Mức độc của thuốc, từ nhóm I nặng nhất tới nhóm IV nhẹ nhất.'],
  ['Thành viên HTX', 'Người góp vốn, giao hàng hoặc dùng dịch vụ của hợp tác xã. Phần mềm tách riêng phần mua, bán với nhóm này.'],
  ['FMCG', 'Hàng tiêu dùng nhanh, như nước uống, bánh kẹo, giấy vệ sinh.'],
];

// Roadmap: các mốc đã phát hành (gộp từ src/data/changelog.ts). Phần sắp tới lấy thẳng từ MO_RONG theo uu, nên không khai lại ở đây.
export const DA_XONG = [
  ['2.28 đến 2.31', 'An toàn dữ liệu và quản trị', 'Link chứng từ được mã hóa và xem ngay trên trang. Superadmin bật, tắt quyền xuất dữ liệu, cấp tài khoản nhân sự theo quyền. Roadmap có trang riêng.'],
  ['2.27', 'Ngành FMCG và loại hình hợp tác xã', 'Ngành hàng tiêu dùng nhanh có trang Hạn dùng theo LOT. Hợp tác xã sản xuất, thu mua hoặc cả hai có báo cáo Giao dịch với thành viên.'],
  ['2.25, 2.26', 'Số tạm tính và trang quy trình', 'Bảng tổng quan tính được cả chứng từ nháp. Nhân viên thực địa có link riêng. Có trang quy trình bằng hình.'],
  ['2.22 đến 2.24', 'Thông báo và giám sát lỗi', 'Điện thoại báo khi có phiếu chờ duyệt. Hệ thống tự ghi lỗi và báo quản trị.'],
  ['2.21', 'Quét mã vạch', 'Quét bằng camera điện thoại hoặc máy quét cầm tay, đọc được mã GS1.'],
  ['2.19, 2.20', 'Chọn ngành, nhập liệu hiện trường', 'Thêm ngành phân bón, thuốc BVTV. Lập phiếu và chụp chứng từ trên điện thoại.'],
  ['2.9 đến 2.18', 'Hồ sơ, ký số, kết nối', 'Tệp đính kèm theo nhóm, Bảng kê 02, in chứng từ, ký số bản dùng thử, API và MCP.'],
  ['2.3 đến 2.8', 'Công nợ, ngân hàng, xuất khẩu', 'Phải thu, phải trả, đối chiếu ngân hàng, hồ sơ xuất khẩu, cảnh báo tự động.'],
  ['1.0 đến 2.2', 'Kho theo lô, FIFO', 'Nhập, xuất, tồn theo LOT, giá vốn FIFO, nhiều doanh nghiệp trên một hệ thống.'],
];

// Đối chiếu với phần mềm khác, tra ngày 26/12/2026. Mỗi dòng: tên, nguồn, điểm mạnh đáng học, các khóa trong MO_RONG lấy ý từ đó, phần không nên làm theo.
export const THAM_KHAO = [
  { ten: 'MISA AMIS', nguon: [['Kho hàng', 'https://amis.misa.vn/amis-kho-hang/'], ['Kế toán hợp tác xã', 'https://amis.misa.vn/amis-ke-toan-hop-tac-xa/'], ['Lập chứng từ từ hóa đơn', 'https://helpact.misa.vn/kb/lap_chung_tu_tu_hoa_don_dien_tu/']], manh: 'Chọn cách xuất theo hạn dùng, theo dõi hàng đang đi đường, đọc hóa đơn điện tử, vốn góp và chia lợi nhuận cho thành viên hợp tác xã.', hoc: ['fefo', 'hoadonvao', 'chuyen', 'vongop', 'chiathunhap'], bo: 'Sổ cái, thuế, báo cáo tài chính. Nên chuyển số liệu sang phần mềm kế toán thay vì làm lại.' },
  { ten: 'Fast Accounting Online', nguon: [['Tài liệu giới thiệu 2026', 'https://faonline.vn/wp-content/uploads/2023/09/2026-Tai-lieu-gioi-thieu-FAO-full.pdf']], manh: 'Phân tích tuổi nợ, bảng xác nhận công nợ, bù trừ công nợ, định mức nguyên liệu và giá thành.', hoc: ['tuoino', 'doichieu', 'cantru', 'giathanh', 'ketoan'], bo: 'Ngoại tệ, khế ước vay, hợp đồng điện tử.' },
  { ten: 'Base.vn', nguon: [['Base Request', 'https://base.vn/app/request'], ['Hạn duyệt, ủy quyền', 'https://help.base.vn/support/solutions/articles/63000284976-base-request-introduce-base-request-and-table-of-contents'], ['Base Finance+', 'https://signup.base.vn/quan-tri-tai-chinh/']], manh: 'Luồng duyệt rẽ theo số tiền, hạn duyệt cho từng người, ủy quyền, tự nhắc nợ, theo dõi dòng tiền.', hoc: ['duyetchi', 'uyquyen', 'nhacno', 'dongtien'], bo: 'Quản lý công việc, nhân sự, quy trình phòng ban.' },
  { ten: 'FaceFarm', nguon: [['Trang sản phẩm', 'https://sorimachi.vn/service/facefarm/']], manh: 'Nhật ký canh tác trên điện thoại, bản đồ thửa, kiểm tra nông dược theo dữ liệu Cục Bảo vệ thực vật, mã QR truy xuất.', hoc: ['trangqr', 'nhatkyvuon', 'danhmuc', 'kehoachvu'], bo: 'Tự làm nhật ký vườn. Nên nhận dữ liệu từ phần mềm ghi chép vườn đang dùng.' },
  { ten: 'Odoo', nguon: [['Tính năng kho', 'https://www.odoo.com/app/inventory-features']], manh: 'Xuất theo hạn dùng, quy tắc cất hàng, giữ chỗ hàng cho đơn, mức đặt hàng tự động, kiểm kê định kỳ, kiểm chất lượng.', hoc: ['fefo', 'giucho', 'dathang', 'kiemke', 'qc', 'goivitri'], bo: 'Giao hàng thẳng, gia công ngoài, cho thuê. Ít kho nông sản cần tới.' },
];
