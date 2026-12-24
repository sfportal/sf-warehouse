// GET /api/super/logs?level=&q=&path=&tenant=&fp=&before= → log của hệ thống, mới nhất trước, 100 dòng mỗi trang.
//   level: info | warn | error | problems (warn + error); q: mã yêu cầu, hoặc một phần thông điệp, đường dẫn, mã doanh nghiệp
import { json, fail } from '../../_lib/auth.js';

const PAGE = 100;
const like = (s) => '%' + s.replace(/[\\%_]/g, '\\$&') + '%';

export async function onRequestGet({ env, request, data }) {
  if (!data.superSession) return fail(401, 'Cần đăng nhập Superadmin.');
  const p = new URL(request.url).searchParams, get = (k) => (p.get(k) || '').trim().slice(0, 100);
  const where = [], args = [];
  const add = (sql, ...a) => { where.push(sql); args.push(...a); };
  const level = get('level'), q = get('q'), fp = get('fp'), before = parseInt(get('before'), 10);
  if (['info', 'warn', 'error'].includes(level)) add('level = ?', level);
  else if (level === 'problems') add("level IN ('warn', 'error')");
  if (fp) add('fp = ?', fp);
  if (/^[0-9a-f]{8}$/i.test(q)) add('request_id = ?', q.toLowerCase());
  else if (q) add("(message LIKE ? ESCAPE '\\' OR path LIKE ? ESCAPE '\\' OR tenant_code LIKE ? ESCAPE '\\')", like(q), like(q), like(q));
  if (before > 0) add('id < ?', before);
  const sql = 'SELECT id, at, level, request_id, method, path, status, ms, tenant_code, user_id, message, version FROM app_logs' + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY id DESC LIMIT ' + (PAGE + 1);
  const { results } = await env.DB.prepare(sql).bind(...args).all();
  const rows = results || [];
  return json({ logs: rows.slice(0, PAGE), next: rows.length > PAGE ? rows[PAGE - 1].id : null });
}
