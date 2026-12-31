# Salefronts – Quản lý kho, sản xuất, hồ sơ (sf-warehouse)

Phần mềm quản lý kho nhiều doanh nghiệp, giá vốn **FIFO** theo LOT và theo kho. Chạy tại https://sf-warehouse.pages.dev, dựng bằng Astro, Cloudflare Pages Functions và D1.

---

## Tính năng chính

- **Danh mục:** Sản phẩm, Kho, Nhà cung cấp, Khách hàng, Vị trí kho.
- **Chứng từ và duyệt** (`Nháp → Chờ duyệt → Đã duyệt → Đã ghi sổ / Đảo`): tồn đầu kỳ, phiếu nhập, chi phí mua hàng, phiếu xuất (theo FIFO hoặc chọn đúng lô), hoàn hàng, hủy hàng, điều chỉnh, kiểm kê.
- **Sản xuất** (module, chọn khi tạo doanh nghiệp hoặc bật sau, bật rồi không tắt được): mỗi mẻ một phiếu, nguyên liệu vào, thành phẩm ra, chi phí, giá thành. Công thức ghi mẻ chuẩn, hao hụt định mức, mức lệch cho phép; phiếu và báo cáo so thực tế với định mức. Màn hình ở `public/app/prod.js` (phiếu, báo cáo) và `public/app/congthuc.js` (công thức), phần tính định mức ở `public/app/dinhmuc.js`, lời giải thích dấu (i) ở `public/app/tudien.js`, phần tính trong `public/app/app.js` (sinh ra `functions/_lib/engine.js`).
- **Truy xuất nguồn gốc** (mọi ngành): từ đơn hàng về người bán, từ lô ra khách đã nhận. `public/app/trace.js` (tính), `traceview.js` (màn hình).
- **Hồ sơ pháp lý** (mọi ngành): giấy tờ theo doanh nghiệp, sản phẩm, nhà cung cấp, lô, mẻ; chỉ nhắc, không chặn. `public/app/dossier.js`.
- **Đối soát tháng:** so các cặp số kho, mua, bán, sản xuất và chốt số. `public/app/monthcheck.js`.
- **Công nợ, thuế, Bảng kê 02, ký số, hồ sơ xuất khẩu, nhập liệu hiện trường trên điện thoại, API và MCP.**
- **Cổng kế toán liên kết** (mặc định tắt): đơn vị kế toán soát chứng từ ở `/ke-toan`, Superadmin quản lý ở `/super/ke-toan`, `/super/phi`. Cách dùng, tắt khẩn cấp, gỡ từng phần: [`docs/CONG-KE-TOAN.md`](docs/CONG-KE-TOAN.md).
- **Quản trị:** vai trò và quyền, nhật ký thay đổi, bản lưu dữ liệu, trang Superadmin.

Hướng dẫn cho người dùng ở `/guide`, tài liệu tích hợp ở `/developers`.

---

## Bản cũ trong kho mã

`mi-backend/`, `supabase-direct.sql`, `render.yaml`, `vercel.json`, `start-app.ps1` và tệp HTML ở thư mục gốc là bản đầu tiên (Node.js, Supabase). Bản đang chạy không dùng các tệp này; cách chạy bản cũ xem [`mi-backend/mi-backend/README.md`](mi-backend/mi-backend/README.md).

---

## Chạy trên Cloudflare (Astro + Pages Functions + D1)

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

**Phân quyền:** vai trò và quyền vẫn chỉnh trong ứng dụng (Cài đặt → Phân quyền). Máy chủ kiểm tra khi lưu:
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

**Thông báo đẩy (cài lên điện thoại):** `public/manifest.webmanifest`, `public/sw.js`, `public/app/push.js` (nút bật trên từng máy), `functions/api/push/[action].js`, `functions/_lib/push.js` (chọn người nhận), `functions/_lib/webpush.js` (mã hóa, ký, gửi). Sự kiện sinh ở `functions/_lib/notify.js`; loại tin, giờ yên lặng của từng tài khoản ở `functions/_lib/prefs.js` (lưu trong `tenant_integrations`, kind `notify:<mã tài khoản>`, không cần migration); màn hình thiết lập và kiểm tra ở `public/app/nhac.js`. Khóa VAPID tự tạo và lưu trong D1 (bảng `push_keys`), không cần đặt biến môi trường. Kiểm thử: `npm test`.

**Tổng hợp cuối ngày:** `functions/_lib/digest.js` tính và gửi, mỗi tài khoản một bản mỗi ngày. Gửi khi có người đang mở ứng dụng (`/api/notify`), và theo lịch `.github/workflows/tong-hop.yml` gọi `POST /api/digest` mỗi giờ từ 15 giờ đến 22 giờ khi không ai mở. Lời gọi này không cần khóa bí mật: không trả dữ liệu, gọi thừa không gửi trùng. GitHub tự tắt lịch nếu kho mã 60 ngày không có thay đổi, bật lại ở mục Actions.

**Tin thuế mới:** `functions/_lib/tin-thue.js` đọc ba trang của Chính phủ (vanban, xaydungchinhsach, congbao .chinhphu.vn) vào thứ Ba, Năm, Bảy từ 6 giờ. Lịch `.github/workflows/tin-thue.yml` chạy `scripts/gui-tin-thue.mjs`: đọc cả ba trang rồi gửi qua `PUT /api/tin-thue`, xác nhận bằng chữ ký OIDC của GitHub (`functions/_lib/github-oidc.js`), không có mật khẩu. Cần vậy vì vanban và congbao trả mã 530 cho máy chủ Cloudflare. Lịch tắt thì chỉ còn xaydungchinhsach tự lấy khi có người mở trang (`POST`). GitHub tự tắt lịch khi kho mã công khai 60 ngày không có thay đổi, khi đó vào Actions bật lại. Mỗi nguồn mỗi giờ tối đa một lượt, nguồn lỗi giữ tin cũ. Lưu ở `tenant_integrations` với `tenant_id = 0`, `kind = tin-thue:<nguồn>`. Từ khóa lọc và câu khuyến nghị nằm ở mảng `TOPICS`. Chỉ dùng trang của cơ quan nhà nước, không thêm trang báo hoặc trang tư nhân.

**Bộ mẫu sản xuất:** `node scripts/gen-durian-prod-sample.mjs` tạo lại `functions/_lib/samples/durian-prod-30d.json`. Người, số giấy tờ, số hóa đơn trong bộ mẫu là hư cấu. Bộ hợp tác xã bốn mảng (tươi, cấp đông, sấy thăng hoa, phân hữu cơ): `node scripts/mau-krongpac/tep.mjs` tạo lại cả `htx-krongpac-2026.json` lẫn gói tệp, hồ sơ ký số `public/mau/htx-krongpac-2026.bin`; `test/mau-krongpac.test.js` tính lại kho, tiền, giá thành, công nợ.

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
