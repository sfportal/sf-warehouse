import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { SOURCES, TOPICS, deliver, kindOf, link, mergeAll, mergeOne, newsFor, nextSlot, parseArticles, parseGazette, parseTable, plain, refresh, slotOf, topicsOf } from '../functions/_lib/tin-thue.js';
import { fromWorkflow } from '../functions/_lib/github-oidc.js';

const VB = 'vanban.chinhphu.vn', CS = 'xaydungchinhsach.chinhphu.vn', CB = 'congbao.chinhphu.vn';
const row = (no, d, t, id) => `<tr><td><a href='/?pageid=27160&docid=${id}&classid=1'><span class="code">${no}</span> <span>${d}</span></a></td><td><span>${d}</span></td><td><a href='/?pageid=27160&docid=${id}&classid=1'><span>${t}</span></a><div>${d}</div><a href="https://datafiles.chinhphu.vn/a.pdf">Tài liệu đính kèm</a></td></tr>`;
const table = (...r) => '<table><tr><th>Số</th></tr>' + r.join('') + '</table>';
const art = (t, day, slug = 'bai') => `<a href="/${slug}-119${day}093034093.htm" title="${t}"><img></a><h3><a href="/${slug}-119${day}093034093.htm">${t.slice(0, 20)}</a></h3>`;

test('bảng văn bản: số, ngày, trích yếu, liên kết; tên ngắn và chữ Kirin lẫn trong số', () => {
  const L = parseTable(table(row('441/2026/NĐ-CР', '14/12/2026', 'Sửa đổi Luật Thuế thu nhập doanh nghiệp', 5), row('60/2026/QH16', '21/11/2026', 'Luật Đấu thầu', 6)), 'https://' + VB + '/he-thong-van-ban', VB);
  assert.deepEqual(L, [{ no: '441/2026/NĐ-CP', t: 'Sửa đổi Luật Thuế thu nhập doanh nghiệp', u: `https://${VB}/?pageid=27160&docid=5&classid=1`, d: '2026-12-14', eff: '' }, { no: '60/2026/QH16', t: 'Luật Đấu thầu', u: `https://${VB}/?pageid=27160&docid=6&classid=1`, d: '2026-11-21', eff: '' }]);
});
test('bài viết lấy ngày từ địa chỉ, công báo lấy cả ngày hiệu lực', () => {
  assert.deepEqual(parseArticles(art('Kết thúc chính sách giảm 2% thuế GTGT', '261228') + art('Ngày sai không nhận tin này', '261340', 'sai'), 'https://' + CS + '/thue.html', CS).map((x) => [x.t, x.d]), [['Kết thúc chính sách giảm 2% thuế GTGT', '2026-12-28']]);
  const g = (n, a, b) => `<div><a href="/van-ban/thong-tu-so-${n}-2026-tt-btc-47${n}.htm">Thông tư số ${n}/2026/TT-BTC về thủ tục hải quan</a><p>Ngày ban hành: ${a}</p><p>Ngày hiệu lực: ${b}</p><p>Ngày hết hiệu lực:</p></div>`;
  assert.deepEqual(parseGazette(g(176, '10/12/2026', '01/03/2027') + g(177, '11/12/2026', ''), 'https://' + CB + '/x', CB).map((x) => [x.no, x.d, x.eff]), [['176/2026/TT-BTC', '2026-12-10', '2027-03-01'], ['177/2026/TT-BTC', '2026-12-11', '']]);
});
test('nội dung tải về là dữ liệu ngoài: chỉ lấy chữ, chỉ nhận liên kết https đúng tên miền', () => {
  for (const h of ['javascript:alert(1)', 'https://evil.vn/?docid=1', '//evil.vn/a', `https://${VB}.evil.vn/`, `https://a@${VB}/`, `https://${VB}:8443/`, 'data:text/html,x']) assert.equal(link(h, `https://${VB}/`, VB), '', h);
  assert.equal(link(`http://${VB}/?docid=1&amp;x=2#a`, `https://${VB}/`, VB), `https://${VB}/?docid=1&x=2`);
  assert.equal(plain('<b>Thuế &amp; phí</b><script>\u202e&#8211; &#x110;&#0;'), 'Thuế & phí – Đ&#0;'); assert.equal(plain('&constructor; &#99999999;'), '&constructor; &#99999999;');
  assert.deepEqual(parseTable('<script>' + row('1/2026/NĐ-CP', '01/12/2026', 'Thuế', 1) + '</script>', `https://${VB}/`, VB), []);
});
test('lọc: giữ tin liên quan, bỏ lĩnh vực khác, dự thảo được đánh dấu', () => {
  assert.deepEqual(topicsOf('Chi tiết các mức phạt vi phạm quy định về lập hóa đơn'), ['hoadon', 'phat']); assert.deepEqual(topicsOf('Ưu đãi thuế nhập khẩu để lắp ráp xe ô tô'), []); assert.deepEqual(topicsOf('Xử phạt vi phạm hành chính về hàng không'), []);
  assert.deepEqual(topicsOf('Sửa Luật Thuế thu nhập doanh nghiệp, Luật Thuế sử dụng đất phi nông nghiệp'), ['tndn']); assert.deepEqual(topicsOf('Dịch vụ cho thuê kho'), []); assert.deepEqual(topicsOf('Khẩn trương hoàn thuế cho doanh nghiệp'), []);
  assert.equal(kindOf('Dự thảo Nghị định về giảm thuế'), 'duthao'); assert.equal(kindOf('Văn bản hợp nhất 73/2026/VBHN-TT-BTC'), 'hopnhat'); assert.equal(kindOf('Nghị định về giảm thuế'), '');
  for (const t of TOPICS) { assert.ok(t.act && t.note && t.for.length && !!t.go === !!t.gl, t.id); assert.doesNotMatch(t.act + t.note, /—|→|undefined/); }
});
test('gộp: không nhân đôi, giữ ngày thấy lần đầu, bỏ tin quá cũ, một văn bản hai nơi là một mục', () => {
  const x = (o) => ({ no: '', t: 'Thuế giá trị gia tăng', u: 'https://a/1', d: '2026-12-20', eff: '', ...o });
  const a = mergeOne([], [x(), x({ u: 'https://a/2', d: '2026-07-01' }), x({ u: 'https://a/3', t: 'Luật Trẻ em' })], '2026-12-29'); assert.deepEqual(a.map((i) => [i.u, i.seen]), [['https://a/1', '2026-12-20']], 'lần đọc đầu không báo mới cả loạt');
  const b = mergeOne(a, [x({ t: 'Thuế giá trị gia tăng (sửa tên)' }), x({ u: 'https://a/4', d: '2026-12-30' })], '2026-12-31'); assert.deepEqual(b.map((i) => [i.u, i.seen, i.t.length > 25]), [['https://a/4', '2026-12-31', false], ['https://a/1', '2026-12-20', true]]);
  const m = mergeAll({ vb: [x({ no: '9/2026/TT-BTC' })], cs: [x({ no: '9/2026/TT-BTC', u: 'https://c/1' })], cb: [x({ no: '9/2026/tt-btc', u: 'https://b/1', eff: '2027-02-01' })] }); assert.deepEqual(m.map((i) => [i.src, i.eff]), [['vb', '2027-02-01'], ['cs', '']]);
});
test('lịch: thứ Ba, Năm, Bảy từ 6 giờ sáng giờ Việt Nam', () => {
  const at = (s) => slotOf(Date.parse(s + '+07:00'));
  assert.equal(at('2026-12-29T05:59:00'), '2026-12-26'); assert.equal(at('2026-12-29T06:00:00'), '2026-12-29'); assert.equal(at('2026-12-30T23:00:00'), '2026-12-29'); assert.equal(at('2026-12-31T06:01:00'), '2026-12-31'); assert.equal(at('2027-01-03T12:00:00'), '2027-01-02');
  assert.deepEqual(['2026-12-29', '2026-12-31', '2027-01-02'].map(nextSlot), ['2026-12-31', '2027-01-02', '2027-01-05']);
});

function d1() { const db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE tenant_integrations (tenant_id INTEGER NOT NULL, kind TEXT NOT NULL, base_url TEXT, api_key TEXT, config TEXT, updated_by TEXT, updated_at TEXT, PRIMARY KEY (tenant_id, kind))');
  const w = (q, v = []) => ({ bind: (...a) => w(q, a), first: async () => db.prepare(q).get(...v) || null, all: async () => ({ results: db.prepare(q).all(...v) }), run: async () => ({ meta: { changes: Number(db.prepare(q).run(...v).changes) } }) }); return { raw: db, prepare: (q) => w(q) }; }
const site = (down = []) => { const calls = []; const get = async (u) => { const h = new URL(u).hostname; calls.push(h); if (down.includes(h)) return new Response('Request Rejected', { status: 403 });
  return new Response(h === VB ? table(row('9/2026/TT-BTC', '28/12/2026', 'Hướng dẫn khai thuế', 9)) : h === CS ? art('Quy định mới về hóa đơn điện tử', '261227') : '<a href="/van-ban/thong-tu-so-8-1.htm">Thông tư số 8/2026/TT-BTC về kế toán</a> 26/12/2026 01/02/2027'); }; return { get, calls }; };
const all = async (db, o) => { let n = 0; while (await refresh(db, o)) assert.ok(++n < 5); };

const VBS = SOURCES[0], CSS = SOURCES[1], CBS = SOURCES[2], vn = (x) => Date.parse(x + '+07:00');
const pagesOf = async (s, get) => Object.fromEntries(await Promise.all(s.urls.map(async (u) => [u, await (await get(u)).text()])));

test('máy chủ chỉ tự đọc nguồn không cần đọc hộ; đủ kỳ thì thôi, gọi thừa không tải thêm', async () => {
  const db = d1(), s = site(), now = vn('2026-12-29T07:00:00'), n1 = CSS.urls.length; assert.equal((await newsFor(db, now)).due, true);
  await all(db, { now, get: s.get }); assert.deepEqual([...new Set(s.calls)], [CS]); assert.equal(s.calls.length, n1); assert.equal((await newsFor(db, now)).due, false);
  for (const x of [VBS, CBS]) assert.deepEqual(await deliver(db, x.id, await pagesOf(x, site().get), now), { id: x.id, read: x.urls.length, err: '' });
  const n = await newsFor(db, now); assert.equal(n.items.length, 3); assert.deepEqual(n.sources.map((x) => [x.err, !!x.at]), [['', true], ['', true], ['', true]]); assert.ok(!JSON.stringify(n.topics).includes('"re"'));
  await all(db, { now: now + 30 * 36e5, get: s.get }); assert.equal(s.calls.length, n1, 'thứ Tư chưa tới kỳ'); await all(db, { now: now + 48 * 36e5, get: s.get }); assert.equal(s.calls.length, n1 * 2);
});
test('một nguồn lỗi: giữ tin cũ, nói rõ lý do, mỗi giờ thử lại một lượt', async () => {
  const db = d1(), t0 = vn('2026-12-29T07:00:00'); await all(db, { now: t0, get: site().get });
  const t1 = t0 + 48 * 36e5, bad = site([CS]); await all(db, { now: t1, get: bad.get }); let n = await newsFor(db, t1); assert.equal(n.due, true); assert.equal(n.items.length, 1, 'tin cũ còn nguyên'); assert.equal(n.sources[1].err, 'Trang trả mã 403');
  const k = bad.calls.length; await all(db, { now: t1 + 6e4, get: bad.get }); assert.equal(bad.calls.length, k, 'trong cùng giờ không gọi lại');
  await all(db, { now: t1 + 36e5, get: site().get }); n = await newsFor(db, t1 + 36e5); assert.equal(n.due, false); assert.equal(n.sources[1].err, '');
});
test('tin gửi hộ: trang thiếu thì giữ tin cũ và thử lại, địa chỉ lạ và dạng sai không nhận', async () => {
  const db = d1(), t0 = vn('2026-12-29T07:20:00'), t1 = vn('2026-12-31T07:20:00'), full = await pagesOf(VBS, site().get); await deliver(db, 'vb', full, t0);
  assert.equal((await deliver(db, 'vb', Object.fromEntries(VBS.urls.map((u) => [u, null])), t1)).err, 'Trang không trả lời'); let n = await newsFor(db, t1); assert.equal(n.items.length, 1); assert.equal(n.sources[0].err, 'Trang không trả lời'); assert.ok(n.sources[0].at < '2026-12-30');
  await deliver(db, 'vb', full, t1 + 36e5); await deliver(db, 'vb', {}, t1 + 72e5); assert.equal((await newsFor(db, t1 + 72e5)).sources[0].err, '', 'đã đủ kỳ thì lượt sau hỏng cũng không báo lỗi');
  const d2 = d1(); await deliver(d2, 'cb', { 'https://evil.vn/': '<a href="/van-ban/x-1.htm">Thông tư số 8/2026/TT-BTC về kế toán</a> 26/12/2026' }, t0); assert.equal((await newsFor(d2, t0)).items.length, 0);
  for (const [id, p] of [['zz', {}], ['__proto__', {}], ['vb', null], ['vb', 'x'], [undefined, undefined]]) assert.equal(await deliver(d2, id, p, t0), null);
});
test('trang đổi cách trình bày, chuyển hướng lạ, mất mạng, bảng chưa có: không hỏng ứng dụng', async () => {
  const now = vn('2026-12-29T07:00:00'), err = async (get) => { const db = d1(); await all(db, { now, get }); return (await newsFor(db, now)).sources[1].err; };
  assert.match(await err(async () => new Response('<html>khác</html>')), /đổi cách trình bày/);
  assert.equal(await err(async () => { throw new TypeError('fetch failed /etc/secret'); }), 'Không kết nối được');
  assert.equal(await err(async () => Object.defineProperty(new Response('x'), 'url', { value: 'https://evil.vn/' })), 'Trang chuyển sang địa chỉ khác');
  const db = d1(); db.raw.exec("INSERT INTO tenant_integrations (tenant_id, kind, config) VALUES (0, 'tin-thue:vb', '{hỏng')"); assert.equal((await newsFor(db, now)).items.length, 0);
});

test('chỉ nhận tin gửi từ đúng lịch GitHub của kho mã này, chữ ký phải thật', async () => {
  const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, pair = () => crypto.subtle.generateKey({ ...alg, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify']);
  const real = await pair(), fake = await pair(), jwk = { ...(await crypto.subtle.exportKey('jwk', real.publicKey)), kid: 'k1' }, b64 = (x) => Buffer.from(x).toString('base64url'), now = vn('2026-12-29T07:20:00'), t = now / 1000, aud = 'https://app/api';
  const good = { iss: 'https://token.actions.githubusercontent.com', aud, repository_id: '1475287826', ref: 'refs/heads/main', workflow_ref: 'sfportal/sf-warehouse/.github/workflows/tin-thue.yml@refs/heads/main', event_name: 'schedule', nbf: t - 10, exp: t + 300 };
  let hits = 0; const get = async () => { hits++; return Response.json({ keys: [jwk] }); };
  const ask = async (claims = {}, { key = real, head = {}, cut } = {}) => { const m = b64(JSON.stringify({ alg: 'RS256', kid: 'k1', ...head })) + '.' + b64(JSON.stringify({ ...good, ...claims })); const sig = b64(new Uint8Array(await crypto.subtle.sign(alg, key.privateKey, Buffer.from(m))));
    return fromWorkflow(new Request('https://app/', { headers: { Authorization: 'Bearer ' + m + '.' + (cut ? '' : sig) } }), { aud, workflow: 'tin-thue.yml', now, get }); };
  assert.equal(await ask(), true); assert.equal(await ask({ event_name: 'workflow_dispatch' }), true); hits = 0;
  for (const c of [{ iss: 'https://evil' }, { aud: 'khác' }, { repository_id: '1' }, { ref: 'refs/heads/x' }, { workflow_ref: 'sfportal/sf-warehouse/.github/workflows/x.yml@refs/heads/main' }, { event_name: 'pull_request' }, { exp: t - 1 }, { nbf: t + 600 }, { exp: undefined }]) assert.equal(await ask(c), false, JSON.stringify(c));
  assert.equal(await ask({}, { head: { alg: 'none' } }), false); assert.equal(await ask({}, { cut: true }), false); assert.equal(hits, 0, 'sai nội dung thì khỏi tải khóa');
  assert.equal(await ask({}, { key: fake }), false, 'ký bằng khóa khác'); assert.equal(await ask({}, { head: { kid: 'k2' } }), false);
  for (const h of [{}, { Authorization: 'Bearer x' }, { Authorization: 'Bearer a.b.c' }]) assert.equal(await fromWorkflow(new Request('https://app/', { headers: h }), { aud, workflow: 'tin-thue.yml', now, get }), false);
});
