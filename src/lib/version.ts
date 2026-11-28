// Số phiên bản lấy từ package.json lúc build.
import pkg from '../../package.json';
export const APP_VERSION: string = pkg.version;
export const BUILD_TIME: string = new Date().toISOString();
