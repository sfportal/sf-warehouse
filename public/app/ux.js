/* Bổ sung trải nghiệm: nút "Tạo mới" và "Hướng dẫn" trên thanh trên, lối tắt "Bắt đầu nhanh" trên bảng tổng quan. */
(function(){
const quick=()=>{
  const it=[];
  if(can('create_receipt')) it.push('<a href="#/doc/receipts/new">'+ico('in')+'Phiếu nhập (mua hàng)</a>');
  if(can('create_cost')) it.push('<a href="#/doc/costs/new">'+ico('coin')+'Chi phí thu mua / bán hàng</a>');
  if(can('create_outbound')) it.push('<a href="#/doc/outbounds/new">'+ico('out')+'Phiếu xuất (bán, xuất container)</a>');
  if(can('create_disposal')) it.push('<a href="#/doc/disposals/new">'+ico('trash')+'Phiếu hủy / chênh lệch cân</a>');
  if(can('debt')||can('post')) it.push('<hr><button data-act="payNew" data-a="PAY">'+ico('coin')+'Phiếu chi (trả nhà cung cấp)</button><button data-act="payNew" data-a="RECEIPT">'+ico('coin')+'Phiếu thu (khách trả tiền)</button>');
  return it.length?'<details class="qk"><summary class="btn p">'+ico('plus')+'<span class="lbl">Tạo mới</span></summary><div class="qk-menu" role="menu">'+it.join('')+'</div></details>':'';
};
const _shell=shell;
shell=function(c){ return _shell(c).replace('<span class="sp"></span>','<span class="sp"></span>'+quick()+'<a class="help-btn" href="/guide" title="Hướng dẫn sử dụng">?<span> Hướng dẫn</span></a>'); };
document.addEventListener('click',e=>{ document.querySelectorAll('details.qk[open]').forEach(d=>{ if(!d.contains(e.target)||e.target.closest('.qk-menu a,.qk-menu button')) d.removeAttribute('open'); }); });
const _vDashboard=vDashboard;
vDashboard=function(){
  const t=[];
  if(can('create_receipt')) t.push('<a href="#/doc/receipts/new"><i>'+ico('in')+'</i><span><b>Mua hàng</b><small>Lập phiếu nhập từ nhà vườn, lái</small></span></a>');
  if(can('create_outbound')) t.push('<a href="#/doc/outbounds/new"><i class="c">'+ico('out')+'</i><span><b>Xuất hàng</b><small>Bán, đóng container xuất khẩu</small></span></a>');
  if(can('debt')||can('post')) t.push('<a href="#/debt/payable"><i>'+ico('coin')+'</i><span><b>Công nợ</b><small>Phải trả, phải thu, thu/chi</small></span></a>');
  const pend=Object.keys(S.docs).reduce((s,k)=>s+S.docs[k].filter(d=>['SUBMITTED','APPROVED'].includes(d.status)).length,0);
  if(can('approve')||can('post')) t.push('<a href="#/list/receipts"><i class="c">'+ico('check')+'</i><span><b>Chờ duyệt / ghi sổ</b><small>'+pend+' chứng từ đang chờ</small></span></a>');
  t.push('<a href="/guide"><i>'+ico('book')+'</i><span><b>Hướng dẫn</b><small>Quy trình từng bước, vai trò</small></span></a>');
  return '<div class="starts">'+t.join('')+'</div>'+_vDashboard();
};
})();
