'use strict';
/* Đẩy data/state.json hiện có lên Supabase (chỉ khi bảng mi_state đang trống, trừ khi --force). */
const fs = require('fs'), path = require('path');
require('../src/env').loadEnv();
const E = require('../src/engine');
const { PgStore, createPool } = require('../src/pgstore');

const args = process.argv.slice(2);
const force = args.includes('--force');
const statusOnly = args.includes('--status');
const fileArg = args.find(a => a.startsWith('--file='));
const dataDir = process.env.MI_DATA_DIR ? path.resolve(process.env.MI_DATA_DIR) : path.join(__dirname, '..', 'data');
const srcFile = fileArg ? path.resolve(fileArg.slice(7)) : path.join(dataDir, 'state.json');

const counts = S => ({
  users: (S.users || []).length,
  products: (S.products || []).length,
  warehouses: (S.warehouses || []).length,
  docs: Object.keys(S.docs || {}).reduce((n, k) => n + (S.docs[k] || []).length, 0)
});

(async () => {
  if (!process.env.DATABASE_URL) throw new Error('Thiếu DATABASE_URL trong .env hoặc biến môi trường.');
  const pool = createPool(process.env.DATABASE_URL);
  const store = new PgStore(pool);
  try {
    await store.ensureSchema();
    const cur = await pool.query('select state, updated_at from public.mi_state where id = 1');
    if (statusOnly) {
      if (!cur.rows.length) console.log('Supabase: mi_state đang trống.');
      else console.log('Supabase: có dữ liệu · cập nhật ' + new Date(cur.rows[0].updated_at).toISOString() + ' · ' + JSON.stringify(counts(cur.rows[0].state)));
      return;
    }
    if (!fs.existsSync(srcFile)) throw new Error('Không thấy file nguồn: ' + srcFile);
    const S = JSON.parse(fs.readFileSync(srcFile, 'utf8'));
    if (!S || S.ver !== 3 || !S.docs) throw new Error('File nguồn không hợp lệ (cần ver=3 và docs).');
    if (cur.rows.length && !force) {
      console.log('Supabase đã có dữ liệu (' + JSON.stringify(counts(cur.rows[0].state)) + ').');
      console.log('Không ghi đè. Dùng "npm run db:push -- --force" nếu chắc chắn muốn thay bằng ' + srcFile);
      return;
    }
    if (cur.rows.length) {
      await pool.query(
        'insert into public.mi_state_backups (label, state) select $1, state from public.mi_state where id = 1',
        ['truoc-khi-push']
      );
    }
    delete S.derived;
    store.S = S; store.migrate(); E.rebuildAll(store.S); await store.flush();
    console.log('Đã đẩy ' + srcFile + ' lên Supabase · ' + JSON.stringify(counts(store.S)));
  } finally {
    await pool.end().catch(() => {});
  }
})().catch(e => { console.error('Lỗi:', e.message); process.exit(1); });
