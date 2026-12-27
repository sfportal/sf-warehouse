// POST /api/field/submit {uid, flow, submit, doc, party?} → ghi một phiếu hiện trường, trả {id, no, status, warn}
import { json, readJson } from '../../_lib/auth.js';
import { mutateState, SKIP } from '../../_lib/store.js';
import { handle, HttpErr } from '../../_lib/admin.js';
import { FLOWS, addFieldDoc } from '../../_lib/field.js';
import { notifyEvents, saveNotifications } from '../../_lib/notify.js';
import { pushEvents } from '../../_lib/push.js';

export const onRequestPost = handle(async (context) => {
  const { request, env, data } = context, s = data.session, db = env.DB;
  const b = await readJson(request);
  if (!b || typeof b !== 'object') throw new HttpErr(400, 'Dữ liệu không hợp lệ.');
  const F = FLOWS[b.flow]; if (!F) throw new HttpErr(400, 'Loại phiếu không hợp lệ.');
  if (!s.perms.includes('*') && !s.perms.includes(F[1])) throw new HttpErr(403, 'Tài khoản của bạn chưa được cấp quyền lập phiếu này.');
  const who = { id: s.user.id, name: s.user.name, role: s.viaSuper ? 'Superadmin' : s.user.role };
  let out, before;
  const res = await mutateState(db, s.tid, (S) => {
    before = { docs: { [F[0]]: (S.docs[F[0]] || []).slice() } };
    out = addFieldDoc(S, b, who);
    return out.duplicate ? SKIP : out;
  }, s.account.email).catch((e) => { throw /nhiều người sửa/.test(e.message) ? new HttpErr(409, e.message) : e; }); // điện thoại tự gửi lại
  if (!res.skipped) {
    try {
      const events = notifyEvents(before, { ...res.state, docs: { [F[0]]: res.state.docs[F[0]] } }, who);
      context.waitUntil(pushEvents(env, s.tid, who, events, res.state));
      await saveNotifications(db, s.tid, who, events);
    } catch (e) { console.error('notify', e); }
  }
  return json({ ok: true, ...out, rev: res.rev });
});
