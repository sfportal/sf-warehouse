// Quy tắc tệp đính kèm chứng từ.
import { readState } from './store.js';
export const MAX_SIZE = 1024 * 1024;
export const MAX_PER_DOC = 30;
export const MAX_PER_CAT = 3;
export const CATEGORIES = ['contract', 'cash', 'delivery', 'invoice', 'photo', 'bol', 'vat', 'commercial', 'customs', 'phyto', 'co', 'lab', 'cert', 'other'];
export const MIMES = { 'image/jpeg': 1, 'image/png': 1, 'image/webp': 1, 'image/gif': 1, 'application/pdf': 1 };
export const KINDS = ['receipts', 'costs', 'outbounds', 'returns', 'disposals', 'adjustments', 'openings'];
export const canWrite = (s) => s.perms.includes('*') || s.perms.some((p) => p !== 'audit');
export async function findDoc(db, tid, kind, id) {
  const cur = await readState(db, tid);
  const list = cur && cur.state.docs && cur.state.docs[kind];
  return Array.isArray(list) ? list.find((d) => d.id === id) || null : null;
}
