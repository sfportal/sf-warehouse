'use strict';
/* Đặt lại mật khẩu quản trị trong Supabase. Dùng: node scripts/set-admin-password.js "MatKhauMoi" */
require('../src/env').loadEnv();
const A = require('../src/auth'), D = require('../src/domain');
const { PgStore, createPool } = require('../src/pgstore');

const pw = process.argv[2] || process.env.MI_ADMIN_PASSWORD;
if (!pw || String(pw).length < 8) {
  console.error('Cần mật khẩu tối thiểu 8 ký tự: node scripts/set-admin-password.js "MatKhauMoi"');
  process.exit(2);
}

(async () => {
  if (!process.env.DATABASE_URL) throw new Error('Thiếu DATABASE_URL trong .env hoặc biến môi trường.');
  const pool = createPool(process.env.DATABASE_URL);
  const store = new PgStore(pool);
  try {
    await store.ensureSchema();
    const has = await pool.query('select 1 from public.mi_state where id = 1');
    if (!has.rows.length) throw new Error('Supabase chưa có dữ liệu. Chạy "npm run db:push" trước.');
    await store.load({ sample: 'none' });
    const u = store.S.users.find(x => x.username === 'admin') || store.S.users.find(x => D.can(store.S, x, 'settings'));
    if (!u) throw new Error('Không tìm thấy tài khoản quản trị trong dữ liệu Supabase.');
    u.passHash = A.hashPassword(String(pw));
    await store.flush();
    console.log('Đã đặt lại mật khẩu cho tài khoản "' + u.username + '".');
  } finally {
    await pool.end().catch(() => {});
  }
})().catch(e => { console.error('Lỗi:', e.message); process.exit(1); });
