# Management Inventory – ERP Quản lý Tồn kho FIFO

Hệ thống quản lý tồn kho theo phương pháp **FIFO (First-In, First-Out)** theo LOT và vị trí kho, bao gồm **Front-end** (Single-file Web App) và **Back-end** (Node.js REST API).

---

## Tính năng chính

- **Danh mục:** Sản phẩm, Kho, Nhà cung cấp, Khách hàng, Vị trí kho.
- **Chứng từ kho & quy trình phê duyệt** (`Nháp → Chờ duyệt → Đã duyệt → Đã ghi sổ / Đảo chứng từ`):
  - Tồn đầu kỳ (`openings`)
  - Phiếu nhập kho (`receipts`)
  - Chi phí mua hàng (`costs`)
  - Phiếu xuất kho FIFO (`outbounds`) — hỗ trợ xem trước phân bổ LOT/phiếu nguồn & giá vốn trước khi ghi sổ
  - Hàng trả lại (`returns`), Xuất hủy (`disposals`), Điều chỉnh tồn (`adjustments`)
- **Báo cáo & Kiểm soát:**
  - Tổng quan (Dashboard), Tồn kho hiện tại, Chi tiết LOT / FIFO Layer, Tồn theo vị trí kho.
  - Sổ cái kho (Ledger), Báo cáo giá vốn (COGS), Kiểm tra toàn vẹn dữ liệu (`/api/integrity`), Tính lại FIFO (`/api/recalc`).
- **Quản trị:** Phân quyền theo vai trò, quản lý người dùng, nhật ký thao tác (Audit Log), sao lưu & khôi phục dữ liệu (JSON).

---

## Cấu trúc thư mục

```text
.
├── index.html                  # Giao diện web chính (Single-page App)
├── vercel.json                 # Cấu hình deploy Front-end tĩnh lên Vercel
├── render.yaml                 # Cấu hình deploy Back-end Docker lên Render
├── supabase-direct.sql         # Script tạo RPC trên Supabase (tùy chọn không cần Node server)
├── Mo Management Inventory.bat # Script mở nhanh ứng dụng trên Windows
├── start-app.ps1               # Script khởi động backend & mở trình duyệt
├── assets/
│   └── favicons/               # Bộ icon các kích thước & bản base64
├── docs/
│   └── routes/                 # Danh sách route kiểm thử giao diện
└── mi-backend/
    └── mi-backend/
        ├── package.json        # Cấu hình Node.js (>= 18), chỉ dùng thư viện `pg`
        ├── .env.example        # Mẫu biến môi trường cho Back-end
        ├── README.md           # Tài liệu chi tiết API & biến môi trường của Back-end
        ├── public/index.html   # Bản HTML đóng gói trong Docker
        ├── src/
        │   ├── server.js       # HTTP REST API server
        │   ├── engine.js       # Engine tính toán FIFO, tồn kho, sổ cái
        │   ├── domain.js       # Quy tắc nghiệp vụ, phân quyền, chuẩn hóa chứng từ
        │   ├── store.js        # Lưu trữ dữ liệu bằng file JSON cục bộ
        │   ├── pgstore.js      # Lưu trữ dữ liệu trên PostgreSQL / Supabase
        │   ├── auth.js         # Ký/xác thực token và băm mật khẩu
        │   └── seed.js         # Khởi tạo dữ liệu mẫu
        ├── scripts/            # Công cụ đẩy state lên DB & đặt lại mật khẩu admin
        └── test/
            └── smoke.test.js   # Bộ smoke test cho Back-end
```

---

## Hướng dẫn chạy thử (Local)

### 1. Chạy Back-end với dữ liệu JSON cục bộ (không cần Database)
Yêu cầu: **Node.js >= 18**.

```bash
cd mi-backend/mi-backend
npm install
npm start
```

- Server mặc định chạy tại `http://localhost:3000`.
- Nếu chưa đặt `DATABASE_URL`, dữ liệu sẽ tự động khởi tạo và lưu tại `mi-backend/mi-backend/data/state.json`.
- Tài khoản mẫu mặc định khi khởi tạo: `admin` (mật khẩu ngẫu nhiên được in ra console ở lần chạy đầu, hoặc đặt trước qua biến môi trường `MI_ADMIN_PASSWORD`).

### 2. Chạy kiểm thử (Tests)
```bash
cd mi-backend/mi-backend
npm test
```

---

## Cấu hình kết nối Supabase (Tùy chọn)

Bản demo này đã xóa toàn bộ thông tin kết nối database thật. Để kết nối với Supabase của riêng bạn:

### Cách A: Qua Back-end Node.js (PostgreSQL)
1. Tạo file `mi-backend/mi-backend/.env` dựa trên `.env.example`:
   ```dotenv
   DATABASE_URL=postgresql://postgres:MAT_KHAU@db.PROJECT_REF.supabase.co:5432/postgres
   MI_SECRET=chuoi-bi-mat-dai
   MI_SYNC_KEY=chuoi-bi-mat-dong-bo
   ```
2. Chạy `npm start` (hoặc `npm run db:push` nếu muốn đẩy dữ liệu JSON có sẵn lên Supabase).

### Cách B: Front-end gọi trực tiếp Supabase RPC (Deploy tĩnh trên Vercel)
1. Thay `YOUR_SYNC_KEY` trong `supabase-direct.sql` bằng chuỗi bí mật của bạn rồi chạy 1 lần trong **Supabase SQL Editor**.
2. Cập nhật 3 giá trị cấu hình ở đầu phần `STORE / API` trong `index.html`:
   ```js
   const SYNC_KEY = 'YOUR_SYNC_KEY';
   const SUPABASE_URL = 'https://YOUR_PROJECT_REF.supabase.co';
   const SUPABASE_KEY = 'YOUR_SUPABASE_PUBLISHABLE_KEY';
   ```
3. Deploy file `index.html` lên Vercel (hoặc mở qua HTTP server).

> Chi tiết đầy đủ về danh sách endpoint REST API và các biến môi trường xem thêm tại [`mi-backend/mi-backend/README.md`](mi-backend/mi-backend/README.md).

---

## Chạy trên Cloudflare (Astro + Pages Functions + D1) · v2

Giao diện dựng bằng **Astro** (xuất web tĩnh vào `dist/`), API là **Cloudflare Pages Functions** trong `functions/`, dữ liệu lưu ở **Cloudflare D1**.

```text
src/pages/index.astro          # Ứng dụng kho FIFO (nghiệp vụ trong public/app/app.js, giữ nguyên quy trình)
src/pages/login.astro          # Đăng nhập email + mật khẩu
src/pages/setup.astro          # Thiết lập quản trị viên đầu tiên (cần SETUP_KEY hoặc APP_PASSWORD)
src/pages/account.astro        # Tài khoản của tôi, đổi mật khẩu
src/pages/admin/accounts.astro # Nhân sự & tài khoản: cấp tài khoản, đặt lại mật khẩu, khóa, đổi vai trò
src/pages/versions.astro       # Phiên bản, nhật ký thay đổi, lịch sử dữ liệu (tạo bản lưu, tải về, khôi phục)
src/data/changelog.ts          # Nhật ký thay đổi (thêm mục mới khi phát hành)
functions/_middleware.js       # Bắt buộc đăng nhập cho mọi trang/API, chống CSRF
functions/api/auth/[action].js # status, login, logout, me, setup, password
functions/api/accounts/        # API quản trị tài khoản (cần quyền Cấu hình)
functions/quy-trinh.js         # Trang quy trình ở /quy-trinh, khóa bằng PIN, nhận góp ý; nội dung: functions/_lib/quy-trinh/ (content-*.js là chữ và số, hinh.js là hình); đặt PIN ở /super/quy-trinh
functions/_lib/super-visits.js   # Vào nhanh doanh nghiệp từ Superadmin: phiên hết hạn sau VISIT_HOURS (3 giờ), nhật ký ở /super/staff#vao-nhanh; phía ứng dụng: public/app/visit.js
src/pages/super/huong-dan.astro  # Hướng dẫn sử dụng theo nhóm ngành ở /super/huong-dan; chữ: src/data/huong-dan/noi-dung.js; ảnh chụp lại bằng scripts/huong-dan/chup.mjs khi giao diện đổi
functions/api/versions/        # API phiên bản & bản lưu dữ liệu
functions/api/rpc/[fn].js      # Đọc/ghi dữ liệu kho, kiểm tra quyền phía máy chủ
migrations/                    # Bảng D1: mi_state, mi_state_backups, accounts, sessions, account_log
```

**Phân quyền:** vai trò và quyền vẫn chỉnh trong ứng dụng (Quản trị → Phân quyền). Máy chủ kiểm tra khi lưu:
vai trò không có quyền ghi (Chỉ xem, Kiểm toán) không lưu được; chỉ người có quyền Cấu hình mới đổi được người dùng, phân quyền, cấu hình.

**Biến môi trường trên Cloudflare:** `SETUP_KEY` (mã thiết lập lần đầu; nếu không đặt thì dùng `APP_PASSWORD`).

**Build trên Cloudflare Pages:** Build command `npm run build`, output `dist`.

**Chạy thử trên máy:**
```bash
npm install
npm run db:migrate:local
npx astro build && npx wrangler pages dev --binding SETUP_KEY=ma-thu
# mở http://localhost:8788 → /setup để tạo quản trị viên
```

**Thông báo đẩy (cài lên điện thoại):** `public/manifest.webmanifest`, `public/sw.js`, `public/app/push.js` (nút bật trên từng máy), `functions/api/push/[action].js`, `functions/_lib/push.js` (chọn người nhận), `functions/_lib/webpush.js` (mã hóa, ký, gửi). Khóa VAPID tự tạo và lưu trong D1 (bảng `push_keys`), không cần đặt biến môi trường. Kiểm thử: `npm test`.

**Phát hành phiên bản mới:** tăng `version` trong `package.json`, thêm mục vào `src/data/changelog.ts`, chạy migration mới (nếu có) trước khi gộp vào `main`.

**Giám sát lỗi, log, quét bảo mật (từ v2.24):** xem [`docs/GIAM-SAT-BAO-MAT.md`](docs/GIAM-SAT-BAO-MAT.md).

---

## API mở & MCP cho AI · v2.10

Quản trị viên tạo **API key** ở trang `/admin/api` (menu tài khoản → API & MCP). Mỗi key thuộc một doanh nghiệp, có phạm vi quyền và có thể giới hạn theo kho:

| Quyền | Cho phép |
|---|---|
| `read` | Đọc danh mục, tồn kho, LOT/FIFO, chứng từ, sổ kho (luôn có) |
| `finance:read` | Công nợ phải thu, phải trả, phiếu thu chi |
| `docs:write` | Tạo phiếu nhập, phiếu xuất ở trạng thái Nháp / Chờ duyệt (không tự ghi sổ) |
| `master:write` | Thêm, sửa sản phẩm, khách hàng, nhà cung cấp theo mã |

**REST API** `https://sf-warehouse.pages.dev/api/v1`, header `Authorization: Bearer <key>`. Đặc tả: `/api/v1/openapi.json`.

```bash
curl https://sf-warehouse.pages.dev/api/v1/stock?groupBy=lot -H "Authorization: Bearer sfw_…"
curl -X POST https://sf-warehouse.pages.dev/api/v1/documents/receipts -H "Authorization: Bearer sfw_…" -H "Content-Type: application/json" \
  -d '{"warehouse":"KHO-XCN","supplier":"NV001","externalRef":"ERP-123","lines":[{"product":"SR-DONA-A","lot":"LOT-01","qty":100,"price":90000}]}'
```

**MCP server** `https://sf-warehouse.pages.dev/mcp` (Streamable HTTP, không giữ phiên):

```bash
claude mcp add --transport http sf-warehouse https://sf-warehouse.pages.dev/mcp --header "Authorization: Bearer sfw_…"
```

Mã nguồn: `functions/api/v1/[[path]].js` (REST), `functions/mcp/[[path]].js` (MCP), `functions/_lib/whapi.js` (lớp dữ liệu dùng chung),
`functions/_lib/mcp-tools.js` (danh sách tool), `functions/_lib/apikeys.js` (key, quyền, giới hạn tốc độ, nhật ký), `functions/api/apikeys/` (quản lý key),
`migrations/0010_api_keys.sql`. `functions/_lib/engine.js` được sinh từ phần ENGINE FIFO của `public/app/app.js` bằng `node scripts/gen-engine.mjs` (chạy tự động khi build; CI kiểm tra khớp).

## Owner mất điện thoại và hết mã dự phòng

Nhân sự Superadmin thì Owner gỡ được ở `/super/staff`. Riêng Owner phải chạy lệnh này bằng tài khoản Cloudflare, đăng nhập lại rồi bật lại xác thực hai lớp:

```
npx wrangler d1 execute sf-warehouse --remote --command "UPDATE super_accounts SET totp_on = 0, totp_secret = NULL, totp_codes = '[]' WHERE is_owner = 1"
```
