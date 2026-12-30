# Giám sát lỗi, log và quét bảo mật

| Việc | Công cụ | Chạy ở đâu |
|---|---|---|
| Gom lỗi, log, cảnh báo | Tự xây, lưu trong D1 của hệ thống | `functions/_lib/syslog.js`, `alerts.js`, `observe.js` |
| Khóa bí mật lọt vào git | Gitleaks | `security.yml` |
| Lỗ hổng thư viện | OSV-Scanner, Dependabot | `security.yml`, `dependabot.yml` |
| Lỗi bảo mật trong mã | Semgrep, quy tắc riêng ở `.semgrep/` | `security.yml` |
| Lỗi, lỗ hổng trong workflow | actionlint, zizmor | `security.yml` |
| Chạy thử đầu-cuối | `npm run test:smoke` (wrangler, D1 tạm) | `build-deploy.yml` |

Không có dịch vụ ngoài nào nhận lỗi hay log.

## Triển khai

Áp dụng `migrations/0014_observe.sql` lên D1 trước khi gộp vào `main` (`npm run db:migrate`). Không cần thêm biến môi trường.

Tùy chọn: `GITHUB_TOKEN` (fine-grained, chỉ repo này, chỉ quyền **Actions: Read**) để trang Hệ thống đọc CI ổn định. Repo đang công khai nên không có token vẫn xem được, nhưng GitHub giới hạn 60 lượt mỗi giờ cho mỗi địa chỉ mạng.

## Cảnh báo

Ở `/super/system`, bấm **Bật cảnh báo** trên từng máy muốn nhận. iPhone cần thêm trang vào màn hình chính trước. Đăng xuất hoặc đổi mật khẩu thì máy thôi nhận.

Báo khi: lỗi xuất hiện lần đầu, lỗi đã đánh dấu xử lý mà tái phát, lỗi lặp tới 10, 100, 1000 lần. Tối đa 10 cảnh báo mỗi giờ. Lỗi trình duyệt của người chưa đăng nhập chỉ được ghi, không báo. Tin đẩy được mã hóa và đi qua dịch vụ đẩy của trình duyệt (Google, Apple, Mozilla, Microsoft), như thông báo hiện trường.

## Tra một lỗi

Người dùng báo "Mã yêu cầu: `a1b2c3d4`" → tìm mã đó ở `/super/system`, mục **Log**. Mục **Lỗi hệ thống** gộp các lỗi giống nhau; bấm **Chi tiết** để xem từng lần xảy ra.

Log ghi: mọi lệnh ghi dữ liệu, mọi lỗi 5xx, 403, 429, đăng nhập hoặc API key sai, yêu cầu chậm từ 3 giây. Đọc dữ liệu bình thường không ghi. Giữ 30 ngày, tối đa 200.000 dòng; mỗi máy chủ Cloudflare ghi tối đa 300 dòng mỗi phút để không ăn hết hạn mức D1.

Không ghi nội dung yêu cầu, cookie, header, tham số URL; API key được che. Xem log trực tiếp: `npm run logs`.

## Khi quét bảo mật báo đỏ

- **Gitleaks:** thu hồi khóa đó trước, rồi mới xóa khỏi mã. Báo nhầm thì thêm vào `.gitleaks.toml`.
- **OSV-Scanner:** nâng thư viện. Thư viện gián tiếp chưa có bản vá từ thư viện cha thì thêm vào `overrides` trong `package.json`.
- **Semgrep:** pull request chỉ báo phát hiện mới. Báo nhầm thì ghi lý do ở một dòng, rồi thêm dòng `// nosemgrep` ngay trên đoạn mã. Chạy trên máy: `scripts/semgrep.sh <thư mục semgrep-rules> main`.
- Quy tắc về `innerHTML` chỉ có trong báo cáo hằng tuần, không chặn pull request. Khi dựng HTML vẫn phải dùng `esc()`.

## Ai xem được giấy tờ nào

Quy tắc nằm ở `functions/_lib/sync.js` (`viewRecord`, `seesFiles`, `editsFiles`), máy chủ áp dụng trước khi gửi dữ liệu, không dựa vào giao diện.

| Dữ liệu | Hiện trường | Kinh doanh, Chỉ xem | Thu mua, Thủ kho | Quản lý, Kế toán, Quản trị |
|---|---|---|---|---|
| Căn cước, ngân hàng, giấy đất của người bán; số và tệp giấy tờ người bán | Không | Không, chỉ biết có giấy và hạn | Có | Có |
| Giấy của doanh nghiệp, sản phẩm, lô, mẻ | Không | Xem | Xem; kho, xưởng nộp được giấy của lô, mẻ | Xem, sửa |
| Duyệt lô xuất xưởng | Không | Không | Không | Có (người có quyền duyệt, ghi sổ, danh mục) |
| Chi phí, giá thành trong phiếu sản xuất | Không | Có như các chứng từ khác | Có như các chứng từ khác | Có |

Bản truy xuất cho khách không có giá, tên người bán và khách hàng khác.

## Giới hạn hiện tại

Cloudflare Pages tự triển khai khi có commit trên `main`, không chờ GitHub Actions. Chỉ gộp pull request khi mọi kiểm tra đã xanh. Repo công khai có thể bật bắt buộc miễn phí: GitHub → Settings → Rules → New branch ruleset, chọn nhánh `main` và Require status checks to pass.

Giám sát nằm trong chính hệ thống: khi D1 hoặc Cloudflare ngừng hẳn thì không ghi và không báo được. Lúc đó chỉ còn log trực tiếp qua `npm run logs`.
