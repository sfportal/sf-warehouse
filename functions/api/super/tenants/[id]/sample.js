// POST /api/super/tenants/:id/sample {sample, confirm:'NAP-MAU'}
// Nạp bộ dữ liệu mẫu vào một doanh nghiệp (tự lưu bản sao dữ liệu hiện tại trước khi thay).
import { json, readJson } from '../../../../_lib/auth.js';
import { ensureState, createSnapshot, gzip, validState } from '../../../../_lib/store.js';
import { handle, HttpErr, logAccount } from '../../../../_lib/admin.js';
import DURIAN from '../../../../_lib/samples/durian-30d.json';

const SAMPLES = { 'durian-30d': { label: 'Sầu riêng xuất khẩu – 30 ngày, 15 container', state: DURIAN } };

export const onRequestPost = handle(async (context) => {
  const { env, request, params, data } = context;
  const db = env.DB;
  const t = await db.prepare('SELECT id, code, name FROM tenants WHERE id = ?').bind(+params.id).first();
  if (!t) throw new HttpErr(404, 'Không tìm thấy doanh nghiệp.');
  const b = (await readJson(request)) || {};
  const sm = SAMPLES[b.sample];
  if (!sm) throw new HttpErr(400, 'Không có bộ dữ liệu mẫu này.');
  if (b.confirm !== 'NAP-MAU') throw new HttpErr(400, 'Cần xác nhận nạp dữ liệu mẫu.');
  const by = 'super:' + data.superSession.account.email;
  await ensureState(db, t.id, t.name);
  await createSnapshot(db, t.id, { label: 'Trước khi nạp dữ liệu mẫu: ' + sm.label, kind: 'before-restore', by });
  const next = JSON.parse(JSON.stringify(sm.state));
  next.settings = Object.assign({}, next.settings, { company: t.name });
  if (!validState(next)) throw new HttpErr(500, 'Bộ dữ liệu mẫu không hợp lệ.');
  await db.prepare("UPDATE mi_state SET state = ?, rev = rev + 1, updated_at = datetime('now') WHERE id = ?").bind(await gzip(JSON.stringify(next)), t.id).run();
  await logAccount(db, t.id, by, t.code, 'Nạp dữ liệu mẫu', sm.label);
  return json({ ok: true });
});

export const onRequestGet = () => json({ samples: Object.entries(SAMPLES).map(([id, s]) => ({ id, label: s.label })) });
