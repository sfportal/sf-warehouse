// Bộ dữ liệu mẫu nạp cho doanh nghiệp (Superadmin, hoặc hàng chờ sample_pending trong tenant_integrations).
// Ngày trong bộ mẫu được dời để ngày cuối (meta.sampleEnd) trùng ngày nạp, nên bảng tổng quan "30 ngày" luôn có số liệu.
// Bộ có meta.keepDates giữ nguyên ngày: số liệu bám mùa vụ và mốc thuế của đúng năm đó.
import DURIAN from './durian-30d.json';
import PROD from './durian-prod-30d.json';
import INPUT from './agri-input-30d.json';
import KRONGPAC from './htx-krongpac-2026.json';
import KETOAN from './ke-toan-mo-phong.json';
import { fetchPack, clearFiles, loadFiles } from './files.js';
import { ensureState, createSnapshot, gzip, validState } from '../store.js';
import { INDUSTRIES, industryOf } from '../industry.js';

export const SAMPLES = {
  'durian-30d': { label: 'Sầu riêng xuất khẩu – 30 ngày, 15 container, hiện trường', state: DURIAN },
  'durian-prod-30d': { label: 'HTX thu mua sầu riêng, bóc múi cấp đông xuất khẩu – 30 ngày, có module Sản xuất', state: PROD },
  'agri-input-30d': { label: 'Đại lý phân bón, thuốc BVTV – 30 ngày, hạn dùng, hiện trường', state: INPUT },
  'htx-krongpac-2026': { label: 'HTX sầu riêng tươi, cấp đông, sấy thăng hoa và phân hữu cơ – vụ 01/8 đến 31/12/2026, đủ công nợ, sản xuất, ký số', state: KRONGPAC, files: '/mau/htx-krongpac-2026.bin' },
  'ke-toan-mo-phong': { label: 'Công ty Mô Phỏng A – 22 bộ chứng từ tháng 12/2026 kèm bản PDF, có sẵn lỗi để tập soát với đơn vị kế toán', state: KETOAN, files: '/mau/ke-toan-mo-phong.bin' },
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z?)?$/;
function shift(v, ms) {
  if (typeof v === 'string') { if (!DATE_RE.test(v)) return v; const t = Date.parse(v.length === 10 ? v + 'T00:00:00Z' : v); if (isNaN(t)) return v; const s = new Date(t + ms).toISOString(); return v.length === 10 ? s.slice(0, 10) : s; }
  if (Array.isArray(v)) return v.map((x) => shift(x, ms));
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = shift(v[k], ms); return o; }
  return v;
}
/** Bản sao bộ mẫu, ngày dời về hôm nay (giờ Việt Nam). */
export function sampleState(id, company, today) {
  const sm = SAMPLES[id]; if (!sm) return null;
  let s = JSON.parse(JSON.stringify(sm.state));
  const end = (s.meta || {}).sampleEnd;
  if (end && !s.meta.keepDates) {
    const now = today || new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    const ms = Date.parse(now + 'T00:00:00Z') - Date.parse(end + 'T00:00:00Z');
    if (ms) { const derived = s.derived; s = shift(s, ms); s.derived = derived || {}; }
    s.meta.sampleEnd = now;
  }
  if (company) s.settings = Object.assign({}, s.settings, { company });
  return s;
}
/** Bộ mẫu phải đúng ngành doanh nghiệp đã chọn. Trả về câu báo lỗi hoặc null. */
export function sampleProblem(state, id) {
  const was = industryOf(state);
  return !was || industryOf(SAMPLES[id].state) === was ? null : 'Bộ dữ liệu mẫu này thuộc ngành khác. Doanh nghiệp đang dùng ngành "' + INDUSTRIES[was] + '".';
}
/** Thay dữ liệu doanh nghiệp bằng bộ mẫu (có bản sao lưu trước khi thay). Mã số thuế, địa chỉ của doanh nghiệp được giữ lại, trừ khi đó là thông tin của một bộ mẫu.
 *  http: {env, url} của yêu cầu, cần cho bộ có tệp kèm. Tệp nạp hỏng thì số liệu vẫn vào đủ, câu trả về nói rõ là thiếu tệp. */
export async function applySample(db, t, id, by, http) {
  const sm = SAMPLES[id]; if (!sm) throw new Error('Không có bộ dữ liệu mẫu ' + id);
  const { state: old } = await ensureState(db, t.id, t.name);
  const wrong = sampleProblem(old, id); if (wrong) throw new Error(wrong);
  await createSnapshot(db, t.id, { label: 'Trước khi nạp dữ liệu mẫu: ' + sm.label, kind: 'before-restore', by });
  const next = sampleState(id, t.name);
  const info = JSON.stringify((old.settings || {}).printInfo), ofSample = Object.values(SAMPLES).some((x) => JSON.stringify(x.state.settings.printInfo) === info);
  if (info && !ofSample) next.settings.printInfo = old.settings.printInfo;
  if ((old.settings || {}).production) next.settings.production = old.settings.production;
  if (!validState(next)) throw new Error('Bộ dữ liệu mẫu không hợp lệ.');
  await db.prepare("UPDATE mi_state SET state = ?, rev = rev + 1, updated_at = datetime('now') WHERE id = ?").bind(await gzip(JSON.stringify(next)), t.id).run();
  if (!http || !http.env) return sm.label;
  try { await clearFiles(http.env, t.id); if (sm.files) await loadFiles(http.env, t.id, await fetchPack(http.env, http.url, sm.files)); }
  catch (e) { console.error('sample files', e); return sm.label + ' (chưa nạp được tệp kèm)'; }
  return sm.label;
}
