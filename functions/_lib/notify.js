// Thông báo trong ứng dụng: so dữ liệu kho trước và sau mỗi lần lưu, sinh thông báo cho người liên quan.
//  - Phiếu mới / gửi duyệt  → người có quyền duyệt hoặc ghi sổ (quản lý, kế toán).
//  - Duyệt, ghi sổ, trả về, đảo → người lập phiếu (đích danh), người duyệt, và kế toán (ghi sổ) khi phiếu vừa được duyệt.
//  - Sản xuất, kiểm kê, thu chi → quản lý, kế toán, xưởng. Phiếu kho do mẻ sản xuất tự sinh gộp vào tin của mẻ.
// Mỗi người chọn loại tin muốn nhận (_lib/prefs.js); loại suy ra từ sự kiện nên không cần thêm cột trong bảng.
import { loadPrefs, wants } from './prefs.js';

const KIND = { receipts: 'phiếu nhập', outbounds: 'phiếu xuất', returns: 'phiếu hoàn', disposals: 'phiếu hủy', adjustments: 'phiếu điều chỉnh', openings: 'tồn đầu kỳ', costs: 'chi phí thu mua' };
const fq = (n) => (Math.round((+n || 0) * 1000) / 1000).toLocaleString('vi-VN');
const byId = (a) => new Map((a || []).filter((x) => x && x.id).map((x) => [x.id, x]));

function summary(state, d) {
  const P = new Map((state.products || []).map((p) => [p.id, p]));
  const parts = (d.lines || []).filter((l) => l && l.productId).map((l) => { const p = P.get(l.productId) || {}; return (p.name || l.productId) + (l.qty !== undefined && l.qty !== '' ? ' × ' + fq(l.qty) + ' ' + (p.unit || '') : ''); });
  const party = d.supplierId ? ((state.suppliers || []).find((x) => x.id === d.supplierId) || {}).name : d.customerId ? ((state.customers || []).find((x) => x.id === d.customerId) || {}).name : '';
  const wh = ((state.warehouses || []).find((x) => x.id === d.warehouseId) || {}).code || '';
  return [parts.slice(0, 2).join('; ') + (parts.length > 2 ? ' và ' + (parts.length - 2) + ' mặt hàng khác' : ''), party, wh].filter(Boolean).join(' · ').slice(0, 300);
}

const vnd = (n) => Math.round(+n || 0).toLocaleString('vi-VN') + ' đ';
const STEP = { outbounds: ' đưa nguyên liệu vào mẻ ', adjustments: ' nhập thành phẩm của mẻ ', returns: ' trả nguyên liệu thừa của mẻ ' };

/** Tin của mẻ sản xuất: mở mẻ, ghi nhật ký, hoàn tất, mở lại, hủy. */
function prodEvents(cur, next, who, out) {
  const A = byId(cur.productions), P = byId(next.products);
  for (const [id, p] of byId(next.productions)) {
    const o = A.get(id), no = p.no || id, by = p.createdBy === who.name ? null : p.createdBy || null, goods = (p.outs || []).map((x) => ((P.get(x.productId) || {}).name || x.productId) + (+x.qty > 0 ? ' × ' + fq(x.qty) + ' ' + ((P.get(x.productId) || {}).unit || '') : '')).slice(0, 2).join('; ');
    const push = (event, title, perm, to, body) => out.push({ event, title, perm, to_name: to, doc_kind: 'productions', doc_id: id, doc_no: no, body: (body === undefined ? goods : body).slice(0, 300) });
    if (!o) { push('prodnew', who.name + ' mở mẻ sản xuất ' + no, 'approve,produce', null, goods + (p.due ? ' · dự kiến xong ' + p.due.split('-').reverse().join('/') : '')); continue; }
    if (o.status !== p.status) {
      if (p.status === 'DONE') push('proddone', who.name + ' hoàn tất mẻ ' + no, 'approve,post', by);
      else if (p.status === 'CANCELLED') push('reversed', who.name + ' đã hủy mẻ ' + no, 'approve,post,produce', by);
      else push('returned', who.name + ' mở lại mẻ ' + no + ', giá vốn quay về tạm tính', 'approve,post', by);
      continue;
    }
    const had = new Set((o.logs || []).map((x) => JSON.stringify(x))), fresh = (p.logs || []).filter((x) => !had.has(JSON.stringify(x)));
    if (fresh.length && (p.logs || []).length > (o.logs || []).length) { const l = fresh[fresh.length - 1]; push('prodlog', 'Mẻ ' + no + ': ' + (l.stage || 'nhật ký mới'), 'approve,produce', null, [who.name, l.note, goods].filter(Boolean).join(' · ')); }
  }
}

/** Phiếu kiểm kê: bắt đầu đếm, gửi duyệt kèm các dòng lệch nhiều nhất, duyệt, trả về đếm lại. */
function countEvents(cur, next, who, out) {
  const A = byId(cur.counts), P = byId(next.products);
  for (const [id, c] of byId(next.counts)) {
    const o = A.get(id), no = c.no || id, by = c.createdBy === who.name ? null : c.createdBy || null, wh = ((next.warehouses || []).find((x) => x.id === c.warehouseId) || {}).code || '', L = c.lines || [];
    const D = L.map((l) => ({ l, d: Math.round(((+l.counted || 0) - (+l.book || 0)) * 1000) / 1000 })).filter((x) => x.d), big = D.sort((a, b) => Math.abs(b.d) - Math.abs(a.d)).slice(0, 3).map(({ l, d }) => ((P.get(l.productId) || {}).name || l.productId) + ' lô ' + (l.lot || '') + ' ' + (d > 0 ? 'thừa ' : 'thiếu ') + fq(Math.abs(d)) + ' ' + (l.unit || '')).join('; ');
    const push = (event, title, perm, to, body) => out.push({ event, title, perm, to_name: to, doc_kind: 'counts', doc_id: id, doc_no: no, body: (body || '').slice(0, 300) });
    if (!o && c.status !== 'SUBMITTED') { push('created', who.name + ' bắt đầu kiểm kê ' + no, 'approve', null, wh + ' · ' + L.length + ' lô cần đếm'); continue; }
    if (o && o.status === c.status) continue;
    if (c.status === 'SUBMITTED') push('submitted', who.name + ' gửi duyệt kiểm kê ' + no + (D.length ? ': lệch ' + D.length + '/' + L.length + ' lô' : ': khớp sổ'), 'approve', null, [wh, big].filter(Boolean).join(' · '));
    else if (c.status === 'APPROVED') push('approved', who.name + ' đã duyệt kiểm kê ' + no, 'approve', by, D.length ? 'Còn ' + D.length + ' lô lệch cần lập phiếu xử lý' : 'Khớp sổ');
    else push('returned', who.name + ' trả kiểm kê ' + no + ' về bước đếm', 'approve', by, wh);
  }
}

/** Phiếu thu, phiếu chi: lập mới, từ chối tiền hiện trường, hủy. */
function payEvents(cur, next, who, out) {
  const A = byId(cur.payments);
  for (const [id, p] of byId(next.payments)) {
    const o = A.get(id), no = p.no || id, pay = p.type === 'PAY', kind = pay ? 'phiếu chi' : 'phiếu thu', dead = p.status === 'CANCELLED';
    if (o && (o.status === p.status || !dead)) continue;
    const party = ((next[pay ? 'suppliers' : 'customers'] || []).find((x) => x.id === p.partyId) || {}).name || '', by = p.createdBy === who.name ? null : p.createdBy || null;
    out.push({ event: dead ? 'reversed' : pay ? 'paid' : 'received', doc_kind: 'payments', doc_id: id, doc_no: no, perm: 'approve,post,debt', to_name: dead ? by : null, body: [party, p.method, p.note].filter(Boolean).join(' · ').slice(0, 300),
      title: who.name + (dead ? (o ? ' đã hủy ' + kind + ' ' + no : ' không xác nhận khoản tiền hiện trường') : ' lập ' + kind + ' ' + no) + ': ' + vnd(p.amount) });
  }
}

/** Các thông báo sinh ra từ một lần lưu. who = {id, name, role}. */
export function notifyEvents(cur, next, who) {
  const out = [], prodWas = byId(cur.productions), prodNow = byId(next.productions);
  prodEvents(cur, next, who, out);
  for (const k of Object.keys(KIND)) {
    const A = byId((cur.docs || {})[k]), B = byId((next.docs || {})[k]);
    for (const [id, d] of B) {
      const o = A.get(id), st = d.status, label = KIND[k], body = summary(next, d), creator = d.createdBy || '';
      if (o && o.status === st) continue;
      const batch = d.prodId && prodNow.get(d.prodId), no = (d.no || id) + (batch ? ' của mẻ ' + (batch.no || batch.id) : '');
      const base = { doc_kind: k, doc_id: id, doc_no: d.no || id, body }, actor = who.name + (d.fieldBy && d.fieldBy === who.name ? ' (hiện trường)' : '');
      const push = (event, title, perm, to) => out.push(Object.assign({ event, title, perm: perm || null, to_name: to || null }, base));
      if (batch) {
        const was = prodWas.get(d.prodId);
        if (batch.status === 'CANCELLED' && was && was.status !== 'CANCELLED') continue; // hủy cả mẻ: đã có một tin của mẻ
        if (st === 'POSTED' && STEP[k]) { out.push({ event: 'prodstep', title: who.name + STEP[k] + (batch.no || batch.id), perm: 'approve,produce', to_name: creator || null, doc_kind: 'productions', doc_id: batch.id, doc_no: batch.no || batch.id, body }); continue; }
      }
      if (!o) {
        if (st === 'SUBMITTED') push('submitted', actor + ' gửi duyệt ' + label + ' ' + no, 'approve,post');
        else if (st === 'POSTED') push('posted', who.name + ' đã ghi sổ ' + label + ' ' + no, 'approve');
        else push('created', actor + ' vừa lập ' + label + ' ' + no, d.fieldBy ? 'approve,post' : 'post');
        continue;
      }
      if (st === 'SUBMITTED') push('submitted', actor + ' gửi duyệt ' + label + ' ' + no, 'approve,post');
      else if (st === 'APPROVED') { push('approved', who.name + ' đã duyệt ' + label + ' ' + no, null, creator); push('approved', label[0].toUpperCase() + label.slice(1) + ' ' + no + ' đã duyệt, chờ ghi sổ', 'post'); }
      else if (st === 'POSTED') push('posted', who.name + ' đã ghi sổ ' + label + ' ' + no, 'approve', creator);
      else if (st === 'DRAFT') push('returned', who.name + ' trả ' + label + ' ' + no + ' về nháp' + (d.returnReason ? ': ' + d.returnReason : ''), 'approve', creator);
      else if (st === 'CANCELLED') push('reversed', who.name + ' đã ' + (d.reversed ? 'đảo' : 'hủy') + ' ' + label + ' ' + no, 'approve,post', creator);
    }
  }
  countEvents(cur, next, who, out);
  payEvents(cur, next, who, out);
  return out.map((x) => { if (x.to_name === who.name) x.to_name = null; return x; }).filter((x) => x.perm || x.to_name);
}

export async function saveNotifications(db, tid, who, events) {
  if (!events.length) return;
  const stmt = db.prepare('INSERT INTO notifications (tenant_id, actor_id, actor_name, actor_role, event, doc_kind, doc_id, doc_no, title, body, perm, to_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  await db.batch(events.slice(0, 50).map((e) => stmt.bind(tid, who.id || null, who.name || null, who.role || null, e.event, e.doc_kind, e.doc_id, e.doc_no, e.title.slice(0, 300), e.body || null, e.perm, e.to_name || null)));
}

/** Gửi đích danh: theo tên người lập phiếu, hoặc '#' + mã nhân sự (tin tổng hợp cuối ngày). */
export const isNamed = (n, user) => !!n.to_name && (n.to_name === user.name || n.to_name === '#' + user.id);

/** Người này có được nhận thông báo n không: đích danh hoặc theo quyền, trừ việc chính mình làm. */
export function isRecipient(n, user, perms) {
  if ((n.actor_id || '') === (user.id || '')) return false;
  return isNamed(n, user) || (!!n.perm && (perms.includes('*') || String(n.perm).split(',').some((p) => perms.includes(p))));
}

/** Thông báo dành cho một phiên đăng nhập (theo quyền, đích danh và loại tin đã chọn), không gồm việc chính người đó làm. */
export async function listNotifications(db, s, since, limit) {
  // Lọc trước theo quyền ngay trong câu lệnh, để người ít tin không bị tin của người khác chiếm hết 200 dòng gần nhất.
  const P = s.perms || [], mine = ['approve', 'post', 'produce', 'debt'].filter((p) => P.includes(p)), byPerm = P.includes('*') ? 'perm IS NOT NULL' : mine.map(() => "instr(',' || perm || ',', ?) > 0").join(' OR ') || '0';
  const r = await db.prepare(`SELECT id, at, actor_id, actor_name, actor_role, event, doc_kind, doc_id, doc_no, title, body, perm, to_name FROM notifications WHERE tenant_id = ? AND id > ? AND (to_name IN (?, ?) OR ${byPerm}) ORDER BY id DESC LIMIT 200`)
    .bind(s.tid, since, s.user.name, '#' + s.user.id, ...(P.includes('*') ? [] : mine.map((p) => ',' + p + ','))).all();
  const rows = (r.results || []).filter((n) => isRecipient(n, s.user, s.perms || [])); if (!rows.length) return rows;
  const prefs = await loadPrefs(db, s.tid, s.account && s.account.id);
  return rows.filter((n) => wants(prefs, n, isNamed(n, s.user)))
    .slice(0, limit).map((n) => Object.assign(n, { at: String(n.at).replace(' ', 'T') + 'Z', mine: isNamed(n, s.user) }));
}
