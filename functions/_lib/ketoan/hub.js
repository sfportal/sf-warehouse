// Chỗ nối giữa các phần của cổng kế toán. Phần sau đăng ký vào phần trước, phần trước không biết phần sau,
// nên bỏ một phần chỉ cần bỏ dòng của nó trong index.js.
const H = {};
export const on = (name, fn) => { (H[name] ||= []).push(fn); };
/** Gọi các hàm đã đăng ký, trả về mảng kết quả khác rỗng. */
export async function emit(name, arg) { const out = []; for (const f of H[name] || []) { const r = await f(arg); if (r != null) out.push(r); } return out; }
