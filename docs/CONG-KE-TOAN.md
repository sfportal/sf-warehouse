# Cổng kế toán liên kết

Đơn vị kế toán soát bộ chứng từ của doanh nghiệp, trả lời yêu cầu; Superadmin tạo liên kết, đặt giá, tính hoa hồng. **Mặc định tắt cho mọi doanh nghiệp.** Chưa bật thì menu, dữ liệu tải về và quyền giống bản 2.53.0.

## Dùng như thế nào

| Ai | Vào đâu | Làm gì |
|---|---|---|
| Superadmin | `/super/ke-toan` | Bốn thẻ Doanh nghiệp, Đơn vị kế toán, Yêu cầu, Nhật ký. Thêm đơn vị kế toán kèm mã đơn vị và số nhân sự tối đa, thêm chủ đơn vị; liên kết một hoặc nhiều doanh nghiệp; tạm dừng, kết thúc liên kết; chọn bộ thiết lập; duyệt bàn giao hồ sơ; tắt toàn bộ. Nút **Vào nhanh** mở cổng của đơn vị kế toán ở chế độ chỉ xem trong 3 giờ |
| Superadmin | `/super/phi` | Xem phí, hoa hồng; chốt bảng kê từ ngày 5 tháng sau; ghi khoản đã thu; đặt gói phần mềm |
| Đơn vị kế toán | `/ke-toan`, đăng nhập bằng mã đơn vị, email, mật khẩu | Khách hàng, Bàn việc, Yêu cầu, Đối soát, Phí, Nhân sự; thẻ nào không có quyền thì ẩn. Chỉ xem, không tải tệp |
| Doanh nghiệp | Mục **Kế toán** ở menu trái, chỉ có khi đã liên kết | Đối soát tháng, bổ sung giấy, xem số liệu thuế, chọn giấy tờ công ty cho kế toán xem, hỏi kế toán, gói và phí |

Thử với một khách: Superadmin tạo doanh nghiệp mới, nạp bộ mẫu “Công ty Mô Phỏng A”, thêm đơn vị kế toán và tài khoản, bấm **Liên kết**, chọn bộ **Thử kế toán**.

Quyền Superadmin mới: `ketoan` (liên kết, công tắc kế toán) và `phi` (công tắc phí, bảng kê). Mức hoa hồng chỉ Owner đặt được.

**Vào nhanh** cần quyền `ketoan` và `enter`, ghi nhật ký, không ghi được gì. Mỗi lần gọi đều kiểm tra lại phiên và quyền Superadmin: đăng xuất, bị rút quyền hoặc khóa đơn vị là hết hiệu lực. Nhân sự chỉ phụ trách vài doanh nghiệp thì chỉ thấy các doanh nghiệp đó. Nội dung yêu cầu hỗ trợ vẫn ẩn cho đến khi một bên bấm **Nhờ Salefronts xem**.

**Đối soát tháng** tính từ các bộ đã gửi soát, hai bên dùng chung một hàm nên luôn cùng số. Phiếu chưa gửi thì kế toán chỉ biết số lượng. Kết quả “Khớp” kèm dấu số liệu lúc xác nhận; số liệu đổi thì cả hai bên thấy cảnh báo. Thuế là số dự tính để đối chiếu, không thay tờ khai.

**Mã đơn vị** gồm 3 đến 20 chữ không dấu hoặc số, không trùng. Đã có người đăng nhập thì không đổi được nữa. Đơn vị có trước bản 2.56.0 được cấp mã dạng `KT0001`.

**Nhân sự của đơn vị kế toán.** Chủ đơn vị thấy mọi khách và có mọi quyền. Người khác chỉ thấy khách được giao.

| Vai trò | Quyền mặc định |
|---|---|
| Chủ đơn vị | Mọi quyền, mọi khách |
| Trưởng nhóm | Soát, trả lời, đối soát, giao khách trong số khách của mình |
| Nhân viên soát | Soát, trả lời |
| Chỉ xem | Xem khách được giao |

Quyền chỉnh được theo từng người. Không ai cấp được quyền mà mình không có, hoặc sửa người có quyền hay khách mà mình không có. Đơn vị luôn còn ít nhất một chủ đang hoạt động; chỉ Superadmin khóa được chủ cuối cùng. Đơn vị có một người thì mọi khách thuộc về người đó. Khóa một người thì chuyển được hết khách trong cùng lần bấm; nhật ký và lịch sử soát giữ tên cũ.

**Nhiều khách.** Mỗi lần gọi đối chiếu tối đa 30 khách và tính lại đối soát tối đa 20 khách có thay đổi, máy khách gọi tiếp đến khi hết (`con`). Số đã tính lưu ở `kt_totals`; đổi cách tính thì tăng `BAN` trong `doisoat.js`.

**Tin mỗi sáng.** Kế toán bấm **Bật tin sáng** ở trang Khách hàng. GitHub Actions `tong-hop.yml` gọi `/api/digest` lúc 8 đến 10 giờ, mỗi máy nhận tối đa một tin mỗi ngày làm việc, chỉ có số việc, không có tên khách.

## Có sự cố thì làm gì

1. **Một doanh nghiệp:** nút **Trả về trước đó**, hoặc chọn bộ **Giữ nguyên**. Có hiệu lực ngay.
2. **Tất cả:** nút **Tắt toàn bộ** ở cuối `/super/ke-toan`. Mọi doanh nghiệp về như chưa có cổng, dữ liệu giữ nguyên, bật lại được.
3. **Không vào được Superadmin:** chạy trên D1 `UPDATE tenant_integrations SET kind = 'ketoan-tat' WHERE kind = 'ketoan';`
4. **Quay lại mã bản trước:** trong Cloudflare Pages chọn bản triển khai trước, bấm Rollback. Các bảng `kt_` để lại không ảnh hưởng bản cũ. Rollback bỏ luôn chế độ tệp chỉ xem.

## Các phần, bảng dữ liệu và cách gỡ

| Phần | Mã máy chủ `functions/_lib/ketoan/` | Bảng D1 | Gỡ riêng được |
|---|---|---|---|
| 1 Nền: đơn vị, liên kết, công tắc | `nen.js cong.js chung.js cauhinh.js hub.js index.js` | `0021`: kt_firms, kt_accounts, kt_sessions, kt_links, kt_log | Gỡ sau cùng |
| 2 Soát chứng từ | `soat.js kiem.js lich.js` | `0022`: kt_reviews, kt_notes, kt_sync | Gỡ sau cùng |
| 3 Yêu cầu hỗ trợ | `yeucau.js` | `0023`: kt_tickets, kt_messages | Có |
| 4 Phí, hoa hồng | `phi.js tinhphi.js`, gói phần mềm: `goi.js` | `0024`: kt_prices, kt_terms, kt_fees, kt_statements, kt_payments, kt_plans | Có |
| 5 Tệp chỉ xem, bàn giao | `tep.js` | `0025`: kt_views, kt_handovers | Có |
| 6 Vào nhanh đơn vị kế toán | `vao.js` | `0026`: kt_visits | Có |
| 7 Đối soát tháng, giấy tờ công ty | `doisoat.js` | `0027`: kt_checks, kt_papers | Có |
| 8 Nhân sự, giao khách | `nhansu.js` | `0028`: kt_assign, thêm cột ở kt_firms, kt_accounts | Có. Tài khoản không phải chủ bị khóa |
| 9 Trang Khách hàng | `khach.js` | `0029`: kt_totals (phần 7 dùng), kt_replies (phần 3 dùng) | Có, gỡ kèm phần 10 |
| 10 Tin mỗi sáng | `nhac.js` | `0030`: kt_devices | Có |

Không bảng cũ nào ngoài nhóm `kt_` bị sửa. Công tắc nằm ở bảng có sẵn `tenant_integrations`, `kind = 'ketoan'`.

Danh sách chính xác tệp cần xóa và dòng cần sửa cho từng phần nằm ở biến `GO` và nhánh `g.het` trong `scripts/ke-toan/thu-go.mjs`. Lệnh `node scripts/ke-toan/thu-go.mjs` gỡ thử từng phần trên bản sao, dựng lại và chạy kiểm tra.

Gỡ thật theo thứ tự:

1. Tắt toàn bộ, chờ vài ngày.
2. Gỡ mã, triển khai.
3. Lưu bản sao D1 (`wrangler d1 export sf-warehouse --remote --output sao-luu.sql`), rồi chép tệp trong `scripts/ke-toan/go-bo/` thành migration mới (số kế tiếp) và chạy. Giữ nguyên các migration `0021` đến `0030` đã chạy.

## Đưa lên production

Migration trước, mã sau. Các migration chỉ thêm bảng, cột và chỉ mục nên bản đang chạy không bị ảnh hưởng. Bản 2.56.0 thêm `0028` đến `0030`. Sau khi lên, tài khoản kế toán đang có phải nhập thêm mã đơn vị: xem mã ở `/super/ke-toan`, thẻ Đơn vị kế toán.

1. `wrangler d1 export sf-warehouse --remote --output truoc-2.56.0.sql`
2. `npm run db:migrate`
3. Gộp pull request. Cloudflare Pages tự triển khai, CI tự kiểm tra bản đang chạy.
4. Mở `/super/ke-toan`, thử với doanh nghiệp mẫu trước khi bật cho khách thật.

## Kiểm tra

- `npm test`: `test/ke-toan.test.js` (hai doanh nghiệp, hai đơn vị), `test/kt-doi-soat.test.js` (vào nhanh, đối soát), `test/kt-nhieu-khach.test.js` (nhân sự, 32 và 200 khách, tin mỗi sáng), `test/kt-go.test.js`.
- `npm run build && node scripts/ke-toan/chay.mjs --anh /tmp/anh`: thao tác trên trình duyệt theo từng vai, máy tính và điện thoại.
- Bộ mẫu dựng lại bằng `node scripts/ke-toan/tao-mau.mjs <tệp PDF nguồn>`.

## Giới hạn cần biết

- **Chỉ xem không chặn được chụp màn hình**, in từng phiếu, hoặc người rành kỹ thuật đọc dữ liệu trong trình duyệt của chính họ. Phần mềm bỏ nút tải, chặn mở thẳng tệp, đóng dấu người xem và ghi nhật ký.
- API key đã tạo trước đó vẫn đọc được số liệu (không có nội dung tệp). Chỉ việc tạo key mới và xuất dữ liệu bị khóa.
- Khoản thu ghi bằng tay theo mã giao dịch. Chưa tự đối chiếu SePay.
- Chưa có: trợ lý AI, trả trước hoa hồng, khóa phần mềm khi quá hạn. Cổng kế toán tự làm mới mỗi phút khi đang mở.
- Ngày nghỉ lễ nằm trong `lich.js`, cần bổ sung khi có lịch năm mới.
