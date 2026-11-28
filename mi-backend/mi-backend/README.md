# Management Inventory – Backend (Node.js)

REST API cho ERP kho FIFO. Dùng **đúng engine FIFO** của bản web (`src/engine.js`). Yêu cầu Node ≥ 18.

## Chạy

```bash
npm install
npm start          # mặc định cổng 3000
npm test           # chạy bộ test
```

### 1. Lưu file JSON (mặc định)
Không đặt `DATABASE_URL`, dữ liệu nằm ở `data/state.json` (ghi nguyên tử, sao lưu xoay vòng trong `data/backups`). Chạy **một tiến trình duy nhất**.

### 2. Lưu Supabase PostgreSQL
Tạo `.env` (không commit file này):

```dotenv
DATABASE_URL=postgresql://postgres:MAT_KHAU@db.<project-ref>.supabase.co:5432/postgres
# Khuyến nghị đặt cố định để token không đổi khi đổi máy:
# MI_SECRET=chuoi-bi-mat-dai
# Khóa để bản web tự đồng bộ, không bắt người dùng đăng nhập:
MI_SYNC_KEY=chuoi-bi-mat-ngau-nhien
```

Sau đó:

```bash
npm run db:push    # đẩy data/state.json hiện có lên Supabase (chỉ khi bảng đang trống)
npm start
```

- `npm run db:push -- --force`: ghi đè dữ liệu Supabase bằng file local (tự sao lưu bản cũ vào `mi_state_backups`).
- `npm run db:status`: xem Supabase đang trống hay có dữ liệu, kèm số bản ghi.
- `npm run admin:password -- "MatKhauMoi"`: đặt lại mật khẩu tài khoản quản trị trong Supabase.

Dữ liệu nằm trong 2 bảng:
- `public.mi_state`: **một dòng JSONB** chứa toàn bộ trạng thái (id = 1), ghi bằng `upsert` sau mỗi thay đổi.
- `public.mi_state_backups`: tối đa 20 bản sao lưu gần nhất.

Hai bảng đã bật RLS và thu hồi quyền của `anon`/`authenticated`; backend kết nối bằng role `postgres` nên vẫn đọc/ghi được, còn Supabase REST API công khai không truy cập được. TLS được xác thực bằng CA Supabase ở `certs/prod-ca-2021.crt` (`verify-full`). Nếu mạng không có IPv6, lấy **Session pooler** URL trong Dashboard → Connect và thay `DATABASE_URL`.

Chạy **một tiến trình** vì trạng thái được giữ trong bộ nhớ và ghi đè theo kiểu last-write-wins.

### 3. Nối bản web với Supabase
Bản web `MANAGEMENT INVENTORY - ERP quản lý tồn kho FIFO.html` gọi trực tiếp 2 hàm RPC trên Supabase: `mi_get_state` và `mi_put_state`. Không còn lưu dữ liệu nghiệp vụ trong `localStorage` và không cần backend Node khi chạy trên Vercel.

Chạy một lần file `supabase-direct.sql` trong Supabase → SQL Editor. File này tạo bảng `mi_secrets`, 2 hàm RPC và cấp quyền `execute` cho `anon`; `passHash` được giữ lại trong DB nhưng không trả về trình duyệt.

- `MI_SYNC_KEY` trong `.env` phải trùng với `mi_secrets.sync_key` và khóa `SYNC_KEY` nhúng trong file HTML.
- Vercel: deploy tĩnh file `index.html` ở thư mục gốc; không cần biến môi trường Supabase trên Vercel.
- Render/Railway: backend vẫn dùng được `GET/PUT /api/state`; `public/index.html` đã được đóng gói trong Dockerfile.
- Giao diện không hỏi mật khẩu; người dùng chọn vai trò ở góc phải như trước.
- Hai tab cùng sửa dữ liệu sẽ nhận cảnh báo xung đột: chọn tải bản mới nhất hoặc ghi đè.

Cách mở nhanh khi chạy local: nhấp đúp **`Mo Management Inventory.bat`** ở thư mục `D:\WM`. File này tự chạy backend nếu chưa chạy rồi mở bản web.

## Biến môi trường
| Biến | Ý nghĩa |
|---|---|
| `PORT` | Cổng HTTP, mặc định `3000` |
| `DATABASE_URL` | Chuỗi kết nối PostgreSQL/Supabase; bỏ trống để dùng file JSON |
| `MI_DATA_DIR` | Thư mục dữ liệu file và `secret.key` (mặc định `./data`) |
| `MI_SECRET` | Khóa ký token; nếu trống sẽ tự sinh ở `data/secret.key` |
| `MI_SYNC_KEY` | Khóa đồng bộ toàn bộ trạng thái cho bản web (header `X-MI-Sync-Key`) |
| `MI_WEB_FILE` | Đường dẫn file HTML để backend phục vụ tại `/` (mặc định file trong thư mục `D:\WM`) |
| `MI_ADMIN_PASSWORD` | Mật khẩu admin khi khởi tạo dữ liệu mới (không đặt thì sinh ngẫu nhiên, in một lần) |
| `MI_CORS_ORIGIN` | CORS, mặc định `*` |
| `MI_TOKEN_TTL` | Hạn token (giây), mặc định `28800` |
| `MI_SAMPLE` | `basic` \| `small` \| `big` \| `none` – dữ liệu mẫu lần đầu |
| `MI_PG_POOL` | Số kết nối pool, mặc định `3` |
| `MI_PG_CA` | Đường dẫn CA Supabase, mặc định `certs/prod-ca-2021.crt` |
| `MI_PG_SSL` | `insecure` để bỏ xác thực chứng chỉ, `disable` để tắt TLS (không khuyến nghị) |

## Đăng nhập
`POST /api/login {"username":"admin","password":"..."}` → `token`. Gửi kèm `Authorization: Bearer <token>`.
Tài khoản mẫu (tên đăng nhập): admin, thukho, ketoan, thumua, kinhdoanh, quanly, kiemtoan, xem. Chỉ admin có mật khẩu ban đầu; đặt cho người khác bằng `POST /api/users/:id/password {"newPassword":"..."}` (≥ 8 ký tự).

## API chính
| Nhóm | Endpoint |
|---|---|
| Hệ thống | `GET /api/health`, `/api/me`, `/api/meta`, `/api/dashboard` |
| Đồng bộ web | `GET /api/state` (trả trạng thái, ẩn `passHash`), `PUT /api/state` (ghi đè, kiểm tra `rev`, cần `settings` hoặc `X-MI-Sync-Key`) |
| Danh mục | `GET/POST /api/master/:ent`, `PUT/DELETE /api/master/:ent/:id` — `ent` = products, warehouses, suppliers, customers, locations |
| Chứng từ | `GET/POST /api/docs/:kind`, `GET/PUT/DELETE /api/docs/:kind/:id` — `kind` = receipts, outbounds, returns, adjustments, relots, costs… (xem `/api/meta`) |
| Trạng thái | `POST /api/docs/:kind/:id/status {"to":"SUBMITTED\|APPROVED\|POSTED\|CANCELLED\|DRAFT\|APPROVEPOST","reason":"","confirmed":false}` |
| Xem trước xuất | `POST /api/docs/outbounds/preview` → các LOT/phiếu nhập sẽ bị lấy hàng + giá vốn |
| Báo cáo | `/api/stock`, `/api/layers`, `/api/stock-by-location`, `/api/ledger`, `/api/reports/cogs`, `/api/integrity`, `POST /api/recalc` |
| Quản trị | `/api/settings`, `/api/users`, `/api/roles`, `/api/audit`, `/api/admin/export`, `/api/admin/restore`, `/api/admin/backup`, `/api/admin/reset` |

Quy ước lỗi: `400` dữ liệu sai, `401` chưa đăng nhập, `403` thiếu quyền, `404`, `409` cần xác nhận (chứng từ lùi ngày: gửi lại với `"confirmed":true`) hoặc xung đột trạng thái, `422` vi phạm nghiệp vụ (thiếu vị trí, vượt tồn, …).

Backend tự kiểm tra quyền và cấu hình "bắt buộc phê duyệt", vị trí kho bắt buộc khi nhập (`requireLocation`), nguồn phiếu nhập trong từng dòng xuất (`allocations[].srcNo/srcLabel/location`).

## Giới hạn
- Trạng thái là một JSONB/JSON duy nhất, phù hợp một công ty vừa/nhỏ và **một tiến trình**. Muốn nhiều tiến trình/quy mô lớn cần chuẩn hóa sang bảng quan hệ.
- Bản web lưu toàn bộ trạng thái qua `PUT /api/state` (last-write-wins, có kiểm tra `rev`). Nếu nhiều người sửa cùng lúc, dùng cảnh báo xung đột trên giao diện.
- Khóa `MI_SYNC_KEY` được nhúng trong file HTML để người dùng không phải đăng nhập. Chỉ chia sẻ file HTML cho người tin cậy; khi lộ khóa, đổi `MI_SYNC_KEY` và khóa trong HTML.
- Không commit `.env`; dùng `MI_SECRET` cố định khi chạy nhiều lần/triển khai.
