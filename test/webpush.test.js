import test from 'node:test';
import assert from 'node:assert/strict';
import { b64u, unb64u, encryptPayload, generateVapid, vapidHeader, validSubscription, sendPush } from '../functions/_lib/webpush.js';
import { eventsFor, payloadFor } from '../functions/_lib/push.js';

const enc = new TextEncoder();
// Ví dụ trong RFC 8291, mục 5 và Phụ lục A.
const RFC = {
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  asPub: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', asPriv: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  out: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

test('mã hóa đúng ví dụ RFC 8291', async () => {
  const pub = unb64u(RFC.asPub), jwk = { kty: 'EC', crv: 'P-256', x: b64u(pub.slice(1, 33)), y: b64u(pub.slice(33)) }, ec = { name: 'ECDH', namedCurve: 'P-256' };
  const pair = { publicKey: await crypto.subtle.importKey('jwk', jwk, ec, true, []), privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: RFC.asPriv }, ec, true, ['deriveBits']) };
  assert.equal(b64u(await encryptPayload(RFC, 'When I grow up, I want to be a watermelon', { pair, salt: unb64u(RFC.salt) })), RFC.out);
});

test('chữ ký VAPID kiểm được bằng khóa công khai, đúng máy chủ đích', async () => {
  const v = await generateVapid(), h = await vapidHeader('https://web.push.apple.com/abc', v, 'https://example.com');
  const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(h);
  const key = await crypto.subtle.importKey('raw', unb64u(m[4]), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64u(m[3]), enc.encode(m[1] + '.' + m[2])));
  const c = JSON.parse(new TextDecoder().decode(unb64u(m[2])));
  assert.equal(c.aud, 'https://web.push.apple.com');
  assert.ok(c.exp - Date.now() / 1000 < 86400);
});

test('chỉ nhận địa chỉ của máy chủ đẩy thật', () => {
  const keys = { p256dh: RFC.p256dh, auth: RFC.auth };
  assert.ok(validSubscription({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys }));
  assert.ok(validSubscription({ endpoint: 'https://web.push.apple.com/x', keys }));
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://evil.com/x', 'https://fcm.googleapis.com.evil.com/x', 'https://evilpush.apple.com/x', 'https://127.0.0.1/x', 'x']) assert.ok(!validSubscription({ endpoint, keys }), endpoint);
  assert.ok(!validSubscription({ endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'AA', auth: 'AA' } }));
});

test('gửi kèm đủ header', async () => {
  let got; const v = await generateVapid();
  const r = await sendPush({ endpoint: 'https://fcm.googleapis.com/fcm/send/x', ...RFC }, { title: 'a' }, v, 'https://example.com', async (u, o) => { got = o; return new Response(null, { status: 201 }); });
  assert.equal(r.status, 201);
  assert.equal(got.headers['Content-Encoding'], 'aes128gcm');
  assert.equal(got.headers.Urgency, 'high');
});

const state = {
  roles: { 'Quản lý': { perms: ['approve'] }, 'Kế toán': { perms: ['post', 'approve'] }, 'Hiện trường': { perms: ['field', 'create_receipt'] } },
  users: [{ id: 'U1', name: 'Lan', role: 'Quản lý', status: 'Active' }, { id: 'U2', name: 'Tám', role: 'Hiện trường', status: 'Active' }, { id: 'U3', name: 'Bình', role: 'Hiện trường', status: 'Active' }, { id: 'U4', name: 'Cũ', role: 'Kế toán', status: 'Locked' }],
};
const ev = (o) => ({ event: 'submitted', title: 't', body: 'b', doc_kind: 'receipts', doc_id: 'R1', perm: null, to_name: null, ...o });
const got = (events, who, user_id, is_owner = 0) => eventsFor(events, { id: who }, { user_id, is_owner }, state).length;

test('đúng người nhận: người duyệt nhận phiếu mới, người lập nhận kết quả', () => {
  const sent = [ev({ perm: 'approve,post' })];
  assert.equal(got(sent, 'U2', 'U1'), 1);
  assert.equal(got(sent, 'U2', 'U2'), 0, 'người thao tác không tự nhận');
  assert.equal(got(sent, 'U2', 'U3'), 0, 'nhân viên khác không nhận');
  assert.equal(got(sent, 'U2', 'U4'), 0, 'nhân sự đã khóa không nhận');
  assert.equal(got(sent, 'U2', 'OWNER', 1), 1, 'chủ doanh nghiệp nhận');
  const back = [ev({ event: 'returned', to_name: 'Tám' })];
  assert.equal(got(back, 'U1', 'U2'), 1);
  assert.equal(got(back, 'U1', 'U3'), 0);
});

test('nhiều sự kiện gộp một thông báo, một sự kiện mở thẳng phiếu', () => {
  assert.equal(payloadFor([ev({})]).url, '/?open=receipts%2FR1');
  assert.match(payloadFor([ev({}), ev({ doc_id: 'R2' })]).title, /^2 thông báo/);
});
