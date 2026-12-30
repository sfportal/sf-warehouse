// /api/tin-thue — tin thuế từ trang nhà nước, dùng chung cho mọi doanh nghiệp.
// GET trả danh sách. POST lấy tin nếu đã đến kỳ (lịch hẹn .github/workflows/tin-thue.yml, hoặc khi có người mở trang mà kỳ này chưa lấy).
// Không cần đăng nhập: nội dung là tin công khai, lời gọi không nhận tham số, gọi thừa không tải thêm (mỗi nguồn mỗi giờ tối đa một lượt).
// Mỗi lời gọi chỉ đọc một nguồn cho nhẹ máy chủ; more: true nghĩa là gọi tiếp để đọc nguồn kế.
import { json } from '../_lib/auth.js';
import { newsFor, refresh } from '../_lib/tin-thue.js';

export const onRequestGet = async ({ env }) => json(await newsFor(env.DB));
export async function onRequestPost({ env }) { const more = await refresh(env.DB); return json({ ...(await newsFor(env.DB)), more }); }
