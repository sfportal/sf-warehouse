# Cổng kế toán liên kết

Đơn vị kế toán soát bộ chứng từ của doanh nghiệp, trả lời yêu cầu; Superadmin tạo liên kết, đặt giá, tính hoa hồng. **Mặc định tắt cho mọi doanh nghiệp.** Chưa bật thì menu, dữ liệu tải về và quyền giống bản 2.53.0.

## Dùng như thế nào

| Ai | Vào đâu | Làm gì |
|---|---|---|
| Superadmin | `/super/ke-toan` | Thêm đơn vị kế toán, tài khoản; tạo, tạm dừng, kết thúc liên kết; chọn bộ thiết lập; duyệt bàn giao hồ sơ; tắt toàn bộ |
| Superadmin | `/super/phi` | Xem phí, hoa hồng; chốt bảng kê từ ngày 5 tháng sau; ghi khoản đã thu; đặt gói phần mềm |
| Đơn vị kế toán | `/ke-toan` | Bàn việc, Yêu cầu, Khách và phí, Biểu phí. Chỉ xem, không tải tệp |
| Doanh nghiệp | Mục Thuế: Kế toán soát, Yêu cầu hỗ trợ; menu tài khoản: Gói và phí | Bổ sung giấy, trả lời, hỏi kế toán |

Thử với một khách: Superadmin tạo doanh nghiệp mới, nạp bộ mẫu “Công ty Mô Phỏng A”, thêm đơn vị kế toán và tài khoản, bấm **Liên kết**, chọn bộ **Thử kế toán**.

Quyền Superadmin mới: `ketoan` (liên kết, công tắc kế toán) và `phi` (công tắc phí, bảng kê). Mức hoa hồng chỉ Owner đặt được.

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

Không bảng cũ nào bị sửa. Công tắc nằm ở bảng có sẵn `tenant_integrations`, `kind = 'ketoan'`.

Danh sách chính xác tệp cần xóa và dòng cần sửa cho từng phần nằm ở biến `GO` và nhánh `g.het` trong `scripts/ke-toan/thu-go.mjs`. Lệnh `node scripts/ke-toan/thu-go.mjs` gỡ thử từng phần trên bản sao, dựng lại và chạy kiểm tra.

Gỡ thật theo thứ tự:

1. Tắt toàn bộ, chờ vài ngày.
2. Gỡ mã, triển khai.
3. Lưu bản sao D1 (`wrangler d1 export sf-warehouse --remote --output sao-luu.sql`), rồi chép tệp trong `scripts/ke-toan/go-bo/` thành migration mới (số kế tiếp) và chạy. Giữ nguyên các migration `0021` đến `0025` đã chạy.

## Đưa lên production

Migration trước, mã sau. Năm migration chỉ thêm bảng mới nên bản 2.53.0 đang chạy không bị ảnh hưởng.

1. `wrangler d1 export sf-warehouse --remote --output truoc-2.54.0.sql`
2. `npm run db:migrate`
3. Gộp pull request. Cloudflare Pages tự triển khai, CI tự kiểm tra bản đang chạy.
4. Mở `/super/ke-toan`, thử với doanh nghiệp mẫu trước khi bật cho khách thật.

## Kiểm tra

- `npm test`: `test/ke-toan.test.js` (16 tình huống, hai doanh nghiệp, hai đơn vị), `test/kt-go.test.js`.
- `npm run build && node scripts/ke-toan/chay.mjs --anh /tmp/anh`: thao tác trên trình duyệt theo từng vai, máy tính và điện thoại.
- Bộ mẫu dựng lại bằng `node scripts/ke-toan/tao-mau.mjs <tệp PDF nguồn>`.

## Giới hạn cần biết

- **Chỉ xem không chặn được chụp màn hình**, in từng phiếu, hoặc người rành kỹ thuật đọc dữ liệu trong trình duyệt của chính họ. Phần mềm bỏ nút tải, chặn mở thẳng tệp, đóng dấu người xem và ghi nhật ký.
- API key đã tạo trước đó vẫn đọc được số liệu (không có nội dung tệp). Chỉ việc tạo key mới và xuất dữ liệu bị khóa.
- Khoản thu ghi bằng tay theo mã giao dịch. Chưa tự đối chiếu SePay.
- Chưa có: trợ lý AI, trả trước hoa hồng, khóa phần mềm khi quá hạn, thông báo đẩy cho tài khoản kế toán (cổng tự làm mới mỗi phút khi đang mở).
- Ngày nghỉ lễ nằm trong `lich.js`, cần bổ sung khi có lịch năm mới.
