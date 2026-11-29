// GET /api/health — kiểm tra nhanh sau mỗi lần triển khai (CI dùng): phiên bản, commit, database, migration mới nhất.
import { json } from '../_lib/auth.js';
import pkg from '../../package.json';

export async function onRequestGet({ env }) {
  const out = { ok: true, version: pkg.version, commit: env.CF_PAGES_COMMIT_SHA || 'local', db: false, migration: null };
  try {
    await env.DB.prepare('SELECT 1').first();
    out.db = true;
    const m = await env.DB.prepare('SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1').first();
    out.migration = m ? m.name : null;
  } catch { out.ok = false; }
  return json(out, out.ok ? 200 : 503, { 'Cache-Control': 'no-store' });
}
