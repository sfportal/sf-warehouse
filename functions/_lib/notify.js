// Thông báo trong ứng dụng: so dữ liệu kho trước và sau mỗi lần lưu, sinh thông báo cho người liên quan.
//  - Phiếu mới / gửi duyệt  → người có quyền duyệt hoặc ghi sổ (quản lý, kế toán).
//  - Duyệt, ghi sổ, trả về, đảo → người lập phiếu (đích danh), và kế toán (ghi sổ) khi phiếu vừa được duyệt.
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

/** Các thông báo sinh ra từ một lần lưu. who = {id, name, role}. */
export function notifyEvents(cur, next, who) {
  const out = [];
  for (const k of Object.keys(KIND)) {
    const A = byId((cur.docs || {})[k]), B = byId((next.docs || {})[k]);
    for (const [id, d] of B) {
      const o = A.get(id), st = d.status, label = KIND[k], no = d.no || id, body = summary(next, d), creator = d.createdBy || '';
      const base = { doc_kind: k, doc_id: id, doc_no: no, body }, actor = who.name + (d.fieldBy && d.fieldBy === who.name ? ' (hiện trường)' : '');
      const push = (event, title, perm, to) => out.push(Object.assign({ event, title, perm: perm || null, to_name: to || null }, base));
      if (!o) {
        if (st === 'SUBMITTED') push('submitted', actor + ' gửi duyệt ' + label + ' ' + no, 'approve,post');
        else if (st === 'POSTED') push('posted', who.name + ' đã ghi sổ ' + label + ' ' + no, 'approve');
        else push('created', actor + ' vừa lập ' + label + ' ' + no, d.fieldBy ? 'approve,post' : 'post');
        continue;
      }
      if (o.status === st) continue;
      if (st === 'SUBMITTED') push('submitted', actor + ' gửi duyệt ' + label + ' ' + no, 'approve,post');
      else if (st === 'APPROVED') { push('approved', who.name + ' đã duyệt ' + label + ' ' + no, null, creator); push('approved', label[0].toUpperCase() + label.slice(1) + ' ' + no + ' đã duyệt, chờ ghi sổ', 'post'); }
      else if (st === 'POSTED') push('posted', who.name + ' đã ghi sổ ' + label + ' ' + no, null, creator);
      else if (st === 'DRAFT') push('returned', who.name + ' trả ' + label + ' ' + no + ' về nháp' + (d.returnReason ? ': ' + d.returnReason : ''), null, creator);
      else if (st === 'CANCELLED') push('reversed', who.name + ' đã ' + (d.reversed ? 'đảo' : 'hủy') + ' ' + label + ' ' + no, 'post', creator);
    }
  }
  return out.map((x) => { if (x.to_name === who.name) x.to_name = null; return x; }).filter((x) => x.perm || x.to_name);
}

export async function saveNotifications(db, tid, who, events) {
  if (!events.length) return;
  const stmt = db.prepare('INSERT INTO notifications (tenant_id, actor_id, actor_name, actor_role, event, doc_kind, doc_id, doc_no, title, body, perm, to_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  await db.batch(events.slice(0, 50).map((e) => stmt.bind(tid, who.id || null, who.name || null, who.role || null, e.event, e.doc_kind, e.doc_id, e.doc_no, e.title.slice(0, 300), e.body || null, e.perm, e.to_name || null)));
}

/** Người này có được nhận thông báo n không: đích danh hoặc theo quyền, trừ việc chính mình làm. */
export function isRecipient(n, user, perms) {
  if ((n.actor_id || '') === (user.id || '')) return false;
  return n.to_name ? n.to_name === user.name : (perms.includes('*') || String(n.perm || '').split(',').some((p) => perms.includes(p)));
}

/** Thông báo dành cho một phiên đăng nhập (theo quyền hoặc đích danh), không gồm việc chính người đó làm. */
export async function listNotifications(db, s, since, limit) {
  const r = await db.prepare('SELECT id, at, actor_id, actor_name, actor_role, event, doc_kind, doc_id, doc_no, title, body, perm, to_name FROM notifications WHERE tenant_id = ? AND id > ? ORDER BY id DESC LIMIT 200').bind(s.tid, since).all();
  return (r.results || []).filter((n) => isRecipient(n, s.user, s.perms || []))
    .slice(0, limit).map((n) => Object.assign(n, { at: String(n.at).replace(' ', 'T') + 'Z', mine: !!n.to_name }));
}
