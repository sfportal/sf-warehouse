// Quy tắc tệp đính kèm chứng từ.
import { readState } from './store.js';
import { scopeOf, seesFiles } from './sync.js';
export const MAX_SIZE = 1024 * 1024;
export const MAX_PER_DOC = 30;
export const MAX_PER_CAT = 3;
export const CATEGORIES = ['contract', 'cash', 'delivery', 'invoice', 'photo', 'bol', 'vat', 'commercial', 'customs', 'phyto', 'co', 'lab', 'cert', 'other'];
export const MIMES = { 'image/jpeg': 1, 'image/png': 1, 'image/webp': 1, 'image/gif': 1, 'application/pdf': 1 };
export const KINDS = ['receipts', 'costs', 'outbounds', 'returns', 'disposals', 'adjustments', 'openings'];
/** Hàm kiểm nhanh nhiều tệp: (loại chứng từ, mã chứng từ) → người này có được xem không. */
export async function fileFilter(db, s) {
  const { wide, viewer, field } = scopeOf(s.perms);
  if (wide || viewer) return () => true;
  if (!field) return (kind) => seesFiles(kind, null, s.perms, s.user);
  const cur = await readState(db, s.tid), docs = (cur && cur.state.docs) || {}, own = new Set();
  for (const k of KINDS) for (const d of docs[k] || []) if (d && seesFiles(k, d, s.perms, s.user)) own.add(k + '|' + d.id);
  return (kind, id) => own.has(kind + '|' + id);
}
export async function findDoc(db, tid, kind, id) {
  const cur = await readState(db, tid);
  const list = cur && cur.state.docs && cur.state.docs[kind];
  return Array.isArray(list) ? list.find((d) => d.id === id) || null : null;
}
