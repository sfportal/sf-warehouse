/* Giao hàng (phiếu nhập, phiếu xuất), ngành hàng của doanh nghiệp, hồ sơ pháp lý xuất khẩu sầu riêng sang Trung Quốc. */
(function(){
const r0=n=>Math.round(+n||0);
const addD=(iso,n)=>{ const d=new Date(iso+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); };
const nowLocal=()=>{ const d=new Date(); d.setMinutes(d.getMinutes()-d.getTimezoneOffset()); return d.toISOString().slice(0,16); };
const docById=(k,id)=>(S.docs[k]||[]).find(d=>d.id===id);

/* ===================== NGÀNH HÀNG ===================== */
const INDUSTRIES=[
  ['durian-cn','Xuất khẩu sầu riêng sang Trung Quốc','Bật hồ sơ pháp lý theo đơn xuất khẩu: MSVT, CSĐG, kiểm nghiệm Cadimi / vàng O, kiểm dịch, C/O form E…'],
  ['fruit-export','Xuất khẩu trái cây tươi khác','Thanh long, chuối, xoài, mít, chanh leo…'],
  ['coffee','Cà phê, hồ tiêu, điều','Thu mua, sơ chế, xuất khẩu nông sản khô'],
  ['domestic-fresh','Nông sản tươi nội địa','Thu mua và phân phối trong nước'],
  ['seafood','Thủy sản',''],
  ['agri-input','Vật tư nông nghiệp','Phân bón, thuốc BVTV, giống'],
  ['retail','Hàng tiêu dùng, bán lẻ',''],
  ['other','Khác',''],
];
const inds=()=>Array.isArray(S.settings.industries)?S.settings.industries:[];
const INP=()=>!!(window.BIZ&&BIZ.isTrade()); // ngành mua bán có hóa đơn: vật tư nông nghiệp, FMCG
const hasDurian=()=>!INP()&&inds().includes('durian-cn');
window.OPS_INDUSTRIES=INDUSTRIES;

const _vSettings=vSettings;
vSettings=function(){
  const ro=!can('settings')?' disabled':'', on=inds();
  const B=window.BIZ;
  return _vSettings()+'<div class="panel" style="margin-top:16px" id="set-biz"><div class="ph"><h2>Ngành kinh doanh</h2><span class="hint">Chứng từ, bảng tổng quan và cảnh báo đi theo ngành.</span></div><div class="pb">'
    +(B?B.picker(ro):'')+(INP()?(B?B.inputSettings(ro):'')+'</div></div>':
    '<h3 class="ind-h">Mặt hàng cụ thể</h3><p class="hint" style="margin:0 0 10px">Chọn một hoặc nhiều. Hệ thống bật thêm tính năng phù hợp.</p>'
    +'<div class="ind-grid">'+INDUSTRIES.map(([k,l,h])=>'<label class="ind-it'+(on.includes(k)?' on':'')+'"><input type="checkbox" data-ind="'+k+'"'+(on.includes(k)?' checked':'')+ro+'><span><b>'+esc(l)+'</b>'+(h?'<small>'+esc(h)+'</small>':'')+'</span></label>').join('')+'</div>'
    +(hasDurian()?'<div class="fg" style="margin-top:14px"><div class="f w2"><label>Mã số cơ sở đóng gói (CSĐG) của doanh nghiệp</label><input data-set="csdgCode" value="'+esc(S.settings.csdgCode||'')+'" placeholder="VD: VN-DLCS-0123 (để trống nếu thuê đóng gói)"'+ro+'><span class="hint">Mã đã được GACC chấp thuận. Nếu thuê cơ sở khác đóng gói, khai mã ở nhà cung cấp tương ứng.</span></div></div>':'')
    +'</div></div>');
};
document.addEventListener('change',e=>{ const c=e.target; if(!c||!c.dataset||c.dataset.ind===undefined) return; if(!can('settings')){ c.checked=!c.checked; return; }
  const k=c.dataset.ind, cur=inds().slice(), i=cur.indexOf(k); if(c.checked&&i<0) cur.push(k); if(!c.checked&&i>=0) cur.splice(i,1);
  S.settings.industries=cur; aud('Đổi ngành hàng','—',c.checked?'':((INDUSTRIES.find(x=>x[0]===k)||[])[1]||k),c.checked?((INDUSTRIES.find(x=>x[0]===k)||[])[1]||k):'Bỏ chọn',''); save(); render(); });

/* Nhà cung cấp: mã số vùng trồng, mã CSĐG */
const ms=MASTER.suppliers;
if(!ms.f.some(f=>f.k==='msvt')){ const at=ms.f.findIndex(f=>f.k==='address'); ms.f.splice(at>=0?at+1:ms.f.length,0,{k:'msvt',l:'Mã số vùng trồng (MSVT)',ph:'VD: VN-DLRC-0456; nhiều mã cách nhau dấu phẩy'},{k:'csdg',l:'Mã cơ sở đóng gói (nếu có)',ph:'Nếu nhà cung cấp tự đóng gói'}); }

/* ===================== GIAO HÀNG ===================== */
const DLV_KINDS=['receipts','outbounds','returns'];
// Phiếu của mẻ sản xuất đi trong nhà, không phải chuyến giao nhận.
const dlvDocs=k=>(S.docs[k]||[]).filter(d=>!d.prodId);
const DST=k=>k==='receipts'?{plan:'Chưa nhận',transit:'Đang vận chuyển',done:'Đã nhận',issue:'Có vấn đề'}:{plan:'Chưa giao',transit:'Đang vận chuyển',done:'Đã giao',issue:'Có vấn đề'};
const DCLS={plan:'mute',transit:'warn',done:'ok',issue:'bad'};
const MODES=['Tự vận chuyển','Bên bán giao tận nơi','Thuê đơn vị vận chuyển','Khách tự đến lấy','Xe lạnh / container'];
const canDlv=k=>can(CREATE_PERM[k])||can('post')||can('approve');
function dlvDefaults(k,d){
  if(k==='receipts'){ const s=sup(d.supplierId)||{}; return {from:s.address||'',to:wName(d.warehouseId),driver:d.deliverer||''}; }
  const c=cus(d.customerId)||{}; return {from:wName(d.warehouseId),to:c.address||'',vehicle:d.containerNo?('Cont '+d.containerNo+(d.sealNo?' · seal '+d.sealNo:'')):''};
}
function dlvPanel(k,d){
  const v=Object.assign({},dlvDefaults(k,d),d.delivery||{}), st=DST(k), ro=!canDlv(k)?' disabled':'';
  const i=(f,l,t,ph,w)=>'<div class="f'+(w?' '+w:'')+'"><label>'+l+'</label><input data-dlv="'+f+'" type="'+(t||'text')+'" value="'+esc(v[f]||'')+'"'+(ph?' placeholder="'+esc(ph)+'"':'')+ro+'></div>';
  return '<div class="panel dlv-panel"><div class="ph"><h2>'+(k==='receipts'?'Nhận hàng':'Giao hàng')+'</h2>'+(d.delivery&&d.delivery.status?'<span class="pill '+DCLS[d.delivery.status]+'">'+st[d.delivery.status]+'</span>':'<span class="pill mute">Chưa cập nhật</span>')
    +'<span class="hint" style="margin-left:8px">Không bắt buộc. Cập nhật được cả khi chứng từ đã ghi sổ, không ảnh hưởng tồn kho.</span><span class="sp"></span>'+(ro?'':'<button class="btn sm p" data-act="dlvSave" data-a="'+k+'" data-b="'+esc(d.id)+'">'+ico('check')+'Lưu giao hàng</button>')+'</div><div class="pb"><div class="fg">'
    +'<div class="f"><label>Trạng thái</label><select data-dlv="status"'+ro+'>'+opt(Object.entries(st).map(([a,b])=>({v:a,l:b})),v.status||'plan')+'</select></div>'
    +'<div class="f"><label>Hình thức</label><select data-dlv="mode"'+ro+'>'+opt(MODES,v.mode||'','— chọn —')+'</select></div>'
    +i('carrier','Đơn vị vận chuyển','text','Tên nhà xe / công ty')+i('vehicle','Biển số / container','text','VD: 47C-123.45')
    +i('driver','Tài xế / người giao','text')+i('phone','SĐT tài xế','tel')
    +i('planAt','Dự kiến '+(k==='receipts'?'nhận':'giao'),'datetime-local')+i('doneAt','Thực tế '+(k==='receipts'?'nhận':'giao'),'datetime-local')
    +i('from','Nơi đi','text','','w2')+i('to','Nơi đến','text','','w2')
    +i('fee','Cước vận chuyển (đ)','number')+i('note','Ghi chú giao hàng','text','Hư hỏng, thiếu hàng, trễ giờ…','w3')
    +'</div>'+(d.delivery&&d.delivery.updatedBy?'<p class="hint" style="margin:8px 0 0">Cập nhật bởi '+esc(d.delivery.updatedBy)+' lúc '+new Date(d.delivery.updatedAt).toLocaleString(LOC())+'</p>':'')+'</div></div>';
}
function dlvSave(k,id,patch){
  const d=docById(k,id); if(!d) return;
  const old=d.delivery||{}, st=DST(k);
  const nv=Object.assign({},old,patch,{updatedBy:me().name,updatedAt:new Date().toISOString()});
  if(nv.status==='done'&&!nv.doneAt) nv.doneAt=nowLocal();
  d.delivery=nv; if(ED&&ED.doc&&ED.doc.id===id&&ED.doc!==d) ED.doc.delivery=nv;
  aud('Cập nhật giao hàng',d.no,old.status?st[old.status]:'',st[nv.status||'plan']+(nv.vehicle?' · '+nv.vehicle:'')+(nv.note?' · '+nv.note:''),'');
  toast('Đã lưu giao hàng'); commit();
}
function vDelivery(){
  const f=UI.dlv=UI.dlv||{}; if(!f.from){ f.to=todayISO(); f.from=addD(f.to,-30); }
  const rows=DLV_KINDS.flatMap(k=>dlvDocs(k).filter(d=>d.status!=='CANCELLED'&&d.date>=f.from&&d.date<=f.to&&(!f.kind||f.kind===k)).map(d=>({k,d,st:(d.delivery&&d.delivery.status)||'plan'})))
    .filter(x=>!f.st||x.st===f.st).sort((a,b)=>a.d.date<b.d.date?1:-1);
  const cnt=s=>rows.filter(x=>x.st===s).length;
  return head('Theo dõi giao nhận hàng','Phiếu nhập (nhận hàng từ nhà vườn, lái) và phiếu xuất (giao container, giao khách). Đổi trạng thái ngay trên bảng; chi tiết mở trong chứng từ.','')
   +'<div class="db-kpis">'+['plan','transit','done','issue'].map(s=>'<button class="db-kpi" data-act="setui" data-a="dlv.st" data-b="'+(f.st===s?'':s)+'"><div class="t"><span class="pill '+DCLS[s]+'">'+DST('outbounds')[s].replace('Chưa giao','Chưa giao / nhận').replace('Đã giao','Đã giao / nhận')+'</span></div><div class="vr"><b>'+cnt(s)+'</b></div><div class="s">'+(f.st===s?'Bấm để bỏ lọc':'Bấm để lọc')+'</div></button>').join('')+'</div>'
   +'<div class="panel"><div class="filters">'+uiIn('dlv.from','Từ ngày',f.from,'date')+uiIn('dlv.to','Đến ngày',f.to,'date')+uiSel('dlv.kind','Chứng từ',opt([{v:'',l:'Tất cả'},{v:'receipts',l:'Phiếu nhập'},{v:'outbounds',l:'Phiếu xuất'},{v:'returns',l:'Hoàn hàng'}],f.kind||''))+'</div>'
   +'<div class="tw"><table class="t"><thead><tr><th>Ngày</th><th>Chứng từ</th><th>Đối tác</th><th>Xe / container</th><th>Tài xế</th><th>Dự kiến</th><th>Thực tế</th><th>Trạng thái</th></tr></thead><tbody>'
   +(rows.map(({k,d,st})=>{ const v=d.delivery||{}, p=k==='receipts'?(sup(d.supplierId)||{}).name:(cus(d.customerId)||{}).name, late=st!=='done'&&v.planAt&&v.planAt<nowLocal();
     return '<tr><td>'+fd(d.date)+'</td><td>'+docLk(k,d.id,d.no)+'<div class="hint">'+esc(KIND_ROUTE[k])+'</div></td><td>'+esc(p||'')+'</td><td>'+esc(v.vehicle||(d.containerNo?'Cont '+d.containerNo:''))+'</td><td>'+esc(v.driver||d.deliverer||'')+(v.phone?'<div class="hint">'+esc(v.phone)+'</div>':'')+'</td>'
      +'<td'+(late?' style="color:var(--bad);font-weight:600"':'')+'>'+esc((v.planAt||'').replace('T',' '))+(late?' · trễ':'')+'</td><td>'+esc((v.doneAt||'').replace('T',' '))+'</td>'
      +'<td>'+(canDlv(k)?'<select class="dlv-q" data-dq="'+k+'|'+esc(d.id)+'">'+opt(Object.entries(DST(k)).map(([a,b])=>({v:a,l:b})),st)+'</select>':'<span class="pill '+DCLS[st]+'">'+DST(k)[st]+'</span>')+'</td></tr>'; }).join('')||'<tr><td colspan="8">'+empty('Không có chứng từ')+'</td></tr>')
   +'</tbody></table></div></div>';
}
document.addEventListener('change',e=>{ const s=e.target; if(!s||!s.dataset||!s.dataset.dq) return; const [k,id]=s.dataset.dq.split('|'); dlvSave(k,id,{status:s.value}); });

/* ===================== HỒ SƠ PHÁP LÝ XUẤT KHẨU SẦU RIÊNG ===================== */
// Danh mục theo Nghị định thư KDTV sầu riêng tươi VN – TQ (2022), yêu cầu của GACC và thực tiễn thông quan; doanh nghiệp tự cập nhật trạng thái.
const CL=[
  ['A','Vùng trồng & cơ sở đóng gói',[
    ['msvt','Mã số vùng trồng (MSVT) được GACC phê duyệt',1,'auto','Mọi LOT trong container phải từ vùng trồng có tên trong danh sách GACC công bố. Hệ thống tự kiểm tra MSVT của nhà cung cấp theo LOT xuất FIFO.'],
    ['csdg','Mã số cơ sở đóng gói (CSĐG) đã đăng ký GACC',1,'auto','Lấy từ Cấu hình (CSĐG của doanh nghiệp) hoặc mã CSĐG của nhà cung cấp đóng gói.'],
    ['supplier','Hồ sơ đơn vị cung ứng: ĐKKD, năng lực, sản lượng có thể cung cấp',0,'','Hợp đồng liên kết vùng trồng / hợp đồng mua bán với nhà vườn, lái.'],
  ]],
  ['B','Chất lượng & an toàn thực phẩm',[
    ['pesticide','Kết quả kiểm nghiệm dư lượng thuốc BVTV',1,'','Phòng thí nghiệm được chỉ định; ghi số phiếu kết quả và ngày lấy mẫu.'],
    ['metal','Kiểm nghiệm kim loại nặng, trong đó có Cadimi (Cd)',1,'','Trung Quốc tăng kiểm tra Cadimi với sầu riêng từ năm 2025.'],
    ['yellowO','Kiểm nghiệm chất vàng O (Auramine O)',1,'','Bắt buộc với sầu riêng xuất khẩu Trung Quốc từ năm 2025.'],
    ['trace','Truy xuất nguồn gốc: nhật ký canh tác, nhật ký thu hoạch, mã QR',1,'','Gắn với MSVT và LOT; lưu nhật ký phun thuốc, thời gian cách ly.'],
    ['label','Nhãn bao bì: tên hàng, MSVT, mã CSĐG, ghi “输往中华人民共和国”',1,'','Ghi bằng tiếng Trung hoặc tiếng Anh theo Nghị định thư.'],
  ]],
  ['C','Kiểm dịch & xuất xứ',[
    ['phyto','Giấy chứng nhận kiểm dịch thực vật (KDTV)',1,'','Chi cục Kiểm dịch thực vật vùng cấp; ghi số giấy chứng nhận.'],
    ['coE','Giấy chứng nhận xuất xứ C/O mẫu E (ACFTA)',0,'','Để khách hàng Trung Quốc hưởng thuế ưu đãi; cấp qua hệ thống eCoSys.'],
  ]],
  ['D','Thương mại, hải quan & thuế',[
    ['contract','Hợp đồng ngoại thương / bảng giá đã ký',1,'','Điều kiện giao hàng (DAP, CIF…), giá, phương thức thanh toán.'],
    ['invoice','Hóa đơn thương mại (Commercial Invoice) và Packing list',1,'','Khớp số container, khối lượng, số thùng.'],
    ['customs','Tờ khai hải quan xuất khẩu (HS 0810.60.00)',1,'','Thuế xuất khẩu 0%; ghi số tờ khai, cửa khẩu.'],
    ['transport','Chứng từ vận tải (vận đơn, phiếu giao nhận container)',0,'',''],
    ['einv','Hóa đơn điện tử xuất khẩu (thuế GTGT 0%)',1,'','Lập hóa đơn GTGT thuế suất 0% cho hàng xuất khẩu.'],
    ['bankpay','Thanh toán qua ngân hàng',1,'auto','Điều kiện áp dụng thuế GTGT 0%. Hệ thống tự kiểm tra phiếu thu chuyển khoản của phiếu xuất.'],
  ]],
];
const ITEMS=CL.flatMap(g=>g[2].map(x=>({g:g[0],key:x[0],label:x[1],req:!!x[2],auto:x[3]==='auto',hint:x[4]})));
const STS={todo:['Chưa có','mute'],doing:['Đang làm','warn'],ok:['Đã có','ok'],na:['Không áp dụng','mute']};
const isExport=o=>!INP()&&o&&o.outType==='Sales'&&((cus(o.customerId)||{}).kind==='Xuất khẩu'||!!o.containerNo);
function sourceSuppliers(o){
  // Dò qua cả các mẻ sản xuất: hàng bóc múi, sấy vẫn về được từng vườn (trace.js)
  return TRACE.back(S,o).suppliers.filter(x=>!x.pack).map(x=>sup(x.supplier.id)).filter(Boolean);
}
function autoCheck(o,key){
  if(key==='msvt'){ const ss=sourceSuppliers(o); if(!ss.length) return o.status==='POSTED'?{st:'todo',info:'Chưa xác định được LOT nguồn.'}:{st:'todo',info:'Ghi sổ phiếu xuất để hệ thống lấy LOT nguồn theo FIFO.'};
    const miss=ss.filter(s=>!String(s.msvt||'').trim());
    return miss.length?{st:'todo',info:'Thiếu MSVT: '+miss.map(s=>s.name).join(', ')}:{st:'ok',info:ss.map(s=>s.name+': '+s.msvt).join(' · ')}; }
  if(key==='csdg'){ const own=String(S.settings.csdgCode||'').trim(); if(own) return {st:'ok',info:'CSĐG doanh nghiệp: '+own};
    const ss=sourceSuppliers(o).filter(s=>String(s.csdg||'').trim()); return ss.length?{st:'ok',info:ss.map(s=>s.name+': '+s.csdg).join(' · ')}:{st:'todo',info:'Chưa khai mã CSĐG (Cấu hình → Ngành hàng, hoặc ở nhà cung cấp đóng gói).'}; }
  if(key==='bankpay'){ const L=(window.DEBT||{}).ledgerOf; if(!L||!o.customerId) return {st:'todo',info:''};
    const led=L('customer',o.customerId), x=led.docs.find(z=>z.d.id===o.id); if(!x) return {st:'todo',info:'Phiếu xuất chưa ghi sổ.'};
    const cashP=led.ps.filter(p=>p.method==='Tiền mặt').length;
    return x.rem<=0.5?{st:cashP?'doing':'ok',info:'Đã thu đủ '+fm(x.amt)+' đ'+(cashP?' · có phiếu thu tiền mặt, kiểm tra lại':' qua chuyển khoản')}:{st:x.paid>0?'doing':'todo',info:'Đã thu '+fm(x.paid)+' / '+fm(x.amt)+' đ'}; }
  return null;
}
// Mục hồ sơ sầu riêng tự đánh dấu "Đã có" khi đã ghi số chứng từ ở khung Thông tin xuất khẩu.
const CL_FROM_EXP={phyto:'phytoNo',coE:'coNo',contract:'contractNo',invoice:'invoiceNo',customs:'customsNo',transport:'bolNo',einv:'vatNo',pesticide:'labNo'};
const CL_TEST={pesticide:'bvtv',metal:'cadimi',yellowO:'vango'};
function clState(o){
  const c=o.compliance||{}, ex=o.exportInfo||{}, X=window.DOS?DOS.exTest(o):null;
  return ITEMS.map(it=>{ const m=c[it.key]||{}, a=it.auto?autoCheck(o,it.key):null; const xf=CL_FROM_EXP[it.key], xv=xf?String(ex[xf]||'').trim():'';
    let st=m.st==='na'?'na':a?a.st:(m.st||'todo'); if(xv&&(st==='todo'||st==='doing')) st='ok';
    const tr=X&&CL_TEST[it.key]?X.at(CL_TEST[it.key]):''; // kết quả ở phiếu xét nghiệm: ghi một lần, danh mục tự theo
    if(tr==='ok'||tr==='fail') return Object.assign({},it,{st:tr==='ok'?'ok':'todo',ref:m.ref||X.no||'',date:m.date||X.date||'',note:m.note||'',info:tr==='ok'?'Đạt theo phiếu xét nghiệm'+(X.no?' '+X.no:''):'KHÔNG ĐẠT theo phiếu xét nghiệm'+(X.no?' '+X.no:''),by:m.by||'',at:m.at||''});
    return Object.assign({},it,{st,ref:m.ref||xv||'',date:m.date||'',note:m.note||'',info:a?a.info:(xv&&!m.ref?'Theo Thông tin xuất khẩu: '+xv:''),by:m.by||'',at:m.at||''}); });
}
function clScore(o){ const s=clState(o).filter(x=>x.st!=='na'), req=s.filter(x=>x.req); const ok=s.filter(x=>x.st==='ok').length;
  return {pct:s.length?Math.round(ok/s.length*100):0,ok,total:s.length,missReq:req.filter(x=>x.st!=='ok'),items:s}; }

/* ===================== THÔNG TIN XUẤT KHẨU (mọi phiếu xuất khẩu) ===================== */
// Lưu ở o.exportInfo; MSVT và mã đóng gói tự gợi ý từ nhà cung cấp của LOT nguồn (FIFO) và Cấu hình.
const EXF=[
  ['msvt','Mã số vùng trồng (MSVT)',1,'Nhiều mã cách nhau dấu phẩy','w2'],
  ['packCode','Mã cơ sở đóng gói (CSĐG)',1,'VD: VN-DLCS-0123',''],
  ['destCountry','Nước nhập khẩu',0,'VD: Trung Quốc',''],
  ['contractNo','Số hợp đồng ngoại thương',1,'',''],
  ['incoterms','Điều kiện giao hàng (Incoterms)',0,'',''],
  ['borderGate','Cửa khẩu / cảng xuất',0,'VD: Hữu Nghị, Cát Lái',''],
  ['customsNo','Số tờ khai hải quan',1,'',''],
  ['customsDate','Ngày thông quan',0,'',''],
  ['bolNo','Số vận đơn / booking',1,'B/L, booking hoặc phiếu giao nhận container',''],
  ['phytoNo','Số giấy kiểm dịch thực vật',1,'',''],
  ['coNo','Số C/O',0,'C/O mẫu E…',''],
  ['invoiceNo','Số hóa đơn thương mại',1,'Commercial invoice',''],
  ['vatNo','Số hóa đơn GTGT (thuế 0%)',1,'',''],
  ['vatDate','Ngày lập hóa đơn GTGT',0,'',''],
];
const INCOTERMS=['EXW','FCA','FOB','CFR','CIF','CPT','CIP','DAP','DPU','DDP'];
function exSuggest(o){
  const ss=sourceSuppliers(o);
  const msvt=[...new Set(ss.flatMap(s=>String(s.msvt||'').split(',').map(x=>x.trim()).filter(Boolean)))].join(', ');
  const pack=String(S.settings.csdgCode||'').trim()||[...new Set(ss.map(s=>String(s.csdg||'').trim()).filter(Boolean))].join(', ');
  const c=cus(o.customerId)||{};
  return {msvt,packCode:pack,destCountry:c.country||''};
}
function exInfo(o){ const sg=exSuggest(o), v=Object.assign({},o.exportInfo||{}); Object.keys(sg).forEach(k=>{ if(!String(v[k]||'').trim()&&sg[k]) { v[k]=sg[k]; v['_auto_'+k]=1; } }); return v; }
function exMissing(o){ if(!o||o.status==='CANCELLED') return []; const v=exInfo(o); return EXF.filter(f=>f[2]&&!String(v[f[0]]||'').trim()); }
function exPanel(o){
  const ro=!(can('create_outbound')||can('post')||can('approve'))?' disabled':'', v=exInfo(o), miss=exMissing(o);
  const F=window.DOC_FILES, fm2=F?F.missing('outbounds',o):null, fMiss=(fm2||[]).filter(c=>['commercial','customs','phyto','bol','contract','vat'].includes(c));
  const fld=([k,l,req,ph,w])=>'<div class="f'+(w?' '+w:'')+'"><label>'+esc(l)+(req?' <em class="ex-rq">*</em>':'')+'</label>'
    +(k==='incoterms'?'<select data-exf="incoterms"'+ro+'>'+opt(INCOTERMS,v.incoterms||'','— chọn —')+'</select>'
      :'<input data-exf="'+k+'"'+(/Date$/.test(k)?' type="date"':'')+' value="'+esc(v[k]||'')+'"'+(ph?' placeholder="'+esc(ph)+'"':'')+ro+(req&&!String(v[k]||'').trim()?' class="ex-miss"':'')+'>')
    +(v['_auto_'+k]?'<span class="hint">Tự lấy từ '+(k==='msvt'?'nhà cung cấp của LOT nguồn':k==='packCode'?'Cấu hình / nhà cung cấp':'khách hàng')+', sửa được.</span>':'')+'</div>';
  return '<div class="panel ex-panel"><div class="ph"><h2>Thông tin xuất khẩu</h2>'+(miss.length?'<span class="pill warn">Thiếu '+miss.length+' mục</span>':'<span class="pill ok">Đủ thông tin</span>')
    +'<span class="hint" style="margin-left:8px">Cập nhật được cả khi phiếu đã ghi sổ.</span><span class="sp"></span>'+(ro?'':'<button class="btn sm p" data-act="exSave" data-a="'+esc(o.id)+'">'+ico('check')+'Lưu thông tin</button>')+'</div><div class="pb">'
    +(miss.length||fMiss.length?'<div class="alert warn" style="margin:0 0 12px">'+(miss.length?'Chưa ghi: <b>'+miss.map(f=>esc(f[1])).join(', ')+'</b>. ':'')+(fMiss.length?'Chưa đính kèm: <b>'+fMiss.map(c=>esc(F.label(c))).join(', ')+'</b> (khung Tệp đính kèm bên dưới).':'')+'</div>':'')
    +(window.DOS&&DOS.sees()?DOS.testBox(o):'')+'<div class="fg">'+EXF.map(fld).join('')
    +'<div class="f"><label>Số container</label><input value="'+esc(o.containerNo||'')+'" disabled></div><div class="f"><label>Số seal</label><input value="'+esc(o.sealNo||'')+'" disabled></div></div>'
    +(o.exportInfo&&o.exportInfo.by?'<p class="hint" style="margin:8px 0 0">Cập nhật bởi '+esc(o.exportInfo.by)+' lúc '+new Date(o.exportInfo.at).toLocaleString(LOC())+'</p>':'')+'</div></div>';
}
window.OPS_EXPORT={isExport,bankPay:o=>autoCheck(o,'bankpay'),clScore,hasDurian,exMissing,exFields:EXF};
function clPanel(o){
  const ro=!(can('create_outbound')||can('post')||can('approve')), sc=clScore(o), rows=clState(o);
  return '<div class="panel cl-panel"><div class="ph"><h2>Hồ sơ pháp lý xuất khẩu sầu riêng (Trung Quốc)</h2><span class="sp"></span><span class="cl-pct"><span style="width:'+sc.pct+'%"></span></span><b style="margin-left:8px">'+sc.ok+'/'+sc.total+'</b>'
    +(ro?'':'<button class="btn sm p" style="margin-left:12px" data-act="clSave" data-a="'+esc(o.id)+'">'+ico('check')+'Lưu hồ sơ</button>')+'</div><div class="pb">'
    +(sc.missReq.length?'<div class="alert warn" style="margin-top:0">Còn thiếu '+sc.missReq.length+' mục bắt buộc: '+sc.missReq.map(x=>esc(x.label.split(' (')[0])).join('; ')+'.</div>':'<div class="alert info" style="margin-top:0">Đủ các mục bắt buộc. Kiểm tra lại ngày hiệu lực trước khi thông quan.</div>')
    +CL.map(([g,t])=>'<h3 class="cl-g">'+g+'. '+t+'</h3><div class="cl-rows">'+rows.filter(x=>x.g===g).map(x=>'<div class="cl-row '+x.st+'" data-cl="'+x.key+'">'
      +'<div class="cl-l"><span class="pill '+STS[x.st][1]+'">'+STS[x.st][0]+'</span><div><b>'+esc(x.label)+(x.req?' <em>bắt buộc</em>':'')+(x.auto?' <em class="a">tự kiểm tra</em>':'')+'</b>'+(x.info?'<small class="inf">'+esc(x.info)+'</small>':'')+(x.hint?'<small>'+esc(x.hint)+'</small>':'')+'</div></div>'
      +'<div class="cl-f">'+(x.auto&&x.key!=='bankpay'?'<select data-clf="st"'+(ro?' disabled':'')+'>'+opt([{v:'',l:'Tự động'},{v:'na',l:'Không áp dụng'}],(o.compliance||{})[x.key]&&(o.compliance||{})[x.key].st==='na'?'na':'')+'</select>':x.auto?'':'<select data-clf="st"'+(ro?' disabled':'')+'>'+opt(Object.entries(STS).map(([a,b])=>({v:a,l:b[0]})),x.st)+'</select>')
      +'<input data-clf="ref" placeholder="Số giấy / số phiếu" value="'+esc(x.ref)+'"'+(ro?' disabled':'')+'><input data-clf="date" type="date" title="Ngày cấp / ngày hết hạn" value="'+esc(x.date)+'"'+(ro?' disabled':'')+'><input data-clf="note" placeholder="Ghi chú" value="'+esc(x.note)+'"'+(ro?' disabled':'')+'></div></div>').join('')+'</div>').join('')
    +'<p class="hint" style="margin:10px 0 0">Đính kèm bản chụp giấy tờ ở khung “Tệp đính kèm” bên dưới (theo nhóm: hợp đồng, vận đơn, hóa đơn, tờ khai hải quan…). Danh mục mang tính tham khảo theo Nghị định thư KDTV sầu riêng VN – TQ và yêu cầu GACC; doanh nghiệp đối chiếu thông báo mới nhất của cơ quan quản lý.</p></div></div>';
}
function vExport(){
  const f=UI.exp=UI.exp||{}; if(!f.from){ f.to=todayISO(); f.from=addD(f.to,-60); }
  const dur=hasDurian(), F=window.DOC_FILES; if(F&&!F.ready()) F.loadSum();
  const outs=S.docs.outbounds.filter(o=>o.status!=='CANCELLED'&&isExport(o)&&o.date>=f.from&&o.date<=f.to).sort((a,b)=>a.date<b.date?1:-1);
  const all=outs.map(o=>{ const sc=dur?clScore(o):null, ex=exMissing(o), fm=F?(F.missing('outbounds',o)||[]):[];
    const miss=ex.map(x=>x[1]).concat(fm.map(c=>'Tệp: '+F.label(c))).concat(sc?sc.missReq.map(x=>x.label.split(' (')[0].split(':')[0]):[]);
    const xt=window.DOS&&BIZ.type()==='fresh'?DOS.exTest(o).st:''; if(xt==='fail') miss.unshift('Xét nghiệm không đạt'); else if(!sc&&(xt==='miss'||xt==='wait')) miss.push('Phiếu xét nghiệm');
    return {o,sc,miss:[...new Set(miss)]}; });
  const rows=all.filter(x=>!f.miss||x.miss.length), full=all.filter(x=>!x.miss.length).length;
  return head('Hồ sơ xuất khẩu','Theo dõi mã vùng trồng, mã đóng gói, số chứng từ và giấy tờ đính kèm của từng đơn xuất khẩu. Bấm số phiếu để bổ sung.','<a class="btn" href="#/admin/settings">'+ico('gear')+'Ngành hàng & CSĐG</a>')
   +'<div class="db-kpis"><div class="db-kpi"><div class="t"><i>'+ico('truck')+'</i><span>Đơn xuất khẩu</span></div><div class="vr"><b>'+outs.length+'</b></div><div class="s">trong kỳ</div></div>'
   +'<div class="db-kpi"><div class="t"><i>'+ico('check')+'</i><span>Đủ hồ sơ</span></div><div class="vr"><b>'+full+'</b></div><div class="s">'+(all.length?Math.round(full/all.length*100):0)+'%</div></div>'
   +'<div class="db-kpi'+(all.length-full?' warn':'')+'"><div class="t"><i>'+ico('flag')+'</i><span>Còn thiếu</span></div><div class="vr"><b>'+(all.length-full)+'</b></div><div class="s">đơn cần bổ sung</div></div>'
   +'<div class="db-kpi"><div class="t"><i>'+ico('shield')+'</i><span>CSĐG doanh nghiệp</span></div><div class="vr"><b style="font-size:17px">'+esc(S.settings.csdgCode||'Chưa khai')+'</b></div><div class="s">Cấu hình → Ngành hàng</div></div></div>'
   +'<div class="panel"><div class="filters">'+uiIn('exp.from','Từ ngày',f.from,'date')+uiIn('exp.to','Đến ngày',f.to,'date')+uiSel('exp.miss','Hiển thị',opt([{v:'',l:'Tất cả'},{v:'1',l:'Chỉ đơn còn thiếu'}],f.miss||''))+'</div>'
   +'<div class="tw"><table class="t"><thead><tr><th>Ngày</th><th>Phiếu xuất</th><th>Container</th><th>Khách hàng</th><th>MSVT</th>'+(dur?'<th>Tiến độ hồ sơ sầu riêng</th>':'')+'<th>Còn thiếu</th></tr></thead><tbody>'
   +(rows.map(({o,sc,miss})=>'<tr><td>'+fd(o.date)+'</td><td>'+docLk('outbounds',o.id,o.no)+'</td><td>'+esc(o.containerNo||'—')+'</td><td>'+esc((cus(o.customerId)||{}).name||'')+'</td><td>'+esc(exInfo(o).msvt||'—')+'</td>'
     +(dur?'<td style="min-width:150px"><span class="cl-pct"><span style="width:'+sc.pct+'%"></span></span> <b>'+sc.ok+'/'+sc.total+'</b></td>':'')
     +'<td>'+(miss.length?miss.slice(0,4).map(x=>'<span class="pill warn" style="margin:0 4px 4px 0">'+esc(x)+'</span>').join('')+(miss.length>4?'<span class="hint">+'+(miss.length-4)+'</span>':''):'<span class="pill ok">Đủ</span>')+'</td></tr>').join('')||'<tr><td colspan="'+(dur?7:6)+'">'+empty('Không có đơn xuất khẩu trong kỳ')+'</td></tr>')
   +'</tbody></table></div></div>';
}

/* ===================== GẮN VÀO GIAO DIỆN ===================== */
const _vDoc=vDoc;
vDoc=function(kind,key){
  let h=_vDoc(kind,key);
  if(!ED||ED.isNew||!ED.doc||!ED.doc.id) return h;
  let extra='';
  if(DLV_KINDS.includes(kind)&&!ED.doc.prodId) extra+=dlvPanel(kind,ED.doc);
  if(kind==='outbounds'&&isExport(ED.doc)) extra+=exPanel(ED.doc);
  if(kind==='outbounds'&&hasDurian()&&isExport(ED.doc)) extra+=clPanel(ED.doc);
  if(!extra) return h;
  const i=h.indexOf('<div class="panel att-panel"'); return i>0?h.slice(0,i)+extra+h.slice(i):h+extra;
};
const _view=view;
view=function(r){ if(r[0]==='ops'&&r[1]==='delivery') return vDelivery(); if(r[0]==='ops'&&r[1]==='export') return vExport(); return _view(r); };
const _titleOf=titleOf;
titleOf=function(){ if(ROUTE[0]==='ops') return ROUTE[1]==='export'?'Hồ sơ xuất khẩu':'Theo dõi giao nhận'; return _titleOf(); };
const gx=NAV.find(x=>x.h==='Xuất kho'); if(gx){ gx.i.push(['ops/delivery','Theo dõi giao nhận','truck']); gx.i.push(['ops/export','Hồ sơ xuất khẩu','shield']); }
// Ẩn mục Hồ sơ xuất khẩu khi doanh nghiệp không có đơn xuất khẩu và chưa chọn ngành sầu riêng.
const _navHtml=typeof navHtml==='function'?navHtml:null;
if(_navHtml){ navHtml=function(){ const it=gx&&gx.i.find(x=>x[0]==='ops/export'); if(!it) return _navHtml(); if(hasDurian()||S.docs.outbounds.some(o=>o.status!=='CANCELLED'&&isExport(o))) return _navHtml(); const i=gx.i.indexOf(it); gx.i.splice(i,1); try{ return _navHtml(); } finally{ gx.i.splice(i,0,it); } }; }

Object.assign(ACT,{
  exSave:d=>{ const o=docById('outbounds',d.a); if(!o) return; const old=o.exportInfo||{}, nv={}; const changed=[];
    document.querySelectorAll('.ex-panel [data-exf]').forEach(x=>{ nv[x.dataset.exf]=x.value.trim(); });
    EXF.forEach(([k,l])=>{ if(String(old[k]||'')!==String(nv[k]||'')) changed.push(l+': '+(nv[k]||'(trống)')); });
    if(!changed.length){ toast('Không có thay đổi.'); return; }
    const v=Object.assign({},old,nv,{by:me().name,at:new Date().toISOString()}); o.exportInfo=v; if(ED&&ED.doc&&ED.doc.id===o.id&&ED.doc!==o) ED.doc.exportInfo=v;
    aud('Cập nhật thông tin xuất khẩu',o.no,'',changed.slice(0,6).join('; ')+(changed.length>6?'…':''),''); toast('Đã lưu thông tin xuất khẩu'); commit(); },
  dlvSave:d=>{ const p={}; document.querySelectorAll('.dlv-panel [data-dlv]').forEach(x=>{ p[x.dataset.dlv]=x.type==='number'?(x.value===''?'':r0(x.value)):x.value.trim(); }); dlvSave(d.a,d.b,p); },
  clSave:d=>{ const o=docById('outbounds',d.a); if(!o) return; const c=Object.assign({},o.compliance||{}); const changed=[];
    document.querySelectorAll('.cl-panel [data-cl]').forEach(row=>{ const k=row.dataset.cl, it=ITEMS.find(x=>x.key===k), v={}; row.querySelectorAll('[data-clf]').forEach(x=>{ v[x.dataset.clf]=x.value.trim(); });
      const prev=c[k]||{}; if(v.st===undefined) v.st=prev.st||'';
      if(JSON.stringify([prev.st||'',prev.ref||'',prev.date||'',prev.note||''])!==JSON.stringify([v.st||'',v.ref||'',v.date||'',v.note||''])){ changed.push(it.label.split(' (')[0]+': '+((STS[v.st]||['Tự động'])[0])); c[k]=Object.assign({},v,{by:me().name,at:new Date().toISOString()}); } });
    if(!changed.length){ toast('Không có thay đổi.'); return; }
    o.compliance=c; if(ED&&ED.doc&&ED.doc.id===o.id&&ED.doc!==o) ED.doc.compliance=c;
    aud('Cập nhật hồ sơ xuất khẩu',o.no,'',changed.slice(0,6).join('; ')+(changed.length>6?'…':''),''); toast('Đã lưu hồ sơ'); commit(); },
});

/* Cảnh báo bổ sung cho Bảng tổng quan */
window.EXTRA_ALERTS=(window.EXTRA_ALERTS||[]).concat([function(from,to,add){
  const today=nowLocal();
  const issue=DLV_KINDS.flatMap(k=>dlvDocs(k).filter(d=>d.delivery&&d.delivery.status==='issue'&&d.status!=='CANCELLED'));
  if(issue.length) add('bad','biz',issue.length+' chuyến giao nhận có vấn đề',issue.slice(0,4).map(d=>d.no+(d.delivery.note?' ('+d.delivery.note+')':'')).join(', '),'ops/delivery');
  const late=DLV_KINDS.flatMap(k=>dlvDocs(k).filter(d=>d.delivery&&d.delivery.planAt&&d.delivery.status!=='done'&&d.delivery.status!=='issue'&&d.delivery.planAt<today&&d.status!=='CANCELLED'));
  if(late.length) add('warn','biz',late.length+' chuyến quá giờ giao / nhận dự kiến',late.slice(0,4).map(d=>d.no).join(', ')+'. Cập nhật trạng thái hoặc liên hệ tài xế.','ops/delivery');
  { const xs=S.docs.outbounds.filter(o=>o.status==='POSTED'&&isExport(o)&&o.date>=from&&o.date<=to).map(o=>({o,m:exMissing(o)})).filter(x=>x.m.length);
    if(xs.length) add('warn','acc',xs.length+' phiếu xuất khẩu thiếu thông tin xuất khẩu','Thiếu nhiều nhất: '+Object.entries(xs.flatMap(x=>x.m.map(f=>f[1])).reduce((m,k)=>(m[k]=(m[k]||0)+1,m),{})).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,n])=>k+' ('+n+')').join('; ')+'. Ví dụ: '+xs.slice(0,3).map(x=>x.o.containerNo||x.o.no).join(', ')+'.','ops/export'); }
  if(hasDurian()){ const ex=S.docs.outbounds.filter(o=>o.status==='POSTED'&&isExport(o)&&o.date>=from&&o.date<=to).map(o=>({o,sc:clScore(o)}));
    const noMs=ex.filter(x=>x.sc.items.find(i=>i.key==='msvt'&&i.st!=='ok')); const miss=ex.filter(x=>x.sc.missReq.length);
    if(noMs.length) add('bad','acc',noMs.length+' container có LOT chưa rõ mã số vùng trồng',noMs.slice(0,4).map(x=>x.o.containerNo||x.o.no).join(', ')+'. Hàng không có MSVT được GACC phê duyệt có thể bị trả về.','ops/export');
    if(miss.length) add('warn','acc',miss.length+'/'+ex.length+' đơn xuất khẩu thiếu hồ sơ bắt buộc','Thiếu nhiều nhất: '+Object.entries(miss.flatMap(x=>x.sc.missReq.map(i=>i.label.split(' (')[0].split(':')[0])).reduce((m,k)=>(m[k]=(m[k]||0)+1,m),{})).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,n])=>k+' ('+n+')').join('; ')+'.','ops/export');
    if(!String(S.settings.csdgCode||'').trim()&&!S.suppliers.some(s=>String(s.csdg||'').trim())) add('warn','acc','Chưa khai mã cơ sở đóng gói (CSĐG)','Khai ở Cấu hình → Ngành hàng để hồ sơ xuất khẩu tự kiểm tra.','admin/settings');
  } else if(!INP()&&!inds().length&&!S.settings.bizType) add('info','biz','Chưa chọn ngành kinh doanh','Chọn ngành ở Cấu hình để bật tính năng phù hợp: trái cây tươi, nông sản (xuất khẩu, hồ sơ sầu riêng) ; phân bón, thuốc BVTV, vật tư nông nghiệp; hoặc hàng tiêu dùng nhanh (FMCG).','admin/settings');
}]);
})();
