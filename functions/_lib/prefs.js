// Thiết lập thông báo của từng tài khoản: loại tin muốn nhận, giờ yên lặng, bản tổng hợp cuối ngày.
// Lưu trong tenant_integrations (kind = 'notify:<mã tài khoản>', config = JSON) nên không cần migration.
const DAY = 86400e3, VN = 7 * 3600e3;

/** Giờ Việt Nam: {day: 'YYYY-MM-DD', hour}. */
export function vnNow(now = Date.now()) { const s = new Date(now + VN).toISOString(); return { day: s.slice(0, 10), hour: +s.slice(11, 13) }; }
export const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);

/** [mã, tên, mô tả, quyền nhận] — '' nghĩa là ai cũng có thể nhận. */
export const TOPICS = [
  ['duyet', 'Việc chờ duyệt, chờ ghi sổ', 'Phiếu kho và phiếu kiểm kê vừa gửi duyệt, phiếu đã duyệt chờ kế toán ghi sổ.', 'approve,post'],
  ['dao', 'Trả về, hủy, đảo', 'Phiếu bị trả về nháp, bị hủy hoặc đảo sau khi ghi sổ, mẻ sản xuất bị hủy hoặc mở lại.', 'approve,post'],
  ['phieu', 'Phiếu mới và phiếu đã ghi sổ', 'Nhân viên hiện trường hoặc văn phòng vừa lập phiếu, kế toán vừa ghi sổ.', 'approve,post'],
  ['giao', 'Giao hàng', 'Người giao xác nhận đã giao, giao thiếu, số tiền thu tại chỗ.', 'approve,post'],
  ['sx', 'Sản xuất', 'Mở mẻ, đưa nguyên liệu, ghi nhật ký công đoạn, nhập thành phẩm, hoàn tất.', 'approve,post,produce'],
  ['kk', 'Kiểm kê', 'Bắt đầu đếm kho và kết quả sau khi duyệt.', 'approve'],
  ['tien', 'Thu, chi', 'Phiếu thu, phiếu chi vừa lập.', 'approve,post,debt'],
  ['minh', 'Phiếu do tôi lập', 'Phiếu của tôi được duyệt, ghi sổ, bị trả về hoặc bị đảo.', ''],
];
const KEYS = TOPICS.map((t) => t[0]);

/** Loại tin của một thông báo; named = gửi đích danh người đang xét. */
export function topicOf(n, named) {
  if (n.event === 'digest') return 'tonghop';
  if (named) return 'minh';
  if (n.event === 'submitted' || (n.event === 'approved' && n.doc_kind !== 'counts')) return 'duyet';
  if (n.event === 'returned' || n.event === 'reversed') return 'dao';
  if (n.doc_kind === 'productions') return 'sx';
  if (n.doc_kind === 'counts') return 'kk';
  if (n.doc_kind === 'payments') return 'tien';
  return n.event === 'delivered' ? 'giao' : 'phieu';
}

/** Loại tin vai trò này có thể nhận. */
export const topicsOf = (perms, state) => TOPICS.filter(([k, , , p]) => (k !== 'sx' || (state.settings || {}).production) && (!p || perms.includes('*') || p.split(',').some((x) => perms.includes(x)))).map(([k, l, d]) => ({ k, l, d }));

/** Bản tổng hợp có tiền hàng, thu chi: chỉ vai trò xem được toàn bộ sổ. Quản lý, quản trị nhận sẵn; vai trò khác tự bật. */
export const canDigest = (perms) => ['*', 'settings', 'approve', 'post', 'reverse', 'debt', 'audit'].some((p) => perms.includes(p));
const digestByDefault = (perms) => ['*', 'settings', 'approve'].some((p) => perms.includes(p));

const hour = (v, d) => (Number.isInteger(v) && v >= 0 && v <= 23 ? v : d);
/** Đọc thiết lập đã lưu (chuỗi JSON hoặc đối tượng), bỏ phần lạ. digest.on = null: theo mặc định của vai trò. */
export function cleanPrefs(v) {
  let p = v; if (typeof v === 'string') { try { p = JSON.parse(v); } catch { p = null; } }
  if (!p || typeof p !== 'object') p = {};
  const q = p.quiet && typeof p.quiet === 'object' ? p.quiet : {}, g = p.digest && typeof p.digest === 'object' ? p.digest : {};
  return { off: Array.isArray(p.off) ? KEYS.filter((k) => p.off.includes(k)) : [], quiet: { on: q.on === true, from: hour(q.from, 21), to: hour(q.to, 6) }, digest: { on: typeof g.on === 'boolean' ? g.on : null, hour: hour(g.hour, 18) } };
}
export const digestOn = (prefs, perms) => canDigest(perms) && (prefs.digest.on === null ? digestByDefault(perms) : prefs.digest.on);
export const wants = (prefs, n, named) => !prefs.off.includes(topicOf(n, named));

/** Đang trong giờ yên lặng: điện thoại không rung, tin vẫn vào chuông. */
export function isQuiet(prefs, now = Date.now()) {
  const { on, from, to } = prefs.quiet; if (!on || from === to) return false;
  const h = vnNow(now).hour; return from < to ? h >= from && h < to : h >= from || h < to;
}

export async function loadPrefs(db, tid, accId) {
  const r = await db.prepare('SELECT config FROM tenant_integrations WHERE tenant_id = ? AND kind = ?').bind(tid, 'notify:' + accId).first();
  return cleanPrefs(r && r.config);
}
export async function savePrefs(db, tid, accId, by, v) {
  const p = cleanPrefs(v);
  await db.prepare(`INSERT INTO tenant_integrations (tenant_id, kind, config, updated_by, updated_at) VALUES (?, ?, ?, ?, datetime('now'))
    ON CONFLICT(tenant_id, kind) DO UPDATE SET config = excluded.config, updated_by = excluded.updated_by, updated_at = excluded.updated_at`).bind(tid, 'notify:' + accId, JSON.stringify(p), by).run();
  return p;
}
/** Giành một lượt gửi: chỉ yêu cầu đầu tiên đổi được giá trị nhận true, nên hai yêu cầu cùng lúc không gửi trùng. */
export async function claim(db, tid, kind, value) {
  const r = await db.prepare(`INSERT INTO tenant_integrations (tenant_id, kind, config, updated_at) VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(tenant_id, kind) DO UPDATE SET config = excluded.config, updated_at = excluded.updated_at WHERE tenant_integrations.config IS NOT excluded.config`).bind(tid, kind, value).run();
  return !!r.meta && r.meta.changes === 1;
}
