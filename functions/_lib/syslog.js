// Ghi lỗi hệ thống và lịch sử triển khai vào D1. Không bao giờ ném lỗi ra ngoài (ghi log không được làm hỏng yêu cầu chính).
import pkg from '../../package.json';

const cut = (s, n) => (s == null ? null : String(s).slice(0, n));
const MAX_ROWS = 5000;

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

export async function logError(env, e) {
  try {
    if (!env.DB) return;
    const source = e.source === 'server' ? 'server' : 'client';
    const message = cut(e.message || 'Lỗi không rõ', 1000);
    const path = e.url ? String(e.url).replace(/^https?:\/\/[^/]+/, '').replace(/[?#].*$/, '') : '';
    const fp = await sha1([source, normalize(message), topFrame(e.stack), source === 'server' ? path.replace(/\/\d+/g, '/0') : ''].join('|'));
    const commit = cut(env.CF_PAGES_COMMIT_SHA || 'local', 40);
    const db = env.DB;
    const open = await db.prepare('SELECT id FROM error_logs WHERE fp = ? AND resolved_at IS NULL ORDER BY id DESC LIMIT 1').bind(fp).first();
    if (open) {
      await db.prepare("UPDATE error_logs SET count = count + 1, last_at = datetime('now'), url = ?, tenant_id = COALESCE(?, tenant_id), tenant_code = COALESCE(?, tenant_code), user_email = COALESCE(?, user_email), app_version = ?, commit_sha = ?, stack = COALESCE(?, stack) WHERE id = ?")
        .bind(cut(e.url, 500), e.tenantId ?? null, cut(e.tenantCode, 40), cut(e.user, 200), cut(e.version || pkg.version, 20), commit, cut(e.stack, 4000), open.id).run();
      return;
    }
    await db.prepare('INSERT INTO error_logs (fp, source, message, stack, url, method, status, tenant_id, tenant_code, user_email, ua, app_version, commit_sha) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(fp, source, message, cut(e.stack, 4000), cut(e.url, 500), cut(e.method, 10), e.status ?? null, e.tenantId ?? null, cut(e.tenantCode, 40), cut(e.user, 200), cut(e.ua, 300), cut(e.version || pkg.version, 20), commit).run();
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
