// POST /quy-trinh/gop-y — người xem trang quy trình gửi góp ý. Phải đã nhập đúng PIN (hoặc là Superadmin).
import { json, fail, readJson, getSuperSession } from '../_lib/auth.js';
import { readShare, canView, parseFeedback, addFeedback } from '../_lib/guide-share.js';

export async function onRequestPost({ request, env }) {
  const share = await readShare(env.DB);
  const viewer = share && share.enabled && (await canView(share, request));
  if (!viewer && !(await getSuperSession(env, request))) return fail(401, 'Phiên xem đã hết. Hãy chép lại nội dung góp ý, tải lại trang và nhập mã PIN.');
  const f = parseFeedback(await readJson(request));
  if (f.problem) return fail(400, f.problem, { field: f.field });
  if (!(await addFeedback(env.DB, request, f))) return fail(429, 'Bạn đã gửi nhiều góp ý. Hãy thử lại sau một giờ.');
  return json({ ok: true });
}
