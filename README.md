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

## Chạy trên Cloudflare (Pages + Functions + D1)

Bản này không cần server Node riêng. Web tĩnh nằm trên Cloudflare Pages, API dữ liệu là Pages Functions, dữ liệu lưu trong Cloudflare D1.

```text
functions/api/rpc/[fn].js   # POST /api/rpc/mi_get_state, /api/rpc/mi_put_state
functions/_lib/store.js     # Đọc/ghi D1 (JSON nén gzip, kiểm tra rev, sao lưu tự động mỗi giờ)
functions/_middleware.js    # Khóa trang bằng mật khẩu khi đặt APP_PASSWORD
migrations/0001_init.sql    # Bảng mi_state, mi_state_backups
wrangler.toml               # Cấu hình Pages + binding D1 "DB"
scripts/build-site.mjs      # Gom file web vào dist/
```

Kết nối repo vào Cloudflare: Workers & Pages → Create → Pages → Connect to Git → chọn repo.
- Build command: `npm run build`
- Build output directory: `dist`
- Biến môi trường nên đặt: `APP_PASSWORD` (mật khẩu vào trang), tùy chọn `APP_USER`, `MI_SYNC_KEY`.

Chạy thử trên máy: `npm install`, `npx wrangler d1 migrations apply sf-warehouse --local`, rồi `npm run dev` và mở http://localhost:8788.
