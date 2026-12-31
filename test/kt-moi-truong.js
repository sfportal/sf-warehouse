// Máy chủ thu nhỏ để thử cổng kế toán: SQLite trong bộ nhớ thay cho D1, chạy đúng middleware và đúng hàm API của ứng dụng.
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { onRequest as middleware } from '../functions/_middleware.js';
import { onRequest as kt } from '../functions/api/kt/[[path]].js';
import { onRequest as firm } from '../functions/api/ke-toan/[[path]].js';
import { onRequest as sup } from '../functions/api/super/ke-toan/[[path]].js';
import * as rpc from '../functions/api/rpc/[fn].js';
import * as files from '../functions/api/files/index.js';
import * as file from '../functions/api/files/[id].js';
import { sha256, hashPassword } from '../functions/_lib/auth.js';
import { gzip, readState } from '../functions/_lib/store.js';
import { loadFiles, readPack } from '../functions/_lib/samples/files.js';
import MAU from '../functions/_lib/samples/ke-toan-mo-phong.json';

const val = (v) => (v === undefined ? null : typeof v === 'boolean' ? +v : v instanceof ArrayBuffer ? new Uint8Array(v) : v);
export function d1(sqlite) {
  let q = 0;
  const stmt = (sql, args = []) => {
    const run = () => {
      q++; const s = sqlite.prepare(sql), numbered = /\?\d/.test(sql), a = numbered ? [Object.fromEntries(args.map((v, i) => [String(i + 1), val(v)]))] : args.map(val);
      if (args.length > 100) throw new Error('D1: quá 100 tham số một câu');
      const go = (m) => { try { return s[m](...a); } catch (e) { if (numbered && /Unknown named|parameter/.test(e.message)) return s[m](...args.map(val)); throw e; } };
      if (s.columns().length) { const results = go('all').map((r) => ({ ...r })); return { results, meta: { changes: 0 }, success: true }; }
      const r = go('run'); return { results: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) }, success: true };
    };
    return { sql, _run: run, bind: (...b) => stmt(sql, b), run: async () => run(), all: async () => run(), first: async (c) => { const r = run().results[0] ?? null; return r && c ? r[c] : r; } };
  };
  return { prepare: (sql) => stmt(sql), get queries() { return q; }, batch: async (L) => { sqlite.exec('BEGIN'); try { const r = L.map((x) => x._run()); sqlite.exec('COMMIT'); return r; } catch (e) { sqlite.exec('ROLLBACK'); throw e; } } };
}
const ROUTES = [[/^\/api\/kt\/(.*)$/, kt], [/^\/api\/ke-toan\/(.*)$/, firm], [/^\/api\/super\/ke-toan\/(.*)$/, sup]];

export async function moiTruong({ migrations = /./ } = {}) {
  const raw = new DatabaseSync(':memory:'); for (const f of readdirSync('migrations').sort()) if (migrations.test(f)) raw.exec(readFileSync('migrations/' + f, 'utf8'));
  const DB = d1(raw), env = { DB }; let tok = 0;
  const hash = await hashPassword('matkhau123'), token = async () => { const t = 'tok' + ++tok; return [t, await sha256(t)]; };
  const app = async (method, path, { cookie, body, form, headers = {} } = {}) => {
    const url = 'https://kho.example' + path, waits = [], request = new Request(url, { method, headers: { Origin: 'https://kho.example', 'CF-Connecting-IP': '10.0.0.1', ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }), ...headers }, body: form || (body && JSON.stringify(body)) });
    const context = { request, env, data: {}, params: {}, waitUntil: (p) => waits.push(p) };
    context.next = async () => {
      const p = new URL(url).pathname; let m;
      for (const [re, h] of ROUTES) if ((m = re.exec(p))) { context.params = { path: m[1].split('/').map(decodeURIComponent) }; return h(context); }
      if ((m = /^\/api\/rpc\/(\w+)$/.exec(p))) { context.params = { fn: m[1] }; return rpc.onRequestPost(context); }
      if (p === '/api/files') return method === 'POST' ? files.onRequestPost(context) : files.onRequestGet(context);
      if ((m = /^\/api\/files\/(.+)$/.exec(p))) { context.params = { id: decodeURIComponent(m[1]) }; return method === 'DELETE' ? file.onRequestDelete(context) : file.onRequestGet(context); }
      return new Response('trang ' + p, { headers: { 'Content-Type': 'text/html' } });
    };
    const res = await middleware(context); await Promise.allSettled(waits);
    const out = { status: res.status, headers: res.headers, location: res.headers.get('Location'), cookie: (res.headers.get('Set-Cookie') || '').split(';')[0] };
    if ((res.headers.get('Content-Type') || '').includes('json')) out.body = await res.json(); else out.bytes = new Uint8Array(await res.arrayBuffer());
    return out;
  };
  const run = (sql, ...b) => DB.prepare(sql).bind(...b).run(), one = (sql, ...b) => DB.prepare(sql).bind(...b).first(), all = async (sql, ...b) => (await DB.prepare(sql).bind(...b).all()).results;
  const T = {
    raw, DB, env, app, run, one, all,
    async tenant(code, name, state = MAU, old = true) {
      const id = (await run("INSERT INTO tenants (code, name, status, created_at) VALUES (?, ?, 'Active', ?)", code, name, old ? '2026-01-01 00:00:00' : new Date().toISOString().slice(0, 19).replace('T', ' '))).meta.last_row_id;
      await run("INSERT INTO mi_state (id, state, rev, updated_at) VALUES (?, ?, 1, datetime('now'))", id, await gzip(JSON.stringify(state))); return id;
    },
    /** Đăng nhập doanh nghiệp: uid null là chủ; via: Superadmin vào nhanh. */
    async user(tid, uid = null, via = null, supHash = null) {
      const id = (await run('INSERT INTO accounts (tenant_id, email, user_id, pass_hash, status, is_owner, must_change) VALUES (?, ?, ?, ?, ?, ?, 0)', tid, `u${++tok}@dn${tid}.vn`, uid || 'OWNER', hash, 'Active', uid ? 0 : 1)).meta.last_row_id, [t, h] = await token();
      await run("INSERT INTO sessions (token_hash, account_id, expires_at, via_super, super_hash) VALUES (?, ?, datetime('now', '+1 day'), ?, ?)", h, id, via, supHash);
      return 'sfw_sess=' + t;
    },
    async sup(email, { owner = 0, perms = [], tenants = null } = {}) {
      const id = (await run("INSERT INTO super_accounts (email, pass_hash, is_owner, perms, all_tenants) VALUES (?, ?, ?, ?, ?)", email, hash, owner, JSON.stringify(perms), tenants ? 0 : 1)).meta.last_row_id, [t, h] = await token();
      for (const x of tenants || []) await run('INSERT INTO super_tenants (account_id, tenant_id) VALUES (?, ?)', id, x);
      await run("INSERT INTO super_sessions (token_hash, account_id, expires_at) VALUES (?, ?, datetime('now', '+1 day'))", h, id); return { cookie: 'sfw_super=' + t, hash: h };
    },
    async state(tid, fn) { const c = await readState(DB, tid); fn(c.state); await run('UPDATE mi_state SET state = ?, rev = rev + 1 WHERE id = ?', await gzip(JSON.stringify(c.state)), tid); },
    async pack(tid) { return loadFiles(env, tid, readPack(readFileSync('public/mau/ke-toan-mo-phong.bin').buffer.slice(0))); },
  };
  return T;
}
