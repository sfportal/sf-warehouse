// /api/tin-thue — tin thuế từ trang nhà nước, dùng chung cho mọi doanh nghiệp.
// GET trả danh sách. POST lấy tin nếu đã đến kỳ (khi có người mở trang mà kỳ này chưa lấy).
// Không cần đăng nhập: nội dung là tin công khai, lời gọi không nhận tham số, gọi thừa không tải thêm (mỗi nguồn mỗi giờ tối đa một lượt).
// Mỗi lời gọi chỉ đọc một nguồn cho nhẹ máy chủ; more: true nghĩa là gọi tiếp để đọc nguồn kế.
// PUT nhận trang do lịch .github/workflows/tin-thue.yml đọc hộ: hai trang của Chính phủ không trả lời máy chủ Cloudflare (mã 530). Chỉ nhận khi có chữ ký của đúng lịch đó.
import { json } from '../_lib/auth.js';
import { fromWorkflow } from '../_lib/github-oidc.js';
import { deliver, newsFor, refresh } from '../_lib/tin-thue.js';

export const AUD = 'https://sf-warehouse.pages.dev/api/tin-thue';
const MAX = 8e6;

export const onRequestGet = async ({ env }) => json(await newsFor(env.DB));
export async function onRequestPost({ env }) { const more = await refresh(env.DB); return json({ ...(await newsFor(env.DB)), more }); }
export async function onRequestPut({ env, request }) {
  if (!(await fromWorkflow(request, { aud: AUD, workflow: 'tin-thue.yml' }))) return json({ error: 'Không có quyền gửi tin.' }, 401);
  if (+(request.headers.get('Content-Length') || 0) > MAX) return json({ error: 'Nội dung quá lớn.' }, 413);
  let b; try { b = await request.json(); } catch { b = null; }
  const r = b && (await deliver(env.DB, b.id, b.pages));
  return r ? json(r) : json({ error: 'Nội dung không đúng dạng.' }, 400);
}
