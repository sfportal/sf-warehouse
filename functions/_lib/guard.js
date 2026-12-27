// Quy tắc máy chủ áp cho mỗi lần lưu dữ liệu kho, không phụ thuộc giao diện.
import { permsOf } from './auth.js';

export const DOC_STATUS = ['DRAFT', 'SUBMITTED', 'APPROVED', 'POSTED', 'CANCELLED'];

/** Người có quyền mine có đủ mọi quyền trong danh sách theirs không. */
export const covers = (mine, theirs) => mine.includes('*') || (theirs || []).every((p) => mine.includes(p));

const byId = (a) => new Map((a || []).filter((x) => x && x.id).map((x) => [x.id, x]));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const face = (u) => [u.name, u.title || '', u.role, u.status];

/** Không ai cấp, sửa được quyền cao hơn quyền của chính mình. Trả về câu báo lỗi hoặc null. */
export function rightsProblem(cur, next, mine) {
  if (mine.includes('*')) return null;
  const R0 = cur.roles || {}, R1 = next.roles || {}, permsIn = (R, k) => (R[k] && Array.isArray(R[k].perms) ? R[k].perms : []);
  for (const k of new Set([...Object.keys(R0), ...Object.keys(R1)])) {
    const a = permsIn(R0, k), b = permsIn(R1, k);
    if (same([...a].sort(), [...b].sort()) && !!R0[k] === !!R1[k]) continue;
    if (!covers(mine, a) || !covers(mine, b)) return 'Vai trò "' + k + '" có quyền mà bạn không có. Hãy nhờ người toàn quyền hoặc chủ doanh nghiệp.';
  }
  const U0 = byId(cur.users), U1 = byId(next.users);
  for (const id of new Set([...U0.keys(), ...U1.keys()])) {
    const a = U0.get(id), b = U1.get(id);
    if (a && b && same(face(a), face(b))) continue;
    if (!covers(mine, permsOf(cur, a)) || !covers(mine, permsOf(next, b))) return 'Nhân sự "' + (a || b).name + '" có quyền cao hơn bạn. Hãy nhờ người toàn quyền hoặc chủ doanh nghiệp.';
  }
  return null;
}

/** Trạng thái chứng từ chỉ được là một trong các giá trị đã biết. Phiếu cũ không đổi trạng thái thì bỏ qua. */
export function statusProblem(cur, next) {
  for (const k of Object.keys(next.docs || {})) {
    if (!Array.isArray(next.docs[k])) continue;
    const A = byId((cur.docs || {})[k]);
    for (const d of next.docs[k]) {
      if (!d || typeof d !== 'object') return 'Chứng từ không hợp lệ.';
      const o = A.get(d.id);
      if (!DOC_STATUS.includes(d.status) && !(o && o.status === d.status)) return 'Trạng thái chứng từ không hợp lệ.';
    }
  }
  return null;
}
