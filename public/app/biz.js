/* Ngành kinh doanh của doanh nghiệp (S.settings.bizType):
 *  - 'fresh' (mặc định): trái cây tươi, nông sản sau chế biến. Giữ nguyên mọi tính năng cũ: xuất khẩu, container, Bảng kê 02…
 *  - 'input': phân bón, thuốc BVTV, vật tư nông nghiệp. Chứng từ khác, không có xuất khẩu, cảnh báo theo hạn dùng và giấy phép lưu hành.
 * Doanh nghiệp cũ chưa chọn được hiểu là 'fresh' nên dữ liệu và giao diện không đổi.
 * Tải ngay sau app.js để các phân hệ khác dùng window.BIZ. */
(function(){
const TYPES=[
  ['fresh','Trái cây tươi, nông sản sau chế biến','Thu mua từ nhà vườn, lái; xuất khẩu theo container; Bảng kê 02 cho người bán không có hóa đơn; hồ sơ kiểm dịch, C/O, mã số vùng trồng.','box'],
  ['input','Phân bón, thuốc BVTV, vật tư nông nghiệp','Mua từ công ty sản xuất, nhà phân phối có hóa đơn GTGT; bán cho đại lý, cửa hàng, nông dân. Theo dõi hạn dùng từng LOT, số đăng ký và giấy phép lưu hành.','flag'],
];
const type=()=>(S&&S.settings&&S.settings.bizType)==='input'?'input':'fresh';
const isInput=()=>type()==='input';
const label=t=>((TYPES.find(x=>x[0]===(t||type()))||TYPES[0])[1]);

/* Danh mục theo ngành */
const PTYPES=['Phân bón','Thuốc bảo vệ thực vật','Giống cây trồng','Chế phẩm sinh học','Vật tư, dụng cụ','Khác'];
const SUP_KINDS_IN=['Công ty sản xuất','Nhà nhập khẩu','Nhà phân phối / đại lý cấp 1','Hộ kinh doanh','Dịch vụ','Khác'];
const CUS_KINDS_IN=['Đại lý cấp 2','Cửa hàng bán lẻ','Nông dân, tổ hợp tác','HTX, trang trại','Doanh nghiệp','Khác'];
const isChem=p=>!!p&&(p.ptype==='Phân bón'||p.ptype==='Thuốc bảo vệ thực vật');

/* Thông tin sản phẩm riêng của vật tư nông nghiệp */
const PF=[
  {k:'ptype',l:'Loại vật tư',type:'sel',o:()=>PTYPES,blank:'— chọn loại —'},
  {k:'regNo',l:'Số đăng ký / QĐ lưu hành',ph:'Phân bón: số QĐ công nhận lưu hành; thuốc BVTV: số đăng ký'},
  {k:'regExpiry',l:'Hạn giấy phép lưu hành',type:'date'},
  {k:'ingredient',l:'Hoạt chất / thành phần, hàm lượng',w:'w2',ph:'VD: Abamectin 36g/l; NPK 16-16-8+TE'},
  {k:'maker',l:'Nhà sản xuất / đơn vị đăng ký'},
  {k:'toxic',l:'Nhóm độc (thuốc BVTV)',type:'sel',o:()=>[{v:'I',l:'Nhóm I'},{v:'II',l:'Nhóm II'},{v:'III',l:'Nhóm III'},{v:'IV',l:'Nhóm IV'}],blank:'— không áp dụng —'},
  {k:'shelfMonths',l:'Hạn dùng (tháng kể từ ngày SX)',type:'num',ph:'VD: 24. Tự điền hạn dùng LOT khi nhập'},
];
const PKEYS=PF.map(f=>f.k);
function syncFields(){
  const M=MASTER.products; if(!M) return; const has=M.f.some(f=>f.k==='ptype');
  if(isInput()&&!has){ const at=M.f.findIndex(f=>f.k==='defSupplier'); M.f.splice(at>=0?at:M.f.length,0,...PF); if(!M.cols.includes('regNo')) M.cols.splice(Math.max(0,M.cols.indexOf('vat')),0,'regNo'); }
  if(!isInput()&&has){ M.f=M.f.filter(f=>!PKEYS.includes(f.k)); M.cols=M.cols.filter(c=>c!=='regNo'); }
}
const _view=view;
view=function(r){ syncFields(); return _view(r); };
const _mfForm=mfFormHtml;
const HIDE_IN={suppliers:['msvt','csdg']};
mfFormHtml=function(){ syncFields(); const m=UI.mf, M=m&&MASTER[m.ent], hide=isInput()&&m&&HIDE_IN[m.ent];
  let h; if(hide){ const all=M.f; M.f=all.filter(f=>!hide.includes(f.k)||String(m.data[f.k]||'').trim()); try{ h=_mfForm(); } finally{ M.f=all; } } else h=_mfForm();
  // Ô ngày cho hạn giấy phép lưu hành
  return h.replace('data-mf="regExpiry" type="text"','data-mf="regExpiry" type="date"'); };
const _mfModal=mfModal;
mfModal=function(ent,id){ syncFields(); return _mfModal(ent,id); };

/* Menu: ngành vật tư nông nghiệp ẩn Bảng kê 02, Lãi lỗ container khi chưa có dữ liệu cũ dùng tới */
const _navHtml=navHtml;
navHtml=function(){ if(!isInput()) return _navHtml.apply(this,arguments);
  const hide=[]; if(!S.docs.receipts.some(d=>d.purchaseDoc==='bk02'&&d.status!=='CANCELLED')) hide.push('debt/bk02'); if(!S.docs.outbounds.some(d=>d.containerNo&&d.status!=='CANCELLED')) hide.push('debt/container');
  const saved=[]; NAV.forEach(g=>{ for(let i=g.i.length-1;i>=0;i--) if(hide.includes(g.i[i][0])) saved.push([g,i,g.i.splice(i,1)[0]]); });
  try{ return _navHtml.apply(this,arguments); } finally{ saved.reverse().forEach(([g,i,it])=>g.i.splice(i,0,it)); } };

/* Phiếu nhập vật tư: tự điền hạn dùng LOT theo ngày SX + số tháng hạn dùng của sản phẩm */
document.addEventListener('change',e=>{ const t=e.target; if(!isInput()||!t||!t.dataset||!ED||ED.kind!=='receipts') return;
  const m=/^l\.(\d+)\.(mfgDate|productId)$/.exec(t.dataset.e||''); if(!m) return;
  setTimeout(()=>{ const l=ED&&ED.doc&&ED.doc.lines[+m[1]]; if(!l||l.expDate||!l.mfgDate) return; const p=prod(l.productId)||{}; const n=+p.shelfMonths; if(!(n>0)) return;
    const d=new Date(l.mfgDate+'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth()+n); l.expDate=d.toISOString().slice(0,10); render(); },0); });

/* Chọn ngành: Cấu hình và Thiết lập ban đầu */
function picker(ro){
  const t=S.settings.bizType?type():'';
  return '<div class="biz-grid">'+TYPES.map(([k,l,h,ic])=>'<button type="button" class="biz-it'+(t===k?' on':'')+'" data-act="bizSet" data-a="'+k+'"'+(ro?' disabled':'')+' aria-pressed="'+(t===k)+'"><i>'+ico(ic)+'</i><span><b>'+esc(l)+'</b><small>'+esc(h)+'</small></span>'+(t===k?'<em>Đang dùng</em>':'')+'</button>').join('')+'</div>';
}
function inputSettings(ro){
  const s=S.settings, inp=(k,l,tp,ph)=>'<div class="f"><label>'+l+'</label><input data-set="'+k+'"'+(tp?' type="'+tp+'"':'')+' value="'+esc(s[k]==null?'':s[k])+'"'+(ph?' placeholder="'+esc(ph)+'"':'')+ro+'></div>';
  return '<div class="fg" style="margin-top:14px">'
    +inp('licFert','Số giấy chứng nhận đủ điều kiện buôn bán phân bón','', 'Để trống nếu không kinh doanh phân bón')+inp('licFertExp','Hạn giấy chứng nhận (phân bón)','date')
    +inp('licPest','Số giấy chứng nhận đủ điều kiện buôn bán thuốc BVTV','','Để trống nếu không kinh doanh thuốc BVTV')+inp('licPestExp','Hạn giấy chứng nhận (thuốc BVTV)','date')
    +inp('expiryWarnDays','Cảnh báo LOT sắp hết hạn trước (ngày)','number','Mặc định 90')+'</div>'
    +'<p class="hint" style="margin:8px 0 0">Bảng tổng quan nhắc khi giấy chứng nhận sắp hết hạn, LOT sắp hoặc đã hết hạn dùng, sản phẩm thiếu số đăng ký hoặc hết hạn lưu hành.</p>';
}
window.BIZ={TYPES,type,isInput,label,isChem,PTYPES,SUP_KINDS_IN,CUS_KINDS_IN,picker,inputSettings,syncFields};

ACT.bizSet=d=>{ if(!can('settings')){ toast('Cần quyền Cấu hình để đổi ngành.',true); return; }
  const k=d.a==='input'?'input':'fresh', had=!!S.settings.bizType, old=type(); if(had&&old===k) return;
  S.settings.bizType=k; aud('Chọn ngành kinh doanh','—',had?label(old):'',label(k),'');
  syncFields(); toast('Đã chọn ngành: '+label(k)); save(); render(); };
})();
