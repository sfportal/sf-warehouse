// Lưu trạng thái hệ thống trong Cloudflare D1.
// Toàn bộ dữ liệu kho là một bản JSON (giống bảng mi_state trên Supabase),
// được nén gzip để vừa giới hạn kích thước một dòng của D1.
import SEED from './seed-state.json';

const DOC_KINDS = ['openings', 'receipts', 'costs', 'outbounds', 'returns', 'disposals', 'adjustments'];
const BACKUP_EVERY_MS = 60 * 60 * 1000; // tối đa 1 bản sao lưu tự động mỗi giờ
const BACKUP_KEEP = 48;

async function gzip(text) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function gunzip(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(stream).text();
}

async function readRow(db) {
  const row = await db.prepare('SELECT state, rev FROM mi_state WHERE id = 1').first();
  if (!row) return null;
  // state thường là gzip; chấp nhận cả JSON dạng chữ (khi nhập dữ liệu trực tiếp vào D1).
  const text = typeof row.state === 'string' ? row.state : await gunzip(row.state);
  return { state: JSON.parse(text), rev: row.rev };
}

export async function getState(db) {
  let cur = await readRow(db);
  if (!cur) {
    // Lần chạy đầu: tạo dữ liệu trống (danh mục vai trò mặc định + 1 quản trị viên).
    await db.prepare("INSERT OR IGNORE INTO mi_state (id, state, rev, updated_at) VALUES (1, ?, 0, datetime('now'))")
      .bind(await gzip(JSON.stringify(SEED))).run();
    cur = await readRow(db);
  }
  const state = cur.state;
  state.users = (state.users || []).map(u => { const c = Object.assign({}, u); delete c.passHash; return c; });
  return { state, rev: cur.rev };
}

function valid(s) {
  return s && String(s.ver) === '3' && s.docs && typeof s.docs === 'object' && !Array.isArray(s.docs)
    && Array.isArray(s.users) && DOC_KINDS.every(k => Array.isArray(s.docs[k]));
}

export async function putState(db, next, rev) {
  if (!valid(next)) return { ok: false, code: 'INVALID' };
  const cur = await readRow(db);
  if (!cur) return { ok: false, code: 'NO_STATE' };
  if (rev == null || +rev !== +cur.rev) return { ok: false, code: 'CONFLICT', rev: cur.rev };

  // Giữ lại passHash cũ (web không gửi passHash lên).
  const old = Array.isArray(cur.state.users) ? cur.state.users : [];
  next.users = next.users.map(u => {
    if (u && u.passHash === undefined) {
      const o = old.find(x => x.id === u.id || (x.username && u.username && x.username === u.username));
      if (o && o.passHash) return Object.assign({}, u, { passHash: o.passHash });
    }
    return u;
  });
  next.derived = {};

  const blob = await gzip(JSON.stringify(next));
  const r = await db.prepare("UPDATE mi_state SET state = ?, rev = rev + 1, updated_at = datetime('now') WHERE id = 1 AND rev = ?")
    .bind(blob, +cur.rev).run();
  if (!r.meta || r.meta.changes !== 1) {
    const now = await db.prepare('SELECT rev FROM mi_state WHERE id = 1').first();
    return { ok: false, code: 'CONFLICT', rev: now ? now.rev : null };
  }
  await maybeBackup(db, blob);
  return { ok: true, rev: +cur.rev + 1 };
}

async function maybeBackup(db, blob) {
  try {
    const last = await db.prepare('SELECT created_at FROM mi_state_backups ORDER BY id DESC LIMIT 1').first();
    if (last && Date.now() - Date.parse(last.created_at + 'Z') < BACKUP_EVERY_MS) return;
    await db.batch([
      db.prepare("INSERT INTO mi_state_backups (label, state, created_at) VALUES ('tu-dong', ?, datetime('now'))").bind(blob),
      db.prepare('DELETE FROM mi_state_backups WHERE id NOT IN (SELECT id FROM mi_state_backups ORDER BY id DESC LIMIT ?)').bind(BACKUP_KEEP),
    ]);
  } catch (e) {
    console.error('backup failed', e);
  }
}
