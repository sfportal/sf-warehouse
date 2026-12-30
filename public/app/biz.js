/* Ngành kinh doanh của doanh nghiệp (S.settings.bizType):
 *  - 'fresh' (mặc định): trái cây tươi, nông sản sau chế biến. Giữ nguyên mọi tính năng cũ: xuất khẩu, container, Bảng kê 02…
 *  - 'input': phân bón, thuốc BVTV, vật tư nông nghiệp. Chứng từ khác, không có xuất khẩu, cảnh báo theo hạn dùng và giấy phép lưu hành.
 *  - 'fmcg': hàng tiêu dùng nhanh. Chứng từ như ngành vật tư (hóa đơn GTGT, không Bảng kê 02, container, xuất khẩu) nhưng không có ô thuốc, phân bón;
 *    mọi sản phẩm cần hạn dùng trừ khi đánh dấu "Không có hạn dùng"; menu có thêm trang Hạn dùng theo LOT (ngành vật tư cũng có).
 * isInput(), isFmcg(): đúng một ngành. isTrade(): ngành mua bán có hóa đơn (input hoặc fmcg), dùng cho phần chung của hai ngành.
 * Đã chọn thì cố định: máy chủ cũng không nhận đổi ngành (functions/_lib/industry.js).
 * Doanh nghiệp cũ chưa chọn được hiểu là 'fresh' nên dữ liệu và giao diện không đổi.
 * Tải ngay sau app.js để các phân hệ khác dùng window.BIZ. */
(function(){
const TYPES=[
  ['fresh','Trái cây tươi, nông sản sau chế biến','Thu mua từ nhà vườn, lái; xuất khẩu theo container; Bảng kê 02 cho người bán không có hóa đơn; hồ sơ kiểm dịch, C/O, mã số vùng trồng.','box'],
  ['input','Phân bón, thuốc BVTV, vật tư nông nghiệp','Mua từ công ty sản xuất, nhà phân phối có hóa đơn GTGT; bán cho đại lý, cửa hàng, nông dân. Theo dõi hạn dùng từng LOT, số đăng ký và giấy phép lưu hành.','flag'],
  ['fmcg','Hàng tiêu dùng nhanh (FMCG)','Thực phẩm, đồ uống, hóa mỹ phẩm, đồ gia dụng. Mua có hóa đơn GTGT, bán cho cửa hàng, siêu thị, đại lý. Theo dõi hạn dùng từng LOT, nhập thùng bán lẻ, quét mã vạch.','stack'],
];
const type=()=>{ const t=S&&S.settings&&S.settings.bizType; return t==='input'||t==='fmcg'?t:'fresh'; };
const isInput=()=>type()==='input', isFmcg=()=>type()==='fmcg', isTrade=()=>type()!=='fresh';
const label=t=>((TYPES.find(x=>x[0]===(t||type()))||TYPES[0])[1]);

/* Loại hình đơn vị (S.settings.orgType). Hợp tác xã là loại hình, không phải ngành: vẫn chọn ngành theo mặt hàng, rồi chọn loại hình. */
const ORGS=[
  ['','Doanh nghiệp, hộ kinh doanh','Không có thành viên góp hàng.'],
  ['htx-sx','Hợp tác xã sản xuất','Thành viên trồng rồi giao cho HTX. Hồ sơ thành viên có diện tích, sản lượng đăng ký; báo cáo so với sản lượng đã giao.'],
  ['htx-tm','Hợp tác xã thu mua','Mua của thành viên và người ngoài rồi bán. Báo cáo tách phần của thành viên và phần bên ngoài.'],
  ['htx-ca','Hợp tác xã sản xuất và thu mua','Có đủ tính năng của cả hai.'],
];
const MEMBER='Thành viên HTX';
const org=()=>{ const o=S&&S.settings&&S.settings.orgType; return ORGS.some(x=>x[0]===o)?o:''; };
const isHtx=()=>org()!=='', htxGrows=()=>type()==='fresh'&&(org()==='htx-sx'||org()==='htx-ca'), htxOnlyGrows=()=>type()==='fresh'&&org()==='htx-sx';
/* Thêm loại "Thành viên HTX": bên bán chỉ ở ngành nông sản, bên mua ở mọi ngành (thành viên mua vật tư của HTX) */
const withMember=(list,buyer)=>isHtx()&&(buyer||type()==='fresh')?[MEMBER,...list]:list;

/* Danh mục theo ngành */
const PTYPES=['Phân bón','Thuốc bảo vệ thực vật','Giống cây trồng','Chế phẩm sinh học','Vật tư, dụng cụ','Khác'];
const SUP_KINDS_IN=['Công ty sản xuất','Nhà nhập khẩu','Nhà phân phối / đại lý cấp 1','Hộ kinh doanh','Dịch vụ','Khác'];
const CUS_KINDS_IN=['Đại lý cấp 2','Cửa hàng bán lẻ','Nông dân, tổ hợp tác','HTX, trang trại','Doanh nghiệp','Khác'];
const SUP_KINDS_FM=['Nhà sản xuất','Nhà phân phối','Nhà nhập khẩu','Hộ kinh doanh','Dịch vụ','Khác'];
const CUS_KINDS_FM=['Cửa hàng tạp hóa','Siêu thị, cửa hàng tiện lợi','Đại lý, nhà bán sỉ','Nhà hàng, khách sạn, quán','Doanh nghiệp','Người tiêu dùng','Khác'];
const supKinds=()=>isFmcg()?SUP_KINDS_FM:SUP_KINDS_IN, cusKinds=()=>isFmcg()?CUS_KINDS_FM:CUS_KINDS_IN;
const isChem=p=>!!p&&(p.ptype==='Phân bón'||p.ptype==='Thuốc bảo vệ thực vật');

/* Sản phẩm phải có hạn dùng trên từng LOT */
const needExp=p=>!!p&&(isFmcg()?!p.noExpiry:isInput()&&isChem(p));

/* Thông tin sản phẩm riêng theo ngành */
const PF_IN=[
  {k:'ptype',l:'Loại vật tư',type:'sel',o:()=>PTYPES,blank:'— chọn loại —'},
  {k:'regNo',l:'Số đăng ký / QĐ lưu hành',ph:'Phân bón: số QĐ công nhận lưu hành; thuốc BVTV: số đăng ký'},
  {k:'regExpiry',l:'Hạn giấy phép lưu hành',type:'date'},
  {k:'ingredient',l:'Hoạt chất / thành phần, hàm lượng',w:'w2',ph:'VD: Abamectin 36g/l; NPK 16-16-8+TE'},
  {k:'maker',l:'Nhà sản xuất / đơn vị đăng ký'},
  {k:'toxic',l:'Nhóm độc (thuốc BVTV)',type:'sel',o:()=>[{v:'I',l:'Nhóm I'},{v:'II',l:'Nhóm II'},{v:'III',l:'Nhóm III'},{v:'IV',l:'Nhóm IV'}],blank:'— không áp dụng —'},
  {k:'shelfMonths',l:'Hạn dùng (tháng kể từ ngày SX)',type:'num',ph:'VD: 24. Tự điền hạn dùng LOT khi nhập'},
];
const PF_FM=[
  {k:'brand',l:'Nhãn hàng / thương hiệu'},
  {k:'maker',l:'Nhà sản xuất / nhập khẩu'},
  {k:'declNo',l:'Số công bố sản phẩm (nếu có)',ph:'Thực phẩm, mỹ phẩm: ghi số trên hồ sơ công bố'},
  {k:'shelfMonths',l:'Hạn dùng (tháng kể từ ngày SX)',type:'num',ph:'VD: 12. Dưới 1 tháng thì để trống, nhập hạn trên phiếu'},
  {k:'noExpiry',l:'Không có hạn dùng (đồ gia dụng, giấy…)',type:'bool'},
];
const PF={input:PF_IN,fmcg:PF_FM}, PCOL={input:'regNo',fmcg:'brand'};
const PKEYS=[...new Set([...PF_IN,...PF_FM].map(f=>f.k))], PCOLS=Object.values(PCOL);
const PH_FM={spec:'VD: Lon 330 ml, thùng 24 lon',altFactor:'VD: 1 Thùng = 24 Lon → nhập 24'}, PH0={};
const PF_SUP=[{k:'area',l:'Diện tích (ha)',type:'num'},{k:'planQty',l:'Sản lượng đăng ký (kg)',type:'num',ph:'Cho vụ hoặc năm đang theo dõi'}];
let synced='fresh/';
function syncFields(){
  const t=type(), key=t+'/'+org(); if(key===synced) return; const M=MASTER.products; if(!M) return; synced=key;
  M.f=M.f.filter(f=>!PKEYS.includes(f.k)); M.cols=M.cols.filter(c=>!PCOLS.includes(c));
  if(PF[t]){ const at=M.f.findIndex(f=>f.k==='defSupplier'); M.f.splice(at>=0?at:M.f.length,0,...PF[t]); M.cols.splice(Math.max(0,M.cols.indexOf('vat')),0,PCOL[t]); }
  M.f.forEach(f=>{ if(!PH_FM[f.k]) return; if(!(f.k in PH0)) PH0[f.k]=f.ph; f.ph=t==='fmcg'?PH_FM[f.k]:PH0[f.k]; });
  // Tên gọi theo ngành: hàng tiêu dùng nhanh mua của nhà phân phối, không "thu mua"
  const cost=t==='fmcg'?'Chi phí mua hàng':htxOnlyGrows()?'Chi phí thu hoạch, vận chuyển':'Chi phí thu mua', who=isHtx()&&t==='fresh'?'Thành viên, nhà cung cấp':'Nhà cung cấp'; KIND_INFO.costs.label=cost; KIND_ROUTE.costs=cost;
  NAV.forEach(g=>g.i.forEach(x=>{ if(x[0]==='list/costs') x[1]=cost; if(x[0]==='m/suppliers') x[1]=who; }));
  const P=MASTER.suppliers; P.f=P.f.filter(f=>!PF_SUP.some(x=>x.k===f.k)); if(htxGrows()){ const at=P.f.findIndex(f=>f.k==='msvt'); P.f.splice(at>=0?at:P.f.length,0,...PF_SUP); }
}
const _view=view;
/* Mỗi loại hình một biểu tượng: mầm cây (sản xuất), giỏ hàng (thu mua), nhóm người (cả hai) */
Object.assign(IC,{sprout:'M12 21v-9M12 12C12 7.500 8.500 5 3.500 5 3.500 9.500 7 12 12 12zM12 15c0-4 3-6.500 8.500-6.500C20.500 12.500 17 15 12 15zM7 21h10',basket:'M3 10h18l-2 10H5zM7 10l4-6M17 10l-4-6M9.500 13.500v3M14.500 13.500v3'});
const ORG_ICO={'htx-sx':'sprout','htx-tm':'basket','htx-ca':'users'};
/* Nhãn cố định trong trang còn ghi "thu mua" thì đổi theo tên gọi của ngành; ghi chú người dùng nhập không bị đụng tới */
const COST_TXT=[['>Thông tin chi phí thu mua<',c=>'>Thông tin '+c+'<'],['>CP thu mua',c=>'>'+c.replace('Chi phí','CP')],['>Chi phí thu mua được phân bổ',c=>'>'+c+' được phân bổ'],
  ['>Chi phí thu mua vốn hóa',c=>'>'+c+' vốn hóa'],['phiếu nhập, chi phí thu mua',c=>'phiếu nhập, '+c],['phiếu nhập → chi phí thu mua',c=>'phiếu nhập → '+c]];
function costText(h){ const c=KIND_INFO.costs.label; if(c==='Chi phí thu mua'||typeof h!=='string') return h;
  return COST_TXT.reduce((s,[a,f])=>s.split(a).join(f(/^>C/.test(a)?c:c.charAt(0).toLowerCase()+c.slice(1))),h); }
view=function(r){ syncFields(); return costText(r[0]==='expiry'?vExpiry():_view(r)); };
const _mfForm=mfFormHtml;
const HIDE_IN={suppliers:['msvt','csdg','hardArea']};
mfFormHtml=function(){ syncFields(); const m=UI.mf, M=m&&MASTER[m.ent], hide=isTrade()&&m&&HIDE_IN[m.ent];
  let h; if(hide){ const all=M.f; M.f=all.filter(f=>!hide.includes(f.k)||String(m.data[f.k]||'').trim()); try{ h=_mfForm(); } finally{ M.f=all; } } else h=_mfForm();
  // Ô ngày cho hạn giấy phép lưu hành
  return h.replace('data-mf="regExpiry" type="text"','data-mf="regExpiry" type="date"'); };
const _pdef=MASTER.products.def;
MASTER.products.def=()=>Object.assign(_pdef(),isFmcg()?{unit:S.units.includes('Cái')?'Cái':S.units[0]||'',noExpiry:false}:{});
const _mfModal=mfModal;
mfModal=function(ent,id){ syncFields(); return _mfModal(ent,id); };

/* Menu theo ngành: vật tư nông nghiệp, FMCG ẩn Bảng kê 02, Lãi lỗ container khi chưa có dữ liệu cũ dùng tới; trang Hạn dùng theo LOT chỉ có ở hai ngành này */
const _navHtml=navHtml;
function hiddenNav(){
  const hide=isTrade()?[]:['expiry']; if(!isHtx()) hide.push('htx'); if(!isTrade()) return hide;
  if(!S.docs.receipts.some(d=>d.purchaseDoc==='bk02'&&d.status!=='CANCELLED')) hide.push('debt/bk02'); if(!S.docs.outbounds.some(d=>d.containerNo&&d.status!=='CANCELLED')) hide.push('debt/container');
  return hide;
}
navHtml=function(){ syncFields(); const hide=hiddenNav();
  const saved=[]; NAV.forEach(g=>{ for(let i=g.i.length-1;i>=0;i--) if(hide.includes(g.i[i][0])) saved.push([g,i,g.i.splice(i,1)[0]]); });
  try{ return _navHtml.apply(this,arguments); } finally{ saved.reverse().forEach(([g,i,it])=>g.i.splice(i,0,it)); } };

/* Phiếu nhập vật tư: tự điền hạn dùng LOT theo ngày SX + số tháng hạn dùng của sản phẩm */
document.addEventListener('change',e=>{ const t=e.target; if(!isTrade()||!t||!t.dataset||!ED||ED.kind!=='receipts') return;
  const m=/^l\.(\d+)\.(mfgDate|productId)$/.exec(t.dataset.e||''); if(!m) return;
  setTimeout(()=>{ const l=ED&&ED.doc&&ED.doc.lines[+m[1]]; if(!l||l.expDate||!l.mfgDate) return; const p=prod(l.productId)||{}; const n=+p.shelfMonths; if(!(n>0)) return;
    const d=new Date(l.mfgDate+'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth()+n); l.expDate=d.toISOString().slice(0,10); render(); },0); });

/* Hạn dùng theo LOT (menu Tồn kho, ngành FMCG và vật tư nông nghiệp): LOT còn tồn, hạn gần nhất lên đầu */
const kho=NAV.find(g=>g.i.some(x=>x[0]==='layers')); if(kho) kho.i.splice(kho.i.findIndex(x=>x[0]==='layers')+1,0,['expiry','Hạn dùng theo LOT','flag']);
function vExpiry(){
  const f=UI.expiry=UI.expiry||{st:'',wh:'',q:''}, t=todayISO(), wd=Math.max(1,+S.settings.expiryWarnDays||90), q=String(f.q||'').toLowerCase();
  const left=L=>daysBetween(t,L.expDate), ST=[['het','Đã hết hạn','bad'],['gan','Còn dưới '+wd+' ngày','warn'],['thieu','Chưa ghi hạn dùng','mute'],['con','Còn hạn','ok']];
  const stOf=L=>!L.expDate?(needExp(prod(L.productId))?'thieu':''):L.expDate<t?'het':left(L)<=wd?'gan':'con';
  const all=allLayers(S).filter(L=>L.remaining>0&&(!f.wh||L.warehouseId===f.wh)&&(!q||(pName(L.productId)+' '+((prod(L.productId)||{}).code||'')+' '+L.lot).toLowerCase().includes(q))).map(L=>({L,s:stOf(L)})).filter(x=>x.s);
  const sum=k=>{ const a=all.filter(x=>x.s===k); return [a.length,a.reduce((v,x)=>v+x.L.remainingValue,0)]; };
  const rows=all.filter(x=>!f.st||x.s===f.st).sort((a,b)=>(a.L.expDate||'9999')<(b.L.expDate||'9999')?-1:1);
  return head('Hạn dùng theo LOT','LOT còn tồn, hạn gần nhất lên đầu. Phần mềm xuất kho theo ngày nhập (FIFO), nên LOT về sau mà hết hạn sớm hơn thì cần tự ưu tiên bán.','')
    +'<div class="db-kpis">'+ST.map(([k,l,c])=>{ const [n,v]=sum(k); return '<button class="db-kpi'+(n&&k==='het'?' neg':n&&k==='gan'?' warn':'')+'" data-act="setui" data-a="expiry.st" data-b="'+(f.st===k?'':k)+'" aria-pressed="'+(f.st===k)+'"><div class="t"><span>'+esc(l)+'</span></div><div class="vr"><b>'+n+' LOT</b></div><div class="s">'+fm(v)+' đ</div></button>'; }).join('')+'</div>'
    +'<div class="panel"><div class="filters">'+uiSel('expiry.st','Tình trạng',opt(ST.map(([v,l])=>({v,l})),f.st,'Tất cả'))+uiSel('expiry.wh','Kho',whOpts(f.wh,'Tất cả kho'))+uiIn('expiry.q','Tìm',f.q,'text','s','Sản phẩm, mã, LOT…')+'</div>'
    +'<div class="tw"><table class="t"><thead><tr><th>Sản phẩm</th><th>LOT</th><th>Kho</th><th>Vị trí</th><th>Hạn dùng</th><th class="n">Còn (ngày)</th><th class="n">Tồn</th><th class="n">Giá trị</th><th>Tình trạng</th></tr></thead><tbody>'
    +(rows.map(({L,s})=>{ const x=ST.find(z=>z[0]===s), p=prod(L.productId)||{}; return '<tr class="clk" data-act="openLayer" data-a="'+esc(L.id)+'" data-b="'+esc(pk(L.productId,L.warehouseId))+'"><td>'+esc(pName(L.productId))+'</td><td><b>'+esc(L.lot)+'</b></td><td>'+esc(wName(L.warehouseId))+'</td><td>'+esc(L.location||'—')+'</td><td>'+(L.expDate?fd(L.expDate):'—')+'</td><td class="n">'+(L.expDate?left(L):'—')+'</td><td class="n">'+fq(L.remaining)+' '+esc(p.unit||'')+'</td><td class="n">'+fm(L.remainingValue)+'</td><td><span class="pill '+x[2]+'">'+esc(x[1])+'</span></td></tr>'; }).join('')||'<tr><td colspan="9">'+empty('Không có LOT nào')+'</td></tr>')
    +'</tbody></table></div></div>';
}

/* Chọn ngành: Cấu hình và Thiết lập ban đầu */
function picker(ro){
  const t=S.settings.bizType?type():'';
  if(t) return '<div class="biz-grid">'+TYPES.filter(x=>x[0]===t).map(([k,l,h,ic])=>'<div class="biz-it on"><i>'+ico(ic)+'</i><span><b>'+esc(l)+'</b><small>'+esc(h)+'</small></span><em>Đang dùng</em></div>').join('')+'</div><p class="hint" style="margin:8px 0 0">Tính năng, chứng từ và cảnh báo đi theo ngành nên ngành đã chọn không đổi được.</p>'+orgPicker(ro);
  return '<div class="biz-grid">'+TYPES.map(([k,l,h,ic])=>'<button type="button" class="biz-it'+(t===k?' on':'')+'" data-act="bizSet" data-a="'+k+'"'+(ro?' disabled':'')+' aria-pressed="'+(t===k)+'"><i>'+ico(ic)+'</i><span><b>'+esc(l)+'</b><small>'+esc(h)+'</small></span>'+(t===k?'<em>Đang dùng</em>':'')+'</button>').join('')+'</div>'+orgPicker(ro);
}
function orgPicker(ro){
  const trade=isTrade(), L=trade?[ORGS[0],['htx-ca','Hợp tác xã','Bán vật tư, hàng hóa cho thành viên và người ngoài. Báo cáo tách doanh thu của thành viên và bên ngoài.']]:ORGS;
  return '<h3 class="ind-h">Loại hình đơn vị</h3><p class="hint" style="margin:0 0 10px">Hợp tác xã chọn ngành theo mặt hàng chính ở trên, rồi chọn loại hình ở đây.</p><div class="biz-grid">'
    +L.map(([k,l,h])=>{ const on=trade&&k?isHtx():org()===k; return '<button type="button" class="biz-it'+(on?' on':'')+'" data-act="orgSet" data-a="'+k+'"'+(ro?' disabled':'')+' aria-pressed="'+on+'"><i>'+ico(ORG_ICO[k]||'home')+'</i><span><b>'+esc(l)+'</b><small>'+esc(h)+'</small></span>'+(on?'<em>Đang dùng</em>':'')+'</button>'; }).join('')+'</div>';
}
function inputSettings(ro){
  const s=S.settings, inp=(k,l,tp,ph)=>'<div class="f"><label>'+l+'</label><input data-set="'+k+'"'+(tp?' type="'+tp+'"':'')+' value="'+esc(s[k]==null?'':s[k])+'"'+(ph?' placeholder="'+esc(ph)+'"':'')+ro+'></div>';
  if(isFmcg()) return '<div class="fg" style="margin-top:14px">'+inp('expiryWarnDays','Cảnh báo LOT sắp hết hạn trước (ngày)','number','Mặc định 90')+'</div>'
    +'<p class="hint" style="margin:8px 0 0">Bảng tổng quan và trang Hạn dùng theo LOT nhắc khi hàng sắp hoặc đã hết hạn, LOT chưa ghi hạn dùng, hàng bán chậm.</p>';
  return '<div class="fg" style="margin-top:14px">'
    +inp('licFert','Số giấy chứng nhận đủ điều kiện buôn bán phân bón','', 'Để trống nếu không kinh doanh phân bón')+inp('licFertExp','Hạn giấy chứng nhận (phân bón)','date')
    +inp('licPest','Số giấy chứng nhận đủ điều kiện buôn bán thuốc BVTV','','Để trống nếu không kinh doanh thuốc BVTV')+inp('licPestExp','Hạn giấy chứng nhận (thuốc BVTV)','date')
    +inp('expiryWarnDays','Cảnh báo LOT sắp hết hạn trước (ngày)','number','Mặc định 90')+'</div>'
    +'<p class="hint" style="margin:8px 0 0">Bảng tổng quan nhắc khi giấy chứng nhận sắp hết hạn, LOT sắp hoặc đã hết hạn dùng, sản phẩm thiếu số đăng ký hoặc hết hạn lưu hành.</p>';
}
window.BIZ={TYPES,type,isInput,isFmcg,isTrade,label,isChem,needExp,PTYPES,MEMBER,org,isHtx,htxGrows,htxOnlyGrows,withMember,supKinds,cusKinds,hiddenNav,picker,inputSettings,syncFields};

ACT.orgSet=d=>{ if(!can('settings')){ toast('Cần quyền Cấu hình để đổi loại hình.',true); return; }
  const name=k=>(ORGS.find(x=>x[0]===k)||ORGS[0])[1], old=org(), k=ORGS.some(x=>x[0]===d.a)?d.a:''; if(old===k) return;
  S.settings.orgType=k; aud('Chọn loại hình đơn vị','—',name(old),name(k),''); syncFields(); toast('Đã chọn loại hình: '+name(k)); save(); render(); };
ACT.bizSet=d=>{ if(!can('settings')){ toast('Cần quyền Cấu hình để chọn ngành.',true); return; }
  if(S.settings.bizType){ toast('Ngành kinh doanh đã chọn không đổi được.',true); return; }
  const k=TYPES.some(x=>x[0]===d.a)?d.a:'fresh';
  openModal({title:'Chọn ngành kinh doanh',html:'<p style="margin-top:0">Bạn chọn <b>'+esc(label(k))+'</b>.</p><div class="alert warn" style="margin:0">Tính năng, chứng từ và cảnh báo đi theo ngành. Chọn xong sẽ không đổi được.</div>',
    actions:[{label:'Quay lại',fn:closeModal},{label:'Chọn ngành này',cls:'p',fn:()=>{ closeModal(); if(!S.settings.bizType) setBiz(k); }}]}); };
function setBiz(k){
  S.settings.bizType=k; aud('Chọn ngành kinh doanh','—','',label(k),'');
  if(k==='fmcg') ['Lon','Gói','Lốc'].forEach(u=>{ if(!S.units.includes(u)) S.units.push(u); });
  syncFields(); toast('Đã chọn ngành: '+label(k)); save(); render(); }
})();
