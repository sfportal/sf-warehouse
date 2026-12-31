// Công tắc của từng doanh nghiệp. Lưu ở tenant_integrations, kind = 'ketoan'. Không có dòng, đọc lỗi hoặc giá trị lạ: coi như tắt, miễn phí, không khóa ai.
import { vnDay } from './lich.js';
export const NHOM = {
  kt: { l: 'Kế toán liên kết', v: { tat: 'Tắt', bat: 'Bật' }, perm: 'ketoan' },
  phi: { l: 'Phí soát', v: { mien: 'Miễn phí', tinh: 'Tính thử', thu: 'Thu phí' }, perm: 'phi' },
  tep: { l: 'Tệp chứng từ', v: { tai: 'Được tải', xem: 'Chỉ xem' }, perm: 'phi' },
  pm: { l: 'Phần mềm, SKU, chứng từ đầu ra', v: { mien: 'Miễn phí', tinh: 'Tính thử', thu: 'Thu phí' }, perm: 'phi' },
};
export const MAC_DINH = { kt: 'tat', phi: 'mien', tep: 'tai', pm: 'mien' };
export const BO_MAU = {
  giu: { l: 'Giữ nguyên', d: 'Như bản đang dùng, không có gì mới', set: { ...MAC_DINH } },
  thu: { l: 'Thử kế toán', d: 'Cho 1 đến 3 khách đầu tiên, chưa thu tiền', set: { kt: 'bat', phi: 'tinh', tep: 'tai', pm: 'mien' } },
  cophi: { l: 'Kế toán có phí', d: 'Khách đã thử và đồng ý, phần mềm vẫn miễn phí', set: { kt: 'bat', phi: 'thu', tep: 'tai', pm: 'mien' } },
  daydu: { l: 'Thu phí đầy đủ', d: 'Khách mới, hoặc khách cũ đã đồng ý bằng văn bản', set: { kt: 'bat', phi: 'thu', tep: 'xem', pm: 'thu' } },
};
export const BAO_TRUOC = 15; // ngày báo trước khi bật thu phí hoặc chỉ xem cho khách đang chạy
export const clean = (o) => { const r = { ...MAC_DINH }; for (const k of Object.keys(NHOM)) if (o && Object.hasOwn(NHOM[k].v, o[k])) r[k] = o[k]; return r; };
export function parse(raw) { try { const c = JSON.parse(raw); return c && typeof c === 'object' ? c : {}; } catch { return {}; } }
/** Công tắc đang có hiệu lực. soon: thay đổi đã hẹn ngày. mo: đang mở bàn giao hồ sơ tới giờ này. */
export function cfgOf(raw, now = Date.now()) {
  const c = typeof raw === 'string' ? parse(raw) : raw || {}, due = c.next && c.next.from <= vnDay(now);
  const set = clean(due ? c.next.set : c.set);
  return { ...set, soon: c.next && !due ? { from: c.next.from, set: clean(c.next.set) } : null, mo: c.mo && c.mo > new Date(now).toISOString() ? c.mo : null };
}
/** Thay đổi nào làm khách đang chạy phải trả tiền hoặc bớt quyền. */
export const needsNotice = (a, b) => (b.phi === 'thu' && a.phi !== 'thu') || (b.pm === 'thu' && a.pm !== 'thu') || (b.tep === 'xem' && a.tep !== 'xem');
export const diff = (a, b) => Object.keys(NHOM).filter((k) => a[k] !== b[k]).map((k) => ({ k, l: NHOM[k].l, a: NHOM[k].v[a[k]], b: NHOM[k].v[b[k]] }));
export const diffText = (a, b) => diff(a, b).map((x) => `${x.l}: ${x.a} sang ${x.b}`).join('; ') || 'không đổi';
/** Doanh nghiệp đang bị giới hạn tệp chỉ xem (không trong 72 giờ bàn giao). Nhận chuỗi thiết lập trong phiên. */
export const fileLock = (raw) => { if (!raw) return false; const c = cfgOf(raw); return c.tep === 'xem' && !c.mo; };
/** Phần gửi kèm cho ứng dụng lúc mở. Chưa bật gì thì không thêm gì, ứng dụng chạy đúng như trước. "Tính thử" phí phần mềm không hiện cho khách. */
export function forApp(s) {
  if (!s.kt) return {}; const c = cfgOf(s.kt), xem = !s.viaSuper && fileLock(s.kt);
  const soon = c.soon ? { from: c.soon.from, doi: diff({ ...c, pm: c.pm === 'thu' ? 'thu' : 'mien' }, { ...c.soon.set, pm: c.soon.set.pm === 'thu' ? 'thu' : 'mien' }).map((x) => x.l + ': ' + x.b) } : null;
  return c.kt === 'bat' || c.tep === 'xem' || c.pm === 'thu' || (soon && soon.doi.length) ? { kt: { lk: c.kt === 'bat', xem, tep: c.tep, thu: c.pm === 'thu', soon, mo: c.mo } } : {};
}
