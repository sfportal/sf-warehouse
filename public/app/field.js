/* Nhập liệu hiện trường trên điện thoại (#/field).
 * Tài khoản hiện trường (quyền "field") mở app là vào thẳng màn này: chọn việc, nhập ít ô, chụp ảnh chứng từ, gửi về văn phòng.
 * Quy trình theo ngành (window.BIZ):
 *  - Trái cây tươi, nông sản: Phiếu cân thu mua tại vườn (nhiều lần cân, trừ bì) → ảnh phiếu cân, CCCD, biên bản → gửi về → thủ kho / kế toán duyệt, ghi sổ, trả tiền.
 *  - Phân bón, thuốc BVTV; hàng tiêu dùng nhanh (FMCG): Đơn bán / giao hàng cho đại lý, nông dân (xem tồn, hạn dùng) → ảnh phiếu giao có chữ ký → gửi về;
 *    Nhận hàng nhập kho (số hóa đơn GTGT, LOT, ngày SX, hạn dùng) → ảnh hóa đơn, phiếu giao, nhãn → gửi về.
 * Phiếu tạo ra là chứng từ thường (nháp hoặc chờ duyệt), văn phòng xử lý tiếp như mọi phiếu khác.
 * Bản đang nhập lưu trên máy (chữ ở localStorage, ảnh ở IndexedDB) nên tải lại trang, mất sóng không mất.
 * Bấm gửi thì phiếu vào hàng chờ trên máy (fieldq.js), chỉ rời máy khi máy chủ xác nhận đã nhận. */
(function(){
IC.camera='M3 8a2 2 0 012-2h2l2-2h6l2 2h2a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2zM12 17a4 4 0 100-8 4 4 0 000 8z';
IC.phone='M8 2h8a2 2 0 012 2v16a2 2 0 01-2 2H8a2 2 0 01-2-2V4a2 2 0 012-2zM11 18h2';
IC.search='M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3';

/* ---- Quyền ---- */
PERMS.field='Nhập liệu hiện trường (điện thoại)';
PERM_HINT.field='Màn hình nhập nhanh trên điện thoại: phiếu cân thu mua, đơn bán, nhận hàng, chụp ảnh chứng từ. Tài khoản chỉ có quyền này và quyền tạo phiếu sẽ vào thẳng màn hiện trường.';
PERM_GROUPS.forEach(g=>{ if(g[0]==='Tạo chứng từ'&&!g[1].includes('field')) g[1].unshift('field'); });
const isAdm=()=>can('settings');
const fieldOnly=()=>can('field')&&!isAdm()&&!can('approve')&&!can('post');
window.SF_FIELD={fieldOnly};
// Mở từ link riêng /hien-truong: chỉ có màn hiện trường và phiếu đang xem, không có menu văn phòng.
const SOLO=document.documentElement.dataset.app==='field', LINK=location.origin+'/hien-truong';

/* ---- Menu ---- */
const g0=NAV.find(g=>g.i.some(x=>x[0]==='dashboard')); if(g0&&!g0.i.some(x=>x[0]==='field')) g0.i.splice(1,0,['field','Nhập liệu hiện trường','phone']);

const INP=()=>!!(window.BIZ&&BIZ.isTrade()); // ngành mua bán có hóa đơn: vật tư nông nghiệp, FMCG
const FM=()=>!!(window.BIZ&&BIZ.isFmcg());
const num=v=>{ const s=String(v==null?'':v).trim().replace(/\s/g,''); if(!s) return 0; return +(s.includes(',')&&!s.includes('.')?s.replace(',','.'):s.replace(/,/g,''))||0; };
const int=v=>+String(v==null?'':v).replace(/[^\d]/g,'')||0;
const r3=n=>Math.round(n*1000)/1000;

/* ---- Quy trình theo ngành ---- */
function flows(){
  const F=INP()?[
    ['sell','Đơn bán, giao hàng','Bán cho '+(FM()?'cửa hàng, siêu thị, đại lý':'đại lý, cửa hàng, nông dân')+'. Xem tồn và hạn dùng, chụp phiếu giao có chữ ký khách.','out','create_outbound'],
    ['recv','Nhận hàng nhập kho','Nhận hàng từ '+(FM()?'nhà sản xuất':'công ty')+', nhà phân phối: số hóa đơn GTGT, LOT, ngày SX, hạn dùng, ảnh hóa đơn và nhãn.','in','create_receipt'],
  ]:[
    ['buy',BIZ.htxOnlyGrows()?'Phiếu cân nhận hàng thành viên':'Phiếu cân thu mua','Cân hàng tại vườn'+(BIZ.htxOnlyGrows()?' hoặc tại kho HTX':'')+', cộng nhiều lần cân, trừ bì; chụp phiếu cân, CCCD người bán.','in','create_receipt'],
    ['sell','Phiếu xuất, giao hàng','Xuất bán nội địa hoặc giao cho khách, chụp biên bản giao nhận.','out','create_outbound'],
  ];
  F.push(['dlv','Giao theo phiếu có sẵn','Văn phòng đã lập phiếu: quét số phiếu, chụp chữ ký, ghi giờ giao, số tiền thu.','check','create_outbound']);
  if(!INP()) F.push(['use','Xuất cho xưởng','Xuất nguyên liệu cho sản xuất, đóng gói: số mẻ, người nhận, ảnh phiếu giấy.','out','create_outbound']);
  F.push(['ret','Hàng trả về','Khách trả hàng: chọn phiếu xuất gốc, số lượng, lý do, ảnh.','in','create_return'],
    ['bad','Báo hàng hỏng','Hàng dập, hỏng, hết hạn: chọn LOT, số lượng, lý do, ảnh.','trash','create_disposal']);
  return F.filter(f=>can(f[4]));
}
const isOut=flow=>flow==='sell'||flow==='use'||flow==='dlv', hasParty=flow=>flow==='buy'||flow==='recv'||flow==='sell';
const STEPS={
  fresh:['Cân hàng tại vườn, ghi từng lần cân','Chụp phiếu cân, CCCD người bán, biên bản','Gửi về văn phòng','Thủ kho nhận hàng, kế toán duyệt, ghi sổ, thanh toán'],
  input:['Nhận đơn của đại lý, nông dân','Kiểm tồn, hạn dùng trước khi giao','Giao hàng, chụp phiếu giao có chữ ký','Gửi về: kế toán xuất hóa đơn, ghi sổ, theo dõi công nợ'],
  fmcg:['Nhận đơn của cửa hàng, đại lý','Quét mã, kiểm tồn và hạn dùng','Giao hàng, chụp phiếu giao có chữ ký','Gửi về: kế toán xuất hóa đơn, ghi sổ, theo dõi công nợ'],
};
const PHOTO={
  buy:[['photo','Ảnh phiếu cân, lô hàng',1],['delivery','Biên bản giao nhận, CCCD người bán',1],['contract','Giấy bán hàng / hợp đồng',0]],
  recv:[['invoice','Hóa đơn GTGT',1],['delivery','Phiếu giao hàng',1],['photo','Ảnh nhãn, lô hàng',0],['cert','CO/CQ, giấy hợp quy',0]],
  sell:[['delivery','Phiếu giao hàng có chữ ký khách',1],['photo','Ảnh hàng giao',0]],
  dlv:[['delivery','Phiếu giao hàng có chữ ký khách',1],['photo','Ảnh hàng đã giao',0]],
  use:[['delivery','Phiếu giấy xuất kho, chữ ký người nhận',1],['photo','Ảnh hàng xuất',0]],
  ret:[['photo','Ảnh hàng trả về',1],['delivery','Phiếu trả hàng của khách',0]],
  bad:[['photo','Ảnh hàng hỏng, nhãn lô',1]],
};
// Có thu hoặc trả tiền tại chỗ thì thêm ảnh biên nhận.
const photosOf=(flow,f)=>PHOTO[flow].concat(f&&int(f.got)>0?[['cash','Biên nhận tiền có chữ ký',1]]:[]);
const KIND={buy:'receipts',recv:'receipts',sell:'outbounds',dlv:'outbounds',use:'outbounds',ret:'returns',bad:'disposals'};
const flowOf=(k,d)=>d.fieldFlow||(k==='outbounds'?(d.outType==='Sales'?'sell':'use'):k==='returns'?'ret':k==='disposals'?'bad':INP()?'recv':'buy');

/* ---- Bản nháp trên máy ---- */
const LK=()=>'sf.fd.'+((typeof TENANT!=='undefined'&&TENANT&&TENANT.code)||'')+'.'+(me().id||'');
const PH={}; // ảnh chờ gửi: PH[cat] = [{file,url}]
function st(){ if(!UI.fd){ let v=null; try{ v=JSON.parse(localStorage.getItem(LK())||'null'); }catch(e){} UI.fd=Object.assign({tab:'new',flow:null,f:null,done:null},v||{}); } return UI.fd; }
function keep(){ const s=st(); try{ if(s.flow&&s.f) localStorage.setItem(LK(),JSON.stringify({flow:s.flow,f:s.f,tab:'new'})); else localStorage.removeItem(LK()); }catch(e){} }
const actWh=()=>S.warehouses.filter(w=>w.status==='Active');
function blank(flow){
  const w=(actWh()[0]||{}).id||'', l={productId:'',qty:'',price:''};
  if(flow==='dlv') return {date:todayISO(),docId:'',receiver:'',pay:'Tiền mặt',got:'',note:'',lines:[]};
  if(flow==='ret') return {date:todayISO(),outboundId:'',reason:'',note:'',lines:[]};
  if(flow==='bad') return {date:todayISO(),warehouseId:w,reason:'',note:'',lines:[{productId:'',lot:'',qty:''}]};
  if(flow==='use') return {date:todayISO(),warehouseId:w,batchNo:'',receiver:'',note:'',lines:[{productId:'',qty:''}]};
  if(flow==='buy') return {date:todayISO(),warehouseId:w,supplierId:'',pay:'Tiền mặt',note:'',lines:[Object.assign({},l,{weighs:[],tare:''})]};
  if(flow==='recv') return {date:todayISO(),warehouseId:w,supplierId:'',invoiceNo:'',invoiceDate:todayISO(),note:'',lines:[Object.assign({},l,{lot:'',mfgDate:'',expDate:''})]};
  return {date:todayISO(),warehouseId:w,customerId:'',pay:'Công nợ',note:'',lines:[l]};
}
const NEWP='__moi', pkOf=flow=>flow==='sell'?'customerId':'supplierId'; // NEWP: người bán, khách vừa thêm tại chỗ, máy chủ tạo hồ sơ khi nhận phiếu
// l.pk: đang nhập theo đơn vị quy đổi (thùng, bao). Số lượng và đơn giá trên form theo đơn vị đang chọn, phiếu luôn lưu theo đơn vị chính.
const packOf=l=>l.pk?convOf(l.productId):null;
const lineQty=(flow,l)=>{ if(flow==='buy') return Math.max(0,r3((l.weighs||[]).reduce((s,x)=>s+num(x),0)-num(l.tare))); const c=packOf(l); return c?r6(num(l.qty)*c.f):num(l.qty); };
const basePrice=l=>{ const c=packOf(l), v=int(l.price); return c?r6(v/c.f):v; };
const lineAmt=(flow,l)=>(flow==='buy'?lineQty(flow,l):num(l.qty))*int(l.price);
function setPack(l,on){ const c=convOf(l.productId); if(!c||!!l.pk===!!on){ if(!c) l.pk=''; return; }
  if(num(l.qty)) l.qty=String(on?r6(num(l.qty)/c.f):r6(num(l.qty)*c.f)); if(int(l.price)) l.price=String(Math.round(on?int(l.price)*c.f:int(l.price)/c.f)); l.pk=on?'1':''; }

/* ---- Hai cách nhập: tại hiện trường (tối thiểu) và nhập bù cuối ngày (đủ ô) ---- */
const MK='sf.fd.mode', PK=()=>LK()+'.last';
const mode=()=>{ try{ return localStorage.getItem(MK)==='site'?'site':'late'; }catch(e){ return 'late'; } };
const quick=(flow,f)=>hasParty(flow)&&mode()==='site'&&!(f&&f.editId);
const lastSlip=flow=>{ try{ const x=JSON.parse(localStorage.getItem(PK())||'null'); return x&&x.flow===flow&&x.day===todayISO()?x:null; }catch(e){ return null; } };
function modeBar(){ const m=mode(); return '<div class="fd-mode" role="group" aria-label="Cách nhập">'+[['site','Tại hiện trường','Tối thiểu, giá bổ sung sau'],['late','Nhập bù cuối ngày','Đủ ô, giữ ngày và kho']].map(([k,t,d])=>'<button type="button" class="'+(m===k?'on':'')+'" aria-pressed="'+(m===k)+'" data-act="fdMode" data-a="'+k+'"><b>'+t+'</b><small>'+d+'</small></button>').join('')+'</div>'; }

/* ---- LOT thật và hạn dùng của hàng đang giao ---- */
const lotExp=(pid,lot)=>(allLayers(S).find(L=>L.productId===pid&&L.lot===lot&&L.expDate)||{}).expDate||'';
// Các LOT phần mềm sẽ lấy (nhập trước xuất trước) cho số lượng q.
function fifoLots(pid,wid,q){ const r=[]; let left=q||0.001; for(const L of openL(pid,wid)){ if(left<=1e-9) break; if(!r.includes(L.lot)) r.push(L.lot); left-=L.remaining; } return r; }
const expired=(exp,date)=>!!exp&&exp<(date||todayISO());

/* ---- Gợi ý ---- */
function lastPrice(flow,pid,partner){
  const k=KIND[flow], list=S.docs[k].filter(d=>d.status!=='CANCELLED').sort((a,b)=>a.date<b.date?1:-1);
  const pick=ds=>{ for(const d of ds){ const l=d.lines.find(x=>x.productId===pid&&+x.price>0); if(l) return +l.price; } return 0; };
  return (partner&&pick(list.filter(d=>(flow==='sell'?d.customerId:d.supplierId)===partner)))||pick(list);
}
const openL=(pid,wid)=>allLayers(S).filter(L=>L.remaining>0&&L.productId===pid&&(!wid||L.warehouseId===wid)).sort((a,b)=>a.receiptDate<b.receiptDate?-1:a.receiptDate>b.receiptDate?1:a.seq-b.seq);
const unitOf=pid=>(prod(pid)||{}).unit||'';
const prodList=()=>S.products.filter(p=>p.status==='Active');

/* ---- Giao diện ---- */
const sel=(k,list,v,blankL,extra)=>'<select data-fd="'+k+'"'+(extra||'')+'>'+opt(list,v,blankL)+'</select>';
const inp=(k,v,o)=>{ o=o||{}; return '<input data-fd="'+k+'" value="'+esc(v==null?'':v)+'"'+(o.type?' type="'+o.type+'"':'')+(o.im?' inputmode="'+o.im+'"':'')+(o.ph?' placeholder="'+esc(o.ph)+'"':'')+(o.cls?' class="'+o.cls+'"':'')+(o.ro?' disabled':'')+'>'; };
const fld=(l,html,req,w)=>'<label class="fd-f'+(w?' '+w:'')+'"><span>'+l+(req?' <em>*</em>':'')+'</span>'+html+'</label>';

function vHome(){
  const s=st(), F=flows(), mode=BIZ.type();
  const steps='<div class="fd-flow">'+STEPS[mode].map((t,i)=>'<div><b>'+(i+1)+'</b><span>'+esc(t)+'</span></div>').join('')+'</div>';
  const draft=s.flow&&s.f?'<button class="fd-resume" data-act="fdOpen" data-a="'+s.flow+'">'+ico('log')+'<span><b>Đang nhập dở: '+esc((F.find(x=>x[0]===s.flow)||[,''])[1])+'</b><small>Bấm để nhập tiếp. Bản nháp được giữ trên máy này.</small></span>'+ico('chev')+'</button>':'';
  return '<div class="fd-hero"><h1>Nhập liệu hiện trường</h1><p>'+esc(BIZ?BIZ.label():'')+'</p></div>'+queueBox()+todoBox()+draft+(window.SF_PUSH?SF_PUSH.card():'')
    +(F.length?'<div class="fd-tiles">'+F.map(([k,t,d,ic])=>'<button class="fd-tile" data-act="fdNew" data-a="'+k+'"><i>'+ico(ic)+'</i><span><b>'+esc(t)+'</b><small>'+esc(d)+'</small></span></button>').join('')+'</div>'
      :'<div class="alert warn">Tài khoản chưa được cấp quyền tạo phiếu nhập hoặc phiếu xuất. Nhờ quản trị viên cấp quyền.</div>')
    +'<div class="panel fd-p"><div class="ph"><h2>Quy trình '+(mode!=='fresh'?'bán hàng, nhận hàng':'thu mua')+'</h2></div><div class="pb">'+steps+'</div></div>'
    +(isAdm()?adminBox():'');
}
function adminBox(){
  const rs=roleTpl(), have=rs.filter(r=>S.roles[r[0]]);
  return '<div class="panel fd-p"><div class="ph"><h2>Dành cho quản trị viên</h2></div><div class="pb"><div class="fd-role" style="border-top:0"><span><b>Link riêng cho nhân viên thực địa</b><small>Gửi link này để nhân viên mở trên điện thoại: chỉ có màn nhập liệu, không có menu văn phòng.</small><a href="/hien-truong" target="_blank" rel="noopener">'+esc(LINK)+'</a></span><button class="btn sm p" data-act="fdLink">Sao chép</button></div><p class="hint" style="margin:0 0 10px">Tạo vai trò mẫu cho nhân viên hiện trường, sau đó vào Nhân sự & tài khoản để tạo tài khoản và gán vai trò. Nhân viên đăng nhập trên điện thoại sẽ vào thẳng màn này.</p>'
    +rs.map(([n,ps,d])=>'<div class="fd-role"><span><b>'+esc(n)+'</b><small>'+esc(d)+' · Quyền: '+ps.map(p=>PERMS[p]||p).join(', ')+'</small></span>'+(S.roles[n]?(ps.every(p=>S.roles[n].perms.includes(p))?'<span class="pill ok">Đã có</span>':'<button class="btn sm" data-act="fdRole" data-a="'+esc(n)+'">Thêm quyền mới</button>'):'<button class="btn sm p" data-act="fdRole" data-a="'+esc(n)+'">Tạo vai trò</button>')+'</div>').join('')
    +(have.length?'<p style="margin:10px 0 0"><a class="btn sm" href="/admin/accounts">'+ico('users')+'Mở Nhân sự & tài khoản</a></p>':'')+'</div></div>';
}
function roleTpl(){
  return INP()?[['Bán hàng hiện trường',['field','create_outbound','create_return'],'Nhân viên bán hàng, giao hàng cho '+(FM()?'cửa hàng, đại lý':'đại lý, nông dân')],['Thủ kho hiện trường',['field','create_receipt','create_disposal'],'Nhận hàng, báo hàng hỏng tại kho, cửa hàng']]
    :[['Thu mua hiện trường',['field','create_receipt'],'Nhân viên cân hàng, thu mua tại vườn'],['Giao hàng hiện trường',['field','create_outbound','create_return'],'Nhân viên giao cho khách, xuất cho xưởng, nhận hàng trả'],['Kho hiện trường',['field','create_receipt','create_outbound','create_return','create_disposal'],'Nhân viên kho dùng điện thoại: nhập, xuất, hàng trả, hàng hỏng']];
}

function vForm(){
  const s=st(), flow=s.flow, f=s.f, F=flows().find(x=>x[0]===flow); if(!F||!f) { s.flow=null; s.f=null; keep(); return vHome(); }
  if(!hasParty(flow)) return vForm2(F);
  const isSell=flow==='sell', site=quick(flow,f), parts=isSell?S.customers:S.suppliers, pk=isSell?'customerId':'supplierId';
  const pOpts=recent(parts.filter(x=>x.status==='Active'||x.id===f[pk]),x=>x.id,d=>[d[pk]],KIND[flow]).map(x=>({v:x.id,l:x.name+(x.phone?' · '+x.phone:'')+' · '+x.code})); if(f.newParty) pOpts.unshift({v:NEWP,l:f.newParty.name+(f.newParty.phone?' · '+f.newParty.phone:'')+' (mới)'});
  const whO=actWh().map(w=>({v:w.id,l:w.code+' – '+w.name}));
  const P=prodOptsF(KIND[flow]);
  let tot=0, tq=0;
  const lines=f.lines.map((l,i)=>{ const q=lineQty(flow,l), amt=lineAmt(flow,l), cv=convOf(l.productId); tot+=amt; tq+=q; const u=unitOf(l.productId), up=l.pk&&cv?cv.unit:u;
    let body=fld('Sản phẩm',sel('l.'+i+'.productId',P,l.productId,'— chọn sản phẩm —',' data-rr="1" data-fdc="1"'),1,'w2');
    if(flow==='buy'){
      body+='<div class="fd-f w2"><span>Các lần cân ('+(u||'kg')+') <em>*</em></span><div class="fd-wl">'+(l.weighs||[]).map((w,j)=>'<span class="fd-w">'+fq(num(w))+'<button data-act="fdWDel" data-a="'+i+'" data-b="'+j+'" aria-label="Xóa lần cân">'+ico('x')+'</button></span>').join('')
        +'</div><div class="fd-wadd"><input data-fdw="'+i+'" inputmode="decimal" placeholder="Nhập số cân rồi bấm Enter / +" autocomplete="off"><button class="btn p" data-act="fdWAdd" data-a="'+i+'" aria-label="Thêm lần cân">'+ico('plus')+'</button></div>'
        +'<small class="hint">'+(l.weighs||[]).length+' lần cân · tổng '+fq(r3((l.weighs||[]).reduce((s,x)=>s+num(x),0)))+'</small></div>'
        +fld('Trừ bì, tạp chất ('+(u||'kg')+')',inp('l.'+i+'.tare',l.tare,{im:'decimal',ph:'0'}))
        +'<div class="fd-f"><span>Khối lượng tính tiền</span><b class="fd-big">'+fq(q)+' '+esc(u||'kg')+'</b></div>';
    } else {
      body+=qtyFld(i,l,u,cv);
    }
    if(!site) body+=fld('Đơn giá (đ/'+(up||'đv')+')',inp('l.'+i+'.price',l.price?fm(int(l.price)):'',{im:'numeric',ph:'0',cls:'fd-money'}))+'<div class="fd-f"><span>Thành tiền</span><b class="fd-big">'+fm(amt)+' đ</b></div>';
    if(flow==='recv') body+=fld('Số LOT',inp('l.'+i+'.lot',l.lot,{ph:'Để trống thì tự sinh'}))+fld('Ngày sản xuất',inp('l.'+i+'.mfgDate',l.mfgDate,{type:'date'}))+fld('Hạn dùng',inp('l.'+i+'.expDate',l.expDate,{type:'date'}),BIZ.needExp(prod(l.productId)));
    if(!isSell&&needLoc(flow,f)) body+=fld('Vị trí cất hàng','<select data-fd="l.'+i+'.location" data-fdc="1">'+locOpts(f.warehouseId,l.location)+'</select>',S.settings.requireLocation,'w2');
    if(isSell&&l.productId&&INP()) body+=fld('LOT in trên bao bì hàng giao',inp('l.'+i+'.realLot',l.realLot,{ph:'Quét mã hoặc gõ, có thể để trống'}),0,'w2');
    if(isSell&&l.productId){ const av=availQty(l.productId,f.warehouseId), L=openL(l.productId,f.warehouseId), t=todayISO();
      const exp=L.filter(x=>x.expDate&&x.expDate<t), first=L[0];
      body+='<div class="fd-f w2"><div class="fd-av'+(q>av?' bad':'')+'">Tồn khả dụng: <b>'+fq(av)+' '+esc(u)+'</b>'+(first?' · LOT xuất trước: '+esc(first.lot)+(first.expDate?' (HSD '+fd(first.expDate)+')':''):'')+(q>av?'<br>Vượt tồn, phiếu sẽ không ghi sổ được.':'')
        +(exp.length?'<br><b>Có '+exp.length+' LOT đã hết hạn trong kho.</b> Báo kho tách riêng, không giao cho khách.':'')+'</div>'+realNote(l,f,q)+'</div>'; }
    return lineBox(i,f.lines.length,body); }).join('');
  const head='<div class="fd-g">'
    +fld(isSell?'Khách hàng':'Nhà cung cấp / người bán','<div class="fd-pick">'+sel(pk,pOpts,f[pk],isSell?'— chọn khách hàng —':'— chọn người bán —',' data-fdc="1"')+(can('master')||can('field')?'<button class="btn" data-act="fdParty" aria-label="Thêm mới">'+ico('plus')+'</button>':'')+'</div>',1,'w2')
    +fld(isSell?'Kho xuất':'Kho nhận',sel('warehouseId',whO,f.warehouseId,'— chọn kho —',' data-rr="1"'),1)+fld('Ngày',inp('date',f.date,{type:'date'}),1)
    +(flow==='recv'&&!site?fld('Số hóa đơn GTGT',inp('invoiceNo',f.invoiceNo,{ph:'VD: 0001234'}),1)+fld('Ngày hóa đơn',inp('invoiceDate',f.invoiceDate,{type:'date'})):'')
    +(flow!=='recv'?fld(flow==='buy'?'Thanh toán':'Hình thức thu',sel('pay',flow==='buy'?['Tiền mặt','Chuyển khoản','Công nợ']:['Công nợ','Tiền mặt','Chuyển khoản'],f.pay,null,' data-rr="1"'))+gotFld(flow,f):'')
    +'</div>';
  return topBar(f.editId?'Bổ sung phiếu '+f.editNo:F[1])+(f.editId?'':modeBar())+(site?'':paperBox())+(f.kept?'<div class="alert info">Giữ ngày, kho và '+(isSell?'khách hàng':'người bán')+' từ phiếu trước. <button class="btn sm" data-act="fdFresh">Xóa để nhập mới</button></div>':'')
    +'<div class="panel fd-p"><div class="pb">'+head+'</div></div>'
    +'<div class="panel fd-p"><div class="ph"><h2>Hàng hóa</h2></div><div class="pb">'+scanBar(flow)+lines+addLineBtn+'</div></div>'
    +(f.editId?'':photoPanel(flow,f))
    +'<div class="panel fd-p"><div class="pb">'+fld('Ghi chú',inp('note',f.note,{ph:'Biển số xe, người giao, ghi chú khác…'}),0,'w2')+'</div></div>'
    +sendBar(site?'Giá, hóa đơn bổ sung sau':fq(r3(tq))+' · '+f.lines.filter(l=>l.productId).length+' mặt hàng',site?fq(r3(tq))+' '+(tq&&f.lines.length===1?unitOf(f.lines[0].productId):''):fm(tot)+' đ');
}
/* ---- Các phần dùng chung của form ---- */
const addLineBtn='<button class="btn fd-addl" data-act="fdLAdd">'+ico('plus')+'Thêm dòng hàng</button>';
const panelF=(t,h,hint)=>'<div class="panel fd-p">'+(t?'<div class="ph"><h2>'+t+'</h2>'+(hint?'<span class="hint">'+hint+'</span>':'')+'</div>':'')+'<div class="pb">'+h+'</div></div>';
const lineBox=(i,n,html)=>'<div class="fd-line"><div class="fd-lh"><b>Dòng '+(i+1)+'</b>'+(n>1?'<button class="btn sm ghost" data-act="fdLDel" data-a="'+i+'">'+ico('trash')+'Bỏ dòng</button>':'')+'</div><div class="fd-g">'+html+'</div></div>';
function topBar(t){ const m=st().msgs||[]; return '<div class="fd-top"><button class="btn ghost" data-act="fdHome">'+ico('back')+'Quay lại</button><h1>'+esc(t)+'</h1></div>'+(m.length?'<div class="alert bad" role="alert"><ul>'+m.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div>':''); }
function sendBar(small,big,one){ const b=st().busy; return '<div class="fd-bar"><div><small>'+esc(small)+'</small><b>'+esc(big)+'</b></div>'+(one?'':'<button class="btn" data-act="fdSend" data-a="draft"'+(b?' disabled':'')+'>Lưu nháp</button>')
  +'<button class="btn p" data-act="fdSend" data-a="send"'+(b?' disabled':'')+'>'+(b?'Đang gửi…':one||'Gửi về')+'</button></div>'; }
function photoPanel(flow,f){ return panelF('Ảnh chứng từ',photosOf(flow,f).map(([c,l,req])=>{ const L=PH[c]||[];
    return '<div class="fd-ph"><div class="fd-phh"><span>'+esc(l)+(req?' <em>bắt buộc</em>':'')+'</span><label class="btn sm">'+ico('camera')+'Chụp / chọn<input type="file" accept="image/*,application/pdf" multiple data-fdph="'+c+'" hidden></label></div>'
      +(L.length?'<div class="fd-thumbs">'+L.map((x,j)=>'<span class="fd-th">'+(x.url?'<img src="'+x.url+'" alt="">':'<i>PDF</i>')+'<button data-act="fdPhDel" data-a="'+c+'" data-b="'+j+'" aria-label="Bỏ ảnh">'+ico('x')+'</button></span>').join('')+'</div>':'')+'</div>'; }).join(''),'Ảnh tự nén, tải lên khi gửi'); }
// Nhập bù từ tờ giấy: ảnh tờ giấy ghim trên đầu form, vuốt để xem, bấm để phóng to.
function paperBox(){ const L=Object.values(PH).flat().filter(x=>x.url); if(!L.length) return ''; const s=st(), i=Math.min(s.paper||0,L.length-1);
  if(s.paperOff) return '<button class="btn fd-addl" data-act="fdPaper" data-a="on">'+ico('camera')+'Xem ảnh tờ giấy khi nhập</button>';
  return '<div class="fd-paper'+(s.paperBig?' big':'')+'"><div class="fd-pv"><img src="'+L[i].url+'" alt="Ảnh tờ giấy" data-act="fdPaper" data-a="big"></div><div class="fd-pb">'+(L.length>1?'<button class="btn sm" data-act="fdPaper" data-a="next">Ảnh '+(i+1)+'/'+L.length+'</button>':'')+'<button class="btn sm" data-act="fdPaper" data-a="big">'+(s.paperBig?'Thu nhỏ':'Phóng to')+'</button><button class="btn sm ghost" data-act="fdPaper" data-a="off">Ẩn ảnh</button></div></div>'; }
// Người, hàng vừa giao dịch lên đầu danh sách.
function recent(list,idOf,keys,kind){ const at=new Map(); (S.docs[kind]||[]).slice().sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.seq-b.seq).slice(-300).forEach((d,i)=>keys(d).forEach(k=>{ if(k) at.set(k,i+1+(d.createdBy===me().name?1000:0)); }));
  const top=new Set([...at.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8).map(x=>x[0])); return list.slice().sort((a,b)=>(top.has(idOf(b))?at.get(idOf(b)):0)-(top.has(idOf(a))?at.get(idOf(a)):0)); }
const prodOptsF=kind=>recent(prodList(),p=>p.id,d=>(d.lines||[]).map(l=>l.productId),kind).map(p=>({v:p.id,l:p.name+' ('+p.unit+') · '+p.code}));
const needLoc=(flow,f)=>!!(S.settings.requireLocation||(flow==='recv'&&(S.locations||[]).some(l=>l.warehouseId===f.warehouseId&&l.status==='Active')));
function qtyFld(i,l,u,cv){ if(!cv) return fld('Số lượng'+(u?' ('+u+')':''),inp('l.'+i+'.qty',l.qty,{im:'decimal',ph:'0'}),1);
  return '<div class="fd-f"><span>Số lượng <em>*</em></span><div class="fd-pick">'+inp('l.'+i+'.qty',l.qty,{im:'decimal',ph:'0'})+'<select data-fd="l.'+i+'.pk" aria-label="Đơn vị tính">'+opt([{v:'',l:cv.base},{v:'1',l:cv.unit}],l.pk||'')+'</select></div>'
    +'<small class="hint">'+(l.pk?'= '+fq(r6(num(l.qty)*cv.f))+' '+esc(cv.base)+' (1 '+esc(cv.unit)+' = '+fq(cv.f)+' '+esc(cv.base)+')':'1 '+esc(cv.unit)+' = '+fq(cv.f)+' '+esc(cv.base))+'</small></div>'; }
function gotFld(flow,f){ if(!f.pay||f.pay==='Công nợ') return ''; const out=flow==='buy';
  return fld(out?'Số tiền đã trả tại chỗ (đ)':'Số tiền đã thu (đ)',inp('got',int(f.got)?fm(int(f.got)):'',{im:'numeric',ph:out?'Để trống nếu văn phòng trả':'0',cls:'fd-money'}),!out)+(int(f.got)?'<small class="hint fd-w2">Kế toán xác nhận rồi mới vào sổ công nợ.</small>':''); }
function realNote(l,f,q){ const lot=String(l.realLot||'').trim(); if(!lot||!l.productId) return ''; const exp=l.realExp||lotExp(l.productId,lot), fifo=fifoLots(l.productId,f.warehouseId,q);
  if(expired(exp,f.date)) return '<div class="fd-av bad"><b>LOT '+esc(lot)+' đã hết hạn '+fd(exp)+'. Không giao cho khách.</b></div>';
  return fifo.length&&!fifo.includes(lot)?'<div class="fd-av warn">Hàng giao là LOT <b>'+esc(lot)+'</b>, phần mềm chọn LOT '+esc(fifo.join(', '))+'. Văn phòng sẽ thấy để đối chiếu.</div>':''; }

/* ---- Giao theo phiếu có sẵn, xuất cho xưởng, hàng trả, hàng hỏng ---- */
const given=d=>!!(d.delivery&&(d.delivery.at||d.delivery.status==='done'));
const queued=(k,id)=>FDQ.list().some(x=>x.type==='doc'&&(k==='dlv'?x.flow==='dlv'&&x.doc.id===id:x.edit===id)); // đã làm xong, đang nằm chờ mạng trên máy này
const canGive=d=>d.outType==='Sales'&&!given(d)&&!queued('dlv',d.id)&&d.fieldFlow!=='sell'&&['SUBMITTED','APPROVED','POSTED'].includes(d.status);
// Danh sách để chọn: phiếu đã ghi sổ quá 7 ngày thường đã giao xong từ lâu, không liệt kê; quét đúng số phiếu thì vẫn mở được.
const toDeliver=cur=>S.docs.outbounds.filter(d=>canGive(d)&&(d.id===cur||d.date>=addD(todayISO(),d.status==='POSTED'?-7:-30))).sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:b.seq-a.seq);
const canReturn=()=>S.docs.outbounds.filter(d=>d.status==='POSTED'&&d.outType==='Sales'&&d.date>=addD(todayISO(),-180)).sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:b.seq-a.seq);
const outName=d=>d.no+' · '+fd(d.date)+' · '+((cus(d.customerId)||{}).name||'')+' · '+d.lines.slice(0,2).map(l=>((prod(l.productId)||{}).name||'')+' '+fq(l.qty)).join(', ');
const dueOfDoc=d=>d.due!==undefined?d.due:Math.round(d.lines.reduce((t,l)=>t+(+l.qty||0)*(+l.price||0),0));
function pickDoc(flow,id){ const f=st().f, d=S.docs.outbounds.find(x=>x.id===id); f[flow==='dlv'?'docId':'outboundId']=d?id:''; f.lines=[]; if(!d) return;
  if(flow==='dlv'){ f.lines=d.lines.map((l,i)=>({lineNo:l.lineNo||i+1,productId:l.productId,want:+l.qty,qty:String(+l.qty),realLot:'',realExp:''})); f.got=''; }
  else f.lines=[...outboundAllocGroups(id).values()].map(x=>({productId:x.productId,lot:x.lot,left:r6(x.sold-x.ret),qty:''})).filter(x=>x.left>1e-9); }
const REASONS={ret:['Hàng hỏng, dập','Giao nhầm hàng','Khách không nhận','Gần hoặc hết hạn','Thiếu chứng từ'],bad:['Vỡ, rách bao bì','Hết hạn dùng','Ẩm mốc','Mất nhãn, không rõ lô']};
const reasonsOf=flow=>flow==='bad'&&!INP()?['Dập, thối'].concat(REASONS.bad):REASONS[flow]; // thuốc, phân, hàng đóng gói không có "dập, thối"
const reasonFld=(flow,f)=>fld('Lý do',inp('reason',f.reason,{ph:'Chọn bên dưới hoặc gõ'}),1,'w2')+'<div class="fd-chips w2">'+reasonsOf(flow).map(r=>'<button type="button" class="btn sm'+(f.reason===r?' p':'')+'" data-act="fdReason" data-a="'+esc(r)+'">'+r+'</button>').join('')+'</div>';
function vForm2(F){
  const s=st(), flow=s.flow, f=s.f, u=l=>unitOf(l.productId), whO=actWh().map(w=>({v:w.id,l:w.code+' – '+w.name})), note=panelF('',fld('Ghi chú',inp('note',f.note,{ph:'Biển số xe, ghi chú khác…'}),0,'w2'));
  const head=(...x)=>panelF('','<div class="fd-g">'+x.join('')+'</div>'), day=fld('Ngày',inp('date',f.date,{type:'date'}),1), store=fld(flow==='use'?'Kho xuất':'Kho',sel('warehouseId',whO,f.warehouseId,'— chọn kho —',' data-rr="1"'),1);
  const scan=window.SF_SCAN?t=>'<div class="fd-scan"><button class="btn" data-act="scan">'+ico('scan')+t+'</button></div>':()=>'';
  if(flow==='dlv'){
    const L=toDeliver(f.docId), d=S.docs.outbounds.find(x=>x.id===f.docId), due=d?dueOfDoc(d):0;
    let h=topBar(F[1])+panelF('Phiếu cần giao',(d?'':scan('Quét số phiếu trên tờ giao hàng'))+'<div class="fd-g">'+fld('Phiếu xuất',sel('docId',L.concat(d&&!L.includes(d)?[d]:[]).map(x=>({v:x.id,l:outName(x)})),f.docId,L.length?'— chọn phiếu ('+L.length+' phiếu chờ giao) —':'— không có phiếu chờ giao —',' data-fdc="1"'),1,'w2')+'</div>');
    if(!d) return h;
    h+=panelF('Hàng giao',scan('Quét hàng để kiểm LOT, hạn dùng')+f.lines.map((l,i)=>lineBox(i,1,'<div class="fd-f w2"><b>'+esc((prod(l.productId)||{}).name||'')+'</b><small class="hint">Theo phiếu: '+fq(l.want)+' '+esc(u(l))+'</small></div>'+fld('Giao thực tế ('+u(l)+')',inp('l.'+i+'.qty',l.qty,{im:'decimal'}),1)+(INP()?fld('LOT in trên bao bì',inp('l.'+i+'.realLot',l.realLot,{ph:'Quét hoặc gõ'})):'')
      +(num(l.qty)<l.want?'<div class="fd-av warn w2">Giao thiếu '+fq(r6(l.want-num(l.qty)))+' '+esc(u(l))+'. Văn phòng sẽ nhận được báo.</div>':'')+'<div class="w2">'+realNote(l,{warehouseId:d.warehouseId,date:todayISO()},num(l.qty))+'</div>')).join(''))
      +head(fld('Người nhận hàng',inp('receiver',f.receiver,{ph:'Họ tên người ký nhận'}),1,'w2'),fld('Khách trả tiền',sel('pay',['Tiền mặt','Chuyển khoản','Công nợ'],f.pay,null,' data-rr="1"')),f.pay==='Công nợ'?'':fld('Số tiền đã thu (đ)',inp('got',int(f.got)?fm(int(f.got)):'',{im:'numeric',ph:'0',cls:'fd-money'}),1),'<div class="fd-f w2"><small class="hint">Tổng tiền theo phiếu: <b>'+fm(due)+' đ</b>. Khách chưa trả thì chọn Công nợ.</small></div>');
    return h+photoPanel(flow,f)+note+sendBar(d.no+' · '+((cus(d.customerId)||{}).name||''),int(f.got)?'Thu '+fm(int(f.got))+' đ':f.lines.length+' mặt hàng','Đã giao'); }
  if(flow==='ret'){
    const L=canReturn(), d=S.docs.outbounds.find(x=>x.id===f.outboundId);
    let h=topBar(F[1])+panelF('Phiếu xuất gốc',(d?'':scan('Quét số phiếu xuất'))+'<div class="fd-g">'+fld('Phiếu đã bán cho khách',sel('outboundId',L.concat(d&&!L.includes(d)?[d]:[]).map(x=>({v:x.id,l:outName(x)})),f.outboundId,'— chọn phiếu xuất đã ghi sổ —',' data-fdc="1"'),1,'w2')+'</div>'+(L.length?'':'<p class="hint">Chưa có phiếu xuất nào được kế toán ghi sổ trong 180 ngày.</p>'));
    if(!d) return h;
    h+=panelF('Hàng trả',scan('Quét hàng trả về')+(f.lines.length?f.lines.map((l,i)=>lineBox(i,1,'<div class="fd-f w2"><b>'+esc((prod(l.productId)||{}).name||'')+'</b><small class="hint">LOT '+esc(l.lot)+' · đã giao, còn trả được '+fq(l.left)+' '+esc(u(l))+'</small></div>'+fld('Số lượng trả ('+u(l)+')',inp('l.'+i+'.qty',l.qty,{im:'decimal',ph:'0'})))).join(''):'<p class="hint">Phiếu này đã trả hết hàng.</p>'))
      +head(day,reasonFld('ret',f));
    return h+photoPanel(flow,f)+note+sendBar('Trả về theo '+d.no,fq(r3(f.lines.reduce((t,l)=>t+num(l.qty),0)))+' '+(f.lines[0]?u(f.lines[0]):'')); }
  const P=prodOptsF(KIND[flow]), lines=f.lines.map((l,i)=>{ const cv=convOf(l.productId), q=lineQty(flow,l), Ls=openL(l.productId,f.warehouseId), av=flow==='bad'?Ls.filter(x=>x.lot===l.lot).reduce((t,x)=>t+x.remaining,0):availQty(l.productId,f.warehouseId);
    return lineBox(i,f.lines.length,fld('Sản phẩm',sel('l.'+i+'.productId',P,l.productId,'— chọn sản phẩm —',' data-rr="1" data-fdc="1"'),1,'w2')
      +(flow==='bad'?fld('LOT',sel('l.'+i+'.lot',[...new Map(Ls.map(x=>[x.lot,x])).values()].map(x=>({v:x.lot,l:x.lot+(x.expDate?' · HSD '+fd(x.expDate):'')+(x.location?' · '+x.location:'')+' · nhập '+fd(x.receiptDate)})),l.lot,l.productId?'— chọn LOT —':'— chọn sản phẩm trước —',' data-rr="1" data-fdc="1"'),1,'w2'):'')
      +qtyFld(i,l,u(l),cv)+(l.productId&&(flow==='use'||l.lot)?'<div class="fd-f"><span>Tồn</span><div class="fd-av'+(q>av+1e-9?' bad':'')+'"><b>'+fq(av)+' '+esc(u(l))+'</b>'+(q>av+1e-9?'<br>Vượt tồn, không ghi sổ được.':'')+'</div></div>':'')); }).join('');
  return topBar(F[1])+(flow==='use'?head(fld('Số mẻ / lệnh sản xuất',inp('batchNo',f.batchNo,{ph:'VD: ME-1227-01'}),1),fld('Người nhận',inp('receiver',f.receiver,{ph:'Tổ trưởng, thủ kho xưởng'}),1),store,day):head(store,day,reasonFld('bad',f)))
    +panelF('Hàng hóa',scan('Quét mã vạch thêm hàng')+lines+addLineBtn)+photoPanel(flow,f)+note+sendBar(f.lines.filter(l=>l.productId).length+' mặt hàng',fq(r3(f.lines.reduce((t,l)=>t+lineQty(flow,l),0)))+' '+(f.lines.length===1?u(f.lines[0]):'')); }

/* ---- Phiếu nhập nhanh chờ bổ sung giá, hóa đơn ---- */
const todos=()=>['receipts','outbounds'].flatMap(k=>S.docs[k].filter(d=>d.todo&&d.status==='DRAFT'&&d.fieldUser===me().id&&!queued('edit',d.id)).map(d=>({k,d})));
function todoBox(){ const L=todos(); if(!L.length) return '';
  return '<div class="fd-q fd-todo"><h2>Cần bổ sung ('+L.length+')</h2><p>Phiếu nhập nhanh tại hiện trường, còn thiếu giá'+(INP()?', hóa đơn':'')+'. Bổ sung xong mới gửi duyệt.</p>'+L.map(({k,d})=>'<div class="fd-qi"><div><b>'+esc(((k==='outbounds'?cus(d.customerId):sup(d.supplierId))||{}).name||'')+'</b><small>'+esc(d.no)+' · '+fd(d.date)+' · '+fq(d.lines.reduce((t,l)=>t+(+l.qty||0),0))+'</small></div><div class="fd-qa"><button class="btn p" data-act="fdEdit" data-a="'+k+'/'+esc(d.id)+'">Bổ sung</button></div></div>').join('')+'</div>'; }
function docToForm(k,d){ const flow=flowOf(k,d), f=blank(flow);
  Object.assign(f,{date:d.date,warehouseId:d.warehouseId,note:d.fieldNote||'',editId:d.id,editNo:d.no,base:SYNC.hash(d)});
  if(hasParty(flow)) Object.assign(f,{[pkOf(flow)]:d[pkOf(flow)],pay:d.payMethod||f.pay,got:d.collect?String(d.collect.amount):''}); if(flow==='recv') Object.assign(f,{invoiceNo:d.invoiceNo||'',invoiceDate:d.invoiceDate||f.date});
  f.lines=d.lines.map(l=>({productId:l.productId,qty:String(l.qty||''),price:l.price?String(Math.round(l.price)):'',weighs:(l.weighs||[]).map(String),tare:l.tare?String(l.tare):'',lot:l.lot||'',location:l.location||'',mfgDate:l.mfgDate||'',expDate:l.expDate||'',realLot:l.realLot||'',realExp:l.realExp||''}));
  return {flow,f}; }

function vDone(){
  const s=st(), x=s.done, q=FDQ.list().find(z=>z.uid===x.uid), ok=FDQ.sent(x.uid), a=x.again||{};
  const partner=a.party?((x.flow==='sell'?cus(a.party):sup(a.party))||{}).name:'';
  const head=ok?[ok.warn?'Đã lưu nháp':x.flow==='dlv'?'Đã xác nhận giao hàng':x.quick?'Đã lưu, chờ bổ sung giá':x.sent?'Đã gửi về văn phòng':'Đã lưu nháp','Phiếu <b>'+esc(ok.no)+'</b>'+(ok.up?' · '+ok.up+' ảnh đã tải lên':'')+(ok.warn?'<br><span class="failc">'+esc(ok.warn)+'</span>':''),'check','']
    :q&&q.state!=='wait'?['Chưa gửi được',esc(q.err),'x',' bad']
    :q&&FDQ.sending()===x.uid?['Đang gửi…',(q.no?'Phiếu <b>'+esc(q.no)+'</b> · ':'')+(q.photos.length?'còn '+q.photos.length+' ảnh':'')+'<br>Bạn lập phiếu tiếp được ngay.','log',' wait']
    :q?['Đã giữ trên máy, chờ mạng','Phiếu và '+q.photos.length+' ảnh sẽ tự gửi khi có mạng. Bạn lập phiếu tiếp hoặc đóng ứng dụng đều được.','log',' wait']
    :['Đã xử lý','Xem trong Phiếu của tôi.','check',''];
  return '<div class="fd-ok'+head[3]+'" role="status">'+ico(head[2])+'<h1>'+head[0]+'</h1><p>'+head[1]+'</p>'
    +'<div class="fd-oka">'+(q&&q.state==='fix'&&!q.id?'<button class="btn p" data-act="fdQEdit" data-a="'+esc(x.uid)+'">Sửa phiếu</button>':'')+(q&&q.state==='login'?'<a class="btn p" href="/login?next='+(SOLO?'/hien-truong':'/')+'">Đăng nhập lại</a>':'')
    +'<button class="btn p" data-act="fdNew" data-a="'+x.flow+'">'+ico('plus')+(x.flow==='dlv'?'Giao phiếu khác':'Lập phiếu mới')+'</button>'+(partner&&hasParty(x.flow)?'<button class="btn" data-act="fdAgain">Lập tiếp cho '+esc(partner)+'</button>':'')
    +(ok?'<a class="btn" href="#/doc/'+esc(ok.kind)+'/'+esc(ok.id)+'">Xem phiếu</a>':'')+'<button class="btn ghost" data-act="fdTab" data-a="mine">Phiếu của tôi</button></div></div>';
}

function vMine(){
  const name=me().name, from=addD(todayISO(),-30), F=window.DOC_FILES; if(F&&!F.ready()) F.loadSum();
  const rows=['receipts','outbounds','returns','disposals'].flatMap(k=>S.docs[k].filter(d=>(d.createdBy===name||(d.delivery&&d.delivery.byId===me().id))&&d.date>=from).map(d=>({k,d}))).sort((a,b)=>(b.d.createdAt||b.d.date)<(a.d.createdAt||a.d.date)?-1:1).slice(0,60);
  const s=st();
  return '<div class="fd-hero"><h1>Phiếu của tôi</h1><p>30 ngày gần nhất · '+rows.length+' phiếu</p></div>'+queueBox()+todoBox()
    +(rows.length?rows.map(({k,d})=>{ const p=k==='outbounds'?cus(d.customerId):sup(d.supplierId), gave=d._cut&&given(d), sp=gave?{field:[],office:[]}:splitMiss(k,d), edit=d.status==='DRAFT'&&d.fieldUser===me().id&&hasParty(flowOf(k,d)), open=s.open===k+'/'+d.id;
      return '<div class="fd-doc'+(open?' on':'')+'"><button class="fd-dh" data-act="fdDoc" data-a="'+k+'/'+d.id+'"><span><b>'+esc(d.no)+'</b> '+pill(d.status,d)+'<small>'+fd(d.date)+' · '+esc((p||{}).name||(d.outboundNo?'Trả từ '+d.outboundNo:d.batchNo?'Mẻ '+d.batchNo:d.reason||''))+' · '+fq(d.lines.reduce((t,l)=>t+(+l.qty||0),0))+'</small>'+(gave?'<small class="hint">Đã giao '+new Date(d.delivery.at).toLocaleString(LOC(),{hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit'})+(d.delivery.short?' · giao thiếu':'')+'</small>':'')+(sp.field.length?'<small class="failc">Bạn còn thiếu: '+sp.field.map(c=>F.label(c)).join(', ')+'</small>':'')+(sp.office.length?'<small class="hint">Văn phòng bổ sung: '+sp.office.map(c=>F.label(c)).join(', ')+'</small>':'')+'</span>'+ico('chev')+'</button>'
        +(open?'<div class="fd-dx"><div class="fd-dxa"><label class="btn sm">'+ico('camera')+'Bổ sung ảnh<input type="file" accept="image/*,application/pdf" multiple data-fdadd="'+k+'/'+d.id+'" hidden></label>'
          +'<select data-fdcat="'+k+'/'+d.id+'">'+opt(photosOf(gave?'dlv':flowOf(k,d),{got:d.collect?1:0}).map(x=>({v:x[0],l:x[1]})),s.cat&&s.cat[k+'/'+d.id])+'</select></div>'
          +(d.status==='DRAFT'&&S.settings.requireApproval&&can(CREATE_PERM[k])&&!d.todo?'<button class="btn sm p" data-act="fdSubmit" data-a="'+k+'/'+d.id+'">Gửi duyệt</button> ':'')
          +(edit?'<button class="btn sm'+(d.todo?' p':'')+'" data-act="fdEdit" data-a="'+k+'/'+d.id+'">'+(d.todo?'Bổ sung giá':'Sửa phiếu')+'</button> ':'')+(gave?'':'<a class="btn sm" href="#/doc/'+k+'/'+d.id+'">Mở phiếu đầy đủ</a>')+'</div>':'')+'</div>'; }).join(''):'<div class="panel fd-p"><div class="pb">'+empty('Chưa có phiếu nào','Phiếu bạn lập trong 30 ngày sẽ hiện ở đây.')+'</div></div>');
}

// Hồ sơ còn thiếu: phần hiện trường phải chụp và phần văn phòng bổ sung.
const FIELD_CATS=(k,d)=>photosOf(flowOf(k,d),{got:d.collect?1:0}).filter(x=>x[2]).map(x=>x[0]);
function splitMiss(k,d){ const F=window.DOC_FILES, m=(F&&F.ready()&&F.missing(k,d))||[], mine=FIELD_CATS(k,d); return {field:m.filter(c=>mine.includes(c)),office:m.filter(c=>!mine.includes(c))}; }

function vStockQ(){
  const s=st(), q=(s.q||'').trim().toLowerCase(), fold=x=>String(x||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').toLowerCase(), fq0=fold(q), t=todayISO();
  const ps=(s.qPid?prodList().filter(p=>p.id===s.qPid):prodList().filter(p=>!q||fold(p.name+' '+p.code+' '+(p.barcode||'')+' '+(p.altBarcode||'')).includes(fq0))).map(p=>({p,L:openL(p.id)})).filter(x=>x.L.length||q).slice(0,40);
  return '<div class="fd-hero"><h1>Tra tồn kho</h1><p>'+(INP()?'Tồn và hạn dùng từng LOT':'Tồn theo LOT, số ngày đã nhập')+(OFF_AT?'':'. Cập nhật lúc '+OFFL.when(DATA_AT))+'</p></div>'
    +'<div class="fd-search">'+ico('search')+'<input data-fdq="1" type="search" value="'+esc(s.q||'')+'" placeholder="Tìm sản phẩm…"></div>'+(window.SF_SCAN?'<div class="fd-scan"><button class="btn" data-act="scan">'+ico('scan')+'Quét mã để tra tồn</button></div>':'')
    +(ps.length?ps.map(({p,L})=>{ const tot=L.reduce((a,x)=>a+x.remaining,0);
      return '<div class="panel fd-p fd-stk"><div class="pb"><div class="fd-sh"><b>'+esc(p.name)+'</b><span>'+fq(tot)+' '+esc(p.unit)+'</span></div>'
        +(L.length?L.slice(0,6).map(x=>{ const w=wh(x.warehouseId)||{}, ex=x.expDate&&x.expDate<t, soon=x.expDate&&!ex&&x.expDate<=addD(t,+S.settings.expiryWarnDays||90);
          return '<div class="fd-lot"><span>'+esc(x.lot)+'<small>'+esc(w.code||'')+(x.location?' · '+esc(x.location):'')+'</small></span><span>'+fq(x.remaining)+'</span><span class="'+(ex?'failc':soon?'warnc':'hint')+'">'+(x.expDate?(ex?'Hết hạn ':'HSD ')+fd(x.expDate):daysBetween(x.receiptDate,t)+' ngày')+'</span></div>'; }).join('')+(L.length>6?'<small class="hint">… và '+(L.length-6)+' LOT khác</small>':''):'<small class="hint">Hết hàng</small>')+'</div></div>'; }).join(''):empty('Không tìm thấy sản phẩm'));
}
const addD=(iso,n)=>{ const d=new Date(iso+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); };

function vField(){
  const s=st(); let body;
  if(s.tab==='mine') body=vMine(); else if(s.tab==='stock') body=vStockQ(); else if(s.done) body=vDone(); else if(s.flow) body=vForm(); else body=vHome();
  const tabs=[['new','Nhập mới','plus'],['mine','Của tôi','log'],['stock','Tra tồn','box']];
  return '<div class="fd">'+OFFL.bar()+body+'</div><nav class="fd-tabs">'+tabs.map(([k,l,i])=>'<button class="'+(s.tab===k?'on':'')+'" data-act="fdTab" data-a="'+k+'">'+ico(i)+'<span>'+l+'</span></button>').join('')+'</nav>';
}

/* ---- Điều hướng ---- */
const _view=view;
view=function(r){ if(SOLO) return r[0]==='doc'?_view(r).replace(/<a href="#\/list\/[^"]*">[^<]*<\/a>/,'<a href="#/field">← Về màn hiện trường</a>'):vField();
  if(r[0]==='field') return vField(); if(fieldOnly()&&(!r[0]||r[0]==='dashboard')) return vField(); return _view(r); };
const _titleOf=titleOf;
titleOf=function(){ return ROUTE[0]==='field'||(SOLO&&ROUTE[0]!=='doc')||(fieldOnly()&&(!ROUTE[0]||ROUTE[0]==='dashboard'))?'Hiện trường':_titleOf(); };
const _after=typeof afterRender==='function'?afterRender:null;
afterRender=function(){ if(_after) _after.apply(this,arguments); document.body.classList.toggle('fd-on',!!document.querySelector('#page .fd')); };

/* ---- Nhập liệu ---- */
function setPath(k,v){ const f=st().f; if(!f) return; const p=k.split('.'); if(p[0]==='l'){ const l=f.lines[+p[1]]; if(l) l[p[2]]=v; } else f[p[0]]=v; }
document.addEventListener('input',e=>{ const t=e.target; if(!t||!t.dataset) return;
  if(t.dataset.fdq){ st().q=t.value; st().qPid=''; clearTimeout(vStockQ.t); vStockQ.t=setTimeout(()=>{ render(); const i=document.querySelector('[data-fdq]'); if(i){ i.focus(); i.setSelectionRange(i.value.length,i.value.length); } },250); return; }
  const k=t.dataset.fd; if(k===undefined||t.tagName==='SELECT') return;
  let v=t.value; if(t.classList.contains('fd-money')){ const n=int(v); v=n?String(n):''; const pos=t.value.length; t.value=n?fm(n):''; try{ t.setSelectionRange(t.value.length,t.value.length); }catch(_){} }
  setPath(k,v); keep(); });
// Gõ xong chạm thẳng vào nút hoặc ô khác: vẽ lại ngay lúc đó sẽ làm mất cú chạm, nên đợi chạm xong mới vẽ.
// Phím "Tiếp" trên bàn phím cũng vậy: đợi con trỏ sang ô mới, render() sẽ trả con trỏ về đúng ô đó.
let pressing=false, waiting=false;
function flushDraw(){ if(pressing||!waiting) return; waiting=false; if(document.querySelector('#page .fd')) render(); }
function renderSoon(){ waiting=true; setTimeout(flushDraw,0); }
function released(){ setTimeout(()=>{ pressing=false; flushDraw(); },0); }
document.addEventListener('mousedown',()=>{ pressing=true; },true);
for(const ev of ['mouseup','dragend','pointercancel']) document.addEventListener(ev,released,true);
window.addEventListener('blur',released);
document.addEventListener('change',e=>{ const t=e.target; if(!t||!t.dataset) return;
  if(t.dataset.fdph){ addPhotos(t.dataset.fdph,t.files); t.value=''; return; }
  if(t.dataset.fdadd){ upMore(t.dataset.fdadd,t.files); t.value=''; return; }
  if(t.dataset.fdcat){ const s=st(); s.cat=Object.assign({},s.cat,{[t.dataset.fdcat]:t.value}); return; }
  const k=t.dataset.fd; if(k===undefined) return;
  let v=t.value; if(t.classList.contains('fd-money')) v=String(int(v)||'');
  const s=st(), f=s.f, pm=/^l\.(\d+)\.pk$/.exec(k); if(pm&&f) setPack(f.lines[+pm[1]],v); else setPath(k,v);
  if(k==='docId'||k==='outboundId'){ pickDoc(s.flow,v); keep(); render(); return; }
  const m=/^l\.(\d+)\.(productId|mfgDate|pk|realLot)$/.exec(k);
  if(m&&f){ const l=f.lines[+m[1]];
    if(m[2]==='productId'){ if('lot' in l&&s.flow==='bad') l.lot=''; l.realLot=''; l.realExp=''; if(!convOf(l.productId)) l.pk=''; }
    if(m[2]==='realLot') l.realExp=lotExp(l.productId,String(v).trim());
    if(m[2]==='productId'&&hasParty(s.flow)&&!quick(s.flow,f)&&!int(l.price)){ const pr=lastPrice(s.flow,l.productId,f[s.flow==='sell'?'customerId':'supplierId']); if(pr) l.price=String(Math.round(pr*(packOf(l)||{f:1}).f)); }
    if(s.flow==='recv'&&l.mfgDate&&!l.expDate){ const n=+(prod(l.productId)||{}).shelfMonths; if(n>0){ const d=new Date(l.mfgDate+'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth()+n); l.expDate=d.toISOString().slice(0,10); } } }
  keep(); if(t.tagName==='SELECT'||t.dataset.rr||m||/\.(tare|qty|price)$/.test(k)||k==='warehouseId'||k==='got') renderSoon(); });
document.addEventListener('keydown',e=>{ const t=e.target; if(!t||!t.dataset||t.dataset.fdw===undefined) return; if(e.key==='Enter'){ e.preventDefault(); addWeigh(+t.dataset.fdw,t.value); } });
function addWeigh(i,v){ const f=st().f, l=f&&f.lines[i]; if(!l) return; const n=num(v); if(!(n>0)){ toast('Nhập số cân lớn hơn 0.',true); return; }
  l.weighs=(l.weighs||[]).concat(String(n)); keep(); render(); const x=document.querySelector('[data-fdw="'+i+'"]'); if(x) x.focus(); }

async function addPhotos(cat,files){
  const F=window.DOC_FILES; const L=PH[cat]=PH[cat]||[];
  const room=Math.max(0,3-L.length), list=[...files]; if(list.length>room) toast('Mỗi nhóm tối đa 3 ảnh.',true);
  for(const f0 of list.slice(0,room)){ try{ const f=F&&F.prep?await F.prep(f0):f0; if(f) L.push({pid:crypto.randomUUID(),file:f,url:/^image\//.test(f.type)?URL.createObjectURL(f):''}); }catch(e){ toast(e.message||String(e),true); } }
  keepPhotos(); render(); }
async function upMore(kid,files){ const [k,id]=kid.split('/'), s=st(), cat=(s.cat&&s.cat[kid])||PHOTO[flowOf(k,S.docs[k].find(x=>x.id===id)||{})][0][0], F=window.DOC_FILES, d=S.docs[k].find(x=>x.id===id)||{}, L=[];
  for(const f0 of [...files].slice(0,3)){ try{ const f=await F.prep(f0); if(f) L.push({cat,file:f}); }catch(e){ toast(e.message||String(e),true); } }
  if(!L.length) return; try{ await FDQ.add({type:'photo',kind:k,id,no:d.no,title:'Ảnh cho phiếu '+(d.no||'')},L); toast('Đã nhận '+L.length+' ảnh, đang gửi'); }catch(e){ console.error(e); toast('Máy không còn chỗ lưu ảnh.',true); } render(); }

/* ---- Gửi phiếu ---- */
const gotOf=(flow,f)=>int(f.got)>0&&f.pay&&f.pay!=='Công nợ'&&flow!=='recv'?{amount:int(f.got),method:f.pay}:undefined;
function toDoc(flow,f){
  if(flow==='dlv') return {id:f.docId,date:todayISO(),receiver:f.receiver,note:f.note||'',collect:gotOf(flow,f),fieldAt:new Date().toISOString(),lines:f.lines.map(l=>({lineNo:l.lineNo,qty:num(l.qty),realLot:String(l.realLot||'').trim(),realExp:l.realExp||''}))};
  const d={date:f.date,warehouseId:f.warehouseId,note:f.note||'',fieldNote:f.note||'',lines:[]};
  if(!hasParty(flow)){ d.lines=f.lines.filter(l=>l.productId&&lineQty(flow,l)>0).map(l=>({productId:l.productId,lot:l.lot||'',qty:lineQty(flow,l)})); d.fieldAt=new Date().toISOString();
    if(flow==='use') Object.assign(d,{batchNo:f.batchNo,receiver:f.receiver,note:['Mẻ '+f.batchNo,'Người nhận: '+f.receiver,f.note].filter(Boolean).join(' · ')});
    if(flow==='ret') Object.assign(d,{outboundId:f.outboundId,reason:f.reason}); if(flow==='bad') d.reason=f.reason;
    return d; }
  const site=quick(flow,f); d.payMethod=f.pay||''; d.collect=gotOf(flow,f);
  f.lines.forEach(l=>{ if(!l.productId) return; const q=lineQty(flow,l); const x={productId:l.productId,qty:q?String(q):'',price:!site&&int(l.price)?String(basePrice(l)):''};
    if(flow==='sell'){ x.realLot=String(l.realLot||'').trim(); x.realExp=x.realLot?l.realExp||'':''; }
    if(flow==='buy'){ x.weighs=(l.weighs||[]).map(num); x.tare=num(l.tare); x.lot=l.lot||''; x.location=l.location||''; x.mfgDate=''; x.expDate=''; }
    if(flow==='recv'){ x.lot=l.lot||''; x.location=l.location||''; x.mfgDate=l.mfgDate||''; x.expDate=l.expDate||''; }
    d.lines.push(x); });
  if(flow==='sell'){ d.customerId=f.customerId; d.outType='Sales'; d.refNo=''; if(f.pay&&f.pay!=='Công nợ') d.note=(d.note?d.note+' · ':'')+'Thu '+f.pay.toLowerCase()+(d.collect?' '+fm(d.collect.amount)+' đ':''); }
  else { d.supplierId=f.supplierId; d.invoiceNo=flow==='recv'?f.invoiceNo||'':''; d.invoiceDate=flow==='recv'?f.invoiceDate||'':''; d.deliverer=''; d.no='';
    if(flow==='recv') d.purchaseDoc='invoice';
    if(flow==='buy'){ const w=f.lines.filter(l=>l.productId&&(l.weighs||[]).length).map(l=>(prod(l.productId)||{}).name+': '+(l.weighs||[]).map(x=>fq(num(x))).join(' + ')+(num(l.tare)?' − bì '+fq(num(l.tare)):''));
      d.note=[f.note,w.length?'Cân: '+w.join('; '):'',f.pay?'Thanh toán: '+f.pay:''].filter(Boolean).join(' · '); d.payMethod=f.pay; } }
  // LOT để trống thì máy chủ tự sinh theo mã người bán và ngày.
  d.fieldAt=new Date().toISOString();
  return d;
}
function check(flow,f,send){
  const e=[], isSell=flow==='sell', photos=()=>{ if(send&&!f.editId) photosOf(flow,f).filter(x=>x[2]).forEach(([c,l])=>{ if(!(PH[c]||[]).length) e.push('Chụp ảnh: '+l+'.'); }); };
  const site=quick(flow,f), stale=(l,i,day)=>{ const lot=String(l.realLot||'').trim(), x=lot&&(l.realExp||lotExp(l.productId,lot)); if(x&&expired(x,day)) e.push('Dòng '+(i+1)+': LOT '+lot+' đã hết hạn '+fd(x)+', không giao.'); };
  if(flow==='dlv'){
    if(!f.docId) return ['Chọn hoặc quét phiếu cần giao.']; if(!String(f.receiver||'').trim()) e.push('Nhập tên người nhận hàng.');
    f.lines.forEach((l,i)=>{ if(String(l.qty).trim()===''||num(l.qty)<0||num(l.qty)>l.want+1e-9) e.push('Dòng '+(i+1)+': số lượng giao phải từ 0 đến '+fq(l.want)+'.'); else if(num(l.qty)>0) stale(l,i,todayISO()); });
    if(f.pay!=='Công nợ'&&!int(f.got)) e.push('Nhập số tiền đã thu, hoặc chọn Công nợ.'); photos(); return e; }
  if(!hasParty(flow)){
    if(!f.date) e.push('Chọn ngày.');
    if(flow==='ret'){ if(!f.outboundId) return ['Chọn hoặc quét phiếu xuất gốc.']; f.lines.forEach((l,i)=>{ if(num(l.qty)>l.left+1e-9) e.push('Dòng '+(i+1)+': chỉ còn trả được '+fq(l.left)+'.'); }); if(!f.lines.some(l=>num(l.qty)>0)) e.push('Nhập số lượng trả về.'); }
    else { if(!f.warehouseId) e.push('Chọn kho.'); const L=f.lines.filter(l=>l.productId); if(!L.length) e.push('Chọn ít nhất một sản phẩm.'); L.forEach(l=>{ const n='Dòng '+(f.lines.indexOf(l)+1)+': '; if(!(lineQty(flow,l)>0)) e.push(n+'số lượng phải lớn hơn 0.'); if(flow==='bad'&&!l.lot) e.push(n+'chọn LOT.'); }); }
    if(flow==='use'){ if(!String(f.batchNo||'').trim()) e.push('Nhập số mẻ.'); if(!String(f.receiver||'').trim()) e.push('Nhập người nhận.'); } else if(!String(f.reason||'').trim()) e.push('Chọn hoặc nhập lý do.');
    photos(); return e; }
  if(!(isSell?f.customerId:f.supplierId)) e.push(isSell?'Chọn khách hàng.':'Chọn nhà cung cấp / người bán.');
  if(!f.warehouseId) e.push('Chọn kho.'); if(!f.date) e.push('Chọn ngày.');
  const L=f.lines.filter(l=>l.productId); if(!L.length) e.push('Chọn ít nhất một sản phẩm.');
  L.forEach((l,i)=>{ if(!(lineQty(flow,l)>0)) e.push('Dòng '+(f.lines.indexOf(l)+1)+': '+(flow==='buy'?'chưa có lần cân nào (hoặc trừ bì lớn hơn tổng cân).':'số lượng phải lớn hơn 0.')); });
  if(isSell) f.lines.forEach((l,i)=>{ if(l.productId) stale(l,i,f.date); });
  if(isSell&&f.pay&&f.pay!=='Công nợ'&&!int(f.got)) e.push('Nhập số tiền đã thu, hoặc chọn Công nợ.');
  if(send){
    if(S.settings.requireLocation&&!isSell) L.forEach(l=>{ if(!l.location) e.push('Dòng '+(f.lines.indexOf(l)+1)+': chọn hoặc quét vị trí cất hàng.'); });
    if(!site&&!isSell) L.forEach(l=>{ if(!int(l.price)) e.push('Dòng '+(f.lines.indexOf(l)+1)+': nhập đơn giá, hoặc chọn cách nhập Tại hiện trường để bổ sung giá sau.'); });
    if(flow==='recv'){ if(!site&&!String(f.invoiceNo||'').trim()) e.push('Nhập số hóa đơn GTGT.'); L.forEach(l=>{ if(BIZ.needExp(prod(l.productId))&&!l.expDate) e.push((prod(l.productId)||{}).name+': nhập hạn dùng in trên bao bì.'); }); }
    photos();
  }
  return e;
}
// Nghi nhập trùng: cùng ngày, cùng người, cùng hàng và số lượng với phiếu đã có hoặc đang chờ gửi.
function twin(flow,f){ if(!hasParty(flow)||f.newParty&&f[pkOf(flow)]===NEWP) return ''; const pk=pkOf(flow), sig=ls=>ls.filter(l=>l.productId).map(l=>l.productId+':'+r3(+l.qty||0)).sort().join('|'), me1=sig(f.lines.map(l=>({productId:l.productId,qty:lineQty(flow,l)})));
  const hit=x=>x.date===f.date&&x[pk]===f[pk]&&sig(x.lines||[])===me1, d=S.docs[KIND[flow]].find(x=>x.status!=='CANCELLED'&&x.id!==f.editId&&hit(x)); if(d) return d.no;
  return FDQ.list().some(x=>x.type==='doc'&&x.flow===flow&&hit(x.doc))?'đang chờ gửi trên máy này':''; }
/* Gửi: đưa phiếu và ảnh vào hàng chờ trên máy (fieldq.js) rồi mới bỏ bản nháp. Hàng chờ tự gửi, tự thử lại; máy chủ cấp số phiếu. */
async function send(mode){
  const s=st(), flow=s.flow, f=s.f; if(!f||s.busy) return;
  const sendIt=mode==='send', e=check(flow,f,sendIt); s.msgs=e; if(e.length){ render(); document.getElementById('page').scrollTop=0; return; }
  const tw=twin(flow,f); if(tw&&!confirm('Nghi nhập trùng với phiếu '+tw+': cùng ngày, cùng người, cùng hàng và số lượng. Vẫn lưu thành phiếu mới?')) return;
  const site=sendIt&&quick(flow,f);
  s.busy=true; render();
  const np=f[pkOf(flow)]===NEWP?f.newParty:null, src=S.docs.outbounds.find(x=>x.id===(f.docId||f.outboundId)), who=np?np.name:flow==='dlv'?'Giao '+src.no:flow==='ret'?'Hàng trả '+src.no:flow==='bad'?'Hàng hỏng':flow==='use'?'Xuất xưởng, mẻ '+f.batchNo:((flow==='sell'?cus(f.customerId):sup(f.supplierId))||{}).name||'';
  const photos=f.editId?[]:photosOf(flow,f).flatMap(([c])=>(PH[c]||[]).map(x=>({pid:x.pid,cat:c,file:x.file})));
  let id;
  try{ id=await FDQ.add({type:'doc',flow,submit:sendIt&&!site,quick:site||undefined,edit:f.editId||undefined,base:f.base||undefined,doc:toDoc(flow,f),party:np,form:f,title:who,qty:r3(f.lines.reduce((t,l)=>t+lineQty(flow,l),0))},photos); }
  catch(x){ console.error(x); if(window.SF_LOG) SF_LOG(x,'field:queue'); s.busy=false; s.msgs=['Máy không còn chỗ lưu phiếu. Phiếu vẫn ở đây, hãy giải phóng bộ nhớ rồi bấm lại.']; render(); return; }
  clearPhotos();
  if(hasParty(flow)&&!f.editId) try{ localStorage.setItem(PK(),JSON.stringify({flow,day:todayISO(),date:f.date,warehouseId:f.warehouseId,party:np?'':f[pkOf(flow)]})); }catch(e){}
  s.done={flow,uid:id,sent:sendIt,quick:site,n:photos.length,again:{date:f.date,warehouseId:f.warehouseId,pay:f.pay,party:np?'':f[pkOf(flow)]}}; s.flow=null; s.f=null; s.busy=false; s.msgs=[]; keep(); render(); document.getElementById('page').scrollTop=0;
}
function clearPhotos(){ Object.keys(PH).forEach(c=>{ (PH[c]||[]).forEach(x=>x.url&&URL.revokeObjectURL(x.url)); delete PH[c]; }); FDQ.saveDraft({}).catch(e=>console.warn(e)); }
function keepPhotos(){ FDQ.saveDraft(PH).catch(e=>{ console.warn(e); toast('Máy không đủ chỗ giữ ảnh. Hãy gửi phiếu trước khi đóng ứng dụng.',true); }); }
async function takePhotos(L){ L.forEach(p=>{ (PH[p.cat]=PH[p.cat]||[]).push({pid:p.pid,file:p.file,url:/^image\//.test(p.file.type)?URL.createObjectURL(p.file):''}); }); }
// Mở lại phiếu máy chủ từ chối để sửa: trả nội dung và ảnh về form.
async function editQueued(id){ const s=st(), x=FDQ.list().find(z=>z.uid===id); if(!x||x.type!=='doc'||x.id) return;
  if(s.flow&&s.f&&s.f.lines.some(l=>l.productId)&&!confirm('Bỏ phiếu đang nhập dở để sửa phiếu này?')) return;
  const y=await FDQ.remove(id); if(!y){ toast('Phiếu đang được gửi, chờ một chút.',true); return; }
  clearPhotos(); takePhotos(y.photos.map(p=>({pid:p.pid,cat:p.cat,file:FDQ.unpack(p)}))); keepPhotos();
  s.done=null; s.tab='new'; s.flow=y.flow; s.f=y.form; s.msgs=y.err?[y.err]:[]; keep(); render(); }

/* ---- Trạng thái hàng chờ ---- */
const qState=x=>x.state==='fix'?['Cần sửa','bad']:x.state==='login'?['Cần đăng nhập lại','bad']:FDQ.sending()===x.uid?['Đang gửi…','warn']:['Chờ mạng, tự gửi','warn'];
function queueBox(){ const L=FDQ.list(); if(!L.length) return '';
  return '<div class="fd-q"><h2>Chưa gửi xong ('+L.length+')</h2><p>Phiếu và ảnh đang nằm trên máy này, có mạng là tự gửi. Đừng xóa dữ liệu trình duyệt.</p>'
    +L.map(x=>{ const [t,c]=qState(x);
      return '<div class="fd-qi"><div><b>'+esc(x.title||'Phiếu')+'</b><small>'+(x.type==='photo'?'Ảnh bổ sung':esc(fd(x.doc.date))+' · '+fq(x.qty||0))+(x.no?' · '+esc(x.no):'')+(x.photos.length?' · còn '+x.photos.length+' ảnh':'')+'</small>'+(x.err&&x.state!=='wait'?'<small class="failc">'+esc(x.err)+'</small>':'')+'</div><span class="pill '+c+'">'+t+'</span>'
        +'<div class="fd-qa">'+(x.state==='login'?'<a class="btn" href="/login?next='+(SOLO?'/hien-truong':'/')+'">Đăng nhập</a>':'<button class="btn" data-act="fdQRetry" data-a="'+esc(x.uid)+'">Gửi lại</button>')
        +(x.type==='doc'&&!x.id?'<button class="btn" data-act="fdQEdit" data-a="'+esc(x.uid)+'">Sửa</button>':'')+'<button class="btn ghost" data-act="fdQDel" data-a="'+esc(x.uid)+'">Bỏ</button></div></div>'; }).join('')+'</div>'; }
const acctKey=()=>((typeof TENANT!=='undefined'&&TENANT&&TENANT.code)||'')+'/'+(me().id||'');
let qT=0;
FDQ.on(()=>{ clearTimeout(qT); qT=setTimeout(()=>{ if(!document.querySelector('#page .fd')) return; const s=st(); if(UI.modal) return;
  if(s.tab==='new'&&!s.flow||s.tab==='mine') render(); },60); });
// Gửi xong thì lấy dữ liệu mới về, trừ khi còn thay đổi chưa lưu.
FDQ.onsent=()=>{ if(window.DOC_FILES) DOC_FILES.loadSum(); if(window.SF_NOTIFY) SF_NOTIFY.poll(); };
(function wait(){ if(typeof API_READY==='undefined'||!API_READY){ setTimeout(wait,300); return; }
  FDQ.init(acctKey()).then(async()=>{ const s=st(); if(s.flow&&s.f&&!Object.keys(PH).length){ const L=await FDQ.loadDraft(); if(L.length&&s.flow&&s.f){ takePhotos(L); if(document.querySelector('#page .fd')&&!UI.modal) render(); } } })
    .catch(e=>{ console.error(e); if(window.SF_LOG) SF_LOG(e,'field:idb'); }); })();

if(SOLO) ACT.logout=async()=>{ if(FDQ.list().length&&!confirm('Còn '+FDQ.list().length+' phiếu chưa gửi. Phiếu vẫn ở trên máy và chỉ gửi khi bạn đăng nhập lại đúng tài khoản này. Đăng xuất?')) return; await OFFL.logout(); }; // đăng nhập lại vẫn về đúng link này
Object.assign(ACT,{
  fdTab:d=>{ const s=st(); s.tab=d.a; if(d.a==='new') s.done=null; if(ROUTE[0]!=='field'&&!fieldOnly()) go('field'); else render(); },
  fdHome:()=>{ const s=st(); s.flow=null; s.msgs=[]; render(); },
  fdNew:d=>{ const s=st(); if(s.flow&&s.f&&s.flow!==d.a&&(s.f.lines||[]).some(l=>l.productId)&&!confirm('Bỏ phiếu đang nhập dở?')) return;
    s.done=null; s.tab='new'; if(s.flow!==d.a||!s.f||s.f.editId){ s.flow=d.a; s.f=blank(d.a); clearPhotos(); const L=mode()==='late'&&hasParty(d.a)&&lastSlip(d.a); if(L){ Object.assign(s.f,{date:L.date,kept:1}); if(actWh().some(w=>w.id===L.warehouseId)) s.f.warehouseId=L.warehouseId; if((d.a==='sell'?cus:sup)(L.party)) s.f[pkOf(d.a)]=L.party; } } s.msgs=[]; keep(); if(ROUTE[0]!=='field'&&!fieldOnly()) go('field'); else render(); },
  fdOpen:d=>{ const s=st(); s.done=null; s.flow=d.a; render(); },
  fdLAdd:()=>{ const s=st(); s.f.lines.push(blank(s.flow).lines[0]); keep(); render(); },
  fdLDel:d=>{ const s=st(); s.f.lines.splice(+d.a,1); keep(); render(); },
  fdWAdd:d=>{ const x=document.querySelector('[data-fdw="'+d.a+'"]'); addWeigh(+d.a,x?x.value:''); },
  fdWDel:d=>{ const l=st().f.lines[+d.a]; l.weighs.splice(+d.b,1); keep(); render(); },
  fdPhDel:d=>{ const L=PH[d.a]||[]; const x=L.splice(+d.b,1)[0]; if(x&&x.url) URL.revokeObjectURL(x.url); keepPhotos(); render(); },
  fdAgain:()=>{ const s=st(), a=s.done.again, fl=s.done.flow; clearPhotos(); s.done=null; s.flow=fl; s.f=Object.assign(blank(fl),{date:a.date,warehouseId:a.warehouseId,[pkOf(fl)]:a.party},a.pay?{pay:a.pay}:{}); s.msgs=[]; keep(); render(); },
  fdMode:d=>{ try{ localStorage.setItem(MK,d.a); }catch(e){} render(); },
  fdFresh:()=>{ const s=st(), n=blank(s.flow); Object.assign(s.f,{date:n.date,warehouseId:n.warehouseId,[pkOf(s.flow)]:'',kept:0}); keep(); render(); },
  fdPaper:d=>{ const s=st(); if(d.a==='next') s.paper=((s.paper||0)+1)%Object.values(PH).flat().filter(x=>x.url).length; else if(d.a==='big') s.paperBig=!s.paperBig; else s.paperOff=d.a==='off'; render(); },
  fdReason:d=>{ st().f.reason=d.a; keep(); render(); },
  fdEdit:d=>{ const [k,id]=d.a.split('/'), doc=S.docs[k].find(x=>x.id===id), s=st(); if(!doc||doc.status!=='DRAFT') return; if(s.flow&&s.f&&!s.f.editId&&s.f.lines.some(l=>l.productId)&&!confirm('Bỏ phiếu đang nhập dở?')) return;
    const x=docToForm(k,doc); clearPhotos(); s.done=null; s.tab='new'; s.flow=x.flow; s.f=x.f; s.msgs=[]; keep(); if(ROUTE[0]!=='field'&&!fieldOnly()) go('field'); else render(); },
  fdQRetry:d=>FDQ.retry(d.a),
  fdQEdit:d=>editQueued(d.a),
  fdQDel:async d=>{ const x=FDQ.list().find(z=>z.uid===d.a); if(!x) return; if(!confirm(x.id?'Bỏ '+x.photos.length+' ảnh chưa gửi? Phiếu '+(x.no||'')+' vẫn còn trên hệ thống.':'Bỏ hẳn phiếu này và ảnh kèm theo? Không lấy lại được.')) return; if(!(await FDQ.remove(d.a))) toast('Phiếu đang được gửi, chờ một chút.',true); },
  fdSend:d=>send(d.a),
  fdLink:async()=>{ try{ await navigator.clipboard.writeText(LINK); toast('Đã sao chép link'); }catch(e){ toast('Không sao chép được, hãy giữ vào link để chép.',true); } },
  fdDoc:d=>{ const s=st(); s.open=s.open===d.a?null:d.a; render(); },
  fdSubmit:d=>{ const [k,id]=d.a.split('/'), doc=S.docs[k].find(x=>x.id===id); if(!doc||doc.status!=='DRAFT') return; const ve=validateDoc(S,k,doc); if(ve.length){ toast(ve[0],true); return; }
    const r=changeStatus(S,k,doc,'SUBMITTED',{user:me().name}); if(!r.ok){ toast(r.messages[0],true); return; } aud('Gửi duyệt',doc.no,'Nháp','Chờ duyệt','Hiện trường'); toast('Đã gửi duyệt '+doc.no); commit(); },
  fdParty:()=>{ const s=st(), sell=s.flow==='sell', kinds=BIZ.withMember(sell?(INP()?BIZ.cusKinds():['Nội địa','Xuất khẩu']):(INP()?BIZ.supKinds():['Nhà vườn','Lái cá nhân','Hộ kinh doanh','Lái doanh nghiệp','Doanh nghiệp','Hợp tác xã']),sell);
    openModal({title:sell?'Thêm khách hàng':'Thêm người bán',html:'<div class="fg" style="grid-template-columns:1fr">'
      +'<div class="f"><label class="req">Họ tên / tên đơn vị</label><input id="fdpN" autocomplete="off"></div><div class="f"><label>Số điện thoại</label><input id="fdpP" inputmode="tel"></div>'
      +'<div class="f"><label>Loại</label><select id="fdpK">'+opt(kinds,kinds[0])+'</select></div>'
      +(sell?'':'<div class="f"><label>Số CCCD (người bán cá nhân)</label><input id="fdpI" inputmode="numeric"></div>')+'<div class="f"><label>Địa chỉ</label><input id="fdpA"></div></div>',
      actions:[{label:'Hủy',fn:closeModal},{label:'Thêm và chọn',cls:'p',fn:()=>{ const v=id=>((document.getElementById(id)||{}).value||'').trim(); const n=v('fdpN'); if(!n){ toast('Nhập họ tên.',true); return; }
        s.f.newParty={name:n,phone:v('fdpP'),kind:v('fdpK'),address:v('fdpA')}; if(!sell) s.f.newParty.idNo=v('fdpI'); s.f[pkOf(s.flow)]=NEWP; keep(); UI.modal=null; render(); }}]});
    setTimeout(()=>{ const i=document.getElementById('fdpN'); if(i) i.focus(); },50); },
  fdRole:d=>{ if(!isAdm()) return; const t=roleTpl().find(x=>x[0]===d.a); if(!t) return; const old=S.roles[t[0]];
    if(old){ const add=t[1].filter(p=>!old.perms.includes(p)); if(!add.length) return; const was=old.perms.join(', '); old.perms=old.perms.concat(add); aud('Thêm quyền cho vai trò',t[0],was,old.perms.join(', '),''); toast('Đã thêm quyền: '+add.map(p=>PERMS[p]||p).join(', ')); commit(); return; }
    S.roles[t[0]]={perms:t[1].slice(),desc:t[2]}; aud('Tạo vai trò',t[0],'',t[1].join(', '),''); toast('Đã tạo vai trò '+t[0]); commit(); },
});
/* ---- Phần văn phòng thấy trên phiếu: ai giao, giao thiếu gì, LOT thật, tiền thu tại chỗ ---- */
const realOf=(d,l,i)=>l.realLot||((((d.delivery||{}).lines||[]).find(x=>x.lineNo===(l.lineNo||i+1))||{}).realLot)||'';
function lotNote(d,l,i){ const lot=realOf(d,l,i); if(!lot||!l.productId) return ''; const ln=l.lineNo||i+1;
  const F=d.status==='POSTED'?[...new Set(allAllocs(S).filter(a=>a.outboundId===d.id&&a.lineNo===ln).map(a=>a.lot))]:fifoLots(l.productId,d.warehouseId,+l.qty), odd=F.length&&!F.includes(lot);
  return '<div class="'+(odd?'failc':'')+'" style="margin-top:4px">LOT thật đã giao: <b>'+esc(lot)+'</b>'+(odd?'. Khác LOT phần mềm lấy ('+esc(F.join(', '))+'), cần đối chiếu kho.':' (khớp)')+'</div>'; }
window.FIELD_DOC={lotNote};
const _vDocF=vDoc;
vDoc=function(kind,key){ const html=_vDocF(kind,key), d=ED&&ED.doc; if(!d||ED.isNew||!((d.delivery&&d.delivery.at)||d.collect||d.todo||d.batchNo)) return html; const g=d.delivery, c=d.collect, R=[];
  if(d.todo&&d.status==='DRAFT') R.push('<b>Phiếu nhập nhanh tại hiện trường</b>, '+esc(d.fieldBy||'')+' sẽ bổ sung giá'+(INP()?', hóa đơn':'')+'. Văn phòng cũng có thể điền luôn tại đây.');
  if(d.batchNo) R.push('Xuất cho xưởng: mẻ <b>'+esc(d.batchNo)+'</b>, người nhận <b>'+esc(d.receiver||'')+'</b>.');
  if(g&&g.at){ R.push('<b>'+esc(g.by)+'</b> đã giao lúc '+new Date(g.at).toLocaleString(LOC())+(g.receiver?', người nhận <b>'+esc(g.receiver)+'</b>':'')+(g.note?'. '+esc(g.note):'')+'.');
    (g.lines||[]).forEach(x=>{ const l=d.lines.find((y,i)=>(y.lineNo||i+1)===x.lineNo); if(l&&x.qty<+l.qty) R.push('<span class="failc">Giao thiếu: '+esc((prod(l.productId)||{}).name||'')+' giao '+fq(x.qty)+' trên '+fq(l.qty)+' '+esc(unitOf(l.productId))+'.</span> '+(d.status==='POSTED'?'Phiếu đã ghi sổ: lập phiếu hoàn cho phần thiếu.':'Sửa số lượng trước khi ghi sổ.')); }); }
  if(c&&+c.amount) R.push((kind==='receipts'?'Đã trả tại chỗ ':'Đã thu tại chỗ ')+'<b>'+fm(c.amount)+' đ</b> ('+esc(c.method||'')+', '+esc(c.by||'')+'). '+(!window.COLLECT||!SCOPE.pay?'':COLLECT.settled(d.id)?'Kế toán đã xử lý.':COLLECT.btns(d)));
  return html.replace('<div class="panel">','<div class="panel fd-info"><div class="ph"><h2>Hiện trường</h2></div><div class="pb"><ul style="margin:0;padding-left:18px;line-height:1.7">'+R.map(x=>'<li>'+x+'</li>').join('')+'</ul></div></div><div class="panel mt">'); };

/* ---- Quét mã vạch (public/app/scan.js gọi vào) ---- */
function scanBar(flow){ return window.SF_SCAN?'<div class="fd-scan"><button class="btn" data-act="scan">'+ico('scan')+(flow==='buy'?'Quét mã chọn sản phẩm':'Quét mã vạch thêm hàng')+'</button></div>':''; }
function scanTarget(){ if(ROUTE[0]!=='field'&&!(fieldOnly()&&(!ROUTE[0]||ROUTE[0]==='dashboard'))) return ''; const s=st();
  if(s.tab==='stock') return 'stock'; if(s.tab==='new'&&!s.done&&s.flow&&s.f&&flows().some(x=>x[0]===s.flow)) return 'form'; return ''; }
function scanApply(r,mult){
  const s=st(), f=s.f, flow=s.flow; if(!f) return {ok:false,msg:'Chưa mở phiếu.'};
  if(r&&r.type==='doc'&&(flow==='dlv'||flow==='ret')){ const L=flow==='dlv'?S.docs.outbounds.filter(canGive):canReturn();
    if(r.kind!=='outbounds'||!L.some(x=>x.id===r.doc.id)) return {ok:false,msg:'Phiếu '+r.doc.no+(flow==='dlv'?(given(r.doc)?' đã được xác nhận giao.':queued('dlv',r.doc.id)?' đã giao, đang chờ mạng để gửi.':' không có trong danh sách chờ giao.'):' chưa ghi sổ hoặc không phải phiếu bán.')};
    pickDoc(flow,r.doc.id); keep(); render(); return {ok:true,msg:'Phiếu '+r.doc.no,sub:(cus(r.doc.customerId)||{}).name||'',close:0}; }
  if((flow==='dlv'&&!f.docId)||(flow==='ret'&&!f.outboundId)) return {ok:false,msg:'Quét hoặc chọn số phiếu trước.'};
  if(r&&r.type==='location'&&(flow==='buy'||flow==='recv')){
    if(r.loc.warehouseId&&r.loc.warehouseId!==f.warehouseId) return {ok:false,msg:'Vị trí '+r.loc.code+' thuộc kho '+wName(r.loc.warehouseId)+', không phải kho nhận.'}; if(r.loc.status&&r.loc.status!=='Active') return {ok:false,msg:'Vị trí '+r.loc.code+' đang ngừng dùng.'};
    f.loc=r.loc.code; let n=0; f.lines.forEach(l=>{ if(l.productId&&!l.location){ l.location=f.loc; n++; } }); keep(); render(); return {ok:true,msg:'Vị trí '+r.loc.code,sub:'Hàng quét tiếp theo cất vào vị trí này'+(n?'; đã gán cho '+n+' dòng.':'.'),short:'Vị trí '+r.loc.code}; }
  if(!r||(r.type!=='product'&&r.type!=='lot')) return {ok:false,unknown:!!r&&r.type==='none',msg:r?(r.type==='location'?'Đây là mã vị trí kho, phiếu hiện trường không dùng.':r.type==='doc'?'Đây là số phiếu '+r.doc.no+'.':'Không tìm thấy mã '+r.code):'Mã trống.'};
  const p=r.p; if(p.status!=='Active') return {ok:false,msg:p.name+' đang ngừng dùng.'};
  const units=(r.count>0?r.count:1)*(mult>0?mult:1), add=r3(units*r.factor), lot=flow==='recv'?(r.lot||''):'';
  if(flow!=='buy'&&flow!=='recv'){
    const real=r.lot||'', exp=r.exp||(real&&lotExp(p.id,real)), day=flow==='dlv'?todayISO():f.date;
    if(isOut(flow)&&expired(exp,day)) return {ok:false,msg:'HẾT HẠN '+fd(exp)+'. Không giao lô này.',sub:p.name+(real?' · LOT '+real:'')+'. Để riêng và báo kho.'};
    if(flow==='dlv'||flow==='ret'){ const same=f.lines.filter(l=>l.productId===p.id), l=same.find(x=>real&&(flow==='ret'?x.lot===real:x.realLot===real))||(flow==='ret'&&real?null:same[0]);
      if(!l) return {ok:false,msg:p.name+(real?' LOT '+real:'')+' không có trong phiếu '+(flow==='dlv'?'giao.':'xuất gốc.')};
      if(flow==='dlv'){ if(real){ l.realLot=real; l.realExp=exp||''; } keep(); render(); const d=S.docs.outbounds.find(x=>x.id===f.docId), F=fifoLots(p.id,d.warehouseId,num(l.qty)), odd=real&&F.length&&!F.includes(real); return {ok:true,warn:odd,msg:'Đúng hàng: '+p.name,sub:(real?'LOT '+real+(exp?', HSD '+fd(exp):''):'')+(odd?'. Khác LOT phần mềm chọn ('+F.join(', ')+').':''),short:p.name}; }
      l.qty=String(r6(num(l.qty)+add)); keep(); render(); const over=num(l.qty)>l.left+1e-9; return {ok:true,warn:over,msg:'+'+fq(add)+' '+p.unit+' · '+p.name,sub:'LOT '+l.lot+': '+fq(num(l.qty))+(over?'. Vượt số đã giao ('+fq(l.left)+').':''),short:'+'+fq(add)+' '+p.name}; }
    r.real=flow==='sell'?real:''; r.realExp=exp||''; if(flow==='bad') r.badLot=real; }
  let i=-1; for(let j=f.lines.length-1;j>=0;j--){ const l=f.lines[j]; if(l.productId===p.id&&(!lot||!l.lot||l.lot===lot)&&(!r.real||!l.realLot||l.realLot===r.real)&&(!r.badLot||!l.lot||l.lot===r.badLot)&&(!f.loc||!l.location||l.location===f.loc)){ i=j; break; } }
  if(i<0){ i=f.lines.findIndex(l=>!l.productId); if(i<0){ f.lines.push(blank(flow).lines[0]); i=f.lines.length-1; } const l=f.lines[i]; l.productId=p.id; if(flow!=='buy'&&r.via==='pack'&&convOf(p.id)) l.pk='1';
    if(hasParty(flow)&&!quick(flow,f)&&!int(l.price)){ const pr=lastPrice(flow,p.id,f[flow==='sell'?'customerId':'supplierId']); if(pr) l.price=String(Math.round(pr*(packOf(l)||{f:1}).f)); } }
  const l=f.lines[i]; if(r.real){ l.realLot=r.real; l.realExp=r.realExp; } if(r.badLot) l.lot=r.badLot; if(f.loc&&!l.location&&(flow==='buy'||flow==='recv')) l.location=f.loc;
  if(flow==='recv'){ if(lot&&!l.lot) l.lot=lot; if(r.mfg&&!l.mfgDate) l.mfgDate=r.mfg; if(r.exp&&!l.expDate) l.expDate=r.exp;
    if(l.mfgDate&&!l.expDate&&+p.shelfMonths>0){ const d=new Date(l.mfgDate+'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth()+ +p.shelfMonths); l.expDate=d.toISOString().slice(0,10); } }
  keep(); 
  if(flow==='buy'){ render(); return {ok:true,msg:'Dòng '+(i+1)+': '+p.name,sub:'Nhập số cân cho dòng này.',short:p.name,close:0}; }
  const pc=packOf(l); if(pc&&add%pc.f) setPack(l,''); const pk1=packOf(l); l.qty=String(pk1?r6(num(l.qty)+add/pk1.f):r3(num(l.qty)+add)); keep(); render(); const now=lineQty(flow,l);
  let warn=''; if(r.real){ const F=fifoLots(p.id,f.warehouseId,now); if(F.length&&!F.includes(r.real)) warn='LOT '+r.real+' khác LOT phần mềm chọn ('+F.join(', ')+'). '; }
  if(flow==='sell'||flow==='use'){ const av=availQty(p.id,f.warehouseId); if(now>av+1e-9) warn+='Vượt tồn khả dụng (còn '+fq(av)+' '+p.unit+').'; }
  return {ok:true,warn:!!warn,msg:'+'+fq(units)+' '+(r.unit||p.unit)+(r.factor!==1?' (= '+fq(add)+' '+p.unit+')':'')+' · '+p.name,sub:'Dòng '+(i+1)+(l.lot?' · LOT '+l.lot:'')+(l.realLot?' · LOT '+l.realLot:'')+(l.location?' · '+l.location:'')+': '+fq(now)+' '+p.unit+(warn?'. '+warn:''),short:'+'+fq(units)+' '+(r.unit||p.unit)+' '+p.name};
}
function scanFind(r,code){ const s=st(); if(r&&r.p){ s.q=r.p.name; s.qPid=r.p.id; } else { s.q=code; s.qPid=''; } render(); }
Object.assign(window.SF_FIELD,{scanTarget,scanApply,scanFind,scanMult:()=>!['buy','dlv'].includes(st().flow),splitMiss,fifoLots});

})();
