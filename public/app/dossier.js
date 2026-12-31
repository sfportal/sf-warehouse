/* Hồ sơ pháp lý (#/hoso): giấy tờ của doanh nghiệp, sản phẩm, nhà cung cấp, lô hàng và mẻ sản xuất, áp dụng mọi ngành.
 * Danh mục giấy là khuyến nghị theo ngành và cách kinh doanh, chỉ nhắc, không chặn việc gì. Dữ liệu: S.dossiers; ảnh, PDF nằm ở tệp đính kèm (kind = dossiers).
 * Gia hạn thì lập bản mới, bản cũ giữ lại (replaced) để tra về sau. */
(function(){
'use strict';
const L=()=>S.dossiers=S.dossiers||[], T=()=>todayISO(), txt=v=>String(v==null?'':v).trim();
const addD=(s,n)=>{ const d=new Date(s+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); };
const P=(c,t)=>'<span class="pill '+c+'">'+esc(t)+'</span>';
const fresh=()=>BIZ.type()==='fresh', input=()=>BIZ.isInput(), fmcg=()=>BIZ.isFmcg(), makes=()=>!!S.settings.production;
/* Năm câu hỏi: trả lời để chỉ hiện giấy liên quan. Chưa trả lời thì đoán theo dữ liệu đang có. */
const ASK=[
  ['che','Có chế biến, sản xuất hay chỉ mua bán, đóng gói?',[['1','Có chế biến, sản xuất'],['0','Chỉ mua bán, đóng gói']],()=>makes()?'1':'0'],
  ['xk','Có xuất khẩu không?',[['1','Có xuất khẩu'],['0','Chỉ bán trong nước']],()=>fresh()&&S.customers.some(c=>c.kind==='Xuất khẩu')?'1':'0'],
  ['nhan','Có bán hàng mang nhãn riêng của đơn vị không?',[['1','Có nhãn riêng'],['0','Không']],()=>makes()?'1':'0'],
  ['nong','Có mua trực tiếp của nông dân, hộ gia đình không?',[['1','Có'],['0','Không']],()=>fresh()?'1':'0'],
  ['thue','Đang thuê nhà xưởng, kho, đất không?',[['1','Có thuê'],['0','Không, là của đơn vị']],()=>'0'],
];
const ans=k=>{ const a=(S.settings.dossierAsk||{})[k]; return a==='1'||a==='0'?a:ASK.find(x=>x[0]===k)[3](); }, yes=k=>ans(k)==='1';
/* Phân bón, thuốc BVTV: đơn vị ngành khác (VD hợp tác xã trái cây có bán phân) không có ô loại vật tư nên nhận cả theo tên hàng */
const chem=p=>!!p&&(BIZ.isChem(p)||/^\s*phân\s+(bón|hữu cơ|vi sinh|npk|đạm|lân|kali|ure|urê)(\s|$)/i.test(p.name||'')), food=p=>!input()&&!chem(p);
const supp=p=>!!(p&&p.needRelease); // thực phẩm chức năng, dược liệu…: lô phải được duyệt xuất xưởng
const anySupp=()=>S.products.some(p=>p.status==='Active'&&supp(p)), madeIds=()=>{ const s=new Set(); (S.productions||[]).forEach(p=>(p.outs||[]).forEach(o=>s.add(o.productId))); return s; };
/* [mã, nơi gắn, tên giấy, gợi ý, có ngày hết hạn, khi nào nên có] */
const CAT=[
  ['dkkd','company','Đăng ký doanh nghiệp, hợp tác xã','Bản mới nhất, đúng ngành nghề đang làm',0,()=>true],
  ['attp','company','Chứng nhận đủ điều kiện an toàn thực phẩm','Hoặc GMP, HACCP, ISO 22000 thay thế',1,()=>!input()&&(yes('che')||fresh())],
  ['gmp','company','Chứng nhận GMP thực phẩm bảo vệ sức khỏe','Cho xưởng sản xuất thực phẩm chức năng',1,()=>anySupp()&&yes('che')],
  ['csdg','company','Mã số cơ sở đóng gói','Cho hàng tươi, hàng đông lạnh xuất khẩu',1,()=>fresh()&&yes('xk')],
  ['nuocxk','company','Đăng ký doanh nghiệp với nước nhập khẩu','VD: đăng ký với Hải quan Trung Quốc cho hàng chế biến',1,()=>fresh()&&yes('xk')&&yes('che')],
  ['pccc','company','Hồ sơ phòng cháy chữa cháy','Biên bản kiểm tra hoặc văn bản nghiệm thu',0,()=>yes('che')||yes('thue')],
  ['moitruong','company','Giấy phép hoặc đăng ký môi trường','Nước thải, vỏ, bã của xưởng',1,()=>yes('che')],
  ['nuoc','company','Phiếu kiểm nghiệm nước sản xuất','Nên làm lại hằng năm',1,()=>yes('che')&&!input()],
  ['suckhoe','company','Khám sức khỏe, tập huấn an toàn thực phẩm','Danh sách người trực tiếp sản xuất',1,()=>yes('che')&&!input()],
  ['nhanhieu','company','Đăng ký nhãn hiệu','Tránh tranh chấp tên hàng',1,()=>yes('nhan')],
  ['thue','company','Hợp đồng thuê đất, nhà xưởng, kho','Kèm giấy tờ của bên cho thuê',1,()=>yes('thue')],
  ['bvtv','company','Đủ điều kiện buôn bán thuốc bảo vệ thực vật','Khai số ở đây hoặc ở Cấu hình',1,()=>input()&&S.products.some(p=>p.ptype==='Thuốc bảo vệ thực vật')],
  ['congbo','product','Hồ sơ công bố sản phẩm','Tự công bố, hoặc giấy tiếp nhận đăng ký công bố',1,p=>food(p)&&(supp(p)||yes('nhan')&&(makes()?madeIds().has(p.id):fmcg()))],
  ['kiemnghiem','product','Phiếu kiểm nghiệm sản phẩm','Chỉ tiêu an toàn, trong 12 tháng gần nhất',1,p=>food(p)&&(supp(p)||yes('che')&&madeIds().has(p.id))],
  ['nhanhang','product','Mẫu nhãn đang dùng','Có thành phần, ngày sản xuất, hạn dùng, xuất xứ',0,p=>food(p)&&yes('nhan')&&(makes()?madeIds().has(p.id):fmcg())],
  ['quangcao','product','Xác nhận nội dung quảng cáo','Trước khi quảng cáo thực phẩm chức năng',0,p=>supp(p)],
  ['luuhanh','product','Quyết định công nhận lưu hành, số đăng ký','Phân bón, thuốc bảo vệ thực vật',1,p=>chem(p)],
  ['hopquy','product','Chứng nhận, công bố hợp quy','Theo lô nhập khẩu hoặc theo dây chuyền',1,p=>input()&&BIZ.isChem(p)],
  ['msvt','supplier','Mã số vùng trồng','Quyết định cấp mã, diện tích, sản lượng',1,s=>fresh()&&yes('nong')&&!/Dịch vụ/.test(s.kind||'')],
  ['camket','supplier','Cam kết an toàn thực phẩm hoặc VietGAP','Nhật ký phun thuốc, thời gian cách ly',1,s=>fresh()&&yes('nong')&&!/Dịch vụ/.test(s.kind||'')],
  ['phapnhan','supplier','Đăng ký kinh doanh của nhà cung cấp','Kèm giấy đủ điều kiện nếu bán hàng có điều kiện',0,s=>!fresh()&&!/Dịch vụ/.test(s.kind||'')],
  ['kiemlo','lot','Phiếu kiểm nghiệm của lô','Một phiếu dùng được cho nhiều đơn hàng',0,(p)=>supp(p)||food(p)&&fresh()&&yes('xk')&&yes('che')&&madeIds().has(p.id)],
  ['mauluu','lot','Mẫu lưu','Vị trí để mẫu, ngày được hủy mẫu',1,p=>supp(p)],
  ['xetnghiem','order','Phiếu xét nghiệm container','Kết quả của mẫu lấy trước khi xuất hàng',0,o=>!o.id||exTest(o).st==='miss'],
  ['phieuxuong','batch','Phiếu ghi tay tại xưởng','Chụp lại tờ ghi cân, công đoạn, người làm',0,()=>true],
  ['nhietdo','batch','Nhật ký nhiệt độ','Cấp đông, sấy, kho lạnh. Chụp hoặc tải tệp của máy đo',0,()=>!input()],
  ['lenhsx','batch','Lệnh sản xuất đã duyệt','Hồ sơ lô theo GMP',0,()=>anySupp()],
  ['phache','batch','Hồ sơ cân, pha chế','Hồ sơ lô theo GMP',0,()=>anySupp()],
  ['donggoi','batch','Hồ sơ đóng gói, đối chiếu nhãn','Hồ sơ lô theo GMP',0,()=>anySupp()],
];
const SCOPE_L={company:'Doanh nghiệp',product:'Sản phẩm',supplier:'Nhà cung cấp',lot:'Lô hàng',batch:'Mẻ sản xuất'};
const cfg=()=>S.settings.dossierCat||{}, extra=()=>Array.isArray(cfg().add)?cfg().add:[], hidden=()=>Array.isArray(cfg().hide)?cfg().hide:[];
const types=scope=>CAT.filter(c=>c[1]===scope).map(c=>({k:c[0],scope:c[1],l:c[2],h:c[3],exp:!!c[4],when:c[5]})).concat(extra().filter(x=>x.scope===scope).map(x=>({k:x.k,scope,l:x.l,h:'Đơn vị tự thêm',exp:true,when:()=>true,own:true})));
const OLD_L={phanbon:'Đủ điều kiện buôn bán phân bón (không còn phải có)'}; // giấy đã bỏ khỏi danh mục nhưng đơn vị từng khai
const typeOf=k=>k==='xuatxuong'?{k,scope:'lot',l:'Duyệt xuất xưởng'}:(types('company').concat(types('product'),types('supplier'),types('lot'),types('batch'),types('order')).find(x=>x.k===k)||{k,l:OLD_L[k]||k,exp:true});
const listed=(scope,ref)=>types(scope).filter(x=>!hidden().includes(x.k)&&x.when(ref||{}));
const same=(d,scope,ref,lot)=>d.scope===scope&&(scope==='company'||d.refId===ref)&&(scope!=='lot'||txt(d.lot)===txt(lot));
const of=(scope,ref,lot,type)=>L().filter(d=>same(d,scope,ref,lot)&&(!type||d.type===type)&&!d.replaced).sort((a,b)=>(a.createdAt||'')<(b.createdAt||'')?1:-1);
/* Số đã khai ở danh mục, cấu hình thì tính là có, khỏi nhập hai lần */
function declared(k,scope,ref){
  const s=S.settings;
  if(k==='csdg'&&txt(s.csdgCode)) return {no:s.csdgCode,from:'Cấu hình'}; if(k==='bvtv'&&txt(s.licPest)) return {no:s.licPest,expires:s.licPestExp||'',from:'Cấu hình'};
  if(scope==='product'){ const p=prod(ref)||{}; if(k==='luuhanh'&&txt(p.regNo)) return {no:p.regNo,expires:p.regExpiry||'',from:'danh mục Sản phẩm'}; if(k==='congbo'&&txt(p.declNo)) return {no:p.declNo,from:'danh mục Sản phẩm'}; }
  if(scope==='supplier'){ const x=sup(ref)||{}; if(k==='msvt'&&txt(x.msvt)) return {no:x.msvt,from:'danh mục Nhà cung cấp'}; }
  return null;
}
const stateOf=(d,at)=>{ at=at||T(); if(d.na) return 'na'; if(d.type==='phanbon') return 'ok'; if(d.tests){ const v=Object.values(d.tests); if(v.includes('fail')) return 'fail'; if(v.includes('')) return 'wait'; } if(d.expires&&d.expires<at) return 'out'; if(d.expires&&d.expires<=addD(at,90)) return 'soon'; return 'ok'; };
const ST={ok:['ok','Có'],soon:['warn','Sắp hết hạn'],out:['bad','Hết hạn'],na:['mute','Không áp dụng'],miss:['info','Nên bổ sung'],fail:['bad','Không đạt'],wait:['warn','Chờ kết quả']};
/* ---- Phiếu xét nghiệm: của lô (kiemlo) và của cả container (xetnghiem, scope order, refId = phiếu xuất) ---- */
const TEST=['kiemlo','xetnghiem'], TS={cadimi:'Cadimi',vango:'Vàng O',bvtv:'Dư lượng thuốc BVTV',visinh:'Vi sinh',kimloai:'Kim loại nặng'}, TV={ok:'đạt',fail:'không đạt',na:'không thử','':'chờ kết quả'};
const ordOf=id=>S.docs.outbounds.find(o=>o.id===id), testKeys=(scope,ref)=>!fresh()||scope==='lot'&&supp(prod(ref))?['visinh','kimloai']:scope==='order'?['cadimi','vango','bvtv']:['cadimi','vango','bvtv','visinh'];
/* Gộp theo kết quả cho gọn: "đạt Cadimi, Vàng O; không đạt Vi sinh" */
const testText=d=>['fail','','ok'].map(v=>{ const a=Object.keys(d.tests||{}).filter(k=>d.tests[k]===v).map(k=>TS[k]||k); return a.length?TV[v]+' '+a.join(', '):''; }).filter(Boolean).join('; ');
const failText=d=>Object.keys(d.tests||{}).filter(k=>d.tests[k]==='fail').map(k=>TS[k]||k).join(', ');
function testFields(d,scope,ref,inp){
  const labs=[...new Set(L().filter(x=>x.lab).sort((a,b)=>(a.createdAt||'')<(b.createdAt||'')?1:-1).map(x=>x.lab))], t=d&&d.tests||{}, K=[...new Set(testKeys(scope,ref).concat(Object.keys(t)))];
  return '<div class="f ts-h"><b>Kết quả</b><button type="button" class="btn sm" data-act="dosAllOk">Tất cả đạt</button></div>'
    +K.map(k=>'<div class="f"><label for="ts-'+esc(k)+'">'+esc(TS[k]||k)+'</label><select id="ts-'+esc(k)+'" data-ts="'+esc(k)+'">'+opt([{v:'',l:'Chưa có kết quả'},{v:'ok',l:'Đạt'},{v:'fail',l:'Không đạt'},{v:'na',l:'Không thử'}],t[k]||'')+'</select></div>').join('')
    +inp('dsNo','Số phiếu',d&&d.no)+'<div class="f"><label for="dsLab">Phòng xét nghiệm</label><input id="dsLab" list="dl-lab" value="'+esc(d?d.lab||'':labs[0]||'')+'"><datalist id="dl-lab">'+labs.map(x=>'<option value="'+esc(x)+'">').join('')+'</datalist></div>'
    +inp('dsSam','Ngày lấy mẫu',d&&d.sampled,'date')+inp('dsIss','Ngày có kết quả',d&&d.issued,'date');
}
/* Lô sẽ giao hoặc đã giao của một phiếu xuất */
function lotsOf(o){ let a=[]; try{ a=o.status==='POSTED'?TRACE.back(S,o).lines.flatMap(l=>l.nodes):simulatePost(S,'outbounds',o).allocs; }catch(e){} return [...new Map(a.map(x=>[x.productId+'|'+x.lot,{productId:x.productId,lot:x.lot}])).values()]; }
/* Kết quả của cả đơn: lấy phiếu của container; không có thì lấy từ phiếu của từng lô, đủ mọi lô mới tính là có.
 * st: ok, wait, fail, na, miss, old (mới có số phiếu ghi ở Thông tin xuất khẩu, chưa ghi kết quả) */
function exTest(o){
  const own=of('order',o.id,'','xetnghiem')[0], X=lotsOf(o).map(x=>({lot:x.lot,d:of('lot',x.productId,x.lot,'kiemlo')[0]})), bad=X.filter(x=>x.d&&stateOf(x.d)==='fail'), have=X.filter(x=>x.d&&!x.d.na), no=txt((o.exportInfo||{}).labNo), all=X.length>0&&have.length===X.length;
  const lots=k=>have.some(x=>(x.d.tests||{})[k]==='fail')?'fail':all&&have.every(x=>(x.d.tests||{})[k]==='ok')?'ok':'', at=k=>own?(own.tests||{})[k]||'':lots(k);
  const r={own,bad:bad.map(x=>x.lot),at,no:own?own.no||'':all?[...new Set(have.map(x=>x.d.no).filter(Boolean))].join(', '):no,date:own?own.issued||'':'',lack:have.length?X.filter(x=>!x.d).map(x=>x.lot):[]};
  r.st=bad.length?'fail':own?stateOf(own):all?(have.some(x=>stateOf(x.d)==='wait')?'wait':'ok'):no?'old':'miss'; return r;
}
/* Một dòng trên phiếu xuất khẩu: đã có gì, còn thiếu gì, một nút để ghi */
function testBox(o){
  const r=exTest(o), key=['order',o.id,'','xetnghiem'].map(encodeURIComponent).join('~'), d=r.own;
  const [c,t]={ok:['ok','<b>Xét nghiệm đạt.</b> '+(d?esc([d.no?'Phiếu '+d.no:'',testText(d)].filter(Boolean).join(', ')):'Lấy từ phiếu của các lô trong đơn'+(r.no?': '+esc(r.no):''))+'.'],wait:['warn','<b>Đang chờ kết quả xét nghiệm.</b>'+(d&&testText(d)?' '+esc(testText(d).replace(/^./,c=>c.toUpperCase()))+'.':'')],na:['info','Đơn này không cần xét nghiệm'+(d&&d.reason?': '+esc(d.reason):'')+'.'],
    fail:['bad','<b>Xét nghiệm không đạt: '+esc([d&&stateOf(d)==='fail'?failText(d):'',r.bad.length?'lô '+r.bad.join(', '):''].filter(Boolean).join('; '))+'.</b> Nên giữ hàng lại, đổi lô hoặc xét nghiệm lại.'],old:['info','Đã có số phiếu '+esc(r.no)+', chưa ghi kết quả.'],
    miss:[fresh()?'warn':'info','<b>Chưa có phiếu xét nghiệm.</b> '+(r.lack.length?'Còn thiếu lô '+esc(r.lack.join(', '))+'.':fresh()?(OPS_EXPORT.hasDurian()?'Sầu riêng đi Trung Quốc cần kết quả Cadimi, vàng O trước khi thông quan.':'Nên có kết quả trước khi thông quan.'):'')]}[r.st];
  return '<div class="alert '+c+' ts-b"><span>'+t+'</span>'+(d&&nFiles(d)?'<button class="btn sm" data-act="dosView" data-a="'+esc(d.id)+'">Xem phiếu</button>':'')+(may('order')&&(d||r.st!=='ok')?'<button class="btn sm" data-act="dosEdit" data-a="'+esc(key)+'">'+(d?'Cập nhật':'Ghi kết quả')+'</button>':'')+'</div>';
}
/* Mỗi loại giấy một dòng: giấy nên có theo danh mục, và mọi giấy đã lập ở chỗ này. at: xét hiệu lực tại ngày bán. */
function rows(scope,ref,lot,at){
  const obj=scope==='product'||scope==='lot'?prod(ref):scope==='supplier'?sup(ref):scope==='order'?ordOf(ref):null, need=listed(scope,obj), have=of(scope,ref,lot), out=[], seen=new Set();
  need.forEach(t=>{ const all=have.filter(d=>d.type===t.k), d=TEST.includes(t.k)?all[0]:all.find(x=>['ok','soon','na'].includes(stateOf(x,at)))||all[0]; seen.add(t.k); const dc=!d&&declared(t.k,scope,ref), v=d||dc; out.push({t,d:d||null,dc,scope,ref,lot,n:all.length,st:v?stateOf(v,at):'miss'}); });
  have.forEach(d=>{ if(seen.has(d.type)||d.type==='xuatxuong') return; seen.add(d.type); out.push({t:typeOf(d.type),d,scope,ref,lot,n:1,st:stateOf(d,at)}); });
  return out;
}
/* Trạng thái lô của sản phẩm phải duyệt xuất xưởng */
const REL={pass:['ok','Được xuất xưởng'],hold:['warn','Chờ kiểm'],fail:['bad','Không đạt']};
function release(pid,lot){ const d=of('lot',pid,lot,'xuatxuong')[0]; if(!supp(prod(pid))&&!d) return ''; return d&&REL[d.result]?d.result:'hold'; }
const relPill=(pid,lot)=>{ const r=release(pid,lot); return r?P(REL[r][0],REL[r][1]):''; };
const mayAll=()=>['settings','master','approve','post','debt'].some(can), may=scope=>mayAll()||(['lot','batch'].includes(scope)&&(can('produce')||can('create_adjust')))||(scope==='order'&&can('create_outbound')), sees=()=>!SCOPE.field;
const nFiles=d=>{ if(!d||!window.DOC_FILES) return null; const h=DOC_FILES.has('dossiers',d.id); return h?Object.values(h).reduce((a,b)=>a+b,0):null; };
const nameOf=(scope,ref,lot)=>scope==='company'?(S.settings.company||'Doanh nghiệp'):scope==='product'?pName(ref):scope==='supplier'?((sup(ref)||{}).name||'(đã xóa)'):scope==='lot'?'Lô '+lot+', '+((prod(ref)||{}).name||''):scope==='order'?'Đơn '+((ordOf(ref)||{}).no||'')+((ordOf(ref)||{}).containerNo?', container '+ordOf(ref).containerNo:''):'Mẻ '+(((S.productions||[]).find(p=>p.id===ref)||{}).no||'');
const left=d=>d&&d.expires?daysBetween(T(),d.expires):null;
function row(r,o){
  o=o||{}; const v=r.d||r.dc||{}, n=nFiles(r.d), key=[r.scope,r.ref||'',r.lot||'',r.t.k].map(encodeURIComponent).join('~'), dl=left(v);
  const sub=[v.no?'Số '+v.no:'',v.tests&&v.lab?v.lab:'',v.tests&&v.sampled?'lấy mẫu '+fd(v.sampled):'',v.tests?testText(v):'',v.issued?(v.tests?'có kết quả ':'cấp ')+fd(v.issued):'',v.expires?(dl<0?'hết hạn '+fd(v.expires):'hạn '+fd(v.expires)+(dl<=90?', còn '+dl+' ngày':'')):'',r.dc?'lấy từ '+r.dc.from:'',v.na?'Lý do: '+(v.reason||''):'',r.d&&n?n+' tệp':r.d&&n===0&&!v.na?'chưa có tệp':''].filter(Boolean).join(' · ')||r.t.h||'';
  return '<div class="tx-row dos-r"><div class="tx-b"><b>'+esc(r.t.l)+'</b><p>'+(o.name?esc(nameOf(r.scope,r.ref,r.lot))+(sub?'. ':''):'')+esc(sub)+'</p></div>'+(v.tests&&r.st==='ok'?P('ok','Đạt'):P(ST[r.st][0],ST[r.st][1]))+'<div class="tx-a">'
    +(r.d&&n&&!r.d._cut?'<button class="btn sm" data-act="dosView" data-a="'+esc(r.d.id)+'">Xem</button>':'')+(may(r.scope)?'<button class="btn sm" data-act="dosEdit" data-a="'+esc(key)+'">'+(r.d?'Cập nhật':'Bổ sung')+'</button>':'')+'</div></div>';
}
function panel(title,scope,ref,lot,o){
  o=o||{}; const R=rows(scope,ref,lot,o.at); if(!R.length&&!may(scope)) return '';
  const miss=R.filter(r=>r.st==='miss').length;
  return '<div class="panel'+(o.cls||'')+'"><div class="ph"><h2>'+esc(title)+'</h2><span class="sp"></span>'+(miss?'<span class="hint">'+miss+' giấy nên bổ sung</span>':'')+(may(scope)?'<button class="btn sm" data-act="dosOther" data-a="'+esc([scope,ref||'',lot||''].map(encodeURIComponent).join('~'))+'">Giấy khác</button>':'')+'</div><div class="tx-l">'+(R.map(r=>row(r)).join('')||'<p class="hint" style="padding:12px 18px;margin:0">Chưa có giấy tờ.</p>')+'</div></div>';
}
/* ---- Bốn con số ---- */
function soldSince(from){ const m=new Set(); S.docs.outbounds.forEach(d=>{ if(d.status==='POSTED'&&d.outType==='Sales'&&d.date>=from) d.lines.forEach(l=>m.add(l.productId)); }); return m; }
const activeSup=()=>{ const f=addD(T(),-365), m=new Set(S.docs.receipts.filter(d=>d.status==='POSTED'&&d.date>=f).map(d=>d.supplierId)); return S.suppliers.filter(s=>m.has(s.id)); };
const activeProd=()=>{ const m=new Set(allLayers(S).filter(x=>x.remaining>0).map(x=>x.productId)); soldSince(addD(T(),-365)).forEach(x=>m.add(x)); madeIds().forEach(x=>m.add(x)); return S.products.filter(p=>m.has(p.id)); };
/* Lô thành phẩm về kho trong 12 tháng */
function madeLots(){ const m=new Map(), f=addD(T(),-365); (S.docs.adjustments||[]).forEach(d=>{ if(!d.prodId||d.status!=='POSTED'||d.date<f) return; d.lines.forEach(l=>m.set(l.productId+'|'+l.lot,{productId:l.productId,lot:l.lot,date:d.date,prodId:d.prodId})); });
  allLayers(S).forEach(x=>{ if(supp(prod(x.productId))) m.set(x.productId+'|'+x.lot,{productId:x.productId,lot:x.lot,date:x.receiptDate,prodId:x.prodId||''}); }); return [...m.values()].sort((a,b)=>a.date<b.date?1:-1); }
function everything(){
  const R=rows('company').concat(activeProd().flatMap(p=>rows('product',p.id)),activeSup().flatMap(s=>rows('supplier',s.id)),madeLots().flatMap(x=>rows('lot',x.productId,x.lot)));
  if(makes()) (S.productions||[]).filter(p=>p.status!=='CANCELLED'&&p.date>=addD(T(),-365)).forEach(p=>R.push(...rows('batch',p.id)));
  return R;
}
function numbers(R){ R=R||everything(); const sold=soldSince(addD(T(),-365));
  return {sold:R.filter(r=>r.st==='miss'&&(r.scope==='product'||r.scope==='lot')&&sold.has(r.ref)),exp:R.filter(r=>r.st==='out'||r.st==='soon'),miss:R.filter(r=>r.st==='miss'),nofile:R.filter(r=>r.d&&!r.d.na&&nFiles(r.d)===0),hold:madeLots().filter(x=>release(x.productId,x.lot)==='hold')}; }
const TABS=[['company','Doanh nghiệp'],['product','Sản phẩm'],['supplier','Nhà cung cấp'],['lot','Lô và mẻ'],['list','Danh mục giấy']];
function vHoso(r){
  if(!sees()) return empty('Vai trò của bạn không xem được hồ sơ','');
  const tab=TABS.some(t=>t[0]===r[1])?r[1]:'company', f=UI.hoso=UI.hoso||{q:'',st:''}, all=everything(), N=numbers(all), q=txt(f.q).toLowerCase();
  const kp=(k,l,n,s,c)=>'<button class="db-kpi'+(n&&c?' '+c:'')+'" data-act="setui" data-a="hoso.st" data-b="'+(f.st===k?'':k)+'" aria-pressed="'+(f.st===k)+'"><div class="t"><span>'+l+'</span></div><div class="vr"><b>'+n+'</b></div><div class="s">'+s+'</div></button>';
  let body='';
  if(f.st){ const M={sold:['Đã bán nên bổ sung',N.sold],exp:['Hết hạn, sắp hết hạn',N.exp],miss:['Nên bổ sung',N.miss],nofile:['Chưa có tệp',N.nofile]}[f.st];
    body='<div class="panel"><div class="ph"><h2>'+M[0]+'</h2><span class="sp"></span><button class="btn sm" data-act="setui" data-a="hoso.st" data-b="">Xem tất cả</button></div><div class="tx-l">'+(M[1].slice().sort((a,b)=>((a.d||a.dc||{}).expires||'9')<((b.d||b.dc||{}).expires||'9')?-1:1).slice(0,200).map(x=>row(x,{name:1})).join('')||empty('Không có mục nào',''))+'</div></div>'; }
  else if(tab==='company') body=panel('Giấy tờ của doanh nghiệp','company')+askBox();
  else if(tab==='list') body=catBox();
  else if(tab==='lot'){ const X=madeLots().filter(x=>!q||(x.lot+' '+pName(x.productId)).toLowerCase().includes(q)).slice(0,60), B=makes()?(S.productions||[]).filter(p=>p.status!=='CANCELLED'&&(!q||p.no.toLowerCase().includes(q))).slice(-30).reverse():[];
    body=findBox('Mã lô, số phiếu sản xuất, sản phẩm…',f)+(X.length?'<div class="panel"><div class="ph"><h2>Lô thành phẩm</h2></div><div class="tw"><table class="t"><thead><tr><th>Lô</th><th>Sản phẩm</th><th>Về kho</th><th>Kiểm nghiệm lô</th>'+(anySupp()?'<th>Xuất xưởng</th>':'')+'<th></th></tr></thead><tbody>'
      +X.map(x=>{ const k=rows('lot',x.productId,x.lot).filter(z=>z.t.k!=='mauluu'), m=k.find(z=>z.t.k==='kiemlo'); return '<tr><td><a class="lnk" href="#/trace/l/'+encodeURIComponent(x.productId)+'/'+encodeURIComponent(x.lot)+'">'+esc(x.lot)+'</a></td><td>'+esc(pName(x.productId))+'</td><td>'+fd(x.date)+'</td><td>'+(m?(m.d&&m.d.tests&&m.st==='ok'?P('ok','Đạt'):P(ST[m.st][0],ST[m.st][1])):'<span class="hint">Không bắt buộc</span>')+'</td>'+(anySupp()?'<td>'+(relPill(x.productId,x.lot)||'—')+'</td>':'')+'<td class="n"><button class="btn sm" data-act="dosLot" data-a="'+esc(x.productId)+'" data-b="'+esc(x.lot)+'">Giấy tờ</button></td></tr>'; }).join('')+'</tbody></table></div></div>':'')
      +B.map(p=>panel('Mẻ '+p.no+', '+fd(p.date),'batch',p.id,'',{cls:' mt'})).join('')+(!X.length&&!B.length?empty('Chưa có lô thành phẩm','Lô mua vào: mở phiếu nhập để đính kèm giấy tờ, hoặc tra ở mục Truy xuất nguồn gốc.'):''); }
  else { const objs=(tab==='product'?activeProd():activeSup()).filter(x=>!q||(x.code+' '+x.name).toLowerCase().includes(q));
    body=findBox(tab==='product'?'Mã, tên sản phẩm…':'Mã, tên nhà cung cấp…',f)+(objs.slice(0,60).map(x=>panel(x.code+', '+x.name,tab,x.id,'',{cls:' mt'})).join('')||empty('Chưa có mục nào',tab==='product'?'Sản phẩm có tồn hoặc đã bán trong 12 tháng sẽ hiện ở đây.':'Nhà cung cấp có phiếu nhập trong 12 tháng sẽ hiện ở đây.'))+(objs.length>60?'<p class="hint">Đang hiện 60 mục đầu, gõ tên để tìm mục khác.</p>':''); }
  return head('Hồ sơ pháp lý','Giấy tờ nên có theo ngành '+esc(BIZ.label().replace(/^./,c=>c.toLowerCase()))+'. Phần mềm chỉ nhắc, thiếu giấy vẫn mua bán, sản xuất bình thường.','')
    +'<div class="db-kpis k2">'+kp('sold','Đã bán, nên bổ sung',N.sold.length,'giấy của hàng đã giao khách','warn')+kp('exp','Hết hạn, sắp hết hạn',N.exp.length,'trong 90 ngày tới',N.exp.some(x=>x.st==='out')?'neg':'warn')+kp('miss','Nên bổ sung',N.miss.length,'trên mọi mục','')+kp('nofile','Chưa có tệp',N.nofile.length,'đã khai số, chưa chụp nộp','')+'</div>'
    +(N.hold.length?'<div class="alert warn">'+N.hold.length+' lô chờ duyệt xuất xưởng: '+esc(N.hold.slice(0,5).map(x=>x.lot).join(', '))+(N.hold.length>5?'…':'')+'. <a href="#/hoso/lot">Mở danh sách lô</a></div>':'')
    +(f.st?'':'<div class="tabs" role="tablist">'+TABS.map(t=>'<a role="tab" class="'+(tab===t[0]?'on':'')+'" aria-selected="'+(tab===t[0])+'" href="#/hoso/'+t[0]+'">'+t[1]+'</a>').join('')+'</div>')+body
    +'<p class="hint mt">Danh mục là gợi ý chung, chưa phải tư vấn pháp lý. Quy định có thể thay đổi, hãy hỏi người phụ trách pháp lý trước khi nộp hồ sơ. Tab Danh mục giấy cho phép thêm hoặc ẩn loại giấy.</p>';
}
const findBox=(ph,f)=>'<div class="panel" style="margin-bottom:14px"><div class="filters">'+uiIn('hoso.q','Tìm',f.q,'text','s',ph)+'</div></div>';
const askBox=()=>'<div class="panel mt"><div class="ph"><h2>Năm câu hỏi về cách kinh doanh</h2><span class="hint">Trả lời để chỉ hiện giấy liên quan</span></div><div class="pb"><div class="fg">'+ASK.map(([k,l,o])=>'<div class="f"><label>'+l+'</label><select data-ask="'+k+'"'+(can('settings')?'':' disabled')+'>'+opt(o.map(([v,t])=>({v,l:t})),ans(k))+'</select></div>').join('')+'</div></div></div>';
const catBox=()=>'<div class="panel"><div class="ph"><h2>Danh mục giấy theo dõi</h2><span class="sp"></span>'+(can('settings')?'<button class="btn sm" data-act="dosTypeNew">'+ico('plus')+'Thêm loại giấy</button>':'')+'</div><div class="tw"><table class="t"><thead><tr><th>Loại giấy</th><th>Gắn vào</th><th>Gợi ý</th><th></th></tr></thead><tbody>'
  +Object.keys(SCOPE_L).concat(fresh()&&yes('xk')?'order':[]).filter(s=>s!=='batch'||makes()).flatMap(s=>types(s).filter(t=>t.own||s==='product'||s==='supplier'||s==='lot'||t.when({}))).map(t=>{ const off=hidden().includes(t.k); return '<tr'+(off?' style="opacity:.55"':'')+'><td><b>'+esc(t.l)+'</b></td><td>'+(SCOPE_L[t.scope]||'Đơn xuất khẩu')+'</td><td>'+esc(t.h)+'</td><td class="n">'+(can('settings')?'<button class="btn sm" data-act="dosTypeHide" data-a="'+esc(t.k)+'">'+(off?'Hiện lại':'Ẩn')+'</button>':'')+'</td></tr>'; }).join('')+'</tbody></table></div></div>';
/* ---- Nhập, cập nhật giấy ---- */
let F=null; // {id, scope, ref, lot, type, files:[]}
const split=k=>k.split('~').map(decodeURIComponent);
function form(scope,ref,lot,type,custom){
  if(!may(scope)){ toast('Bạn không có quyền cập nhật giấy tờ này.',true); return; }
  const d=type?of(scope,ref,lot,type)[0]:null, t=type?typeOf(type):{l:'',exp:true}; F={id:d?d.id:'',scope,ref,lot,type,files:[],custom:!!custom};
  const test=TEST.includes(type), n=d?nFiles(d):0, inp=(id,l,v,tp,ph,w)=>'<div class="f '+(w||'')+'"><label for="'+id+'">'+l+'</label><input id="'+id+'" type="'+(tp||'text')+'" value="'+esc(v||'')+'"'+(ph?' placeholder="'+esc(ph)+'"':'')+'></div>';
  openModal({title:custom?'Thêm giấy khác':t.l,html:'<p style="margin-top:0" class="hint">'+esc(nameOf(scope,ref,lot))+(t.h?'. '+esc(t.h):'')+'</p><div class="fg">'
    +(custom?'<div class="f w2"><label for="dsType">Loại giấy</label><input id="dsType" list="dl-ds" placeholder="VD: Hợp đồng nguyên tắc 2026"><datalist id="dl-ds">'+types(scope).map(x=>'<option value="'+esc(x.l)+'">').join('')+'</datalist></div>':'')
    +(test?testFields(d,scope,ref,inp):inp('dsNo','Số giấy',d&&d.no,'text','','w2')+inp('dsIss','Ngày cấp',d&&d.issued,'date')+inp('dsExp','Ngày hết hạn',d&&d.expires,'date'))
    +(test&&!(d&&d.note)?'':inp('dsNote',type==='mauluu'?'Vị trí để mẫu':'Ghi chú',d&&d.note,'text','','w2'))
    +'<div class="f w2"><label for="dsFile">Ảnh chụp hoặc PDF'+(n?' (đang có '+n+' tệp)':'')+'</label><input id="dsFile" type="file" accept="image/*,application/pdf" multiple></div></div>'
    +'<label class="dos-ck"><input type="checkbox" id="dsNa"'+(d&&d.na?' checked':'')+'> Không áp dụng cho trường hợp này</label><input id="dsWhy" value="'+esc(d&&d.reason||'')+'" placeholder="Lý do không áp dụng" aria-label="Lý do không áp dụng">'
    +(d&&!d.na?'<label class="dos-ck"><input type="checkbox" id="dsRenew"> '+(test?'Đây là lần xét nghiệm lại, giữ phiếu cũ trong lịch sử':'Đây là bản cấp lại, giữ bản cũ trong lịch sử')+'</label>':'')
    +(d&&old(d).length?'<p class="hint">Bản cũ: '+old(d).map(x=>esc((x.no||'không số')+(x.expires?', hết hạn '+fd(x.expires):''))).join('; ')+'</p>':''),
    actions:[{label:'Hủy',fn:closeModal}].concat(d?[{label:'Xóa',cls:'d',fn:()=>drop(d)}]:[],[{label:'Lưu',cls:'p',fn:saveForm}])});
}
const old=d=>L().filter(x=>x.replaced&&same(x,d.scope,d.refId,d.lot)&&x.type===d.type);
function drop(d){ if(!may(d.scope)) return; openModal({title:'Xóa giấy tờ',html:'<p style="margin-top:0">Xóa <b>'+esc(typeOf(d.type).l)+'</b>'+(d.no?' số '+esc(d.no):'')+'? Nên giữ lại giấy đã hết hạn để tra cứu khi cơ quan kiểm tra. Dùng ô cấp lại thay cho xóa.</p>',actions:[{label:'Quay lại',fn:closeModal},{label:'Vẫn xóa',cls:'d',fn:()=>{ S.dossiers=L().filter(x=>x!==d); aud('Xóa giấy tờ',typeOf(d.type).l,d.no||'','',nameOf(d.scope,d.refId,d.lot)); UI.modal=null; commit(); }}]}); }
async function saveForm(){
  const v=id=>{ const e=document.getElementById(id); return e?txt(e.value):''; }, ck=id=>{ const e=document.getElementById(id); return !!(e&&e.checked); }, f=F; let type=f.type;
  const files=[...((document.getElementById('dsFile')||{}).files||[])], na=ck('dsNa'), x={no:v('dsNo'),issued:v('dsIss'),expires:v('dsExp'),note:v('dsNote')};
  if(f.custom){ const name=v('dsType'); if(!name){ toast('Ghi loại giấy.',true); return; } const hit=types(f.scope).find(t=>t.l.toLowerCase()===name.toLowerCase()); type=hit?hit.k:name; }
  if(na&&!v('dsWhy')){ toast('Ghi lý do không áp dụng.',true); return; }
  if(x.issued&&x.expires&&x.expires<x.issued){ toast('Ngày hết hạn trước ngày cấp.',true); return; }
  if(TEST.includes(type)){ delete x.expires; if(!document.getElementById('dsNote')) delete x.note; x.lab=v('dsLab'); x.sampled=v('dsSam'); const o=f.id&&L().find(y=>y.id===f.id)||{}, t={}; document.querySelectorAll('[data-ts]').forEach(e=>{ t[e.dataset.ts]=e.value; });
    const any=Object.values(t).some(Boolean); if(!na&&!any&&!x.no&&!x.sampled&&!files.length){ toast('Chọn kết quả, hoặc ghi số phiếu, ngày lấy mẫu.',true); return; }
    if(x.issued&&x.sampled&&x.issued<x.sampled){ toast('Ngày có kết quả trước ngày lấy mẫu.',true); return; } if(any||!f.id||o.tests) x.tests=t; }
  if(files.length>3){ toast('Mỗi giấy tối đa 3 tệp. Nhiều trang thì gộp thành một PDF.',true); return; }
  let d=f.id&&L().find(y=>y.id===f.id); if(d&&ck('dsRenew')){ d.replaced=T(); d=null; }
  if(!d){ d={id:'HS'+Date.now().toString(36)+uid(),scope:f.scope,refId:f.ref||'',lot:f.lot||'',type,createdBy:me().name,createdAt:new Date().toISOString()}; L().push(d); }
  Object.assign(d,x,na?{na:true,reason:v('dsWhy')}:{na:false,reason:''}); aud('Cập nhật giấy tờ',typeOf(type).l,'',[d.no,d.expires?'hạn '+fd(d.expires):'',d.tests?testText(d):'',na?'không áp dụng':''].filter(Boolean).join(', '),nameOf(d.scope,d.refId,d.lot));
  const clean=window.SF_GUARD&&!SF_GUARD.isDirty(); UI.modal=null; commit(); if(clean) SF_GUARD.reset(); await sendFiles(d,files); // ô trên trang tự đổi theo kết quả vừa ghi, không tính là chưa lưu
}
async function sendFiles(d,files){ if(!files.length) return; toast('Đang tải tệp lên…'); try{ await flushSave(); }catch(e){} let ok=0;
  for(const f0 of files){ try{ const f=await DOC_FILES.prep(f0); if(f){ await DOC_FILES.post('dossiers',d.id,'cert',f,6); ok++; } }catch(e){ toast(f0.name+': '+(e.message||e),true); } }
  if(ok){ DOC_FILES.loadSum(); toast('Đã tải lên '+ok+' tệp'); } }
async function view1(id){ try{ const A=await DOC_FILES.list('dossiers',id); if(!A.length){ toast('Giấy này chưa có tệp.',true); return; } FV.open(A.map(f=>({id:f.id,url:f.url,name:f.name,mime:f.mime,note:f.created_by||''})),0); }catch(e){ toast(e.message,true); } }
function setRelease(pid,lot){ if(!mayAll()){ toast('Cần quyền Phê duyệt, Ghi sổ hoặc Danh mục để duyệt lô.',true); return; } const d=of('lot',pid,lot,'xuatxuong')[0]||{};
  openModal({title:'Duyệt xuất xưởng lô '+lot,html:'<p style="margin-top:0" class="hint">'+esc(pName(pid))+'</p><div class="fg"><div class="f"><label for="rlS">Kết quả</label><select id="rlS">'+opt(Object.entries(REL).map(([v,x])=>({v,l:x[1]})),d.result||'hold')+'</select></div><div class="f"><label for="rlN">Số phiếu xuất xưởng</label><input id="rlN" value="'+esc(d.no||'')+'"></div><div class="f w2"><label for="rlT">Ghi chú</label><input id="rlT" value="'+esc(d.note||'')+'"></div></div>',
    actions:[{label:'Hủy',fn:closeModal},{label:'Lưu',cls:'p',fn:()=>{ const s=document.getElementById('rlS').value, no=document.getElementById('rlN').value.trim(), note=document.getElementById('rlT').value.trim(); let r=of('lot',pid,lot,'xuatxuong')[0]; const was=r?REL[r.result][1]:'';
      if(!r){ r={id:'HS'+Date.now().toString(36)+uid(),scope:'lot',refId:pid,lot,type:'xuatxuong',createdBy:me().name,createdAt:new Date().toISOString()}; L().push(r); } Object.assign(r,{result:s,no,note,issued:T(),by:me().name}); aud('Duyệt xuất xưởng',lot,was,REL[s][1],note); UI.modal=null; commit(); toast('Lô '+lot+': '+REL[s][1].toLowerCase()); }}]}); }
document.addEventListener('change',e=>{ const k=e.target&&e.target.dataset&&e.target.dataset.ask; if(!k||!can('settings')) return; S.settings.dossierAsk=Object.assign({},S.settings.dossierAsk,{[k]:e.target.value}); commit(); });
Object.assign(ACT,{
  dosEdit:d=>{ const [s,r,l,t]=split(d.a); form(s,r,l,t); }, dosOther:d=>{ const [s,r,l]=split(d.a); form(s,r,l,'',true); }, dosView:d=>view1(d.a), dosRel:d=>setRelease(d.a,d.b),
  dosAllOk:()=>document.querySelectorAll('[data-ts]').forEach(e=>{ if(e.value!=='na') e.value='ok'; }),
  dosLot:d=>openModal({title:'Giấy tờ lô '+d.b,html:'<p class="hint" style="margin-top:0">'+esc(pName(d.a))+'</p>'+(supp(prod(d.a))||release(d.a,d.b)?'<p>Trạng thái: '+relPill(d.a,d.b)+' <button class="btn sm" data-act="dosRel" data-a="'+esc(d.a)+'" data-b="'+esc(d.b)+'">Duyệt xuất xưởng</button></p>':'')+panel('Giấy của lô','lot',d.a,d.b),actions:[{label:'Đóng',fn:closeModal}]}),
  dosTypeHide:d=>{ if(!can('settings')) return; const h=hidden(); S.settings.dossierCat=Object.assign({},cfg(),{hide:h.includes(d.a)?h.filter(x=>x!==d.a):h.concat(d.a)}); commit(); },
  dosTypeNew:()=>{ if(!can('settings')) return; openModal({title:'Thêm loại giấy',html:'<div class="fg"><div class="f w2"><label for="dtL">Tên giấy</label><input id="dtL"></div><div class="f"><label for="dtS">Gắn vào</label><select id="dtS">'+opt(Object.entries(SCOPE_L).filter(([v])=>v!=='batch'||makes()).map(([v,l])=>({v,l})),'company')+'</select></div></div>',actions:[{label:'Hủy',fn:closeModal},{label:'Thêm',cls:'p',fn:()=>{ const l=document.getElementById('dtL').value.trim(), s=document.getElementById('dtS').value; if(!l){ toast('Ghi tên giấy.',true); return; } S.settings.dossierCat=Object.assign({},cfg(),{add:extra().concat({k:'x'+uid(),scope:s,l})}); aud('Thêm loại giấy','—','',l,''); UI.modal=null; commit(); }}]}); },
});
/* ---- Danh mục sản phẩm: đánh dấu hàng phải duyệt xuất xưởng (không có ở ngành vật tư nông nghiệp) ---- */
const FIELD={k:'needRelease',l:'Lô phải duyệt xuất xưởng (thực phẩm chức năng)',type:'bool'};
const _mf=mfFormHtml; mfFormHtml=function(){ const M=MASTER.products, at=M.f.findIndex(f=>f.k==='needRelease'), want=!input(); if(want&&at<0) M.f.push(FIELD); if(!want&&at>=0) M.f.splice(at,1); return _mf.apply(this,arguments); };
/* ---- Bán lô chưa được duyệt hoặc xét nghiệm không đạt: hỏi lại một lần, không chặn ---- */
const _do=ACT.docDo; ACT.docDo=function(d){
  const x=ED&&ED.doc; if(ED&&ED.kind==='outbounds'&&x&&x.outType==='Sales'&&['submit','post','approvepost'].includes(d.a)&&!ED.relOk){
    const own=x.id&&of('order',x.id,'','xetnghiem')[0], bad=lotsOf(x).map(a=>{ const r=release(a.productId,a.lot), k=of('lot',a.productId,a.lot,'kiemlo')[0], f=k&&stateOf(k)==='fail'; return {lot:a.lot,name:(prod(a.productId)||{}).name||'',hold:r==='hold'||r==='fail',red:f||r==='fail',say:[f?'xét nghiệm '+testText(k):'',r==='hold'||r==='fail'?REL[r][1].toLowerCase():''].filter(Boolean).join('; ')}; }).filter(z=>z.say);
    const con=own&&stateOf(own)==='fail'?testText(own):'';
    if(bad.length||con){ const self=this, hold=bad.some(z=>z.hold), lab=con||bad.some(z=>/^xét nghiệm/.test(z.say)), title=lab?'Xét nghiệm không đạt':'Lô chưa được duyệt xuất xưởng'; openModal({title,html:'<div class="alert '+(con||bad.some(z=>z.red)?'bad':'warn')+'" style="margin:0 0 12px">'+(con?['Mẫu của đơn này: <b>'+esc(con)+'</b>']:[]).concat(bad.map(z=>'Lô <b>'+esc(z.lot)+'</b> ('+esc(z.name)+'): '+esc(z.say))).join('<br>')+'</div><p style="margin:0">'+(lab?'Nên giữ hàng lại, đổi lô khác hoặc xét nghiệm lại. ':hold?'Thực phẩm chức năng nên có phiếu xuất xưởng trước khi bán. ':'')+'Vẫn tiếp tục thì phần mềm ghi lại người đồng ý và thời điểm.</p>',
      actions:[{label:'Quay lại',fn:closeModal},{label:'Vẫn tiếp tục',cls:'d',fn:()=>{ ED.relOk=true; UI.modal=null; aud(lab?'Bán hàng xét nghiệm không đạt':'Bán lô chưa duyệt xuất xưởng',x.no||'phiếu mới','',bad.map(z=>z.lot).join(', ')||con,'Người dùng đồng ý tiếp tục'); _do.call(self,d); }}]}); return; } }
  return _do.apply(this,arguments); };

NAV.push({h:'Chứng từ và ký số',i:[['hoso','Hồ sơ pháp lý','shield']]});
const _view=view; view=function(r){ return r[0]==='hoso'?'<div data-vi>'+vHoso(r)+'</div>':_view(r); };
const _titleOf=titleOf; titleOf=function(){ return ROUTE[0]==='hoso'?'Hồ sơ pháp lý':_titleOf(); };
Object.assign(I18N_EN,{'Hồ sơ pháp lý':'Legal records'});
window.EXTRA_ALERTS=(window.EXTRA_ALERTS||[]).concat([(from,to,add)=>{ if(!sees()) return; const N=numbers(), out=N.exp.filter(r=>r.st==='out'), soon=N.exp.filter(r=>r.st==='soon'&&left(r.d||r.dc)<=30), nm=a=>[...new Set(a.map(r=>r.t.l))].slice(0,3).join(', ');
  if(out.length) add('warn','acc',out.length+' giấy tờ đã hết hạn',nm(out)+'.','hoso'); if(soon.length) add('info','acc',soon.length+' giấy tờ hết hạn trong 30 ngày',nm(soon)+'.','hoso'); const inKho=new Set(allLayers(S).filter(x=>x.remaining>0).map(x=>x.productId+'|'+x.lot)), F0=L().filter(d=>!d.replaced&&TEST.includes(d.type)&&stateOf(d)==='fail'&&(d.scope==='lot'?inKho.has(d.refId+'|'+d.lot):(ordOf(d.refId)||{status:'CANCELLED'}).status!=='CANCELLED'&&ordOf(d.refId).date>=from&&ordOf(d.refId).date<=to));
  if(F0.length) add('bad','acc',F0.length+' phiếu xét nghiệm không đạt',F0.slice(0,3).map(d=>nameOf(d.scope,d.refId,d.lot)+': '+testText(d)).join('. ')+'. Giữ hàng lại, đổi lô hoặc xét nghiệm lại.',F0[0].scope==='order'?'doc/outbounds/'+F0[0].refId:'hoso/lot');
  const W=fresh()&&window.OPS_EXPORT&&!hidden().includes('xetnghiem')?S.docs.outbounds.filter(o=>!['POSTED','CANCELLED'].includes(o.status)&&OPS_EXPORT.isExport(o)&&['miss','wait'].includes(exTest(o).st)):[]; if(W.length) add('warn','acc',W.length+' đơn xuất khẩu sắp đi chưa đủ kết quả xét nghiệm',W.slice(0,4).map(o=>o.containerNo||o.no).join(', ')+'.','doc/outbounds/'+W[0].id);
  if(N.hold.length) add('warn','biz',N.hold.length+' lô chờ duyệt xuất xưởng',N.hold.slice(0,4).map(x=>x.lot).join(', '),'hoso/lot'); }]);
window.DOS={rows,row,panel,of,typeOf,types,everything,numbers,release,relPill,REL,ST,stateOf,nameOf,nFiles,sees,may,supp,yes,madeLots,SCOPE_L,exTest,testBox,testText};
})();
