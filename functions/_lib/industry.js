// Ngành kinh doanh của doanh nghiệp (settings.bizType). Tính năng đi theo ngành nên đã chọn là cố định.
export const INDUSTRIES = {
  fresh: 'Trái cây tươi, nông sản sau chế biến',
  input: 'Phân bón, thuốc BVTV, vật tư nông nghiệp',
  fmcg: 'Hàng tiêu dùng nhanh (FMCG)',
};
export const ORG_TYPES = { 'htx-sx': 'Hợp tác xã sản xuất', 'htx-tm': 'Hợp tác xã thu mua', 'htx-ca': 'Hợp tác xã sản xuất và thu mua' };
export const validIndustry = (k) => typeof k === 'string' && Object.hasOwn(INDUSTRIES, k);
export const industryOf = (state) => { const k = ((state && state.settings) || {}).bizType; return validIndustry(k) ? k : ''; };

/** Chọn ngành lần đầu; FMCG thêm sẵn đơn vị tính thường dùng như khi chọn trong phần mềm. */
export function setIndustry(state, k) {
  state.settings = Object.assign({}, state.settings, { bizType: k });
  if (k === 'fmcg') state.units = [...new Set([...(state.units || []), 'Lon', 'Gói', 'Lốc'])];
}

/** Giữ ngành đã chọn khi lưu dữ liệu: bản mới thiếu ngành thì điền lại, đổi sang ngành khác thì trả về câu báo lỗi. */
export function industryProblem(cur, next) {
  const was = industryOf(cur), v = (next.settings || {}).bizType;
  if (v && !validIndustry(v) && v !== ((cur.settings || {}).bizType)) return 'Ngành kinh doanh không hợp lệ.';
  if (!was || v === was) return null;
  if (v) return 'Ngành kinh doanh đã chọn là "' + INDUSTRIES[was] + '" và không đổi được.';
  next.settings = Object.assign({}, next.settings, { bizType: was });
  return null;
}
