// Trang hướng dẫn sử dụng: mỗi bước phải có ảnh và chỗ để chỉ, mỗi liên kết phải tới một việc có thật.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { NHOM, VAI, soan } from '../src/data/huong-dan/noi-dung.js';

const anh = new URL('../public/super/huong-dan/', import.meta.url), BO = NHOM.map((n) => soan(n.id));

test('mọi bước có ảnh và vùng cần bấm', () => {
  for (const s of BO) for (const v of s.viec) {
    assert.ok(v.b.length, v.id);
    for (const [t, d, shot, vung] of v.b) {
      const a = s.anh[shot], o = `${s.id}/${v.id}: ${t}`;
      assert.ok(t && d, o); assert.ok(existsSync(new URL(a.f + '.webp', anh)), o); assert.equal(a.m[vung]?.length, 4, o + ' thiếu vùng ' + vung);
      assert.ok(a.m[vung].every((x) => x >= 0 && x <= 1000), o);
    }
  }
});
test('việc, vai trò và liên kết đều có thật', () => {
  for (const s of BO) {
    const ids = s.viec.map((v) => v.id), nhom = s.nhom.map((x) => x[0]); assert.equal(new Set(ids).size, ids.length);
    for (const v of s.viec) { assert.ok(nhom.includes(v.nhom), v.id); assert.ok(v.ai.length && v.ai.every((k) => VAI[k]), v.id); assert.ok(v.xong && v.menu && v.mo, v.id); }
    for (const [k, , , id] of s.luong) { assert.ok(VAI[k]); assert.ok(ids.includes(id), id); }
    for (const c of s.cai) assert.ok(ids.includes(c[3]) && c[1], c[0]);
    assert.deepEqual(Object.keys(s.vai), Object.keys(VAI));
    // Việc giao cho ai thì khi người đó lọc danh sách cũng phải thấy
    for (const [k, l] of Object.entries(s.vai)) { assert.ok(l.length, s.id + ' ' + k); for (const [, , id] of l) assert.ok(s.viec.find((v) => v.id === id)?.ai.includes(k), `${s.id}: ${id} thiếu vai trò ${k}`); }
    assert.doesNotMatch(JSON.stringify(s), /undefined|\[object|NaN|—|→/);
  }
});
test('không có ảnh thừa', () => {
  const dung = new Set(BO.flatMap((s) => Object.values(s.anh).map((a) => a.f + '.webp')));
  assert.deepEqual(readdirSync(anh).filter((f) => !dung.has(f)), []);
});
