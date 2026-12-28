// Quy tắc máy chủ: không cấp quyền cao hơn mình, trạng thái chứng từ hợp lệ.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { covers, rightsProblem, statusProblem } from '../functions/_lib/guard.js';
import { industryProblem, setIndustry } from '../functions/_lib/industry.js';

const base = () => ({ roles: { QT: { perms: ['*'] }, CH: { perms: ['settings', 'approve'] }, KT: { perms: ['post'] }, QL: { perms: ['approve'] } },
  users: [{ id: 'U1', name: 'A', role: 'QT', status: 'Active' }, { id: 'U2', name: 'B', role: 'CH', status: 'Active' }, { id: 'U3', name: 'C', role: 'QL', status: 'Active' }], docs: { receipts: [{ id: 'D1', status: 'DRAFT' }, { id: 'D0', status: 'LEGACY' }] } });
const change = (fn) => { const n = base(); fn(n); return n; };
const CH = ['settings', 'approve'];

test('covers: * bao mọi quyền, còn lại phải có đủ', () => {
  assert.ok(covers(['*'], ['post', '*'])); assert.ok(covers(CH, ['approve'])); assert.ok(!covers(CH, ['post'])); assert.ok(!covers(CH, ['*'])); assert.ok(covers([], []));
});
test('quyền Cấu hình không tự nâng quyền, không đụng người và vai trò cao hơn', () => {
  const bad = { 'tự thêm *': (n) => n.roles.CH.perms.push('*'), 'tự thêm post': (n) => n.roles.CH.perms.push('post'), 'tự gán vai trò cao': (n) => { n.users[1].role = 'QT'; },
    'sửa vai trò cao': (n) => { n.roles.QT.perms = []; }, 'xóa vai trò cao': (n) => { delete n.roles.KT; }, 'khóa người cao hơn': (n) => { n.users[0].status = 'Locked'; },
    'xóa người cao hơn': (n) => n.users.shift(), 'thêm người vai trò cao': (n) => n.users.push({ id: 'U9', name: 'X', role: 'KT', status: 'Active' }), 'vai trò mới có quyền lạ': (n) => { n.roles.M = { perms: ['reverse'] }; } };
  for (const [k, fn] of Object.entries(bad)) assert.ok(rightsProblem(base(), change(fn), CH), k);
  const ok = { 'không đổi': () => {}, 'vai trò trong quyền mình': (n) => { n.roles.M = { perms: ['approve'] }; }, 'khóa người ngang quyền': (n) => { n.users[2].status = 'Locked'; } };
  for (const [k, fn] of Object.entries(ok)) assert.equal(rightsProblem(base(), change(fn), CH), null, k);
  for (const fn of Object.values(bad)) assert.equal(rightsProblem(base(), change(fn), ['*']), null);
});
test('trạng thái chứng từ lạ bị từ chối, phiếu cũ không đổi thì vẫn lưu được', () => {
  assert.equal(statusProblem(base(), base()), null);
  assert.ok(statusProblem(base(), change((n) => { n.docs.receipts[0].status = '<img src=x>'; })));
  assert.ok(statusProblem(base(), change((n) => { n.docs.receipts.push({ id: 'D2' }); })));
  assert.ok(statusProblem(base(), change((n) => { n.docs.receipts.push(null); })));
});
test('ngành kinh doanh: chọn được một lần, sau đó không đổi, không bỏ được', () => {
  const st = (bizType) => ({ settings: bizType ? { bizType } : {}, units: ['Kg'] });
  assert.equal(industryProblem(st(), st()), null); assert.equal(industryProblem(st(), st('fmcg')), null); assert.equal(industryProblem(st('input'), st('input')), null);
  assert.ok(industryProblem(st(), st('constructor'))); assert.ok(industryProblem(st('input'), st('fresh'))); assert.ok(industryProblem(st('input'), st('la')));
  const n = st(); assert.equal(industryProblem(st('input'), n), null); assert.equal(n.settings.bizType, 'input', 'bản lưu thiếu ngành thì điền lại');
  const f = st(); setIndustry(f, 'fmcg'); setIndustry(f, 'fmcg'); assert.deepEqual(f.units, ['Kg', 'Lon', 'Gói', 'Lốc']);
});
