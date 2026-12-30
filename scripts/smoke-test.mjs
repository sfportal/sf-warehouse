// Chạy bản đã build bằng wrangler với D1 tạm rồi kiểm tra đầu-cuối:
// migration, trang đăng nhập, chặn API, header bảo mật, ghi lỗi máy chủ, xem log và cảnh báo, không lộ chi tiết lỗi, không ghi khóa bí mật.
//   npm run build && npm run test:smoke
import assert from 'node:assert/strict';
import { SYNC_HASH as hash } from './sync-hash.mjs';
import { createHmac } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { createServer as tcp } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const W = 'node_modules/wrangler/bin/wrangler.js';
const dir = mkdtempSync(join(tmpdir(), 'sfw-smoke-'));
const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' };
const freePort = () => new Promise((ok) => { const s = tcp().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const d1 = (...a) => { const r = spawnSync(process.execPath, [W, 'd1', ...a, '--local', '--persist-to', dir], { env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr); return r.stdout; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (what, fn, ms = 20000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('Hết thời gian chờ: ' + what); await wait(200); } };

let app, log = '', failed = false;
try {
  d1('migrations', 'apply', 'sf-warehouse');
  d1('execute', 'sf-warehouse', '--command', 'DROP TABLE kyso_documents'); // để tạo một lỗi máy chủ thật khi tra mã ký số

  const port = await freePort(), site = 'http://127.0.0.1:' + port;
  app = spawn(process.execPath, [W, 'pages', 'dev', '--ip', '127.0.0.1', '--port', String(port), '--persist-to', dir,
    '--binding', 'SETUP_KEY=ma-thu'], { env, detached: true });
  for (const s of [app.stdout, app.stderr]) s.on('data', (d) => { log += d; });
  await until('máy chủ khởi động', () => fetch(site + '/api/health').then((r) => r.ok, () => false), 60000);

  let n = 0; const t = async (name, fn) => { await fn(); n++; console.log('✓ ' + name); };
  const post = (p, body, headers = {}) => fetch(site + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  let cookie;
  const J = async (r, code = 0) => { const x = await r.text(); assert.ok(code ? r.status === code : r.ok, r.url + ' ' + r.status + ' ' + x.slice(0, 300)); return JSON.parse(x); };

  await t('trang đăng nhập mở được, có header bảo mật', async () => {
    const r = await fetch(site + '/login/'); assert.equal(r.status, 200);
    assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); assert.equal(r.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.match(r.headers.get('strict-transport-security'), /max-age/); assert.match(r.headers.get('content-security-policy'), /object-src 'none'/);
    assert.match(r.headers.get('x-request-id'), /^[0-9a-f]{8}$/); assert.match(await r.text(), /<form/);
  });
  await t('API chặn người chưa đăng nhập', async () => {
    for (const p of ['/api/rpc/mi_get_state', '/api/super/system', '/api/v1/stock']) assert.equal((await fetch(site + p)).status, 401, p);
    assert.equal((await post('/mcp', { jsonrpc: '2.0', id: 1, method: 'tools/list' })).status, 401);
    assert.equal((await post('/api/auth/login', {}, { Origin: 'https://evil.example' })).status, 403);
  });
  await t('tạo Superadmin và đọc trang Hệ thống', async () => {
    const r = await post('/api/auth/setup', { setupKey: 'ma-thu', email: 'chu@congty.vn', password: 'matkhau123' }); assert.equal(r.status, 200, await r.clone().text());
    cookie = r.headers.get('set-cookie').split(';')[0];
    const s = await (await fetch(site + '/api/super/system', { headers: { cookie } })).json();
    assert.equal(s.ci.repo, 'sfportal/sf-warehouse');
  });
  let id;
  await t('lỗi máy chủ trả thông báo chung, không lộ chi tiết', async () => {
    const r = await fetch(site + '/api/kyso/verify/ABCDE-FGH23?bimat=THAMSO', { headers: { cookie: 'x=BANHQUY' } }); assert.equal(r.status, 500);
    const b = await r.json(); id = r.headers.get('x-request-id');
    assert.ok(b.message.includes(id)); assert.ok(!/kyso_documents|D1_ERROR|SQLITE/.test(JSON.stringify(b)));
  });
  await t('lỗi có trong nhật ký của Superadmin, tìm được bằng mã yêu cầu', async () => {
    const e = await until('error_logs', async () => (await (await fetch(site + '/api/super/system', { headers: { cookie } })).json()).errors.find((x) => /kyso_documents/.test(x.message)));
    assert.equal(e.source, 'server'); assert.equal(e.status, 500); assert.ok(e.stack.includes(id)); assert.equal(e.url, '/api/kyso/verify/ABCDE-FGH23');
  });
  await t('lỗi trình duyệt được ghi, gửi dồn dập bị chặn', async () => {
    assert.equal((await post('/api/errors', { message: 'loi-trinh-duyet của ai@congty.vn', stack: 'Error: x\n    at f (https://a.vn/app/app.js:1:2)' }, { cookie })).status, 200);
    const codes = []; for (let i = 0; i < 25; i++) codes.push((await post('/api/errors', {})).status);
    assert.ok(codes.includes(429));
  });
  const logs = async (q) => (await (await fetch(site + '/api/super/logs?' + new URLSearchParams(q), { headers: { cookie } })).json()).logs;
  await t('trang Log: tìm theo mã yêu cầu, theo mức, theo từng lỗi', async () => {
    const [l] = await until('log lỗi', async () => { const x = await logs({ q: id }); return x.length && x; });
    assert.equal(l.level, 'error'); assert.equal(l.status, 500); assert.match(l.message, /kyso_documents/); assert.equal(typeof l.ms, 'number');
    await until('log đăng nhập', async () => (await logs({ level: 'info', q: '/api/auth/setup' })).length);
    assert.equal((await logs({ q: '100%_khong_co' })).length, 0);
    assert.equal((await fetch(site + '/api/super/logs')).status, 401);
  });
  await t('cảnh báo được tạo cho lỗi mới; đăng ký máy nhận bị kiểm tra', async () => {
    const r = await until('cảnh báo', async () => { const x = await (await fetch(site + '/api/super/push', { headers: { cookie } })).json(); return x.alerts.length && x; });
    assert.ok(r.key.length > 80); assert.ok(r.alerts.some((a) => /kyso_documents/.test(a.body)));
    assert.equal((await fetch(site + '/api/super/push')).status, 401);
    assert.equal((await post('/api/super/push', { action: 'on', endpoint: 'https://evil.example/x', keys: {} }, { cookie })).status, 400);
    const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const keys = { p256dh: Buffer.from(await crypto.subtle.exportKey('raw', kp.publicKey)).toString('base64url'), auth: Buffer.alloc(16).toString('base64url') };
    const endpoint = 'https://fcm.googleapis.com/fcm/send/may-thu';
    for (const action of ['on', 'off']) assert.equal((await post('/api/super/push', { action, endpoint, keys }, { cookie })).status, 200, action);
    assert.equal((await post('/api/super/push', { action: 'test', endpoint }, { cookie })).status, 404);
  });
  await t('API key trong đường dẫn không vào log', async () => {
    await fetch(site + '/mcp/sfw_12345678_KHOABIMAT', { method: 'POST', body: '{}' });
    const l = await until('log MCP', async () => (await logs({ level: 'warn', q: '/mcp/' }))[0]);
    assert.equal(l.path, '/mcp/sfw_[ẩn]'); assert.equal(l.status, 401);
  });
  await t('log trên máy chủ không chứa API key', () => { assert.match(log, /"requestId":/); assert.ok(!/"path":"[^"]*KHOABIMAT/.test(log)); });
  const guide = (opt = {}) => fetch(site + '/quy-trinh', { redirect: 'manual', ...opt });
  const enter = (pin, headers = {}) => guide({ method: 'POST', body: new URLSearchParams({ pin }), headers });
  const share = (body) => post('/api/super/quy-trinh', body, { cookie });
  const SECRET = /Nhân viên thực địa/; // chữ chỉ có trong nội dung trang quy trình
  await t('trang quy trình: đóng khi chưa đặt PIN, chỉ Superadmin xem và cài đặt được', async () => {
    const r = await guide(); assert.equal(r.status, 404); assert.ok(!SECRET.test(await r.text()));
    const sup = await (await guide({ headers: { cookie } })).text(); assert.match(sup, SECRET); assert.doesNotMatch(sup, /roadmap|class="ext"/i, 'trang quy trình không có roadmap, kể cả với Superadmin');
    const rm = (p, c) => fetch(site + p, { redirect: 'manual', headers: c ? { cookie: c } : {} }), RM = /Học gì từ phần mềm khác/;
    const mo = await rm('/super/roadmap/', cookie); assert.equal(mo.status, 200); assert.equal(mo.headers.get('cache-control'), 'no-store'); assert.match(await mo.text(), RM);
    assert.equal((await rm('/super/roadmap/')).headers.get('location'), site + '/super/login');
    assert.equal((await fetch(site + '/api/super/quy-trinh')).status, 401); assert.equal((await post('/api/super/quy-trinh', { pin: '204816' })).status, 401);
    assert.equal((await share({ enabled: true })).status, 400);
    for (const pin of ['12345', '123456', '000000', '987654', 'abcdef', 'aaaaaa', 'x'.repeat(51)]) assert.equal((await share({ pin })).status, 400, pin);
  });
  let seen;
  await t('trang quy trình: đúng PIN mới xem được, cookie giả bị từ chối', async () => {
    const s = await (await share({ pin: '204816' })).json(); assert.equal(s.enabled, true); assert.ok(!/204816|pbkdf2|secret/.test(JSON.stringify(s)));
    const f = await guide(); assert.equal(f.status, 200); const h = await f.text(); const nonce = (/'nonce-([^']+)'/.exec(f.headers.get('content-security-policy')) || [])[1]; assert.ok(nonce && h.includes(`<script nonce="${nonce}">`) && !h.includes('<script>') && !h.includes('%NONCE%'), 'script của trang PIN phải mang nonce khớp CSP'); assert.match(h, /name="pin"/); assert.ok(!SECRET.test(h));
    const w = await enter('204817'); assert.equal(w.status, 401); assert.ok(!SECRET.test(await w.text()));
    assert.equal((await enter('204816', { Origin: 'https://evil.example' })).status, 403);
    const ok = await enter('204816'); assert.equal(ok.status, 303); seen = ok.headers.get('set-cookie').split(';')[0];
    assert.match(ok.headers.get('set-cookie'), /HttpOnly/);
    const v = await guide({ headers: { cookie: seen } }); assert.equal(v.headers.get('cache-control'), 'no-store'); const xem = await v.text(); assert.match(xem, SECRET); assert.doesNotMatch(xem, /roadmap|data-page="mo-rong"|class="ext"/i, 'người xem bằng PIN không được thấy Roadmap và đề xuất');
    const fake = 'sfw_guide=' + (Date.now() + 1e9) + '.' + '0'.repeat(64); assert.ok(!SECRET.test(await (await guide({ headers: { cookie: fake } })).text()));
  });
  await t('góp ý: phải có PIN, đủ bốn ô, giữ xuống dòng; chỉ Superadmin đọc, xử lý, xóa', async () => {
    const send = (b, headers = { cookie: seen }) => post('/quy-trinh/gop-y', b, headers);
    const full = { name: 'Nguyễn Văn Mẫu', company: 'Công ty Mẫu', phone: '0912 345 678', content: 'Dòng một\r\nDòng hai <b>đậm</b>', page: 'Kho trái cây tươi' };
    assert.equal((await send(full, {})).status, 401); assert.equal((await send(full, { cookie: seen, Origin: 'https://evil.example' })).status, 403);
    for (const k of ['name', 'company', 'phone', 'content']) { const r = await send({ ...full, [k]: ' \n ' }); assert.equal(r.status, 400, k); assert.equal((await r.json()).field, k); }
    assert.equal((await send({ ...full, phone: 'gọi tôi' })).status, 400); assert.equal((await send({ ...full, content: 'x'.repeat(5001) })).status, 400);
    assert.equal((await send(full)).status, 200);
    const list = async () => (await fetch(site + '/api/super/quy-trinh', { headers: { cookie } })).json();
    let l = await list(); assert.equal(l.open, 1); const [f] = l.feedback; assert.equal(f.content, 'Dòng một\nDòng hai <b>đậm</b>'); assert.equal(f.phone, full.phone); assert.equal(f.ip_hash, undefined);
    l = await (await share({ feedback: f.id, action: 'done' })).json(); assert.equal(l.open, 0); assert.ok(l.feedback[0].done_at);
    l = await (await share({ feedback: f.id, action: 'delete' })).json(); assert.equal(l.total, 0);
    const codes = (await Promise.all(Array.from({ length: 14 }, () => send(full)))).map((r) => r.status); assert.equal(codes.filter((c) => c === 200).length, 10); assert.equal(codes.filter((c) => c === 429).length, 4);
  });
  await t('trang quy trình: đổi PIN và tắt link có hiệu lực ngay', async () => {
    assert.equal((await share({ pin: '  Vườn mẫu@15 '.normalize('NFD') })).status, 200);
    assert.ok(!SECRET.test(await (await guide({ headers: { cookie: seen } })).text())); assert.equal((await enter('204816')).status, 401);
    seen = (await enter('Vườn mẫu@15')).headers.get('set-cookie').split(';')[0];
    await share({ enabled: false }); assert.equal((await guide({ headers: { cookie: seen } })).status, 404); assert.equal((await enter('Vườn mẫu@15')).status, 404);
    await share({ enabled: true }); assert.match(await (await guide({ headers: { cookie: seen } })).text(), SECRET);
  });
  await t('trang quy trình: gửi dồn dập chỉ được thử 5 lần, sau đó đúng PIN cũng phải chờ', async () => {
    const codes = (await Promise.all(Array.from({ length: 12 }, () => enter('111222')))).map((r) => r.status);
    assert.equal(codes.filter((c) => c === 401).length, 5); assert.equal(codes.filter((c) => c === 429).length, 7);
    assert.equal((await enter('Vườn mẫu@15')).status, 429);
  });
  await t('tệp chứng từ: link mã hóa chỉ mở được trong đúng phiên đăng nhập', async () => {
    const J = async (r) => { assert.ok(r.ok, r.url + ' ' + r.status); return r.json(); };
    const tenant = async (code) => (await J(await post('/api/super/tenants', { code, name: code, ownerEmail: code.toLowerCase() + '@mau.vn', password: 'matkhau-123', mustChange: false }, { cookie }))).id;
    const login = async (code) => { const r = await post('/api/auth/login', { tenant: code, email: code.toLowerCase() + '@mau.vn', password: 'matkhau-123' }); assert.equal(r.status, 200, await r.clone().text()); return r.headers.get('set-cookie').split(';')[0]; };
    const a = await tenant('TEPA'); await tenant('TEPB'); await J(await post('/api/super/tenants/' + a + '/sample', { sample: 'durian-30d', confirm: 'NAP-MAU' }, { cookie }));
    const A1 = await login('TEPA'), A2 = await login('TEPA'), B = await login('TEPB');
    const { state } = await J(await post('/api/rpc/mi_get_state', {}, { cookie: A1 })); const doc = state.docs.receipts[0].id;
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    const fd = new FormData(); fd.append('kind', 'receipts'); fd.append('doc', doc); fd.append('category', 'photo'); fd.append('file', new Blob([png], { type: 'image/png' }), 'can.png');
    const { id: fid } = await J(await fetch(site + '/api/files', { method: 'POST', body: fd, headers: { cookie: A1 } }));
    const list = async (c) => (await J(await fetch(site + '/api/files?kind=receipts&doc=' + doc, { headers: { cookie: c } }))).files;
    const open = (u, c) => fetch(site + u, { redirect: 'manual', headers: c ? { cookie: c } : {} });
    const [f] = await list(A1); assert.match(f.url, /^\/api\/files\/[\w-]{39,80}$/, 'link phải là chuỗi mã hóa, không phải số tệp'); const ok = await open(f.url, A1);
    assert.equal(ok.status, 200); assert.equal(ok.headers.get('cache-control'), 'private, no-store'); assert.deepEqual(Buffer.from(await ok.arrayBuffer()), png);
    assert.equal((await open(f.url)).status, 401, 'chưa đăng nhập'); assert.equal((await open(f.url, B)).status, 404, 'doanh nghiệp khác'); assert.equal((await open(f.url, A2)).status, 404, 'phiên khác');
    assert.equal((await open('/api/files/' + fid, A1)).status, 404, 'số tệp trần'); assert.equal((await open(f.url.slice(0, -2) + (f.url.endsWith('AA') ? 'BB' : 'AA'), A1)).status, 404, 'link bị sửa');
    for (const p of ['/super/roadmap/', '/%73uper/roadmap/', '//super/roadmap/', '/Super/roadmap/', '/super%2Froadmap/', '/%2573uper/roadmap/']) { const r = await fetch(site + p, { headers: { cookie: B } }); assert.ok(!/Học gì từ phần mềm khác/.test(await r.text()), 'tài khoản doanh nghiệp không xem được roadmap: ' + p); }
    assert.equal((await list(B)).length, 0); assert.equal((await open((await list(A2))[0].url, A2)).status, 200);
    const link = (c) => fetch(site + '/api/files?link=' + fid, { headers: { cookie: c } });
    assert.equal((await open((await J(await link(A1))).url, A1)).status, 200); assert.equal((await link(B)).status, 404, 'xin link tệp của doanh nghiệp khác');
    await post('/api/auth/logout', {}, { cookie: A1 }); assert.equal((await open(f.url, A1)).status, 401, 'đã đăng xuất');
  });
  await t('đăng nhập: nhập sai chỉ chặn mạng đang nhập sai, tài khoản không có thật cũng bị chặn như vậy', async () => {
    const id = (await J(await post('/api/super/tenants', { code: 'MANG', name: 'MANG', ownerEmail: 'chu@mau.vn', password: 'matkhau-123', mustChange: false }, { cookie }), 201)).id; assert.ok(id);
    const vao = async (ip, password, email = 'chu@mau.vn') => (await post('/api/auth/login', { tenant: 'MANG', email, password }, { 'CF-Connecting-IP': ip })).status;
    assert.equal(await vao('203.0.113.5', 'matkhau-123'), 200);
    const sai = await Promise.all(Array.from({ length: 9 }, () => vao('198.51.100.7', 'sai'))); assert.equal(sai.filter((x) => x === 401).length, 5); assert.equal(sai.filter((x) => x === 429).length, 4);
    assert.equal(await vao('198.51.100.7', 'matkhau-123'), 429); assert.equal(await vao('203.0.113.9', 'matkhau-123'), 200, 'chủ tài khoản ở mạng khác vẫn vào được');
    const la = []; for (let i = 0; i < 6; i++) la.push(await vao('198.51.100.8', 'sai', 'khong-co@mau.vn')); assert.deepEqual(la, [401, 401, 401, 401, 401, 429]);
    for (let k = 0; k < 10; k++) await Promise.all(Array.from({ length: 5 }, () => vao('192.0.2.' + k, 'sai'))); // dò từ nhiều mạng
    assert.equal(await vao('192.0.2.200', 'matkhau-123'), 429); assert.equal(await vao('203.0.113.5', 'matkhau-123'), 200, 'mạng quen vẫn vào được');
  });
  await t('Superadmin hai lớp: mã dùng một lần, mã dự phòng, đăng xuất đóng cả phiên trong doanh nghiệp', async () => {
    const vao = (b, ip = '203.0.113.30') => post('/api/super/login', { email: 'chu@congty.vn', password: 'matkhau123', ...b }, { 'CF-Connecting-IP': ip }), ck = (r) => r.headers.get('set-cookie').split(';')[0];
    const me = async (path, c) => (await fetch(site + path, { headers: { cookie: c } })).status, sup = (a, b, c) => post('/api/super/' + a, b, { cookie: c });
    const m1 = ck(await vao()), m2 = ck(await vao()), ten = (await J(await fetch(site + '/api/super/tenants', { headers: { cookie: m1 } }))).tenants.find((x) => x.code === 'MANG').id;
    const dn1 = ck(await post('/api/super/tenants/' + ten + '/enter', {}, { cookie: m1 })), dn2 = ck(await post('/api/super/tenants/' + ten + '/enter', {}, { cookie: m2 })); assert.equal(await me('/api/auth/me', dn1), 200);
    await J(await post('/api/super/logout', {}, { cookie: m1 })); assert.equal(await me('/api/auth/me', dn1), 401); assert.equal(await me('/api/auth/me', dn2), 200, 'máy khác không bị ảnh hưởng');
    await J(await sup('2fa-start', { password: 'sai' }, m2), 400); const { secret } = await J(await sup('2fa-start', { password: 'matkhau123' }, m2));
    const ma = async (lech = 0) => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', bits = [...secret].map((c) => A.indexOf(c).toString(2).padStart(5, '0')).join(''), key = Buffer.from(bits.match(/.{8}/g).map((x) => parseInt(x, 2))), m = Buffer.alloc(8); m.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + lech));
      const h = createHmac('sha1', key).update(m).digest(), o = h[19] & 15; return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0'); };
    assert.equal((await J(await vao())).ok, true, 'chưa xác nhận mã thì chưa bật'); await J(await sup('2fa-on', { code: '000000' === (await ma()) ? '000001' : '000000' }, m2), 400);
    const dung = await ma(-1), { codes } = await J(await sup('2fa-on', { code: dung }, m2)); assert.equal(codes.length, 8);
    const r = await vao(); assert.equal((await r.clone().json()).needCode, true); assert.equal(r.headers.get('set-cookie'), null, 'đúng mật khẩu thôi thì chưa có phiên');
    await J(await vao({ code: dung }), 401); const c0 = await ma(), hai = await Promise.all([vao({ code: c0 }), vao({ code: c0 })]); assert.deepEqual(hai.map((x) => x.status).sort(), [200, 401], 'một mã chỉ vào được một lần');
    assert.equal((await vao({ code: codes[0].toLowerCase() })).status, 200); await J(await vao({ code: codes[0] }), 401);
    const m3 = ck(await vao({ code: codes[1] })); await J(await sup('2fa-off', { password: 'matkhau123' }, m3), 400);
    const dn3 = ck(await post('/api/super/tenants/' + ten + '/enter', {}, { cookie: m3 })); await J(await sup('logout-all', {}, m2)); assert.equal(await me('/api/super/me', m3), 401); assert.equal(await me('/api/auth/me', dn3), 401); assert.equal(await me('/api/super/me', cookie), 401);
    const m4 = ck(await vao({ code: codes[2] })); await J(await sup('2fa-off', { password: 'matkhau123', code: codes[3] }, m4)); cookie = ck(await vao()); assert.equal(await me('/api/super/me', cookie), 200);
  });
  await t('phiếu hiện trường, quyền, nhật ký và phiên Superadmin do máy chủ kiểm', async () => {
    const J = async (r, code = 200) => { const x = await r.text(); assert.equal(r.status, code, r.url + ' ' + x.slice(0, 300)); return JSON.parse(x); };
    const id = (await J(await post('/api/super/tenants', { code: 'HTRG', name: 'HTRG', ownerEmail: 'chu@mau.vn', password: 'matkhau-123', mustChange: false }, { cookie }), 201)).id;
    await J(await post('/api/super/tenants/' + id + '/sample', { sample: 'durian-30d', confirm: 'NAP-MAU' }, { cookie }));
    const login = async (email, password = 'matkhau-123') => (await post('/api/auth/login', { tenant: 'HTRG', email, password })).headers.get('set-cookie').split(';')[0];
    const get = async (c) => J(await post('/api/rpc/mi_get_state', {}, { cookie: c })), put = (c, g) => post('/api/rpc/mi_put_state', { p_state: { ...g.state, derived: {} }, p_rev: g.rev }, { cookie: c });
    const chu = await login('chu@mau.vn'); let g = await get(chu);
    Object.assign(g.state.roles, { HT: { perms: ['field', 'create_receipt'], desc: '' }, CH: { perms: ['settings'], desc: '' } }); await J(await put(chu, g));
    const full = Object.keys(g.state.roles).find((k) => g.state.roles[k].perms.includes('*')), acc = {};
    for (const [k, role] of [['ht', 'HT'], ['ht2', 'HT'], ['ch', 'CH'], ['qt', full]]) acc[k] = (await J(await post('/api/accounts', { email: k + '@mau.vn', password: 'matkhau-123', name: 'NV ' + k, role, mustChange: false }, { cookie: chu }), 201)).id;
    const [ht, ht2, ch] = await Promise.all(['ht', 'ht2', 'ch'].map((x) => login(x + '@mau.vn')));
    const phieu = (uid, x = {}) => ({ uid: uid.repeat(20), flow: 'buy', submit: true, doc: { date: '2026-12-28', warehouseId: g.state.warehouses[0].id, supplierId: g.state.suppliers[0].id, lines: [{ productId: g.state.products[0].id, qty: 10, price: 1000 }] }, ...x });
    // Nhiều người gửi cùng lúc: không phiếu nào mất, số phiếu không trùng; gửi lặp trả về đúng phiếu cũ
    const send = async (c, b) => { for (let i = 0; i < 10; i++) { const r = await post('/api/field/submit', b, { cookie: c }); if (r.status !== 409) return J(r); } throw new Error('bận mãi'); };
    const out = await Promise.all(['a', 'b', 'c', 'd'].map((u, i) => send(i % 2 ? ht : ht2, phieu(u)))); assert.equal(new Set(out.map((x) => x.no)).size, 4); assert.equal(new Set(out.map((x) => x.id)).size, 4);
    assert.equal((await send(ht2, phieu('a'))).id, out[0].id); g = await get(chu); for (const x of out) assert.equal(g.state.docs.receipts.find((d) => d.id === x.id).status, 'SUBMITTED');
    await J(await post('/api/field/submit', phieu('e'), { cookie: ht, 'X-SF-Acct': encodeURIComponent('KHAC/U1') }), 401); // máy đang đăng nhập tài khoản khác: không nhận hộ
    await J(await post('/api/field/submit', phieu('e', { flow: 'sell' }), { cookie: ht }), 403); await J(await post('/api/field/submit', phieu('e')), 401);
    for (const flow of ['dlv', 'use', 'ret', 'bad', 'constructor']) { const r = await post('/api/field/submit', phieu('e', { flow }), { cookie: ht }); assert.ok(r.status === 403 || (flow === 'constructor' && r.status === 400), flow + ' ' + r.status); } // chỉ có quyền phiếu nhập
    // Lưu từng phần: bản ghi mới có was rỗng, bản ghi sửa kèm mã băm của bản đã nhận
    const luu = (c, up = [], more = {}) => post('/api/rpc/mi_patch', { p_patch: { up, ...more } }, { cookie: c }), was = (r) => [hash(r)];
    g = await get(ht2); assert.equal(g.state.payments.length, 0); assert.ok(!/"bank"|"passHash"/.test(JSON.stringify(g.state.suppliers) + JSON.stringify(g.state.users)), 'hiện trường không nhận số tài khoản');
    const cua = g.state.docs.receipts.find((d) => d.id === out[0].id), ghiso = g.state.docs.receipts.find((d) => d._cut); assert.ok(cua.lines[0].price && !ghiso.lines[0].price);
    await J(await luu(ht2, [{ c: 'receipts', id: cua.id, r: { ...cua, status: '<img src=x onerror=1>' }, was: was(cua) }]), 400);
    await J(await luu(ht2, [{ c: 'receipts', id: cua.id, r: { ...cua, status: 'POSTED' }, was: was(cua) }]), 403);
    await J(await luu(ht2, [], { del: [{ c: 'receipts', id: ghiso.id, was: was(ghiso) }] }), 403);
    assert.equal((await J(await put(ht2, g), 409)).code, 'RELOAD');
    // Ba người lưu cùng lúc ba phiếu trùng số: đều vào, số không trùng
    const moiP = (id) => ({ c: 'receipts', id, r: { id, no: cua.no, date: cua.date, status: 'DRAFT', warehouseId: cua.warehouseId, supplierId: cua.supplierId, lines: cua.lines, history: [] }, was: [] });
    const ba = await Promise.all(['Dx1', 'Dx2', 'Dx3'].map(async (x, i) => J(await luu([chu, ht, ht2][i], [moiP(x)])))); assert.equal(new Set(ba.map((x) => x.recs[0].r.no)).size, 3);
    // Hai người sửa cùng một phiếu: người sau nhận bản của người trước, không ghi đè
    const n1 = ba[2].recs[0].r; await J(await luu(chu, [{ c: 'receipts', id: 'Dx3', r: { ...n1, note: 'chủ sửa' }, was: was(n1) }]));
    const cf = await J(await luu(ht2, [{ c: 'receipts', id: 'Dx3', r: { ...n1, note: 'HT sửa' }, was: was(n1) }])); assert.equal(cf.code, 'CONFLICT'); assert.equal(cf.conflicts[0].now.note, 'chủ sửa');
    // Xóa phiếu kèm nhật ký giả: máy chủ vẫn ghi
    const n0 = ba[1].recs[0].r; await J(await luu(ht, [], { del: [{ c: 'receipts', id: 'Dx2', was: was(n0) }], audit: [{ id: 'GIA1', action: 'Xem báo cáo', srv: 'giả' }] }));
    g = await get(chu); const a = g.state.audit.find((x) => x.id === 'GIA1'); assert.ok(a.srv.includes('Xóa ' + n0.no), a.srv);
    // Tệp: hiện trường chỉ mở được tệp phiếu của mình
    const tep = async (c, doc, gia) => { const f = new FormData(); f.append('kind', 'receipts'); f.append('doc', doc); f.append('file', new File([new Uint8Array(gia ? [60, 104, 116, 109, 108, 62] : [137, 80, 78, 71, 13, 10, 26, 10])], 'a.png', { type: 'image/png' })); return fetch(site + '/api/files', { method: 'POST', body: f, headers: { cookie: c } }); };
    const t1 = (await J(await tep(chu, ghiso.id))).id; await J(await tep(ht2, ghiso.id), 403); await J(await tep(ht2, cua.id));
    assert.equal((await tep(ht2, cua.id, true)).status, 400, 'tệp không phải ảnh dù khai là ảnh');
    const xem = (q, code = 200) => fetch(site + '/api/files?' + q, { headers: { cookie: ht2 } }).then((r) => J(r, code)); await xem('link=' + t1, 404); assert.equal((await xem('all=1')).files.length, 1); assert.equal((await xem('kind=receipts&doc=' + ghiso.id)).files.length, 0);
    // Quyền Cấu hình
    g = await get(ch); await J(await luu(ch, [{ c: 'roles', id: 'CH', r: { ...g.state.roles.CH, perms: ['*'] }, was: was(g.state.roles.CH) }]), 403);
    const patch = (c, i, b) => fetch(site + '/api/accounts/' + i, { method: 'PATCH', headers: { cookie: c, 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
    await J(await patch(ch, acc.qt, { password: 'chiemquyen-1' }), 403); await J(await patch(ch, acc.ch, { role: full }), 403);
    await J(await post('/api/accounts', { email: 'm@mau.vn', password: 'matkhau-123', name: 'M', role: full }, { cookie: ch }), 403);
    await J(await patch(chu, acc.ht, { title: 'Cân' }));
    const snap = (await J(await post('/api/versions', { label: 'thử' }, { cookie: chu }), 201)).id, del = (c) => fetch(site + '/api/versions/' + snap, { method: 'DELETE', headers: { cookie: c } });
    await J(await post('/api/versions/' + snap, { action: 'restore', confirm: 'KHOI-PHUC' }, { cookie: ch }), 403); await J(await del(ch), 403); await J(await del(chu));
    // Nhân sự Superadmin chỉ có quyền Vào làm việc
    const { id: hoTro } = await J(await post('/api/super/staff', { name: 'Hỗ trợ', email: 'hotro@mau.vn', password: 'matkhau-123', perms: ['enter'], allTenants: true, tenants: [], mustChange: false }, { cookie }), 201);
    let sp = (await post('/api/super/login', { email: 'hotro@mau.vn', password: 'matkhau-123' })).headers.get('set-cookie').split(';')[0];
    const pw = await post('/api/super/password', { oldPassword: 'matkhau-123', newPassword: 'matkhau-456' }, { cookie: sp }); if (pw.ok) sp = pw.headers.get('set-cookie').split(';')[0];
    const vao = async (c) => (await post('/api/super/tenants/' + id + '/enter', {}, { cookie: c })).headers.get('set-cookie').split(';')[0], moi = (c, e) => post('/api/accounts', { email: e, password: 'matkhau-123', owner: true }, { cookie: c });
    const v = await vao(sp); assert.ok((await get(v)).viaSuper); await J(await moi(v, 'lui@mau.vn'), 403); await J(await moi(await vao(cookie), 'chu2@mau.vn'), 201);
    await J(await fetch(site + '/api/super/staff/' + hoTro, { method: 'DELETE', headers: { cookie } }));
  });
  await t('vào nhanh doanh nghiệp: hết hạn sau 3 giờ, có nhật ký, không ghi nhầm sang doanh nghiệp khác', async () => {
    const moi = async (code) => (await J(await post('/api/super/tenants', { code, name: code, ownerEmail: 'chu@mau.vn', password: 'matkhau-123', mustChange: false }, { cookie }), 201)).id, a = await moi('VAOA'), b = await moi('VAOB');
    const vao = async (id, c = cookie) => { const r = await post('/api/super/tenants/' + id + '/enter', {}, { cookie: c }), h = r.headers.get('set-cookie'); assert.equal(r.status, 200); assert.equal((await r.json()).left, 3 * 36e5); return h.split(';')[0]; };
    const get = (c) => post('/api/rpc/mi_get_state', {}, { cookie: c }), visits = async () => (await J(await fetch(site + '/api/super/staff', { headers: { cookie } }))).visits;
    const luu = (c, h) => post('/api/rpc/mi_patch', { p_patch: { up: [{ c: 'customers', id: 'Cv1', r: { id: 'Cv1', code: 'C901', name: 'Khách thử', status: 'Active' }, was: [] }] } }, { cookie: c, ...h });
    const va = await vao(a), g = await J(await get(va)); assert.ok(g.superLeft > 179 * 6e4 && g.superLeft <= 180 * 6e4, String(g.superLeft));
    await J(await luu(va, { 'X-SF-Tenant': 'VAOA' })); let v = (await visits())[0]; assert.deepEqual([v.code, v.email, v.active, v.saves], ['VAOA', 'chu@congty.vn', 1, 1]); assert.match(v.work, /Tạo C901/);
    // Thẻ của VAOA còn mở, trình duyệt đã vào VAOB: không ghi gì vào VAOB; phiên cũ đóng
    const vb = await vao(b, cookie + '; ' + va); assert.equal((await get(va)).status, 401); assert.equal((await J(await luu(vb, { 'X-SF-Tenant': 'VAOA' }), 409)).code, 'OTHER_TENANT'); assert.equal((await J(await get(vb))).state.customers.some((x) => x.id === 'Cv1'), false);
    v = (await visits()).slice(0, 2); assert.equal(v[1].end_reason, 'Vào lại hoặc chuyển doanh nghiệp'); assert.deepEqual([v[0].code, v[0].saves], ['VAOB', 0]);
    // Hết giờ: máy chủ từ chối, mở trang thì về Superadmin
    d1('execute', 'sf-warehouse', '--command', "UPDATE sessions SET expires_at = datetime('now', '-1 minute') WHERE via_super IS NOT NULL; UPDATE super_visits SET expires_at = datetime('now', '-1 minute') WHERE ended_at IS NULL");
    assert.equal((await get(vb)).status, 401); const p = await fetch(site + '/', { headers: { cookie: vb }, redirect: 'manual' }); assert.equal(p.status, 302); assert.equal(p.headers.get('location'), site + '/super?het-phien=VAOB'); assert.match(p.headers.get('set-cookie'), /Max-Age=0/);
    v = (await visits())[0]; assert.deepEqual([v.active, v.ended_at, v.timed_out], [0, null, 1]);
    // Đăng nhập, thao tác gần nhất: chỉ tính tài khoản của doanh nghiệp, không tính lúc Superadmin vào nhanh
    const dong = async () => (await J(await fetch(site + '/api/super/tenants', { headers: { cookie } }))).tenants.find((x) => x.id === a), tk = async () => (await J(await fetch(site + '/api/super/tenants/' + a + '/accounts', { headers: { cookie } }))).accounts;
    let d = await dong(); assert.deepEqual([d.last_login_at, d.last_action_at], [null, null]);
    const chu = (await post('/api/auth/login', { tenant: 'VAOA', email: 'chu@mau.vn', password: 'matkhau-123' })).headers.get('set-cookie').split(';')[0]; await J(await get(chu)); d = await dong(); assert.ok(d.last_login_at && !d.last_action_at, 'chỉ mở xem thì chưa có thao tác');
    await J(await post('/api/rpc/mi_patch', { p_patch: { up: [{ c: 'customers', id: 'Cv2', r: { id: 'Cv2', code: 'C902', name: 'Khách 2', status: 'Active' }, was: [] }] } }, { cookie: chu })); await until('thao tác gần nhất', async () => (await dong()).last_action_at);
    assert.equal((await dong()).last_action_by, 'chu@mau.vn'); assert.match((await tk())[0].last_action, /Tạo C902/); assert.equal((await fetch(site + '/api/super/tenants/' + a + '/accounts', { headers: { cookie: chu } })).status, 401);
    // Tự thoát; việc làm khi vào nhanh có trong nhật ký Superadmin
    const vc = await vao(a); await J(await post('/api/accounts', { email: 'nv@mau.vn', password: 'matkhau-123', owner: true }, { cookie: vc }), 201); await J(await post('/api/auth/logout', {}, { cookie: vc })); assert.equal((await get(vc)).status, 401);
    const D = await J(await fetch(site + '/api/super/staff', { headers: { cookie } })); assert.equal(D.visits[0].end_reason, 'Tự thoát'); assert.match(D.visits[0].work, /Tài khoản/); assert.ok(D.log.some((l) => l.action === 'Cấp tài khoản' && l.code === 'VAOA' && l.actor === 'super:chu@congty.vn'));
    // Nhân sự chỉ có quyền Vào nhanh: không tạo được API key dù doanh nghiệp được xuất dữ liệu; rút quyền thì đóng hẳn
    await J(await fetch(site + '/api/super/tenants/' + a, { method: 'PATCH', headers: { 'Content-Type': 'application/json', cookie }, body: '{"dataExport":true}' }));
    const nv = { name: 'Vào', email: 'vao@congty.vn', perms: ['enter'], allTenants: false, tenants: [a] }, { id: sid } = await J(await post('/api/super/staff', { ...nv, password: 'tamthoi123' }, { cookie }), 201);
    const c0 = (await post('/api/super/login', { email: nv.email, password: 'tamthoi123' })).headers.get('set-cookie').split(';')[0]; assert.equal((await post('/api/super/tenants/' + a + '/enter', {}, { cookie: c0 })).status, 403, 'mật khẩu tạm chưa đổi');
    const c1 = (await post('/api/super/password', { oldPassword: 'tamthoi123', newPassword: 'rieng12345' }, { cookie: c0 })).headers.get('set-cookie').split(';')[0], vd = await vao(a, c1);
    assert.equal((await post('/api/apikeys', { name: 'lui' }, { cookie: vd })).status, 403); assert.equal((await post('/api/super/tenants/' + b + '/enter', {}, { cookie: c1 })).status, 404); assert.equal((await fetch(site + '/api/super/tenants/' + b + '/accounts', { headers: { cookie: c1 } })).status, 404);
    const sua = async (x) => J(await fetch(site + '/api/super/staff/' + sid, { method: 'PATCH', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify({ ...nv, ...x }) }));
    await sua({ tenants: [b] }); await sua({}); assert.equal((await get(vd)).status, 401, 'cấp lại quyền thì phiên cũ không sống lại'); assert.equal((await visits())[0].end_reason, 'Owner rút quyền');
    await J(await fetch(site + '/api/super/staff/' + sid, { method: 'DELETE', headers: { cookie } }));
  });
  await t('trang HTML có CSP chặn script viết thẳng trong trang', async () => {
    for (const p of ['/login', '/super/login']) { const c = (await fetch(site + p)).headers.get('content-security-policy'); const s = c.split('; ').find((x) => x.startsWith('script-src')); assert.ok(s && !/unsafe-inline|'unsafe-eval'/.test(s), p + ' ' + c); }
  });
  await t('hướng dẫn sử dụng: chỉ tài khoản Superadmin xem được trang và ảnh', async () => {
    const P = '/super/huong-dan/', ANH = P + 'ton-kho.fmcg.webp', get = (p, c) => fetch(site + p, { redirect: 'manual', headers: c ? { cookie: c } : {} });
    const mk = await post('/api/super/tenants', { code: 'HDAN', name: 'HDAN', ownerEmail: 'hdan@mau.vn', password: 'matkhau-123', mustChange: false }, { cookie }); assert.equal(mk.status, 201);
    const dn = (await post('/api/auth/login', { tenant: 'HDAN', email: 'hdan@mau.vn', password: 'matkhau-123' })).headers.get('set-cookie').split(';')[0];
    for (const c of [undefined, dn]) for (const p of [P, ANH, '/%73uper/huong-dan/', '//super/huong-dan/ton-kho.fmcg.webp']) { const r = await get(p, c); assert.notEqual(r.status, 200, p); assert.ok(!/hd-data/.test(await r.text()), p); }
    const tr = await get(P, cookie); assert.equal(tr.status, 200); assert.equal(tr.headers.get('cache-control'), 'no-store'); assert.match(await tr.text(), /id="hd-data"/);
    const im = await get(ANH, cookie); assert.equal(im.status, 200); assert.equal(im.headers.get('content-type'), 'image/webp'); assert.ok(!/public/.test(im.headers.get('cache-control') || ''), 'ảnh không được lưu ở bộ nhớ đệm chung: ' + im.headers.get('cache-control'));
  });
  await t('chỉnh sửa doanh nghiệp: thông tin, liên hệ, ngành cố định, trạng thái, mật khẩu, dữ liệu mẫu', async () => {
    const T = '/api/super/tenants', pw = 'matkhau-123', email = 'chu@sua.vn', H = (c) => ({ 'Content-Type': 'application/json', cookie: c });
    const mk = (industry, code) => post(T, { code, name: 'Công ty ' + code, industry, ownerEmail: email, password: pw, mustChange: false }, { cookie });
    assert.equal((await mk('la', 'SUA0')).status, 400); const { id } = await J(await mk('input', 'SUA'), 201);
    const patch = (b, c = cookie) => fetch(site + T + '/' + id, { method: 'PATCH', headers: H(c), body: JSON.stringify(b) }), get = async (c = cookie) => J(await fetch(site + T + '/' + id, { headers: { cookie: c } }));
    const dn = async (password = pw) => { const r = await post('/api/auth/login', { tenant: 'SUA', email, password }); return { s: r.status, c: (r.headers.get('set-cookie') || '').split(';')[0] }; };
    const me = (await dn()).c, state = async (c = me) => J(await post('/api/rpc/mi_get_state', {}, { cookie: c }));
    const info = { tax: '0312345678-001', phone: '028 3812 3456', address: '12 Lê Lợi, Buôn Ma Thuột', director: 'Trần Văn B' }, contact = { name: 'Lê Thị C', title: 'Kế toán', phone: '0901234567', email: 'c@sua.vn' };
    await J(await patch({ name: 'Công ty Mới', info, contact })); let d = await get(); assert.deepEqual(d.info, info); assert.deepEqual(d.contact, contact); assert.equal(d.industry, 'input'); assert.deepEqual(d.owners, [email]); assert.ok(!/pass|hash/i.test(JSON.stringify(d)));
    let S = await state(); assert.equal(S.state.settings.company, 'Công ty Mới'); assert.equal(S.state.settings.printInfo.tax, info.tax); assert.equal(S.state.audit[0].action, 'Superadmin sửa thông tin doanh nghiệp'); assert.ok(!JSON.stringify(S).includes(contact.phone), 'người liên hệ không lộ sang dữ liệu doanh nghiệp');
    const { rev } = S; await J(await patch({ info })); assert.equal((await state()).rev, rev, 'không đổi thì không ghi');
    for (const b of [{ info: { tax: '123' } }, { info: { phone: 'abc' } }, { info: [] }, { contact: { email: 'x' } }, { contact: { name: 'x'.repeat(200) } }, { industry: 'la' }, { status: 'x' }, { ownerEmail: email, ownerPassword: 'ngan' }]) assert.equal((await patch(b)).status, 400, JSON.stringify(b).slice(0, 60));
    assert.equal((await patch({ industry: 'fresh' })).status, 409); assert.equal((await patch({ info }, me)).status, 401);
    // doanh nghiệp tự đổi ngành cũng không được
    const put = (fn) => { const st = structuredClone(S.state); fn(st.settings); return post('/api/rpc/mi_put_state', { p_state: st, p_rev: S.rev }, { cookie: me }); };
    S = await state(); assert.equal((await put((x) => { x.bizType = 'fresh'; })).status, 400); await J(await put((x) => { delete x.bizType; })); assert.equal((await get()).industry, 'input');
    const mau = (sample) => post(T + '/' + id + '/sample', { sample, confirm: 'NAP-MAU' }, { cookie });
    assert.equal((await mau('durian-30d')).status, 400); await J(await mau('agri-input-30d')); assert.equal((await get()).info.tax, info.tax, 'nạp mẫu vẫn giữ mã số thuế');
    await J(await patch({ status: 'Suspended' })); assert.equal((await dn()).s, 403); assert.equal((await post('/api/rpc/mi_get_state', {}, { cookie: me })).status, 401);
    await J(await patch({ status: 'Active', ownerEmail: email, ownerPassword: 'matkhau-moi-9' })); assert.equal((await dn()).s, 401); assert.equal((await dn('matkhau-moi-9')).s, 200);
    // nhân sự Superadmin chỉ thấy phần được cấp quyền
    const nv = { name: 'Sửa', email: 'sua@congty.vn', password: 'tamthoi123', perms: ['export'], allTenants: false, tenants: [id] }, { id: sid } = await J(await post('/api/super/staff', nv, { cookie }));
    const c0 = (await post('/api/super/login', { email: nv.email, password: nv.password })).headers.get('set-cookie').split(';')[0], c1 = (await post('/api/super/password', { oldPassword: nv.password, newPassword: 'rieng12345' }, { cookie: c0 })).headers.get('set-cookie').split(';')[0];
    d = await get(c1); assert.ok(!d.info && !d.contact && !d.owners); for (const b of [{ info }, { contact }, { industry: 'input' }, { status: 'Suspended' }, { ownerEmail: email, ownerPassword: 'matkhau-moi-8' }]) assert.equal((await patch(b, c1)).status, 403, JSON.stringify(b).slice(0, 40));
    await J(await patch({ dataExport: true }, c1)); await J(await fetch(site + '/api/super/staff/' + sid, { method: 'DELETE', headers: { cookie } }));
  });
  await t('quyền xuất dữ liệu: mặc định tắt, Superadmin bật thì mới tải được', async () => {
    const mk = await post('/api/super/tenants', { code: 'XUAT', name: 'XUAT', ownerEmail: 'xuat@mau.vn', password: 'matkhau-123', mustChange: false }, { cookie }); assert.equal(mk.status, 201);
    const { id } = await mk.json();
    const me = (await post('/api/auth/login', { tenant: 'XUAT', email: 'xuat@mau.vn', password: 'matkhau-123' })).headers.get('set-cookie').split(';')[0];
    const can = async () => (await (await post('/api/rpc/mi_get_state', {}, { cookie: me })).json()).canExport;
    const patch = (body, c) => fetch(site + '/api/super/tenants/' + id, { method: 'PATCH', headers: { 'Content-Type': 'application/json', cookie: c }, body: JSON.stringify(body) });
    const snap = (await (await post('/api/versions', { label: 'thử' }, { cookie: me })).json()).id, down = () => fetch(site + '/api/versions/' + snap, { headers: { cookie: me } }), key = () => post('/api/apikeys', { name: 'thử' }, { cookie: me });
    assert.equal(await can(), false); assert.equal((await down()).status, 403); assert.equal((await key()).status, 403);
    assert.equal((await patch({ dataExport: true }, me)).status, 401, 'doanh nghiệp không tự bật được'); assert.equal((await patch({ dataExport: 'on' }, cookie)).status, 400);
    assert.equal((await patch({ dataExport: true }, cookie)).status, 200); assert.equal(await can(), true); assert.equal((await down()).status, 200);
    const made = await key(); assert.equal(made.status, 201); const { key: secret, item } = await made.json();
    assert.equal((await patch({ dataExport: false }, cookie)).status, 200); assert.equal(await can(), false); assert.equal((await down()).status, 403);
    assert.equal((await fetch(site + '/api/apikeys/' + item.id, { method: 'PATCH', headers: { 'Content-Type': 'application/json', cookie: me }, body: '{"scopes":["finance:read"]}' })).status, 403);
    assert.equal((await fetch(site + '/api/v1/stock', { headers: { authorization: 'Bearer ' + secret } })).status, 200, 'key đã cấp vẫn chạy');
    assert.equal((await post('/api/apikeys/' + item.id + '/revoke', {}, { cookie: me })).status, 200);
    const via = (await post('/api/super/tenants/' + id + '/enter', {}, { cookie })).headers.get('set-cookie').split(';')[0];
    assert.equal((await fetch(site + '/api/versions/' + snap, { headers: { cookie: via } })).status, 200, 'Superadmin luôn xuất được');
  });
  await t('thiết lập thông báo theo tài khoản, bản tổng hợp cuối ngày gửi một lần, người ngoài không lấy được dữ liệu', async () => {
    const pw = 'matkhau-123', { id } = await J(await post('/api/super/tenants', { code: 'NHAC', name: 'Nhắc', industry: 'fresh', ownerEmail: 'chu@nhac.vn', password: pw, mustChange: false }, { cookie }), 201);
    await J(await post('/api/super/tenants/' + id + '/sample', { sample: 'durian-30d', confirm: 'NAP-MAU' }, { cookie }));
    const c = (await post('/api/auth/login', { tenant: 'NHAC', email: 'chu@nhac.vn', password: pw })).headers.get('set-cookie').split(';')[0], get = async (p) => J(await fetch(site + p, { headers: { cookie: c } })), P = '/api/push/';
    for (const p of ['settings', 'digest', 'team']) assert.equal((await fetch(site + P + p)).status, 401, p);
    const a = await get(P + 'settings'); assert.equal(a.prefs.digest.on, true); assert.ok(a.topics.length >= 6); assert.ok(!a.topics.some((x) => x.k === 'sx'));
    const b = await J(await post(P + 'settings', { off: ['tien', 'la'], quiet: { on: true, from: 22, to: 5 }, digest: { on: true, hour: 0 }, tid: 1 }, { cookie: c })); assert.deepEqual(b.prefs, { off: ['tien'], quiet: { on: true, from: 22, to: 5 }, digest: { on: true, hour: 0 } }); assert.deepEqual((await get(P + 'settings')).prefs, b.prefs);
    const g = await get(P + 'digest'); assert.ok(g.today.length + g.todo.length > 0);
    const D = async () => (await get('/api/notify?since=0')).items.filter((x) => x.event === 'digest'); await until('bản tổng hợp', async () => (await D()).length);
    await D(); await wait(300); assert.equal((await D()).length, 1); assert.match((await D())[0].title, /^Tổng hợp \d\d\/\d\d/);
    assert.equal((await post(P + 'check', {}, { cookie: c })).status, 200); assert.deepEqual((await get(P + 'team')).people.map((x) => [x.role, x.count, x.at]), [['Chủ sở hữu', 0, null]]);
    for (const h of [{}, { Authorization: 'Bearer a.b.c' }]) assert.equal((await fetch(site + '/api/tin-thue', { method: 'PUT', headers: h, body: '{"id":"vb","pages":{}}' })).status, 401); // chỉ lịch GitHub của kho mã này gửi được tin
    const tt = await (await fetch(site + '/api/tin-thue')).json(); assert.equal(tt.sources.length, 3); assert.ok(tt.sources.every((x) => /^https:\/\/[a-z]+\.chinhphu\.vn\//.test(x.home))); assert.deepEqual(Object.keys(tt).sort(), ['due', 'items', 'next', 'slot', 'sources', 'topics'], 'chỉ trả tin công khai');
    const h = await post('/api/digest', {}); assert.equal(h.status, 200); assert.deepEqual(await h.json(), { more: false }); assert.equal((await fetch(site + '/api/digest')).status, 405);
    const via = (await post('/api/super/tenants/' + id + '/enter', {}, { cookie })).headers.get('set-cookie').split(';')[0]; assert.equal((await fetch(site + P + 'settings', { headers: { cookie: via } })).status, 403, 'Superadmin vào nhanh không đổi thiết lập của khách');
  });
  await t('nhân sự Superadmin: chỉ làm được việc và doanh nghiệp được giao, Owner không bị ai đụng tới', async () => {
    const call = async (method, p, c, body) => { const r = await fetch(site + p, { method, headers: { cookie: c, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body), redirect: 'manual' }); return { s: r.status, r, j: await r.clone().json().catch(() => null) }; };
    const S = '/api/super/staff', T = '/api/super/tenants', base = { name: 'Lan', email: 'lan@congty.vn', password: 'tamthoi123', perms: ['enter', 'edit'], allTenants: false };
    const list = (await call('GET', T, cookie)).j.tenants, [x, y] = list.filter((t) => t.owners); const { password: _, ...rights } = base;
    assert.equal((await call('POST', S, cookie, { ...base, tenants: [] })).s, 400); assert.equal((await call('POST', S, cookie, { ...base, tenants: [x.id], perms: ['owner'] })).s, 400);
    const { s: made, j: { id: sid } } = await call('POST', S, cookie, { ...base, tenants: [x.id] }); assert.equal(made, 201); assert.equal((await call('POST', S, cookie, { ...base, tenants: [x.id] })).s, 409);
    const login = async (password) => { const r = await post('/api/super/login', { email: base.email, password }); assert.equal(r.status, 200); return r.headers.get('set-cookie').split(';')[0]; };
    let c = await login('tamthoi123'); assert.equal((await call('GET', T, c)).j.code, 'MUST_CHANGE');
    const ch = await post('/api/super/password', { oldPassword: 'tamthoi123', newPassword: 'rieng12345' }, { cookie: c }); assert.equal(ch.status, 200); c = ch.headers.get('set-cookie').split(';')[0];
    assert.deepEqual((await call('GET', T, c)).j.tenants.map((t) => t.id), [x.id]);
    for (const [m, p, b, want] of [['PATCH', T + '/' + x.id, { note: 'được' }, 200], ['PATCH', T + '/' + y.id, { note: 'x' }, 404], ['PATCH', T + '/' + x.id, { dataExport: true }, 403], ['PATCH', T + '/' + x.id, { ownerEmail: 'a@b.vn', ownerPassword: 'matkhau-123' }, 403],
      ['POST', T, { code: 'LAU' }, 403], ['POST', T + '/' + x.id + '/sample', { sample: 'durian-30d', confirm: 'NAP-MAU' }, 403], ['POST', T + '/' + y.id + '/enter', {}, 404],
      ['GET', S, null, 403], ['POST', S, base, 403], ['PATCH', S + '/' + sid, { ...base, perms: ['create'], tenants: [] }, 403], ['GET', '/api/super/system', null, 403], ['GET', '/api/super/logs', null, 403], ['GET', '/api/super/push', null, 403], ['GET', '/api/super/quy-trinh', null, 403], ['GET', '/super/staff/', null, 302], ['GET', '/super/roadmap/', null, 302], ['GET', '/super/huong-dan/', null, 200]]) assert.equal((await call(m, p, c, b)).s, want, m + ' ' + p + ' ' + JSON.stringify(b));
    assert.ok(!SECRET.test(await (await guide({ headers: { cookie: c } })).text()), 'không có quyền quy trình thì không xem được');
    const enter = async () => (await call('POST', T + '/' + x.id + '/enter', c, {})).r.headers.get('set-cookie').split(';')[0], state = (k) => call('POST', '/api/rpc/mi_get_state', k, {});
    let via = await enter(); const st = await state(via); assert.equal(st.s, 200); assert.equal(st.j.canExport, false, 'nhân sự không có quyền xuất');
    assert.equal((await call('PATCH', S + '/' + sid, cookie, { ...rights, perms: ['edit'], tenants: [x.id] })).s, 200); assert.equal((await state(via)).s, 401, 'rút quyền vào: phiên đang mở dừng ngay');
    assert.equal((await call('PATCH', S + '/' + sid, cookie, { ...rights, perms: ['enter', 'create'], tenants: [x.id] })).s, 200); via = await enter();
    assert.equal((await call('POST', T, c, { code: 'LANTAO', name: 'Lan tạo', ownerEmail: 'l@mau.vn', password: 'matkhau-123' })).s, 201); assert.deepEqual((await call('GET', T, c)).j.tenants.map((t) => t.code).sort(), [x.code, 'LANTAO'].sort());
    const D = (await call('GET', S, cookie)).j, owner = D.accounts.find((a) => a.is_owner); assert.equal(owner.email, 'chu@congty.vn'); assert.ok(!JSON.stringify(D).includes('pass_hash')); assert.ok(D.log.some((l) => l.actor === 'super:' + base.email && l.code === 'LANTAO'));
    for (const [m, b] of [['PATCH', { status: 'Locked' }], ['PATCH', { password: 'matkhau-999' }], ['PATCH', { ...rights, tenants: [x.id] }], ['DELETE']]) assert.equal((await call(m, S + '/' + owner.id, cookie, b)).s, 403);
    assert.equal((await call('PATCH', S + '/' + sid, cookie, { status: 'Locked' })).s, 200); assert.equal((await call('GET', T, c)).s, 401); assert.equal((await state(via)).s, 401); assert.equal((await post('/api/super/login', { email: base.email, password: 'rieng12345' })).status, 403);
    assert.equal((await call('DELETE', S + '/' + sid, cookie)).s, 200); assert.equal((await call('GET', S, cookie)).j.accounts.length, 1);
  });
  console.log(n + ' kiểm tra đạt');
} catch (e) { failed = true; console.error(e); console.error('--- log máy chủ ---\n' + log.slice(-4000)); }
finally {
  if (app && app.exitCode === null) { const gone = new Promise((ok) => app.once('exit', ok)); try { process.kill(-app.pid, 'SIGTERM'); } catch { /* đã dừng */ } await Promise.race([gone, wait(5000)]); }
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(failed ? 1 : 0);
