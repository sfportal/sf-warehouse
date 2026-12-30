// Quy tắc tệp đính kèm chứng từ.
import { readState } from './store.js';
import { scopeOf, seesFiles } from './sync.js';
export const MAX_SIZE = 1024 * 1024;
export const MAX_PER_DOC = 30;
export const MAX_PER_CAT = 3;
export const CATEGORIES = ['contract', 'cash', 'delivery', 'invoice', 'photo', 'bol', 'vat', 'commercial', 'customs', 'phyto', 'co', 'lab', 'cert', 'count', 'value', 'decision', 'record', 'other'];
export const MIMES = { 'image/jpeg': 1, 'image/png': 1, 'image/webp': 1, 'image/gif': 1, 'application/pdf': 1 };
/** Loại thật của tệp theo các byte đầu, null nếu không phải ảnh hay PDF. Không tin loại do trình duyệt khai. */
export function sniffMime(buf) {
  const b = new Uint8Array(buf, 0, Math.min(buf.byteLength, 1024)), s = String.fromCharCode(...b);
  if (s.startsWith('\xFF\xD8\xFF')) return 'image/jpeg';
  if (s.startsWith('\x89PNG\r\n\x1A\n')) return 'image/png';
  if (s.startsWith('GIF87a') || s.startsWith('GIF89a')) return 'image/gif';
  if (s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP') return 'image/webp';
  return s.startsWith('%PDF-') ? 'application/pdf' : null;
}
export const KINDS = ['receipts', 'costs', 'outbounds', 'returns', 'disposals', 'adjustments', 'openings', 'dossiers'];
/** Hàm kiểm nhanh nhiều tệp: (loại chứng từ, mã chứng từ) → người này có được xem không. */
export async function fileFilter(db, s) {
  const { wide, viewer, field } = scopeOf(s.perms);
  if (wide) return () => true;
  const cur = await readState(db, s.tid), docs = (cur && cur.state.docs) || {}, own = new Set();
  if (!field) { // văn phòng: chứng từ xét theo loại, giấy tờ pháp lý xét từng giấy vì giấy của người bán chỉ vài vai trò được xem
    for (const d of (cur && cur.state.dossiers) || []) if (d && seesFiles('dossiers', d, s.perms, s.user)) own.add(d.id);
    return (kind, id) => (kind === 'dossiers' ? own.has(id) : viewer || seesFiles(kind, null, s.perms, s.user));
  }
  for (const k of KINDS) for (const d of docs[k] || []) if (d && seesFiles(k, d, s.perms, s.user)) own.add(k + '|' + d.id);
  return (kind, id) => own.has(kind + '|' + id);
}
export async function findDoc(db, tid, kind, id) {
  const cur = await readState(db, tid);
  const list = cur && (kind === 'dossiers' ? cur.state.dossiers : cur.state.docs && cur.state.docs[kind]);
  return Array.isArray(list) ? list.find((d) => d.id === id) || null : null;
}
