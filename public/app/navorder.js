/* Thứ tự menu trái theo trình tự công việc hằng ngày: tổng quan → nhập → xuất → hoàn/hủy → tồn kho → công nợ → báo cáo → ký số;
 * danh mục, quản trị, công cụ (ít dùng) xuống cuối. Các script khác vẫn thêm mục theo tên nhóm; ở đây chỉ xếp lại trước khi vẽ menu. */
(function(){
const LAYOUT=[
  ['Tổng quan',null,['dashboard','field','archive','setup']],
  ['Nhập kho','in',['list/receipts','list/costs','import/in']],
  ['Xuất kho','out',['list/outbounds','ops/delivery','ops/export','import/out']],
  ['Hoàn & Hủy','undo',['count','list/returns','list/disposals']],
  ['Tồn kho','stack',['stock','layers','expiry','list/openings','list/adjustments']],
  ['Công nợ','coin',['debt/payable','debt/receivable','debt/payments','debt/bank','debt/bk02']],
  ['Thuế & tuân thủ','shield',['tax','tax/tienmat','tax/thuesuat','tax/hoadon','tax/lich','tax/bangke','tax/hoanthue','tax/doanhthu','tax/quydinh']],
  ['Báo cáo','book',['htx','r/nxt','debt/container','r/loc','r/fifo']],
  ['Ký số','sign',['kyso/docs','kyso/keys','kyso/appearance']],
  ['Danh mục','box',['m/products','m/warehouses','m/locations','m/suppliers','m/customers']],
  ['Quản trị','gear',['admin/users','admin/roles','admin/settings','admin/audit']],
  ['Công cụ','refresh',['recalc','tests']],
];
LAYOUT.forEach(([h,ic])=>{ if(ic&&!GICON[h]) GICON[h]=ic; });
let sig='';
function sortNav(){
  const s=NAV.map(g=>g.h+':'+g.i.map(x=>x[0]).join(',')).join('|'); if(s===sig) return;
  const items=new Map(), home=new Map();
  NAV.forEach(g=>g.i.forEach(x=>{ items.set(x[0],x); home.set(x[0],g.h); }));
  const out=[], used=new Set();
  // Giữ nguyên đối tượng nhóm cũ (script khác giữ tham chiếu tới nhóm, ví dụ nhóm Xuất kho)
  const old=new Map(NAV.map(g=>[g.h,g]));
  LAYOUT.forEach(([h,,rs])=>{ const g=old.get(h)||{h}; g.i=rs.filter(r=>items.has(r)).map(r=>{ used.add(r); return items.get(r); }); out.push(g); });
  // Mục mới chưa có trong bố cục: giữ ở nhóm cũ (nếu nhóm còn) hoặc nhóm riêng ở cuối
  NAV.forEach(g=>g.i.forEach(x=>{ if(used.has(x[0])) return; used.add(x[0]);
    const h=home.get(x[0]); let t=out.find(o=>o.h===h)||(h==='Kho hàng'&&out.find(o=>o.h==='Danh mục'));
    if(!t){ t=old.get(h)&&!out.includes(old.get(h))?Object.assign(old.get(h),{i:[]}):{h,i:[]}; out.push(t); } t.i.push(x); }));
  NAV.length=0; out.filter(g=>g.i.length).forEach(g=>NAV.push(g));
  sig=NAV.map(g=>g.h+':'+g.i.map(x=>x[0]).join(',')).join('|');
}
// Script cũ tìm nhóm 'Kho hàng' theo tên: giữ tương thích bằng cách sắp ngay bây giờ và trước mỗi lần vẽ menu
sortNav();
// Vai trò không được nhận phiếu thu chi: ẩn các trang tính từ phiếu thu chi (số liệu sẽ sai).
const MONEY=['debt/payable','debt/receivable','debt/payments','debt/bank','debt/container','debt/sup','debt/cus','tax'], money=x=>MONEY.includes(x)||x.startsWith('tax/');
const _nav=navHtml; navHtml=function(){ sortNav(); if(SCOPE.pay) return _nav.apply(this,arguments);
  const all=NAV.slice(), it=all.map(g=>g.i); all.forEach(g=>{ g.i=g.i.filter(x=>!money(x[0])); }); NAV.length=0; all.filter(g=>g.i.length).forEach(g=>NAV.push(g));
  try{ return _nav.apply(this,arguments); } finally{ all.forEach((g,i)=>{ g.i=it[i]; }); NAV.length=0; all.forEach(g=>NAV.push(g)); } };
const _view=view; view=function(r){ return !SCOPE.pay&&MONEY.includes(r[0]==='tax'?'tax':r[0]+'/'+r[1])?empty('Vai trò của bạn không xem được công nợ và thu chi','Cần quyền Công nợ & thu chi, Phê duyệt hoặc Ghi sổ.'):_view(r); };
window.SF_NAV_SORT=sortNav;
window.SF_MONEY_ROUTE=money;
})();
