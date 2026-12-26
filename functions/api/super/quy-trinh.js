// Cài đặt link công khai của trang quy trình.
//   GET  /api/super/quy-trinh                      trạng thái (không bao giờ trả PIN), góp ý của người xem
//   POST /api/super/quy-trinh {pin} | {enabled}    đặt / đổi PIN (tự bật link) | bật, tắt link
//   POST /api/super/quy-trinh {feedback, action}   đánh dấu góp ý: 'done' | 'open' | 'delete'
import { json, fail, readJson } from '../../_lib/auth.js';
import { cleanPin, pinProblem, readShare, setPin, setEnabled, listFeedback, markFeedback, deleteFeedback } from '../../_lib/guide-share.js';

const view = (s) => (s ? { hasPin: true, enabled: !!s.enabled, opens: s.opens, lastOpenAt: s.last_open_at, updatedBy: s.updated_by, updatedAt: s.updated_at } : { hasPin: false, enabled: false, opens: 0 });

const all = async (db) => { const [s, f] = await Promise.all([readShare(db), listFeedback(db)]); return json({ ...view(s), ...f }); };

export async function onRequestGet({ env, data }) {
  if (!data.superSession) return fail(401, 'Cần đăng nhập Superadmin.');
  return all(env.DB);
}

export async function onRequestPost({ env, request, data }) {
  if (!data.superSession) return fail(401, 'Cần đăng nhập Superadmin.');
  const b = await readJson(request), by = data.superSession.account.email;
  if (b && typeof b.pin === 'string') {
    const pin = cleanPin(b.pin), p = pinProblem(pin);
    if (p) return fail(400, p);
    await setPin(env.DB, pin, by);
  } else if (b && typeof b.enabled === 'boolean') {
    if (!(await setEnabled(env.DB, b.enabled, by))) return fail(400, 'Hãy đặt mã PIN trước khi bật link.');
  } else if (b && Number.isInteger(b.feedback) && ['done', 'open', 'delete'].includes(b.action)) {
    if (b.action === 'delete') await deleteFeedback(env.DB, b.feedback);
    else await markFeedback(env.DB, b.feedback, b.action === 'done', by);
  } else return fail(400, 'Dữ liệu không hợp lệ.');
  return all(env.DB);
}
