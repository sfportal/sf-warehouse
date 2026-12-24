// Ghi lỗi hệ thống và lịch sử triển khai vào D1. Không bao giờ ném lỗi ra ngoài (ghi log không được làm hỏng yêu cầu chính).
import pkg from '../../package.json';
import { fail } from './auth.js';
import { redact, logPath, requestLevel, budget } from './observe.js';
import { alertError } from './alerts.js';

const cut = (s, n) => (s == null ? null : String(s).slice(0, n));
const MAX_ROWS = 5000;
const LOG_DAYS = 30, LOG_ROWS = 200000;

async function sha1(text) {
  const buf = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
}

// Gom các lỗi giống nhau: bỏ số, id, chuỗi trong ngoặc khỏi thông điệp; lấy dòng stack đầu tiên không có số cột.
function normalize(msg) {
  return String(msg || '').replace(/["'`][^"'`]{0,80}["'`]/g, '"…"').replace(/\b[0-9a-f]{8,}\b/gi, '#').replace(/\d+/g, '0').slice(0, 300);
}
function topFrame(stack) {
  const line = String(stack || '').split('\n').map((l) => l.trim()).find((l) => /^at |@/.test(l)) || '';
  return line.replace(/\?v=[^:)]+/, '').replace(/:\d+:\d+\)?$/, '');
}

/**
 * Lỗi ngoài dự kiến trong một API: giữ lỗi gốc cho middleware ghi lại, chỉ trả cho người dùng thông báo chung kèm mã yêu cầu
 * (thông điệp gốc có thể lộ câu lệnh SQL, tên bảng).
 */
export function serverFault(context, e) {
  context.data.fault = e || new Error('Lỗi không rõ');
  return fail(500, faultText(context), { requestId: context.data.requestId });
}
export const faultText = (context) => 'Lỗi hệ thống, đã được ghi lại để xử lý. Mã yêu cầu: ' + (context.data.requestId || '—');

const canLog = budget(300);
/** Ghi một dòng log vào D1. Không ném lỗi. */
async function writeLog(db, l) {
  try {
    await db.prepare('INSERT INTO app_logs (level, request_id, method, path, status, ms, tenant_code, user_id, message, fp, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(l.level, l.requestId ?? null, cut(l.method, 10), cut(l.path, 300), l.status ?? null, l.ms ?? null, cut(l.tenantCode, 40), l.userId == null ? null : String(l.userId), cut(l.message, 500), l.fp ?? null, cut(l.version || pkg.version, 20)).run();
    // Dọn dần: xóa dòng quá hạn và phần vượt giới hạn.
    if (Math.random() < 0.01) {
      await db.batch([
        db.prepare("DELETE FROM app_logs WHERE at < datetime('now', ?)").bind(`-${LOG_DAYS} days`),
        db.prepare('DELETE FROM app_logs WHERE id <= (SELECT MAX(id) FROM app_logs) - ?').bind(LOG_ROWS),
      ]);
    }
  } catch (err) { console.error('writeLog', err); }
}

/** Ghi yêu cầu đáng chú ý. Mã 5xx chỉ ra console vì logError đã ghi kèm nguyên nhân. */
export function logRequest(context, r) {
  const level = requestLevel(r);
  if (!level) return;
  // level chỉ nhận 'info' | 'warn' | 'error' do requestLevel trả về, không lấy từ yêu cầu.
  // nosemgrep
  console[level](JSON.stringify({ level, requestId: r.requestId, method: r.method, path: r.path, status: r.status, ms: r.ms, tenant: r.tenantCode, userId: r.userId, version: pkg.version }));
  if (level !== 'error' && context.env.DB && canLog()) context.waitUntil(writeLog(context.env.DB, { ...r, level }));
}

export async function logError(env, e) {
  try {
    if (!env.DB) return;
    const source = e.source === 'server' ? 'server' : 'client';
    const message = cut(redact(e.message || 'Lỗi không rõ'), 1000);
    const stack = cut((e.requestId ? 'Mã yêu cầu: ' + e.requestId + '\n' : '') + redact(e.stack || ''), 4000) || null;
    const url = cut(source === 'server' ? logPath(e.url) : redact(e.url || ''), 500) || null;
    const path = logPath(e.url);
    const fp = await sha1([source, normalize(message), topFrame(e.stack), source === 'server' ? path.replace(/\/\d+/g, '/0') : ''].join('|'));
    const commit = cut(env.CF_PAGES_COMMIT_SHA || 'local', 40);
    const db = env.DB;
    if (canLog()) await writeLog(db, { level: 'error', requestId: e.requestId, method: e.method, path, status: e.status, ms: e.ms, tenantCode: e.tenantCode, userId: e.userId, message, fp, version: e.version });
    const alert = (id, count) => alertError(env, { id, count, source, message, path, tenantCode: e.tenantCode, known: !!e.user });
    const open = await db.prepare('SELECT id FROM error_logs WHERE fp = ? AND resolved_at IS NULL ORDER BY id DESC LIMIT 1').bind(fp).first();
    if (open) {
      const n = await db.prepare("UPDATE error_logs SET count = count + 1, last_at = datetime('now'), url = ?, tenant_id = COALESCE(?, tenant_id), tenant_code = COALESCE(?, tenant_code), user_email = COALESCE(?, user_email), app_version = ?, commit_sha = ?, stack = COALESCE(?, stack) WHERE id = ? RETURNING count")
        .bind(url, e.tenantId ?? null, cut(e.tenantCode, 40), cut(e.user, 200), cut(e.version || pkg.version, 20), commit, stack, open.id).first();
      if (n) await alert(open.id, n.count);
      return;
    }
    const made = await db.prepare('INSERT INTO error_logs (fp, source, message, stack, url, method, status, tenant_id, tenant_code, user_email, ua, app_version, commit_sha) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id')
      .bind(fp, source, message, stack, url, cut(e.method, 10), e.status ?? null, e.tenantId ?? null, cut(e.tenantCode, 40), cut(e.user, 200), cut(e.ua, 300), cut(e.version || pkg.version, 20), commit).first();
    if (made) await alert(made.id, 1);
    // Giữ bảng gọn: xóa bản ghi cũ nhất khi vượt giới hạn.
    if (Math.random() < 0.05) await db.prepare('DELETE FROM error_logs WHERE id IN (SELECT id FROM error_logs ORDER BY last_at ASC LIMIT max(0, (SELECT COUNT(*) FROM error_logs) - ?))').bind(MAX_ROWS).run();
  } catch (err) { console.error('logError', err); }
}

let deployNoted = false;
export async function noteDeploy(env) {
  if (deployNoted || !env.DB) return;
  deployNoted = true;
  try {
    await env.DB.prepare("INSERT INTO deployments (commit_sha, branch, version) VALUES (?, ?, ?) ON CONFLICT(commit_sha) DO UPDATE SET last_seen_at = datetime('now')")
      .bind(cut(env.CF_PAGES_COMMIT_SHA || 'local', 40), cut(env.CF_PAGES_BRANCH || null, 80), pkg.version).run();
  } catch (err) { deployNoted = false; console.error('noteDeploy', err); }
}
