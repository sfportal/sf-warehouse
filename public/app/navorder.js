/* Menu trái 18 dòng (Sản xuất chỉ hiện khi doanh nghiệp bật module, Kế toán chỉ hiện khi có liên kết) theo trình tự công việc: hàng hóa, tiền và thuế, hồ sơ; Cài đặt ghim ở đáy.
 * Mỗi dòng gom các trang con (hiện thành hàng thẻ trên trang). Các script khác vẫn thêm mục theo tên nhóm; ở đây xếp lại trước khi vẽ. */
(function(){
// [tên dòng, biểu tượng, chú thích đầu mục, các trang con]. Trang đầu là trang mở ra khi bấm dòng đó.
const LAYOUT=[
  ['Tổng quan','chart','',['dashboard']],
  ['Nhập liệu hiện trường','phone','',['field']],
  ['Nhập kho','in','Hàng hóa',['list/receipts','list/costs','import/in']],
  ['Xuất kho','out','Hàng hóa',['list/outbounds','ops/delivery','ops/export','import/out']],
  ['Sản xuất','factory','Hàng hóa',['prod','prod/recipe','prod/report']],
  ['Hoàn và hủy hàng','undo','Hàng hóa',['list/returns','list/disposals']],
  ['Kiểm kê','check','Hàng hóa',['count','list/adjustments']],
  ['Tồn kho','stack','Hàng hóa',['stock','layers','expiry','r/loc','list/openings']],
  ['Công nợ','users','Tiền và thuế',['debt/receivable','debt/payable']],
  ['Thu chi','coin','Tiền và thuế',['debt/payments','debt/bank']],
  ['Thuế','shield','Tiền và thuế',['tax','tax/tin','tax/tienmat','tax/hoadon','tax/thuesuat','tax/lich','debt/bk02','tax/bangke','tax/hoanthue','tax/doanhthu','tax/quydinh']],
  ['Kế toán','check','Tiền và thuế',['ketoan','ketoan/bo','ketoan/thue','ketoan/cty','ketoan/yc','ketoan/goi']], // chỉ hiện khi có liên kết, xem ketoan.js
  ['Báo cáo','book','Tiền và thuế',['r/nxt','doisoat','debt/container','r/fifo','htx']],
  ['Truy xuất nguồn gốc','route','Hồ sơ',['trace']],
  ['Hồ sơ pháp lý','shield','Hồ sơ',['hoso']],
  ['Chứng từ và ký số','sign','Hồ sơ',['archive','kyso/docs','kyso/keys','kyso/appearance']],
  ['Danh mục','box','Hồ sơ',['m/products','m/warehouses','m/locations','m/suppliers','m/customers']],
  ['Cài đặt','gear','-',['admin/users','admin/roles','admin/settings','admin/audit','setup','recalc','tests']],
];
Object.assign(I18N_EN,{'Mới':'New','Tin thuế mới':'Tax news','Nhập liệu hiện trường':'Field entry','Hàng hóa':'Goods','Tiền và thuế':'Money and tax','Hồ sơ':'Records','Hoàn và hủy hàng':'Returns and disposals','Công nợ':'Receivables, payables','Thu chi':'Payments','Thuế':'Tax','Kế toán':'Accountant','Chứng từ và ký số':'Documents, e-signing','Cài đặt':'Settings','Xem thêm':'More','Tạo mới':'New','Tìm chức năng, phiếu, khách hàng…':'Search features, documents, customers…',
  'Thu gọn hoặc mở menu':'Collapse or open menu','Đóng menu':'Close menu','Tài khoản, ngôn ngữ, giao diện':'Account, language, theme','Ngôn ngữ':'Language','Việc thuế cần làm':'Tax tasks to do','Hướng dẫn sử dụng':'User guide'});
// Vai trò không xem được tiền: không có mục Thuế, Bảng kê 02 nằm cùng phiếu nhập.
const routesOf=(h,rs)=>SCOPE.pay?rs:h==='Thuế'?rs.filter(r=>r!=='debt/bk02'):h==='Nhập kho'?rs.concat('debt/bk02'):rs;
let sig='';
function sortNav(){
  const s=SCOPE.pay+'|'+NAV.map(g=>g.h+':'+g.i.map(x=>x[0]).join(',')).join('|'); if(s===sig) return;
  const items=new Map(), home=new Map();
  NAV.forEach(g=>g.i.forEach(x=>{ items.set(x[0],x); home.set(x[0],g.h); }));
  const out=[], used=new Set();
  // Giữ nguyên đối tượng nhóm cũ (script khác giữ tham chiếu tới nhóm, ví dụ nhóm Xuất kho)
  const old=new Map(NAV.map(g=>[g.h,g]));
  LAYOUT.forEach(([h,ic,s,rs])=>{ const g=old.get(h)||{h}; g.ic=ic; g.s=s; g.n=rs.length; g.i=routesOf(h,rs).filter(r=>items.has(r)).map(r=>{ used.add(r); return items.get(r); }); out.push(g); });
  // Mục mới chưa có trong bố cục: giữ ở dòng cùng tên, không có thì để ở Danh mục
  items.forEach((x,k)=>{ if(used.has(k)) return;
    const h=home.get(k); (out.find(o=>o.h===h)||out.find(o=>o.h==='Danh mục')).i.push(x); });
  NAV.length=0; out.filter(g=>g.i.length).forEach(g=>NAV.push(g));
  sig=SCOPE.pay+'|'+NAV.map(g=>g.h+':'+g.i.map(x=>x[0]).join(',')).join('|');
}
// Script cũ tìm nhóm 'Kho hàng' theo tên: giữ tương thích bằng cách sắp ngay bây giờ và trước mỗi lần vẽ menu
sortNav();
// Vai trò không được nhận phiếu thu chi: ẩn các trang tính từ phiếu thu chi (số liệu sẽ sai).
const MONEY=['debt/payable','debt/receivable','debt/payments','debt/bank','debt/container','debt/sup','debt/cus','tax','doisoat'], money=x=>MONEY.includes(x)||x.startsWith('tax/');
// Trang cài đặt chỉ hiện với người làm được việc ở đó; gõ đúng địa chỉ thì vẫn mở để xem.
const NEED=new Map([['admin/users',['settings']],['admin/roles',['settings']],['admin/settings',['settings']],['setup',['settings']],['admin/audit',['audit']],['recalc',['settings','post']],['tests',['settings','post']]]);
const shown=x=>(SCOPE.pay||!money(x))&&(!NEED.has(x)||NEED.get(x).some(can));
const _nav=navHtml; navHtml=function(){ sortNav();
  const all=NAV.slice(), it=all.map(g=>g.i); all.forEach(g=>{ g.i=g.i.filter(x=>shown(x[0])); }); NAV.length=0; all.filter(g=>g.i.length).forEach(g=>NAV.push(g));
  try{ return _nav.apply(this,arguments); } finally{ all.forEach((g,i)=>{ g.i=it[i]; }); NAV.length=0; all.forEach(g=>NAV.push(g)); } };
const _view=view; view=function(r){ return !SCOPE.pay&&MONEY.includes(r[0]==='tax'?'tax':r[0]+'/'+r[1])?empty('Vai trò của bạn không xem được công nợ và thu chi','Cần quyền Công nợ & thu chi, Phê duyệt hoặc Ghi sổ.'):_view(r); };
})();
