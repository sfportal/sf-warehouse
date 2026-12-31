// Bản tổng hợp cuối ngày cho quản lý: hôm nay làm được gì, còn việc gì chờ xử lý.
//  - digestOf: tính từ dữ liệu kho, không cần tính lại FIFO nên nhẹ.
//  - runDigests: gửi cho các tài khoản đã đến giờ. Được gọi khi có người đang mở ứng dụng (api/notify.js) và theo lịch hẹn (api/digest.js).
//    Mỗi tài khoản mỗi ngày một bản, dù gọi bao nhiêu lần.
import { deliver, personOf } from './push.js';
import { addDays, claim, cleanPrefs, digestOn, vnNow } from './prefs.js';
import { logError } from './syslog.js';

const n0 = (n) => Math.round(+n || 0).toLocaleString('vi-VN');
const short = (n) => { const a = Math.abs(n), f = (x, d) => (Math.round(x * 10 ** d) / 10 ** d).toLocaleString('vi-VN'); return a >= 1e9 ? f(n / 1e9, 2) + ' tỷ' : a >= 1e6 ? f(n / 1e6, a >= 1e8 ? 0 : 1) + ' triệu' : n0(n) + ' đ'; };
const amt = (d) => (d.lines || []).reduce((s, l) => s + (+l.qty || 0) * (+l.price || 0), 0), sum = (a, f) => a.reduce((s, x) => s + (+f(x) || 0), 0);
const vnDay = (iso) => { const t = Date.parse(iso || ''); return t ? vnNow(t).day : ''; };
const dm = (d) => d.slice(8, 10) + '/' + d.slice(5, 7);

/** {day, today: [{t, v, go}], todo: [{t, v, go, bad}], empty}. */
export function digestOf(S, now = Date.now()) {
  const { day } = vnNow(now), local = new Date(now + 7 * 3600e3).toISOString().slice(0, 16), today = [], todo = [], D = S.docs || {};
  const L = (k) => (D[k] || []).filter((d) => d && d.status !== 'CANCELLED'), add = (t, v, go) => today.push({ t, v, go }), need = (t, v, go, bad) => todo.push({ t, v, go, bad: !!bad });
  const flow = (list) => { const ok = list.filter((d) => d.status === 'POSTED'), w = list.length - ok.length; return [ok.length ? ok.length + ' phiếu đã ghi sổ, ' + short(sum(ok, amt)) : '', w ? w + ' phiếu chưa ghi sổ' : ''].filter(Boolean).join(' · '); };
  const rc = L('receipts').filter((d) => d.date === day), sales = L('outbounds').filter((d) => d.outType === 'Sales'), ob = sales.filter((d) => d.date === day);
  if (rc.length) add('Nhập kho', flow(rc), 'list/receipts');
  if (ob.length) add('Bán hàng', flow(ob), 'list/outbounds');
  const gave = sales.filter((d) => d.delivery && vnDay(d.delivery.at) === day), lack = gave.filter((d) => +d.delivery.short > 0);
  if (gave.length) add('Giao hàng', gave.length + ' đơn đã giao' + (lack.length ? ', ' + lack.length + ' đơn giao thiếu' : ''), 'ops');
  const pay = (S.payments || []).filter((p) => p && p.status !== 'CANCELLED' && p.date === day), inn = sum(pay.filter((p) => p.type !== 'PAY'), (p) => p.amount), out = sum(pay.filter((p) => p.type === 'PAY'), (p) => p.amount);
  if (pay.length) add('Thu, chi', 'Thu ' + short(inn) + ' · chi ' + short(out), 'debt/payments');
  const bad = [...L('disposals'), ...L('returns').filter((d) => !d.prodId)].filter((d) => d.date === day);
  if (bad.length) add('Hoàn, hủy hàng', bad.length + ' phiếu', 'list/disposals');
  const P = (S.settings || {}).production ? (S.productions || []).filter((p) => p && p.status !== 'CANCELLED') : [], open = P.filter((p) => p.status === 'OPEN');
  const born = P.filter((p) => vnDay(p.createdAt) === day), done = P.filter((p) => p.status === 'DONE' && vnDay(p.doneAt) === day), logs = sum(P, (p) => (p.logs || []).filter((l) => String(l.at).slice(0, 10) === day).length);
  if (born.length || done.length || logs) add('Sản xuất', [born.length ? 'mở ' + born.length + ' mẻ' : '', done.length ? 'hoàn tất ' + done.length + ' mẻ' : '', logs ? logs + ' lần ghi nhật ký' : '', open.length ? open.length + ' mẻ đang làm' : ''].filter(Boolean).join(', '), 'prod');
  const undone = Object.keys(D).flatMap((k) => D[k].map((d) => ({ k, d }))).filter(({ d }) => d && d.status === 'CANCELLED' && (d.history || []).some((h) => h && h.to === 'CANCELLED' && vnDay(h.at || h.ts) === day));
  if (undone.length) add('Đảo, hủy phiếu', undone.length + ' phiếu: ' + undone.slice(0, 3).map((x) => x.d.no).join(', ') + (undone.length > 3 ? '…' : ''), 'list/' + undone[0].k);

  const all = Object.keys(D).flatMap((k) => L(k).map((d) => ({ k, d }))), wait = all.filter((x) => x.d.status === 'SUBMITTED'), appr = all.filter((x) => x.d.status === 'APPROVED'), first = (a) => 'list/' + a[0].k;
  const old = wait.filter((x) => x.d.date && x.d.date <= addDays(day, -2)).length;
  if (wait.length) need('Phiếu kho chờ duyệt', wait.length + ' phiếu' + (old ? ', ' + old + ' phiếu từ 2 ngày trước' : ''), first(wait), old);
  const kk = (S.counts || []).filter((c) => c && c.status === 'SUBMITTED'); if (kk.length) need('Kiểm kê chờ duyệt', kk.map((c) => c.no).slice(0, 3).join(', '), 'count');
  if (appr.length) need('Đã duyệt, chờ ghi sổ', appr.length + ' phiếu', first(appr));
  const settled = new Set((S.payments || []).filter((p) => p && p.collectDoc && (p.status !== 'CANCELLED' || p.collectNo)).map((p) => p.collectDoc)), cash = [...L('outbounds'), ...L('receipts')].filter((d) => d.collect && +d.collect.amount > 0 && !settled.has(d.id));
  if (cash.length) need('Tiền hiện trường chờ xác nhận', cash.length + ' khoản, ' + short(sum(cash, (d) => d.collect.amount)), 'debt/payments');
  const slow = sales.filter((d) => d.delivery && d.delivery.planAt && !['done', 'issue'].includes(d.delivery.status) && d.delivery.planAt < local); if (slow.length) need('Đơn giao trễ hẹn', slow.map((d) => d.no).slice(0, 3).join(', ') + (slow.length > 3 ? ' và ' + (slow.length - 3) + ' đơn khác' : ''), 'ops', 1);
  const late = open.filter((p) => p.due && p.due < day); if (late.length) need('Mẻ sản xuất trễ hẹn', late.map((p) => p.no).slice(0, 3).join(', ') + (late.length > 3 ? ' và ' + (late.length - 3) + ' mẻ khác' : ''), 'prod', 1);
  const paper = (S.dossiers || []).filter((x) => x && x.expires && !x.na && !x.replaced && x.type !== 'phanbon' && x.expires <= addDays(day, 30)), gone = paper.filter((x) => x.expires < day).length;
  if (paper.length) need('Giấy tờ hết hạn, sắp hết hạn', [gone ? gone + ' đã hết hạn' : '', paper.length - gone ? paper.length - gone + ' hết hạn trong 30 ngày' : ''].filter(Boolean).join(', '), 'hoso', gone);
  return { day, today, todo, empty: !today.length && !todo.length };
}

/** Nội dung ngắn cho màn hình khóa và chuông. */
export function digestText(g) {
  return { title: 'Tổng hợp ' + dm(g.day) + (g.todo.length ? ': ' + g.todo.length + ' việc cần xử lý' : ': không còn việc chờ'),
    body: [...g.today.map((x) => x.t + ': ' + x.v), ...g.todo.map((x) => 'Cần xử lý: ' + x.t.toLowerCase() + ', ' + x.v)].join('\n').slice(0, 300) || 'Hôm nay chưa có phát sinh.' };
}
export const digestPayload = (g) => { const t = digestText(g); return { ...t, body: t.body.length > 240 ? t.body.slice(0, 239) + '…' : t.body, tag: 'sf-digest', url: '/?open=digest%2F' + g.day }; };

/** Gửi bản tổng hợp cho các tài khoản của một doanh nghiệp đã đến giờ. Trả về số bản đã gửi. */
export async function runDigests(env, tid, state, now = Date.now()) {
  const db = env.DB, { day, hour } = vnNow(now);
  const r = await db.prepare(`SELECT a.id, a.user_id, a.is_owner, i.config AS prefs FROM accounts a JOIN tenants t ON t.id = a.tenant_id
    LEFT JOIN tenant_integrations i ON i.tenant_id = a.tenant_id AND i.kind = 'notify:' || a.id
    LEFT JOIN tenant_integrations g ON g.tenant_id = a.tenant_id AND g.kind = 'digest:' || a.id
    WHERE a.tenant_id = ? AND a.status = 'Active' AND t.status = 'Active' AND g.config IS NOT ?`).bind(tid, day).all();
  const due = (r.results || []).map((a) => ({ a, p: personOf(a, state), prefs: cleanPrefs(a.prefs) })).filter((x) => x.p && digestOn(x.prefs, x.p.perms) && hour >= x.prefs.digest.hour);
  if (!due.length) return 0;
  const g = digestOf(state, now), text = digestText(g), todo = []; let n = 0;
  for (const { a, p } of due) {
    if (!(await claim(db, tid, 'digest:' + a.id, day)) || g.empty) continue; // máy khác vừa gửi, hoặc ngày không có gì để báo
    await db.prepare('INSERT INTO notifications (tenant_id, actor_name, event, doc_kind, doc_id, doc_no, title, body, to_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').bind(tid, 'Hệ thống', 'digest', 'digest', day, day, text.title, text.body, '#' + p.user.id).run();
    const subs = await db.prepare('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE tenant_id = ? AND account_id = ? ORDER BY updated_at DESC LIMIT 5').bind(tid, a.id).all();
    for (const sub of subs.results || []) todo.push({ sub, payload: digestPayload(g) });
    n++;
  }
  if (todo.length) await deliver(env, todo.slice(0, 45), tid);
  return n;
}

const next = new Map(); // mỗi máy chủ biên hỏi lại tối đa một lần mỗi phút cho mỗi doanh nghiệp
export const digestSoon = (tid) => next.delete(tid);
/** Gọi từ lượt hỏi thông báo của người đang mở ứng dụng; không làm hỏng lượt hỏi đó. */
export async function digestTick(env, tid, state) {
  const now = Date.now(); if ((next.get(tid) || 0) > now) return;
  if (next.size > 500) next.clear();
  next.set(tid, now + 60e3);
  try { await runDigests(env, tid, state); }
  catch (e) { console.error('digest', e); if (!/no such table/i.test(String(e && e.message))) await logError(env, { source: 'server', message: 'Tổng hợp cuối ngày: ' + (e && e.message), stack: e && e.stack, tenantId: tid }); }
}
