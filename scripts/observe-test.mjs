// Kiểm tra giám sát lỗi tự xây trên SQLite với đúng các migration: node scripts/observe-test.mjs
// Che dữ liệu nhạy cảm, mức log, gộp lỗi, lưu từng lần, cảnh báo đẩy (thay fetch bằng hàm giả).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { build } from 'esbuild';

const lib = new URL('../functions/_lib/', import.meta.url).pathname;
const out = await build({ stdin: { contents: "export * as O from './observe.js'; export * as S from './syslog.js'; export * as A from './alerts.js'; export * as W from './webpush.js';", resolveDir: lib }, bundle: true, format: 'esm', write: false, logLevel: 'error' });
const { O, S, A, W } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64'));
let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('✓ ' + name); };

const sql = new DatabaseSync(':memory:');
const mig = (f) => readFileSync(new URL('../migrations/' + f, import.meta.url), 'utf8');
sql.exec("CREATE TABLE super_accounts (id INTEGER PRIMARY KEY, status TEXT, is_owner INTEGER DEFAULT 0, perms TEXT DEFAULT '[]'); CREATE TABLE accounts (id INTEGER PRIMARY KEY); CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, account_id INTEGER); CREATE TABLE tenants (id INTEGER PRIMARY KEY); INSERT INTO super_accounts (id, status, is_owner) VALUES (1, 'Active', 1), (2, 'Locked', 0);" + mig('0008_system.sql') + mig('0013_push.sql') + mig('0014_observe.sql'));
const db = {
  prepare: (q) => ({ a: [], bind(...a) { this.a = a; return this; }, async first() { return sql.prepare(q).get(...this.a) || null; }, async all() { return { results: sql.prepare(q).all(...this.a) }; }, async run() { return sql.prepare(q).run(...this.a); } }),
  batch: async (l) => { for (const s of l) await s.run(); },
};
const env = { DB: db };
const one = (q, ...a) => sql.prepare(q).get(...a);

const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
const p256dh = W.b64u(await crypto.subtle.exportKey('raw', kp.publicKey)), auth = W.b64u(new Uint8Array(16));
for (const [e, acc] of [['may1', 1], ['mayhet', 1], ['maykhoa', 2]]) sql.prepare('INSERT INTO super_push_subs (endpoint, account_id, p256dh, auth, session_hash) VALUES (?, ?, ?, ?, ?)').run('https://fcm.googleapis.com/fcm/send/' + e, acc, p256dh, auth, 'phien-' + e);
let sent = [];
globalThis.fetch = async (u) => { sent.push(String(u).split('/').pop()); return new Response(null, { status: /mayhet/.test(u) ? 410 : 201 }); };

await t('che API key, email, số điện thoại; giữ số ngắn và mã lô', () => {
  assert.equal(O.logPath('https://x.vn/mcp/sfw_ab12cd34_secret-Value?x=1'), '/mcp/sfw_[ẩn]');
  assert.equal(O.redact('Authorization: Bearer abc.def'), 'Authorization: Bearer [ẩn]');
  assert.equal(O.scrub('lỗi của a.b@cty.vn, gọi 0912 345 678'), 'lỗi của [email], gọi [số]');
  assert.equal(O.scrub('lô SR-261214-CA1-007 dòng 120'), 'lô SR-261214-CA1-007 dòng 120');
});
await t('mức log theo yêu cầu, giới hạn mỗi phút', () => {
  const L = (method, path, status, ms = 5) => O.requestLevel({ method, path, status, ms });
  assert.equal(L('GET', '/api/files', 200), null); assert.equal(L('GET', '/assets/a.js', 200), null);
  assert.equal(L('POST', '/api/rpc/mi_put_state', 200), 'info'); assert.equal(L('GET', '/api/files', 200, 9000), 'warn');
  assert.equal(L('POST', '/api/auth/login', 401), 'warn'); assert.equal(L('GET', '/api/v1/stock', 401), 'warn');
  assert.equal(L('GET', '/api/auth/me', 401), null); assert.equal(L('GET', '/', 503), 'error');
  const ok = O.budget(2); assert.deepEqual([ok(0), ok(1), ok(2), ok(60001)], [true, true, false, true]);
});
const boom = (o = {}) => S.logError(env, { source: 'server', message: 'D1_ERROR: hỏng bảng 12 của a@b.vn', url: 'https://x.vn/api/a/5?bimat=1', method: 'GET', status: 500, requestId: 'aaaa0001', tenantCode: 'CTY', userId: 7, ...o });
await t('lỗi mới: ghi, cảnh báo máy đang hoạt động, gỡ máy hết hạn, bỏ tài khoản khóa', async () => {
  await boom();
  assert.deepEqual(sent.sort(), ['may1', 'mayhet']);
  assert.equal(one("SELECT COUNT(*) n FROM super_push_subs WHERE endpoint LIKE '%mayhet'").n, 0);
  const a = one('SELECT * FROM alerts'); assert.equal(a.title, 'Lỗi máy chủ mới'); assert.equal(a.sent, 1); assert.ok(!a.body.includes('a@b.vn')); assert.ok(a.body.includes('/api/a/5'));
  const l = one('SELECT * FROM app_logs'); assert.equal(l.request_id, 'aaaa0001'); assert.equal(l.level, 'error'); assert.equal(l.path, '/api/a/5'); assert.equal(l.user_id, '7');
});
await t('lỗi lặp: gộp một dòng, vẫn lưu từng lần, chỉ báo ở lần thứ 10', async () => {
  sent = [];
  for (let i = 2; i <= 9; i++) await boom({ requestId: 'aaaa000' + i });
  assert.equal(sent.length, 0);
  await boom({ requestId: 'aaaa0010' }); assert.equal(sent.length, 1);
  const e = one('SELECT * FROM error_logs'); assert.equal(e.count, 10); assert.equal(one('SELECT COUNT(*) n FROM error_logs').n, 1);
  assert.equal(one('SELECT COUNT(*) n FROM app_logs WHERE fp = ?', e.fp).n, 10);
});
await t('lỗi đã xử lý mà tái phát thì báo lại', async () => {
  sent = []; sql.exec("UPDATE error_logs SET resolved_at = datetime('now')"); await boom(); assert.equal(sent.length, 1);
});
await t('lỗi trình duyệt chỉ báo khi người gửi đã đăng nhập', async () => {
  sent = [];
  await boom({ source: 'client', message: 'khách lạ gửi' }); assert.equal(sent.length, 0);
  await boom({ source: 'client', message: 'người dùng gặp', user: 'u@b.vn' }); assert.equal(sent.length, 1);
});
await t('tối đa 10 cảnh báo mỗi giờ', async () => {
  sent = []; for (const c of 'abcdefghijklmn') await boom({ message: 'loại ' + c });
  assert.equal(one('SELECT COUNT(*) n FROM alerts').n, 10);
  assert.equal(one("SELECT COUNT(*) n FROM error_logs WHERE message LIKE 'loại%'").n, 14);
});
await t('đăng xuất thì máy thôi nhận', async () => {
  await A.dropSuper(db, { sessionHash: 'phien-may1' }); assert.equal(one('SELECT COUNT(*) n FROM super_push_subs WHERE account_id = 1').n, 0);
});
await t('database hỏng hoặc chưa chạy migration: không ném lỗi, lỗi vẫn vào error_logs', async () => {
  const quiet = console.error; console.error = () => {};
  try {
    sql.exec('DROP TABLE app_logs; DROP TABLE alerts;'); await boom({ message: 'sau khi mất bảng' });
    assert.ok(one("SELECT 1 x FROM error_logs WHERE message = 'sau khi mất bảng'"));
    await S.logError({ DB: { prepare() { throw new Error('D1 sập'); } } }, { message: 'x' });
  } finally { console.error = quiet; }
});
console.log(n + ' nhóm kiểm tra đạt.');
