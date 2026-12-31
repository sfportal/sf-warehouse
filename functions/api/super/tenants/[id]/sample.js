// POST /api/super/tenants/:id/sample {sample, confirm:'NAP-MAU'}
// Nạp bộ dữ liệu mẫu vào một doanh nghiệp (tự lưu bản sao dữ liệu hiện tại trước khi thay).
import { json, readJson } from '../../../../_lib/auth.js';
import { handle, needSuper, HttpErr, logAccount } from '../../../../_lib/admin.js';
import { ensureState } from '../../../../_lib/store.js';
import { industryOf } from '../../../../_lib/industry.js';
import { SAMPLES, applySample, sampleProblem } from '../../../../_lib/samples/index.js';

export const onRequestPost = handle(async (context) => {
  const { env, request, params, data } = context;
  const db = env.DB;
  needSuper(context, 'sample', params.id);
  const t = await db.prepare('SELECT id, code, name FROM tenants WHERE id = ?').bind(+params.id).first();
  if (!t) throw new HttpErr(404, 'Không tìm thấy doanh nghiệp.');
  const b = (await readJson(request)) || {};
  if (!SAMPLES[b.sample]) throw new HttpErr(400, 'Không có bộ dữ liệu mẫu này.');
  if (b.confirm !== 'NAP-MAU') throw new HttpErr(400, 'Cần xác nhận nạp dữ liệu mẫu.');
  const wrong = sampleProblem((await ensureState(db, t.id, t.name)).state, b.sample); if (wrong) throw new HttpErr(400, wrong);
  const by = 'super:' + data.superSession.account.email;
  const label = await applySample(db, t, b.sample, by, { env, url: request.url });
  await logAccount(db, t.id, by, t.code, 'Nạp dữ liệu mẫu', label);
  return json({ ok: true });
});

export const onRequestGet = () => json({ samples: Object.entries(SAMPLES).map(([id, s]) => ({ id, label: s.label, industry: industryOf(s.state) })) });
