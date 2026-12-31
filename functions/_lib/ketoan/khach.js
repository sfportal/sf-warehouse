// Phần 9: trang Khách hàng, mỗi khách một dòng. Số liệu do từng phần tự góp qua hub nên gỡ phần nào thì chỉ mất cột của phần đó.
import { linksOfFirm } from './chung.js';
import { emit } from './hub.js';
import { syncAll } from './soat.js';

/** Góp số liệu mọi phần thành một dòng cho mỗi khách. con: số khách còn đang cập nhật. */
export async function tongHop(db, me, links, ky) {
  const con = await syncAll(db, links), o = { db, me, links, ky, con: 0 }, parts = await emit('khach', o);
  return { ky: o.ky || '', con: con + o.con, items: links.map((l) => { const x = Object.assign({ id: l.id, name: l.t_name, code: l.t_code }, ...parts.map((p) => p.get(l.id) || {})); return { ...x, tre: (x.tre || 0) + (x.yc_tre || 0), nay: (x.nay || 0) + (x.yc_nay || 0), den: [x.den, x.yc_den].filter(Boolean).sort()[0] || null }; }) };
}
const firm = { 'GET khach': async (c) => { const links = await linksOfFirm(c.db, c.me); return tongHop(c.db, c.me, links, c.q.get('ky')); } };
export default { key: 'khach', firm };
