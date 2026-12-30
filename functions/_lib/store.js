// Lưu trạng thái hệ thống trong Cloudflare D1.
// Toàn bộ dữ liệu kho là một bản JSON (giống bảng mi_state trên Supabase),
// được nén gzip để vừa giới hạn kích thước một dòng của D1.
import SEED from './seed-state.json';

export const DOC_KINDS = ['openings', 'receipts', 'costs', 'outbounds', 'returns', 'disposals', 'adjustments'];
const BACKUP_EVERY_MS = 60 * 60 * 1000; // tối đa 1 bản sao lưu tự động mỗi giờ
const AUTO_KEEP = 48;
const MANUAL_KEEP = 200;

export async function gzip(text) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
export async function gunzip(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(stream).text();
}
// state thường là gzip; chấp nhận cả JSON dạng chữ (khi nhập dữ liệu trực tiếp vào D1).
export async function decodeState(v) {
  return JSON.parse(typeof v === 'string' ? v : await gunzip(v));
}

export async function readState(db, tid) {
  const row = await db.prepare('SELECT state, rev, updated_at FROM mi_state WHERE id = ?').bind(tid).first();
  if (!row) return null;
  return { state: await decodeState(row.state), rev: row.rev, updatedAt: row.updated_at };
}

/** Dữ liệu trống cho doanh nghiệp mới: vai trò và cấu hình mặc định, chưa có nhân sự, danh mục hay chứng từ. */
export function blankState(company) {
  const s = JSON.parse(JSON.stringify(SEED));
  for (const k of ['categories', 'products', 'warehouses', 'suppliers', 'customers', 'locations', 'audit', 'recalcLogs', 'users']) s[k] = [];
  for (const k of DOC_KINDS) s.docs[k] = [];
  s.derived = {};
  s.meta = { seq: 0, counters: {}, idn: 0 };
  s.settings = Object.assign({}, s.settings, { company: company || s.settings.company });
  delete s.currentUser;
  return s;
}

/** Đọc dữ liệu của doanh nghiệp; nếu chưa có thì tạo dữ liệu trống. */
export async function ensureState(db, tid, company) {
  let cur = await readState(db, tid);
  if (!cur) {
    await db.prepare("INSERT OR IGNORE INTO mi_state (id, state, rev, updated_at) VALUES (?, ?, 0, datetime('now'))")
      .bind(tid, await gzip(JSON.stringify(blankState(company)))).run();
    cur = await readState(db, tid);
  }
  return cur;
}

export function stripSecrets(state) {
  const s = Object.assign({}, state);
  s.users = (s.users || []).map(u => { const c = Object.assign({}, u); delete c.passHash; return c; });
  return s;
}

export function validState(s) {
  return !!s && String(s.ver) === '3' && s.docs && typeof s.docs === 'object' && !Array.isArray(s.docs)
    && Array.isArray(s.users) && DOC_KINDS.every(k => Array.isArray(s.docs[k]));
}

/** Ghi đè dữ liệu nếu rev khớp. Trả về rev mới, hoặc null nếu đã có người khác ghi trước. */
export async function writeState(db, tid, next, rev, by) {
  next.derived = {};
  delete next.currentUser; // người đang dùng do phiên đăng nhập quyết định, không lưu chung
  const blob = await gzip(JSON.stringify(next));
  const r = await db.prepare("UPDATE mi_state SET state = ?, rev = rev + 1, updated_at = datetime('now') WHERE id = ? AND rev = ?")
    .bind(blob, tid, +rev).run();
  if (!r.meta || r.meta.changes !== 1) return null;
  await autoSnapshot(db, tid, blob, +rev + 1, by);
  return +rev + 1;
}

export const SKIP = Symbol('skip');

/** Đọc - sửa - ghi có thử lại khi trùng (dùng cho các thao tác phía máy chủ như cấp tài khoản). */
export async function mutateState(db, tid, fn, by) {
  for (let i = 0; i < 4; i++) {
    const cur = await ensureState(db, tid);
    const next = JSON.parse(JSON.stringify(cur.state));
    const out = await fn(next);
    if (out === SKIP) return { rev: cur.rev, out, state: cur.state, skipped: true };
    const rev = await writeState(db, tid, next, cur.rev, by);
    if (rev != null) return { rev, out, state: next };
  }
  throw new Error('Dữ liệu đang được nhiều người sửa cùng lúc, hãy thử lại.');
}

async function autoSnapshot(db, tid, blob, rev, by) {
  try {
    const last = await db.prepare("SELECT created_at FROM mi_state_backups WHERE tenant_id = ? AND kind = 'auto' ORDER BY id DESC LIMIT 1").bind(tid).first();
    if (last && Date.now() - Date.parse(last.created_at.replace(' ', 'T') + 'Z') < BACKUP_EVERY_MS) return;
    await db.batch([
      db.prepare("INSERT INTO mi_state_backups (tenant_id, label, state, rev, kind, created_by, created_at) VALUES (?, 'Tự động', ?, ?, 'auto', ?, datetime('now'))").bind(tid, blob, rev, by || null),
      db.prepare("DELETE FROM mi_state_backups WHERE tenant_id = ? AND kind = 'auto' AND id NOT IN (SELECT id FROM mi_state_backups WHERE tenant_id = ? AND kind = 'auto' ORDER BY id DESC LIMIT ?)").bind(tid, tid, AUTO_KEEP),
    ]);
  } catch (e) {
    console.error('auto snapshot failed', e);
  }
}

/** Lưu một bản dữ liệu hiện tại thành phiên bản có tên. */
export async function createSnapshot(db, tid, { label, kind = 'manual', by }) {
  const row = await db.prepare('SELECT state, rev FROM mi_state WHERE id = ?').bind(tid).first();
  if (!row) throw new Error('Chưa có dữ liệu.');
  const blob = typeof row.state === 'string' ? await gzip(row.state) : new Uint8Array(row.state);
  const r = await db.prepare("INSERT INTO mi_state_backups (tenant_id, label, state, rev, kind, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now'))")
    .bind(tid, label || null, blob, row.rev, kind, by || null).run();
  await db.prepare("DELETE FROM mi_state_backups WHERE tenant_id = ? AND kind <> 'auto' AND id NOT IN (SELECT id FROM mi_state_backups WHERE tenant_id = ? AND kind <> 'auto' ORDER BY id DESC LIMIT ?)")
    .bind(tid, tid, MANUAL_KEEP).run();
  return r.meta.last_row_id;
}

export async function listSnapshots(db, tid) {
  const r = await db.prepare('SELECT id, label, rev, kind, created_by, created_at, length(state) AS bytes FROM mi_state_backups WHERE tenant_id = ? ORDER BY id DESC LIMIT 300').bind(tid).all();
  return r.results || [];
}

export async function readSnapshot(db, tid, id) {
  const row = await db.prepare('SELECT id, label, rev, kind, created_by, created_at, state FROM mi_state_backups WHERE id = ? AND tenant_id = ?').bind(id, tid).first();
  if (!row) return null;
  return Object.assign({}, row, { state: await decodeState(row.state) });
}

/** Khôi phục dữ liệu về một phiên bản cũ (tự lưu bản hiện tại trước khi khôi phục). */
export async function restoreSnapshot(db, tid, id, by) {
  const snap = await readSnapshot(db, tid, id);
  if (!snap) return null;
  if (!validState(snap.state)) throw new Error('Bản sao lưu không hợp lệ.');
  await createSnapshot(db, tid, { label: 'Trước khi khôi phục bản #' + id, kind: 'before-restore', by });
  const cur = await readState(db, tid), biz = ((cur && cur.state.settings) || {}).bizType; // bản lưu trước lúc chọn ngành: giữ ngành đang dùng
  if (biz && !(snap.state.settings || {}).bizType) snap.state.settings = Object.assign({}, snap.state.settings, { bizType: biz });
  const made = ((cur && cur.state.settings) || {}).production; // module Sản xuất đã bật thì bản lưu cũ cũng không tắt đi
  if (made && !(snap.state.settings || {}).production) snap.state.settings = Object.assign({}, snap.state.settings, { production: made });
  const blob = await gzip(JSON.stringify(Object.assign({}, snap.state, { derived: {} })));
  await db.prepare("UPDATE mi_state SET state = ?, rev = rev + 1, updated_at = datetime('now') WHERE id = ?").bind(blob, tid).run();
  const now = await db.prepare('SELECT rev FROM mi_state WHERE id = ?').bind(tid).first();
  return { rev: now.rev, snapshot: { id: snap.id, label: snap.label, created_at: snap.created_at } };
}
