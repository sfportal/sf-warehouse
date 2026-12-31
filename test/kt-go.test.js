// Luồng ngắn nhất của cổng kế toán, chạy được cả khi đã gỡ một phần. scripts/ke-toan/thu-go.mjs dùng bài này để thử gỡ.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { moiTruong } from './kt-moi-truong.js';
import { PHAN } from '../functions/_lib/ketoan/index.js';
const co = new Set(PHAN.map((p) => p.key)); let T, own, A, chu, firm, link;
const call = async (code, m, p, cookie, body) => { const r = await T.app(m, p, { cookie, body }); assert.equal(r.status, code, p + ' ' + JSON.stringify(r.body || '').slice(0, 300)); return r.body; };
const S = (m, p, b, code = 200) => call(code, m, '/api/super/ke-toan/' + p, own.cookie, b), K = (m, p, b, code = 200) => call(code, m, '/api/ke-toan/' + p, firm, b), D = (m, p, b, code = 200) => call(code, m, '/api/kt/' + p, chu, b);
before(async () => { T = await moiTruong(); own = await T.sup('chu@sf.vn', { owner: 1 }); A = await T.tenant('MPA', 'Mô Phỏng A'); await T.pack(A); chu = await T.user(A); });
test('tạo liên kết, gửi, trả lại, trả lời, đã soát', async () => {
  const f = (await S('POST', 'don-vi', { name: 'KT', code: 'KTGO', noAudit: true })).id; await S('POST', 'tai-khoan', { firm_id: f, email: 'k@kt.vn', name: 'K', password: 'tamthoi123' });
  firm = (await T.app('POST', '/api/ke-toan/login', { body: { code: 'ktgo', email: 'k@kt.vn', password: 'tamthoi123' } })).cookie; await K('POST', 'mat-khau', { current: 'tamthoi123', next: 'matkhaumoi1' });
  link = (await S('POST', 'lien-ket', { firm_id: f, tenant_id: A, agreed: true, consent: true, auto_send: true, from_date: '2026-12-01', sla_h: 8, urgent_h: 4, ...(co.has('phi') && { terms: { price_dom: 30000, price_exp: 150000, cap: '', com_kind: 'pt', com_rate: 10, com_min: 3000 } }) })).id;
  await S('POST', 'cong-tac', { tenants: [A], preset: 'thu' }); const L = (await K('GET', 'viec')).items; assert.equal(L.length, 20);
  let x = await K('GET', 'bo/' + L[0].id); await K('POST', 'tra', { id: x.bo.id, v: x.bo.v, notes: [{ level: 'phai', body: 'Nhờ xem lại' }] });
  const n = (await D('GET', 'soat')).notes; assert.equal(n.length, 1); assert.equal((await D('POST', 'xu-ly', { id: n[0].id, reply: 'Đã sửa' })).back, true);
  x = await K('GET', 'bo/' + L[0].id); await K('POST', 'xong', { id: x.bo.id, v: x.bo.v, hash: x.bo.hash, confirm: true }); assert.equal((await K('GET', 'viec?tt=da_soat')).items.length, 1); await S('GET', 'tong');
});
test('phần còn giữ thì chạy, phần đã gỡ thì trả lời không có', async () => {
  const need = (k) => (co.has(k) ? 200 : 404);
  await D('GET', 'phi', null, need('phi')); await K('GET', 'phi', null, need('phi')); await S('GET', 'phi', null, need('phi')); await D('GET', 'goi', null, need('goi')); await S('GET', 'goi', null, need('goi'));
  await D('GET', 'doi-soat', null, need('doisoat')); await K('GET', 'doi-soat', null, need('doisoat')); if (!co.has('vao')) await S('POST', 'vao', { firm_id: 1 }, 404);
  await D('GET', 'yeu-cau', null, need('yeucau')); await K('GET', 'yeu-cau', null, need('yeucau')); await S('GET', 'yeu-cau', null, need('yeucau')); await S('GET', 'ban-giao', null, need('tep')); if (!co.has('tep')) await D('GET', 'ban-giao', null, 404);
});
test('tắt công tắc: doanh nghiệp như bản cũ, đơn vị kế toán không còn thấy bộ nào', async () => {
  await S('POST', 'cong-tac', { tenants: [A], preset: 'giu' }); assert.equal((await D('GET', 'toi')).link, null); assert.equal((await K('GET', 'viec')).items.length, 0); await S('POST', 'lien-ket-trang-thai', { id: link, status: 'Ended' });
});
