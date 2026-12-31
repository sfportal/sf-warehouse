// Trang quy trình: mọi liên kết nội bộ phải tới đúng chỗ, và số trong ví dụ phải khớp nhau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dungTrang, TRANG } from '../functions/_lib/quy-trinh/render.js';
import { NGANH } from '../functions/_lib/quy-trinh/content-nganh.js';
import { NXT, NO, HS } from '../functions/_lib/quy-trinh/content-so.js';
import { MO_RONG, THAM_KHAO } from '../functions/_lib/quy-trinh/content-chung.js';

const khung = readFileSync(new URL('../functions/_lib/quy-trinh/khung.html', import.meta.url), 'utf8');
const html = dungTrang(khung, '9.9.9');
const TRAM = [...NGANH, NXT, NO, HS];

test('đủ trang, không còn chỗ trống chưa ghép', () => {
  for (const [id] of TRANG) assert.ok(html.includes(`<main data-page="${id}"`), id);
  assert.doesNotMatch(html, /undefined|\[object|NaN|NOI-DUNG|\/\*(PAGES|SW|TRAM|THU)\*\//);
  assert.match(html, /bản 9\.9\.9/);
});
test('mọi liên kết # tới đúng trang', () => {
  const ids = new Set(TRANG.map((p) => p[0]));
  for (const [, h] of html.matchAll(/href="#([^"]+)"/g)) {
    const [p, f] = h.split('/'); assert.ok(ids.has(p), h); assert.ok(!f || f === 'giay', h);
  }
});
test('id không trùng, mỗi trạm đủ ba cột và ba dòng sổ sách', () => {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]); assert.equal(new Set(ids).size, ids.length);
  for (const n of TRAM) for (const t of n.tram) {
    assert.equal(t.so.length, 3, n.id + ': ' + t.t);
    for (const k of ['who', 'where', 'scr']) { assert.ok(t.nv[k], t.t); assert.ok(t.ql[k], t.t); }
  }
});
test('tính năng đề xuất nào cũng được một quy trình nhắc tới, và ngược lại', () => {
  const dung = new Set(TRAM.flatMap((n) => n.tram.flatMap((t) => t.ext || [])));
  assert.deepEqual([...dung].filter((k) => !MO_RONG[k]), []); assert.deepEqual(Object.keys(MO_RONG).filter((k) => !dung.has(k)), []);
});
test('phần học từ phần mềm khác trỏ tới tính năng có thật và có nguồn', () => {
  for (const p of THAM_KHAO) { assert.ok(p.nguon.length && p.nguon.every(([, u]) => u.startsWith('https://')), p.ten); for (const k of p.hoc) assert.ok(MO_RONG[k], p.ten + ': ' + k); }
});
test('trang quy trình không có roadmap, không có đề xuất', () => {
  assert.doesNotMatch(html, /roadmap|MISA AMIS|FaceFarm|Odoo|mo-rong|class="ext"|nên có thêm/i);
  for (const f of Object.values(MO_RONG)) assert.ok(!html.includes(f.sau), f.t);
});
test('thẻ chọn loại kho: mỗi loại một biểu tượng riêng', () => {
  const the = [...html.match(/<div class="tabs">([\s\S]*?)<\/div>/)[1].matchAll(/<svg[^>]*>([\s\S]*?)<\/svg>/g)].map((m) => m[1]);
  assert.equal(the.length, NGANH.length); assert.equal(new Set(the).size, the.length); assert.ok(the.every((v) => v && v !== 'undefined'));
});
