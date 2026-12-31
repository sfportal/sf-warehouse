// Quyền của tài khoản Superadmin. Owner có mọi quyền và là người duy nhất quản lý tài khoản nhân sự.
export const SUPER_PERMS = {
  enter: 'Vào nhanh doanh nghiệp, như chủ doanh nghiệp (mỗi lần 3 giờ, có ghi nhật ký)',
  create: 'Tạo doanh nghiệp mới',
  edit: 'Sửa thông tin, người liên hệ; kích hoạt hoặc ngừng hoạt động doanh nghiệp',
  password: 'Đặt lại mật khẩu chủ doanh nghiệp, thêm chủ doanh nghiệp',
  export: 'Bật, tắt quyền xuất dữ liệu; tự xuất dữ liệu khi vào doanh nghiệp',
  sample: 'Nạp dữ liệu mẫu (thay toàn bộ dữ liệu kho)',
  system: 'Xem lỗi, log và nhận cảnh báo của toàn hệ thống',
  ketoan: 'Cổng kế toán: đơn vị kế toán, liên kết với doanh nghiệp, công tắc',
  phi: 'Phí và thu tiền: công tắc phí, bảng kê, ghi khoản đã thu, gói phần mềm',
  guide: 'Xem roadmap, quản lý link và góp ý của trang quy trình',
};
/** Tên ngắn để hiện trong bảng và nhật ký. */
export const SUPER_SHORT = { enter: 'Vào nhanh', create: 'Tạo doanh nghiệp', edit: 'Sửa, ngừng hoạt động', password: 'Mật khẩu chủ', export: 'Xuất dữ liệu', sample: 'Dữ liệu mẫu', system: 'Hệ thống, log', ketoan: 'Cổng kế toán', phi: 'Phí, thu tiền', guide: 'Quy trình, roadmap' };
export const parsePerms = (v) => { try { const a = typeof v === 'string' ? JSON.parse(v) : v; return Object.keys(SUPER_PERMS).filter((p) => Array.isArray(a) && a.includes(p)); } catch { return []; } };
export const superCan = (acc, p) => !!acc && (acc.isOwner || (p !== 'owner' && acc.perms.includes(p)));
/** Tài khoản có được giao doanh nghiệp này không. */
export const superSees = (acc, tid) => !!acc && (acc.isOwner || acc.allTenants || acc.tenants.includes(+tid));

// Khu vực cần quyền riêng (trang và API). API doanh nghiệp tự kiểm tra theo từng việc.
const AREAS = [[/^\/(api\/)?super\/(system|logs|push)\b/, 'system'], [/^\/(api\/)?super\/(quy-trinh|roadmap)\b/, 'guide'], [/^\/(api\/)?super\/staff\b/, 'owner'], [/^\/super\/ke-toan\b/, 'ketoan'], [/^\/super\/phi\b/, 'phi']];
export const areaPerm = (path) => (AREAS.find(([re]) => re.test(path)) || [])[1] || null;
