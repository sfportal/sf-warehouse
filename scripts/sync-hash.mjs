// Hàm băm bản ghi của trình duyệt (public/app/sync.js), dùng trong kiểm thử.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
export const SYNC_HASH = vm.runInNewContext(readFileSync(new URL('../public/app/sync.js', import.meta.url), 'utf8') + ';SYNC').hash;
