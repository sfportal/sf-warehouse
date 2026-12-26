/* Bổ sung trải nghiệm: nút "Tạo mới" và "Hướng dẫn" trên thanh trên, lối tắt "Bắt đầu nhanh" trên bảng tổng quan. */
(function(){
const FM=()=>!!(window.BIZ&&BIZ.isFmcg());
const quick=()=>{
  const it=[];
  if(can('create_receipt')) it.push('<a href="#/doc/receipts/new">'+ico('in')+'Phiếu nhập (mua hàng)</a>');
  if(can('create_cost')) it.push('<a href="#/doc/costs/new">'+ico('coin')+(FM()?'Chi phí mua hàng / bán hàng':'Chi phí thu mua / bán hàng')+'</a>');
  if(can('create_outbound')) it.push('<a href="#/doc/outbounds/new">'+ico('out')+(FM()?'Phiếu xuất (bán hàng)':'Phiếu xuất (bán, xuất container)')+'</a>');
  if(can('create_disposal')) it.push('<a href="#/doc/disposals/new">'+ico('trash')+'Phiếu hủy / chênh lệch cân</a>');
  if(can('debt')||can('post')) it.push('<hr><button data-act="payNew" data-a="PAY">'+ico('coin')+'Phiếu chi (trả nhà cung cấp)</button><button data-act="payNew" data-a="RECEIPT">'+ico('coin')+'Phiếu thu (khách trả tiền)</button>');
  return it.length?'<details class="qk"><summary class="btn p">'+ico('plus')+'<span class="lbl">Tạo mới</span></summary><div class="qk-menu" role="menu">'+it.join('')+'</div></details>':'';
};
const _shell=shell;
const superBar=()=>VIA_SUPER?'<div class="super-bar">'+ico('shield')+'<span>Bạn đang vào <b>'+esc(TENANT?TENANT.name+' ('+TENANT.code+')':'doanh nghiệp')+'</b> bằng quyền Superadmin ('+esc(VIA_SUPER)+'). Mọi thao tác được ghi vào nhật ký dưới tên Superadmin.</span><a href="/super">Về trang Superadmin</a></div>':'';
shell=function(c){ return _shell(superBar()+c).replace('<span class="sp"></span>','<span class="sp"></span>'+quick()+'<a class="help-btn" href="/guide" title="Hướng dẫn sử dụng">?<span> Hướng dẫn</span></a>'); };
document.addEventListener('click',e=>{ document.querySelectorAll('details.qk[open]').forEach(d=>{ if(!d.contains(e.target)||e.target.closest('.qk-menu a,.qk-menu button')) d.removeAttribute('open'); }); });
})();
