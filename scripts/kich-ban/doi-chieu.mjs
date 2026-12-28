// Phép tính độc lập để đối chiếu: chỉ đọc danh sách sự việc thô, không dùng hàm hay số liệu nào của phần mềm.
const r = Math.round, by = (a, f) => a.reduce((m, x) => { const k = f(x); (m[k] = m[k] || []).push(x); return m; }, {});
const sumL = (e) => e.lines.reduce((t, l) => t + (e.t === 'mua' ? l[2] * l[3] : l[1] * l[2]), 0);
const DAY = 864e5, d0 = (s) => Date.parse(s + 'T00:00:00Z'), iso = (n) => new Date(n).toISOString().slice(0, 10);
const HOL = ['2027-01-01', '2027-04-30', '2027-05-03', '2027-09-02', '2027-09-03', '2027-11-24'];
const next = (s) => { let t = d0(s) + DAY; while ([0, 6].includes(new Date(t).getUTCDay()) || HOL.includes(iso(t))) t += DAY; return iso(t); };

/* Kho và giá vốn: từng lô một dòng, xuất lô vào trước trước */
export function kho(K) {
  const lots = [], cogs = {}, src = {}, ev = K.ev.map((e, i) => ({ ...e, i })), ord = { mua: 1, ban: 3, tra: 4 };
  const buys = ev.filter((e) => e.t === 'mua'), wt = (p) => K.P.find((x) => x.id === p).weightKg || 1;
  const extra = {}; // chi phí vốn hóa theo lô
  ev.filter((e) => e.t === 'phi').forEach((f) => { const L = buys.filter((b) => f.of.includes(b.id)).flatMap((b) => b.lines);
    f.lines.forEach(([ty, amt, how]) => { if (ty === 'vat') return; const w = L.map((l) => (how === 'qty' ? l[2] : how === 'weight' ? l[2] * wt(l[0]) : l[2] * l[3])), tot = w.reduce((a, b) => a + b, 0); L.forEach((l, i) => { extra[l[1]] = (extra[l[1]] || 0) + (ty === 'discount' ? -1 : 1) * amt * w[i] / tot; }); }); });
  ev.filter((e) => ord[e.t]).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : ord[a.t] - ord[b.t] || a.i - b.i)).forEach((e) => {
    if (e.t === 'mua') e.lines.forEach(([p, lot, q, u]) => lots.push({ p, lot, q, q0: q, buy: e.id, cost: (q * u + (extra[lot] || 0)) / q }));
    if (e.t === 'ban') { cogs[e.id] = 0; src[e.id] = []; e.lines.forEach(([p, q]) => { for (const x of lots) { if (x.p !== p || x.q <= 0 || q <= 0) continue; const t = Math.min(q, x.q); x.q -= t; q -= t; cogs[e.id] += t * x.cost; src[e.id].push({ x, t }); } if (q > 1e-6) throw new Error(K.code + ' thiếu hàng ' + e.id + ' ' + p); }); }
    if (e.t === 'tra') e.lines.forEach(([p, q]) => { const s = src[e.of].filter((y) => y.x.p === p); if (s.length !== 1) throw new Error('phiếu trả phải thuộc một lô'); s[0].x.q += q; cogs[e.of] -= q * s[0].x.cost; e.lot = s[0].x.lot; });
  });
  return { lots, cogs, src, ret: Object.fromEntries(ev.filter((e) => e.t === 'tra').map((e) => { const s = src[e.of]; return [e.id, e.lines.map(([p]) => s.find((y) => y.x.p === p).x.lot)]; })), value: lots.reduce((t, x) => t + x.q * x.cost, 0) };
}
/* Chia tiền cho từng lần mua hoặc bán: phần có chỉ định trước, còn lại trả cho lần cũ nhất */
function tra(K, kind, who, key) {
  const docs = K.ev.filter((e) => e.t === kind && e[key] === who).sort((a, b) => d0(a.date) - d0(b.date)).map((e) => ({ e, amt: r(sumL(e)), cash: 0, bank: 0 })), ps = K.ev.filter((e) => e.t === (kind === 'mua' ? 'chi' : 'thu') && e[key] === who).sort((a, b) => d0(a.date) - d0(b.date));
  ps.forEach((p) => { let m = p.amt; [...docs.filter((x) => p.of.includes(x.e.id)), ...docs].forEach((x) => { const t = Math.min(m, x.amt - x.cash - x.bank); if (t > 0) { x[p.how === 'Tiền mặt' ? 'cash' : 'bank'] += t; m -= t; } }); });
  return { docs, bal: docs.reduce((t, x) => t + x.amt, 0) - ps.reduce((t, p) => t + p.amt, 0) };
}
export function congNo(K) { return { ncc: Object.fromEntries(K.S.map((s) => [s.id, tra(K, 'mua', s.id, 's').bal])), khach: Object.fromEntries(K.K.map((c) => [c.id, tra(K, 'ban', c.id, 'c').bal])) }; }
/* Nghị định 320/2025, 441/2026: cộng tiền mua một người bán trong ngày, từ 5 triệu mà có tiền mặt thì phần tiền mặt có rủi ro */
export function tienMat(K) {
  const out = {}; const person = ['Nhà vườn', 'Lái cá nhân', 'Thành viên HTX'];
  K.S.forEach((s) => Object.entries(by(tra(K, 'mua', s.id, 's').docs, (x) => x.e.date)).forEach(([d, L]) => { const cash = L.reduce((t, x) => t + x.cash, 0), buy = L.reduce((t, x) => t + x.amt, 0); if (cash) out[s.id + ' ' + d] = [buy, cash, buy < 5e6 ? 'duoi' : s.hardArea && person.includes(s.kind) ? 'mien' : 'rui']; }));
  return out;
}
const exp = (K, e) => !!e.cont || (K.K.find((c) => c.id === e.c) || {}).kind === 'Xuất khẩu';
/* Nghị định 254/2026: trong nước lập ngày giao, xuất khẩu lập chậm nhất ngày làm việc sau thông quan */
export function hoaDon(K, today) { return Object.fromEntries(K.ev.filter((e) => e.t === 'ban' && !(e.vatNo || (e.ex || {}).vatNo)).map((e) => { const due = exp(K, e) ? (e.ex.customsDate ? next(e.ex.customsDate) : null) : e.date; return [e.id, due === null ? null : Math.max(0, (d0(today) - d0(due)) / DAY)]; })); }
/* Thuế suất theo ngày giao, mặt hàng, người mua */
export function thueSuat(K, e) {
  if (exp(K, e)) return ['0%']; const c = K.K.find((x) => x.id === e.c), org = !!c.tax || /^(công ty|htx)/i.test(c.name);
  return [...new Set(e.lines.map(([p]) => { const x = K.P.find((y) => y.id === p); if (K.biz === 'fresh' && ['5%', 'KKKNT'].includes(x.vat)) return org ? 'KKKNT' : '5%'; return x.vat === '8%' && !['Phân bón', 'Thuốc bảo vệ thực vật'].includes(x.ptype) && e.date >= '2027-01-01' ? '10%' : x.vat; }))];
}
export function doanhThu(K, y) { const m = Array(12).fill(0); K.ev.forEach((e) => { if (e.date.slice(0, 4) !== String(y)) return; const i = +e.date.slice(5, 7) - 1; if (e.t === 'ban') m[i] += sumL(e); if (e.t === 'tra') { const o = K.ev.find((x) => x.id === e.of); e.lines.forEach(([p, q]) => { m[i] -= q * o.lines.find((l) => l[0] === p)[2]; }); } }); return m.map(r); }
/* Hoàn thuế quý 4: chỉ tính container đủ 7 loại giấy tờ */
export function hoanThue(K, kq) {
  const X = K.ev.filter((e) => e.t === 'ban' && exp(K, e)); if (!X.length) return null; const vatBuy = {}, qty = {};
  K.ev.filter((e) => e.t === 'mua').forEach((b) => { qty[b.id] = b.lines.reduce((t, l) => t + l[2], 0); });
  K.ev.filter((e) => e.t === 'phi').forEach((f) => { const v = f.lines.filter((l) => l[0] === 'vat').reduce((t, l) => t + l[1], 0), tot = f.of.reduce((t, i) => t + qty[i], 0); f.of.forEach((i) => { vatBuy[i] = (vatBuy[i] || 0) + v * qty[i] / tot; }); });
  const paid = Object.fromEntries(X.map((e) => [e.id, 0])); [...new Set(X.map((e) => e.c))].forEach((c) => tra(K, 'ban', c, 'c').docs.forEach((x) => { if (x.e.id in paid) paid[x.e.id] = x.bank >= x.amt; }));
  const cash = tienMat(K), due = {}; K.S.forEach((s) => tra(K, 'mua', s.id, 's').docs.forEach((x) => { due[x.e.id] = x.amt - x.cash - x.bank <= 0.5 && (cash[s.id + ' ' + x.e.date] || [])[2] !== 'rui'; }));
  const L = X.map((e) => { const buys = [...new Set(kq.src[e.id].map((y) => y.x.buy))], g = (i) => K.ev.find((b) => b.id === i), n = [e.ex.contractNo, e.ex.customsNo && e.ex.customsDate, e.ex.vatNo, e.ex.bolNo, paid[e.id], buys.every((i) => g(i).inv || g(i).bk), buys.every((i) => due[i])].filter(Boolean).length;
    return { id: e.id, n, vat: r(kq.src[e.id].reduce((t, y) => t + (vatBuy[y.x.buy] || 0) * y.t / qty[y.x.buy], 0)), rev: sumL(e) }; });
  const D = L.filter((x) => x.n === 7), sum = (a, k) => a.reduce((t, x) => t + x[k], 0), calc = (a) => { const left = sum(a, 'vat') + K.book.q.carry - K.book.q.dom, cap = Math.floor(sum(a, 'rev') / 10); const pay = left >= 3e8 ? Math.min(left, cap) : 0; return { left, pay, carry: left - pay }; };
  return { L, all: sum(L, 'vat'), ready: sum(D, 'vat'), now: calc(D), full: calc(L) };
}
export const tongMua = (K) => K.ev.filter((e) => e.t === 'mua').reduce((t, e) => t + r(sumL(e)), 0);
export { sumL };
