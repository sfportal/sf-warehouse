// Số phiên bản lấy từ package.json lúc build.
import pkg from '../../package.json';
export const APP_VERSION: string = pkg.version;
export const BUILD_TIME: string = new Date().toISOString();

/** Đuôi ?v= của tệp /app/*.js: kèm mã commit nên mỗi lần triển khai một địa chỉ mới, trình duyệt giữ được lâu dài (functions/_middleware.js). */
export const ASSET_V = APP_VERSION + (process.env.CF_PAGES_COMMIT_SHA ? '-' + process.env.CF_PAGES_COMMIT_SHA.slice(0, 10) : '');
