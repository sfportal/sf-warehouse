// GET  /api/super/system → lỗi hệ thống, lịch sử triển khai, trạng thái CI (GitHub Actions), migration.
// POST /api/super/system {action:'resolve'|'reopen'|'resolveAll'|'purge', id?} → xử lý lỗi.
import { json, fail, readJson } from '../../_lib/auth.js';
import pkg from '../../../package.json';

const REPO = 'sfportal/sf-warehouse';

export async function onRequestGet({ env, request, data }) {
  if (!data.superSession) return fail(401, 'Cần đăng nhập Superadmin.');
  const db = env.DB;
  const url = new URL(request.url);
  const st = url.searchParams.get('status') || 'open';
  const where = st === 'resolved' ? 'resolved_at IS NOT NULL' : st === 'all' ? '1=1' : 'resolved_at IS NULL';
  const [errors, stats, deploys, migs] = await Promise.all([
    db.prepare(`SELECT id, fp, source, message, stack, url, method, status, tenant_code, user_email, ua, app_version, commit_sha, count, first_at, last_at, resolved_at, resolved_by FROM error_logs WHERE ${where} ORDER BY last_at DESC LIMIT 300`).all(),
    db.prepare("SELECT SUM(resolved_at IS NULL) AS open, SUM(resolved_at IS NULL AND source='server') AS server, SUM(resolved_at IS NULL AND source='client') AS client, SUM(CASE WHEN resolved_at IS NULL AND last_at > datetime('now','-1 day') THEN count ELSE 0 END) AS last24, COUNT(*) AS total FROM error_logs").first(),
    db.prepare('SELECT commit_sha, branch, version, first_seen_at, last_seen_at FROM deployments ORDER BY first_seen_at DESC LIMIT 30').all(),
    db.prepare('SELECT id, name, applied_at FROM d1_migrations ORDER BY id DESC LIMIT 20').all().catch(() => ({ results: [] })),
  ]);
  let ci = { repo: REPO, url: `https://github.com/${REPO}/actions`, runs: [], error: null };
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/actions/runs?per_page=15`, { headers: { 'User-Agent': 'sf-warehouse-superadmin', Accept: 'application/vnd.github+json', ...(env.GITHUB_TOKEN ? { Authorization: 'Bearer ' + env.GITHUB_TOKEN } : {}) } });
    if (r.ok) {
      const j = await r.json();
      ci.runs = (j.workflow_runs || []).map((w) => ({ id: w.id, name: w.name, sha: w.head_sha, branch: w.head_branch, event: w.event, status: w.status, conclusion: w.conclusion, title: w.display_title, at: w.created_at, url: w.html_url }));
    } else ci.error = 'GitHub trả về ' + r.status;
  } catch (e) { ci.error = 'Không gọi được GitHub: ' + e.message; }
  return json({
    app: { version: pkg.version, commit: env.CF_PAGES_COMMIT_SHA || 'local', branch: env.CF_PAGES_BRANCH || null },
    errors: errors.results || [], stats: stats || {}, deployments: deploys.results || [], migrations: migs.results || [], ci,
  }, 200, { 'Cache-Control': 'no-store' });
}

export async function onRequestPost({ env, request, data }) {
  const sup = data.superSession;
  if (!sup) return fail(401, 'Cần đăng nhập Superadmin.');
  const b = (await readJson(request)) || {};
  const db = env.DB, by = (sup.account && sup.account.email) || 'superadmin';
  if (b.action === 'resolve' && b.id) await db.prepare("UPDATE error_logs SET resolved_at = datetime('now'), resolved_by = ? WHERE id = ?").bind(by, +b.id).run();
  else if (b.action === 'reopen' && b.id) await db.prepare('UPDATE error_logs SET resolved_at = NULL, resolved_by = NULL WHERE id = ?').bind(+b.id).run();
  else if (b.action === 'resolveAll') await db.prepare("UPDATE error_logs SET resolved_at = datetime('now'), resolved_by = ? WHERE resolved_at IS NULL").bind(by).run();
  else if (b.action === 'purge') await db.prepare("DELETE FROM error_logs WHERE resolved_at IS NOT NULL AND resolved_at < datetime('now','-30 day')").run();
  else return fail(400, 'Thao tác không hợp lệ.');
  return json({ ok: true });
}
