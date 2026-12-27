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
  return F.filter(f=>can(f[4]));
}
const STEPS={
  fresh:['Cân hàng tại vườn, ghi từng lần cân','Chụp phiếu cân, CCCD người bán, biên bản','Gửi về văn phòng','Thủ kho nhận hàng, kế toán duyệt, ghi sổ, thanh toán'],
  input:['Nhận đơn của đại lý, nông dân','Kiểm tồn, hạn dùng trước khi giao','Giao hàng, chụp phiếu giao có chữ ký','Gửi về: kế toán xuất hóa đơn, ghi sổ, theo dõi công nợ'],
  fmcg:['Nhận đơn của cửa hàng, đại lý','Quét mã, kiểm tồn và hạn dùng','Giao hàng, chụp phiếu giao có chữ ký','Gửi về: kế toán xuất hóa đơn, ghi sổ, theo dõi công nợ'],
};
const PHOTO={
  buy:[['photo','Ảnh phiếu cân, lô hàng',1],['delivery','Biên bản giao nhận, CCCD người bán',1],['contract','Giấy bán hàng / hợp đồng',0]],
  recv:[['invoice','Hóa đơn GTGT',1],['delivery','Phiếu giao hàng',1],['photo','Ảnh nhãn, lô hàng',0],['cert','CO/CQ, giấy hợp quy',0]],
  sell:[['delivery','Phiếu giao hàng có chữ ký khách',1],['photo','Ảnh hàng giao',0]],
};
const KIND={buy:'receipts',recv:'receipts',sell:'outbounds'};

/* ---- Bản nháp trên máy ---- */
const LK=()=>'sf.fd.'+((typeof TENANT!=='undefined'&&TENANT&&TENANT.code)||'')+'.'+(me().id||'');
const PH={}; // ảnh chờ gửi: PH[cat] = [{file,url}]
function st(){ if(!UI.fd){ let v=null; try{ v=JSON.parse(localStorage.getItem(LK())||'null'); }catch(e){} UI.fd=Object.assign({tab:'new',flow:null,f:null,done:null},v||{}); } return UI.fd; }
function keep(){ const s=st(); try{ if(s.flow&&s.f) localStorage.setItem(LK(),JSON.stringify({flow:s.flow,f:s.f,tab:'new'})); else localStorage.removeItem(LK()); }catch(e){} }
const actWh=()=>S.warehouses.filter(w=>w.status==='Active');
function blank(flow){
  const w=(actWh()[0]||{}).id||'', l={productId:'',qty:'',price:''};
  if(flow==='buy') return {date:todayISO(),warehouseId:w,supplierId:'',pay:'Tiền mặt',note:'',lines:[Object.assign({},l,{weighs:[],tare:''})]};
  if(flow==='recv') return {date:todayISO(),warehouseId:w,supplierId:'',invoiceNo:'',invoiceDate:todayISO(),note:'',lines:[Object.assign({},l,{lot:'',mfgDate:'',expDate:''})]};
  return {date:todayISO(),warehouseId:w,customerId:'',pay:'Công nợ',note:'',lines:[l]};
}
const NEWP='__moi', pkOf=flow=>flow==='sell'?'customerId':'supplierId'; // NEWP: người bán, khách vừa thêm tại chỗ, máy chủ tạo hồ sơ khi nhận phiếu
const lineQty=(flow,l)=>flow==='buy'?Math.max(0,r3((l.weighs||[]).reduce((s,x)=>s+num(x),0)-num(l.tare))):num(l.qty);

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
  return '<div class="fd-hero"><h1>Nhập liệu hiện trường</h1><p>'+esc(BIZ?BIZ.label():'')+'</p></div>'+queueBox()+draft+(window.SF_PUSH?SF_PUSH.card():'')
    +(F.length?'<div class="fd-tiles">'+F.map(([k,t,d,ic])=>'<button class="fd-tile" data-act="fdNew" data-a="'+k+'"><i>'+ico(ic)+'</i><span><b>'+esc(t)+'</b><small>'+esc(d)+'</small></span></button>').join('')+'</div>'
      :'<div class="alert warn">Tài khoản chưa được cấp quyền tạo phiếu nhập hoặc phiếu xuất. Nhờ quản trị viên cấp quyền.</div>')
    +'<div class="panel fd-p"><div class="ph"><h2>Quy trình '+(mode!=='fresh'?'bán hàng, nhận hàng':'thu mua')+'</h2></div><div class="pb">'+steps+'</div></div>'
    +(isAdm()?adminBox():'');
}
function adminBox(){
  const rs=roleTpl(), have=rs.filter(r=>S.roles[r[0]]);
  return '<div class="panel fd-p"><div class="ph"><h2>Dành cho quản trị viên</h2></div><div class="pb"><div class="fd-role" style="border-top:0"><span><b>Link riêng cho nhân viên thực địa</b><small>Gửi link này để nhân viên mở trên điện thoại: chỉ có màn nhập liệu, không có menu văn phòng.</small><a href="/hien-truong" target="_blank" rel="noopener">'+esc(LINK)+'</a></span><button class="btn sm p" data-act="fdLink">Sao chép</button></div><p class="hint" style="margin:0 0 10px">Tạo vai trò mẫu cho nhân viên hiện trường, sau đó vào Nhân sự & tài khoản để tạo tài khoản và gán vai trò. Nhân viên đăng nhập trên điện thoại sẽ vào thẳng màn này.</p>'
    +rs.map(([n,ps,d])=>'<div class="fd-role"><span><b>'+esc(n)+'</b><small>'+esc(d)+' · Quyền: '+ps.map(p=>PERMS[p]||p).join(', ')+'</small></span>'+(S.roles[n]?'<span class="pill ok">Đã có</span>':'<button class="btn sm p" data-act="fdRole" data-a="'+esc(n)+'">Tạo vai trò</button>')+'</div>').join('')
    +(have.length?'<p style="margin:10px 0 0"><a class="btn sm" href="/admin/accounts">'+ico('users')+'Mở Nhân sự & tài khoản</a></p>':'')+'</div></div>';
}
function roleTpl(){
  return INP()?[['Bán hàng hiện trường',['field','create_outbound'],'Nhân viên bán hàng, giao hàng cho '+(FM()?'cửa hàng, đại lý':'đại lý, nông dân')],['Thủ kho hiện trường',['field','create_receipt'],'Nhận hàng nhập kho tại kho, cửa hàng']]
    :[['Thu mua hiện trường',['field','create_receipt'],'Nhân viên cân hàng, thu mua tại vườn'],['Giao hàng hiện trường',['field','create_outbound'],'Nhân viên xuất hàng, giao cho khách']];
}

function vForm(){
  const s=st(), flow=s.flow, f=s.f, F=flows().find(x=>x[0]===flow); if(!F||!f) { s.flow=null; s.f=null; keep(); return vHome(); }
  const isSell=flow==='sell', parts=isSell?S.customers:S.suppliers, pk=isSell?'customerId':'supplierId';
  const pOpts=parts.filter(x=>x.status==='Active'||x.id===f[pk]).map(x=>({v:x.id,l:x.name+(x.phone?' · '+x.phone:'')})); if(f.newParty) pOpts.unshift({v:NEWP,l:f.newParty.name+(f.newParty.phone?' · '+f.newParty.phone:'')+' (mới)'});
  const whO=actWh().map(w=>({v:w.id,l:w.code+' – '+w.name}));
  const P=prodList().map(p=>({v:p.id,l:p.name+' ('+p.unit+')'}));
  let tot=0, tq=0;
  const lines=f.lines.map((l,i)=>{ const q=lineQty(flow,l), amt=q*int(l.price); tot+=amt; tq+=q; const u=unitOf(l.productId);
    let body=fld('Sản phẩm',sel('l.'+i+'.productId',P,l.productId,'— chọn sản phẩm —',' data-rr="1"'),1,'w2');
    if(flow==='buy'){
      body+='<div class="fd-f w2"><span>Các lần cân ('+(u||'kg')+') <em>*</em></span><div class="fd-wl">'+(l.weighs||[]).map((w,j)=>'<span class="fd-w">'+fq(num(w))+'<button data-act="fdWDel" data-a="'+i+'" data-b="'+j+'" aria-label="Xóa lần cân">'+ico('x')+'</button></span>').join('')
        +'</div><div class="fd-wadd"><input data-fdw="'+i+'" inputmode="decimal" placeholder="Nhập số cân rồi bấm Enter / +" autocomplete="off"><button class="btn p" data-act="fdWAdd" data-a="'+i+'" aria-label="Thêm lần cân">'+ico('plus')+'</button></div>'
        +'<small class="hint">'+(l.weighs||[]).length+' lần cân · tổng '+fq(r3((l.weighs||[]).reduce((s,x)=>s+num(x),0)))+'</small></div>'
        +fld('Trừ bì, tạp chất ('+(u||'kg')+')',inp('l.'+i+'.tare',l.tare,{im:'decimal',ph:'0'}))
        +'<div class="fd-f"><span>Khối lượng tính tiền</span><b class="fd-big">'+fq(q)+' '+esc(u||'kg')+'</b></div>';
    } else {
      body+=fld('Số lượng'+(u?' ('+u+')':''),inp('l.'+i+'.qty',l.qty,{im:'decimal',ph:'0'}),1);
    }
    body+=fld('Đơn giá (đ/'+(u||'đv')+')',inp('l.'+i+'.price',l.price?fm(int(l.price)):'',{im:'numeric',ph:'0',cls:'fd-money'}))+'<div class="fd-f"><span>Thành tiền</span><b class="fd-big">'+fm(amt)+' đ</b></div>';
    if(flow==='recv') body+=fld('Số LOT',inp('l.'+i+'.lot',l.lot,{ph:'Để trống thì tự sinh'}))+fld('Ngày sản xuất',inp('l.'+i+'.mfgDate',l.mfgDate,{type:'date'}))+fld('Hạn dùng',inp('l.'+i+'.expDate',l.expDate,{type:'date'}),BIZ.needExp(prod(l.productId)));
    if(isSell&&l.productId){ const av=availQty(l.productId,f.warehouseId), L=openL(l.productId,f.warehouseId), t=todayISO();
      const exp=L.filter(x=>x.expDate&&x.expDate<t), first=L[0];
      body+='<div class="fd-f w2"><div class="fd-av'+(q>av?' bad':'')+'">Tồn khả dụng: <b>'+fq(av)+' '+esc(u)+'</b>'+(first?' · LOT xuất trước: '+esc(first.lot)+(first.expDate?' (HSD '+fd(first.expDate)+')':''):'')+(q>av?'<br>Vượt tồn, phiếu sẽ không ghi sổ được.':'')
        +(exp.length?'<br><b>Có '+exp.length+' LOT đã hết hạn trong kho.</b> Báo kho tách riêng, không giao cho khách.':'')+'</div></div>'; }
    return '<div class="fd-line"><div class="fd-lh"><b>Dòng '+(i+1)+'</b>'+(f.lines.length>1?'<button class="btn sm ghost" data-act="fdLDel" data-a="'+i+'">'+ico('trash')+'Bỏ dòng</button>':'')+'</div><div class="fd-g">'+body+'</div></div>'; }).join('');
  const head='<div class="fd-g">'
    +fld(isSell?'Khách hàng':'Nhà cung cấp / người bán','<div class="fd-pick">'+sel(pk,pOpts,f[pk],isSell?'— chọn khách hàng —':'— chọn người bán —')+(can('master')||can('field')?'<button class="btn" data-act="fdParty" aria-label="Thêm mới">'+ico('plus')+'</button>':'')+'</div>',1,'w2')
    +fld(isSell?'Kho xuất':'Kho nhận',sel('warehouseId',whO,f.warehouseId,'— chọn kho —',' data-rr="1"'),1)+fld('Ngày',inp('date',f.date,{type:'date'}),1)
    +(flow==='recv'?fld('Số hóa đơn GTGT',inp('invoiceNo',f.invoiceNo,{ph:'VD: 0001234'}),1)+fld('Ngày hóa đơn',inp('invoiceDate',f.invoiceDate,{type:'date'})):'')
    +(flow!=='recv'?fld(flow==='buy'?'Thanh toán':'Hình thức thu',sel('pay',flow==='buy'?['Tiền mặt','Chuyển khoản','Công nợ']:['Công nợ','Tiền mặt','Chuyển khoản'],f.pay)):'')
    +'</div>';
  const photos=PHOTO[flow].map(([c,l,req])=>{ const L=PH[c]||[];
    return '<div class="fd-ph"><div class="fd-phh"><span>'+esc(l)+(req?' <em>bắt buộc</em>':'')+'</span><label class="btn sm">'+ico('camera')+'Chụp / chọn<input type="file" accept="image/*,application/pdf" multiple data-fdph="'+c+'" hidden></label></div>'
      +(L.length?'<div class="fd-thumbs">'+L.map((x,j)=>'<span class="fd-th">'+(x.url?'<img src="'+x.url+'" alt="">':'<i>PDF</i>')+'<button data-act="fdPhDel" data-a="'+c+'" data-b="'+j+'" aria-label="Bỏ ảnh">'+ico('x')+'</button></span>').join('')+'</div>':'')+'</div>'; }).join('');
  const msgs=s.msgs&&s.msgs.length?'<div class="alert bad" role="alert"><ul>'+s.msgs.map(m=>'<li>'+esc(m)+'</li>').join('')+'</ul></div>':'';
  return '<div class="fd-top"><button class="btn ghost" data-act="fdHome">'+ico('back')+'Quay lại</button><h1>'+esc(F[1])+'</h1></div>'+msgs
    +'<div class="panel fd-p"><div class="pb">'+head+'</div></div>'
    +'<div class="panel fd-p"><div class="ph"><h2>Hàng hóa</h2></div><div class="pb">'+scanBar(flow)+lines+'<button class="btn fd-addl" data-act="fdLAdd">'+ico('plus')+'Thêm dòng hàng</button></div></div>'
    +'<div class="panel fd-p"><div class="ph"><h2>Ảnh chứng từ</h2><span class="hint">Ảnh tự nén, tải lên khi gửi</span></div><div class="pb">'+photos+'</div></div>'
    +'<div class="panel fd-p"><div class="pb">'+fld('Ghi chú',inp('note',f.note,{ph:'Biển số xe, người giao, ghi chú khác…'}),0,'w2')+'</div></div>'
    +'<div class="fd-bar"><div><small>'+fq(r3(tq))+' · '+f.lines.filter(l=>l.productId).length+' mặt hàng</small><b>'+fm(tot)+' đ</b></div>'
    +'<button class="btn" data-act="fdSend" data-a="draft"'+(s.busy?' disabled':'')+'>Lưu nháp</button><button class="btn p" data-act="fdSend" data-a="send"'+(s.busy?' disabled':'')+'>'+(s.busy?'Đang gửi…':'Gửi về')+'</button></div>';
}

function vDone(){
  const s=st(), x=s.done, q=FDQ.list().find(z=>z.uid===x.uid), ok=FDQ.sent(x.uid), a=x.again||{};
  const partner=a.party?((x.flow==='sell'?cus(a.party):sup(a.party))||{}).name:'';
  const head=ok?[ok.warn?'Đã lưu nháp':x.sent?'Đã gửi về văn phòng':'Đã lưu nháp','Phiếu <b>'+esc(ok.no)+'</b>'+(ok.up?' · '+ok.up+' ảnh đã tải lên':'')+(ok.warn?'<br><span class="failc">'+esc(ok.warn)+'</span>':''),'check','']
    :q&&q.state!=='wait'?['Chưa gửi được',esc(q.err),'x',' bad']
    :q&&FDQ.sending()===x.uid?['Đang gửi…',(q.no?'Phiếu <b>'+esc(q.no)+'</b> · ':'')+(q.photos.length?'còn '+q.photos.length+' ảnh':'')+'<br>Bạn lập phiếu tiếp được ngay.','log',' wait']
    :q?['Đã giữ trên máy, chờ mạng','Phiếu và '+q.photos.length+' ảnh sẽ tự gửi khi có mạng. Bạn lập phiếu tiếp hoặc đóng ứng dụng đều được.','log',' wait']
    :['Đã xử lý','Xem trong Phiếu của tôi.','check',''];
  return '<div class="fd-ok'+head[3]+'" role="status">'+ico(head[2])+'<h1>'+head[0]+'</h1><p>'+head[1]+'</p>'
    +'<div class="fd-oka">'+(q&&q.state==='fix'&&!q.id?'<button class="btn p" data-act="fdQEdit" data-a="'+esc(x.uid)+'">Sửa phiếu</button>':'')+(q&&q.state==='login'?'<a class="btn p" href="/login?next='+(SOLO?'/hien-truong':'/')+'">Đăng nhập lại</a>':'')
    +'<button class="btn p" data-act="fdNew" data-a="'+x.flow+'">'+ico('plus')+'Lập phiếu mới</button>'+(partner?'<button class="btn" data-act="fdAgain">Lập tiếp cho '+esc(partner)+'</button>':'')
    +(ok?'<a class="btn" href="#/doc/'+esc(ok.kind)+'/'+esc(ok.id)+'">Xem phiếu</a>':'')+'<button class="btn ghost" data-act="fdTab" data-a="mine">Phiếu của tôi</button></div></div>';
}

function vMine(){
  const name=me().name, from=addD(todayISO(),-30), F=window.DOC_FILES; if(F&&!F.ready()) F.loadSum();
  const rows=['receipts','outbounds'].flatMap(k=>S.docs[k].filter(d=>d.createdBy===name&&d.date>=from).map(d=>({k,d}))).sort((a,b)=>(b.d.createdAt||b.d.date)<(a.d.createdAt||a.d.date)?-1:1).slice(0,60);
  const s=st();
  return '<div class="fd-hero"><h1>Phiếu của tôi</h1><p>30 ngày gần nhất · '+rows.length+' phiếu</p></div>'+queueBox()
    +(rows.length?rows.map(({k,d})=>{ const p=k==='outbounds'?cus(d.customerId):sup(d.supplierId), ms=F&&F.ready()?F.missing(k,d):[], open=s.open===k+'/'+d.id;
      return '<div class="fd-doc'+(open?' on':'')+'"><button class="fd-dh" data-act="fdDoc" data-a="'+k+'/'+d.id+'"><span><b>'+esc(d.no)+'</b> '+pill(d.status,d)+'<small>'+fd(d.date)+' · '+esc((p||{}).name||'')+' · '+fq(d.lines.reduce((t,l)=>t+(+l.qty||0),0))+'</small>'+(ms&&ms.length?'<small class="failc">Thiếu: '+ms.map(c=>F.label(c)).join(', ')+'</small>':'')+'</span>'+ico('chev')+'</button>'
        +(open?'<div class="fd-dx"><div class="fd-dxa"><label class="btn sm">'+ico('camera')+'Bổ sung ảnh<input type="file" accept="image/*,application/pdf" multiple data-fdadd="'+k+'/'+d.id+'" hidden></label>'
          +'<select data-fdcat="'+k+'/'+d.id+'">'+opt((PHOTO[k==='outbounds'?'sell':INP()?'recv':'buy']).map(x=>({v:x[0],l:x[1]})),s.cat&&s.cat[k+'/'+d.id])+'</select></div>'
          +(d.status==='DRAFT'&&S.settings.requireApproval&&can(k==='outbounds'?'create_outbound':'create_receipt')?'<button class="btn sm p" data-act="fdSubmit" data-a="'+k+'/'+d.id+'">Gửi duyệt</button> ':'')
          +'<a class="btn sm" href="#/doc/'+k+'/'+d.id+'">Mở phiếu đầy đủ</a></div>':'')+'</div>'; }).join(''):'<div class="panel fd-p"><div class="pb">'+empty('Chưa có phiếu nào','Phiếu bạn lập trong 30 ngày sẽ hiện ở đây.')+'</div></div>');
}

function vStockQ(){
  const s=st(), q=(s.q||'').trim().toLowerCase(), fold=x=>String(x||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').toLowerCase(), fq0=fold(q), t=todayISO();
  const ps=(s.qPid?prodList().filter(p=>p.id===s.qPid):prodList().filter(p=>!q||fold(p.name+' '+p.code+' '+(p.barcode||'')+' '+(p.altBarcode||'')).includes(fq0))).map(p=>({p,L:openL(p.id)})).filter(x=>x.L.length||q).slice(0,40);
  return '<div class="fd-hero"><h1>Tra tồn kho</h1><p>'+(INP()?'Tồn và hạn dùng từng LOT':'Tồn theo LOT, số ngày đã nhập')+'</p></div>'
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
  return '<div class="fd">'+body+'</div><nav class="fd-tabs">'+tabs.map(([k,l,i])=>'<button class="'+(s.tab===k?'on':'')+'" data-act="fdTab" data-a="'+k+'">'+ico(i)+'<span>'+l+'</span></button>').join('')+'</nav>';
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
document.addEventListener('change',e=>{ const t=e.target; if(!t||!t.dataset) return;
  if(t.dataset.fdph){ addPhotos(t.dataset.fdph,t.files); t.value=''; return; }
  if(t.dataset.fdadd){ upMore(t.dataset.fdadd,t.files); t.value=''; return; }
  if(t.dataset.fdcat){ const s=st(); s.cat=Object.assign({},s.cat,{[t.dataset.fdcat]:t.value}); return; }
  const k=t.dataset.fd; if(k===undefined) return;
  let v=t.value; if(t.classList.contains('fd-money')) v=String(int(v)||'');
  setPath(k,v); const s=st(), f=s.f;
  const m=/^l\.(\d+)\.(productId|mfgDate)$/.exec(k);
  if(m&&f){ const l=f.lines[+m[1]];
    if(m[2]==='productId'&&!int(l.price)){ const pr=lastPrice(s.flow,l.productId,f[s.flow==='sell'?'customerId':'supplierId']); if(pr) l.price=String(pr); }
    if(s.flow==='recv'&&l.mfgDate&&!l.expDate){ const n=+(prod(l.productId)||{}).shelfMonths; if(n>0){ const d=new Date(l.mfgDate+'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth()+n); l.expDate=d.toISOString().slice(0,10); } } }
  keep(); if(t.tagName==='SELECT'||t.dataset.rr||m||/\.(tare|qty|price)$/.test(k)||k==='warehouseId') render(); });
document.addEventListener('keydown',e=>{ const t=e.target; if(!t||!t.dataset||t.dataset.fdw===undefined) return; if(e.key==='Enter'){ e.preventDefault(); addWeigh(+t.dataset.fdw,t.value); } });
function addWeigh(i,v){ const f=st().f, l=f&&f.lines[i]; if(!l) return; const n=num(v); if(!(n>0)){ toast('Nhập số cân lớn hơn 0.',true); return; }
  l.weighs=(l.weighs||[]).concat(String(n)); keep(); render(); const x=document.querySelector('[data-fdw="'+i+'"]'); if(x) x.focus(); }

async function addPhotos(cat,files){
  const F=window.DOC_FILES; const L=PH[cat]=PH[cat]||[];
  const room=Math.max(0,3-L.length), list=[...files]; if(list.length>room) toast('Mỗi nhóm tối đa 3 ảnh.',true);
  for(const f0 of list.slice(0,room)){ try{ const f=F&&F.prep?await F.prep(f0):f0; if(f) L.push({pid:crypto.randomUUID(),file:f,url:/^image\//.test(f.type)?URL.createObjectURL(f):''}); }catch(e){ toast(e.message||String(e),true); } }
  keepPhotos(); render(); }
async function upMore(kid,files){ const [k,id]=kid.split('/'), s=st(), cat=(s.cat&&s.cat[kid])||PHOTO[k==='outbounds'?'sell':INP()?'recv':'buy'][0][0], F=window.DOC_FILES, d=S.docs[k].find(x=>x.id===id)||{}, L=[];
  for(const f0 of [...files].slice(0,3)){ try{ const f=await F.prep(f0); if(f) L.push({cat,file:f}); }catch(e){ toast(e.message||String(e),true); } }
  if(!L.length) return; try{ await FDQ.add({type:'photo',kind:k,id,no:d.no,title:'Ảnh cho phiếu '+(d.no||'')},L); toast('Đã nhận '+L.length+' ảnh, đang gửi'); }catch(e){ console.error(e); toast('Máy không còn chỗ lưu ảnh.',true); } render(); }

/* ---- Gửi phiếu ---- */
function toDoc(flow,f){
  const d={date:f.date,warehouseId:f.warehouseId,note:f.note||'',lines:[]};
  f.lines.forEach(l=>{ if(!l.productId) return; const q=lineQty(flow,l); const x={productId:l.productId,qty:q?String(q):'',price:l.price?String(int(l.price)):''};
    if(flow==='buy'){ x.weighs=(l.weighs||[]).map(num); x.tare=num(l.tare); x.lot=''; x.location=''; x.mfgDate=''; x.expDate=''; }
    if(flow==='recv'){ x.lot=l.lot||''; x.location=''; x.mfgDate=l.mfgDate||''; x.expDate=l.expDate||''; }
    d.lines.push(x); });
  if(flow==='sell'){ d.customerId=f.customerId; d.outType='Sales'; d.refNo=''; if(f.pay&&f.pay!=='Công nợ') d.note=(d.note?d.note+' · ':'')+'Thu '+f.pay.toLowerCase(); }
  else { d.supplierId=f.supplierId; d.invoiceNo=flow==='recv'?f.invoiceNo||'':''; d.invoiceDate=flow==='recv'?f.invoiceDate||'':''; d.deliverer=''; d.no='';
    if(flow==='recv') d.purchaseDoc='invoice';
    if(flow==='buy'){ const w=f.lines.filter(l=>l.productId&&(l.weighs||[]).length).map(l=>(prod(l.productId)||{}).name+': '+(l.weighs||[]).map(x=>fq(num(x))).join(' + ')+(num(l.tare)?' − bì '+fq(num(l.tare)):''));
      d.note=[f.note,w.length?'Cân: '+w.join('; '):'',f.pay?'Thanh toán: '+f.pay:''].filter(Boolean).join(' · '); d.payMethod=f.pay; } }
  // LOT để trống thì máy chủ tự sinh theo mã người bán và ngày.
  d.fieldAt=new Date().toISOString();
  return d;
}
function check(flow,f,send){
  const e=[], isSell=flow==='sell';
  if(!(isSell?f.customerId:f.supplierId)) e.push(isSell?'Chọn khách hàng.':'Chọn nhà cung cấp / người bán.');
  if(!f.warehouseId) e.push('Chọn kho.'); if(!f.date) e.push('Chọn ngày.');
  const L=f.lines.filter(l=>l.productId); if(!L.length) e.push('Chọn ít nhất một sản phẩm.');
  L.forEach((l,i)=>{ if(!(lineQty(flow,l)>0)) e.push('Dòng '+(f.lines.indexOf(l)+1)+': '+(flow==='buy'?'chưa có lần cân nào (hoặc trừ bì lớn hơn tổng cân).':'số lượng phải lớn hơn 0.')); });
  if(send){
    if(flow==='recv'){ if(!String(f.invoiceNo||'').trim()) e.push('Nhập số hóa đơn GTGT.'); L.forEach(l=>{ if(BIZ.needExp(prod(l.productId))&&!l.expDate) e.push((prod(l.productId)||{}).name+': nhập hạn dùng in trên bao bì.'); }); }
    PHOTO[flow].filter(x=>x[2]).forEach(([c,l])=>{ if(!(PH[c]||[]).length) e.push('Chụp ảnh: '+l+'.'); });
  }
  return e;
}
/* Gửi: đưa phiếu và ảnh vào hàng chờ trên máy (fieldq.js) rồi mới bỏ bản nháp. Hàng chờ tự gửi, tự thử lại; máy chủ cấp số phiếu. */
async function send(mode){
  const s=st(), flow=s.flow, f=s.f; if(!f||s.busy) return;
  const sendIt=mode==='send', e=check(flow,f,sendIt); s.msgs=e; if(e.length){ render(); document.getElementById('page').scrollTop=0; return; }
  s.busy=true; render();
  const np=f[pkOf(flow)]===NEWP?f.newParty:null, who=np?np.name:((flow==='sell'?cus(f.customerId):sup(f.supplierId))||{}).name||'';
  const photos=PHOTO[flow].flatMap(([c])=>(PH[c]||[]).map(x=>({pid:x.pid,cat:c,file:x.file})));
  let id;
  try{ id=await FDQ.add({type:'doc',flow,submit:sendIt,doc:toDoc(flow,f),party:np,form:f,title:who,qty:r3(f.lines.reduce((t,l)=>t+lineQty(flow,l),0))},photos); }
  catch(x){ console.error(x); if(window.SF_LOG) SF_LOG(x,'field:queue'); s.busy=false; s.msgs=['Máy không còn chỗ lưu phiếu. Phiếu vẫn ở đây, hãy giải phóng bộ nhớ rồi bấm lại.']; render(); return; }
  clearPhotos();
  s.done={flow,uid:id,sent:sendIt,n:photos.length,again:{date:f.date,warehouseId:f.warehouseId,pay:f.pay,party:np?'':f[pkOf(flow)]}}; s.flow=null; s.f=null; s.busy=false; s.msgs=[]; keep(); render(); document.getElementById('page').scrollTop=0;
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

if(SOLO) ACT.logout=async()=>{ if(FDQ.list().length&&!confirm('Còn '+FDQ.list().length+' phiếu chưa gửi. Phiếu vẫn ở trên máy và chỉ gửi khi bạn đăng nhập lại đúng tài khoản này. Đăng xuất?')) return; try{ await fetch('/api/auth/logout',{method:'POST',credentials:'same-origin'}); }catch(e){} location.href='/login?next=/hien-truong'; }; // đăng nhập lại vẫn về đúng link này
Object.assign(ACT,{
  fdTab:d=>{ const s=st(); s.tab=d.a; if(d.a==='new') s.done=null; if(ROUTE[0]!=='field'&&!fieldOnly()) go('field'); else render(); },
  fdHome:()=>{ const s=st(); s.flow=null; s.msgs=[]; render(); },
  fdNew:d=>{ const s=st(); if(s.flow&&s.f&&s.flow!==d.a&&(s.f.lines||[]).some(l=>l.productId)&&!confirm('Bỏ phiếu đang nhập dở?')) return;
    s.done=null; s.tab='new'; if(s.flow!==d.a||!s.f){ s.flow=d.a; s.f=blank(d.a); clearPhotos(); } s.msgs=[]; keep(); if(ROUTE[0]!=='field'&&!fieldOnly()) go('field'); else render(); },
  fdOpen:d=>{ const s=st(); s.done=null; s.flow=d.a; render(); },
  fdLAdd:()=>{ const s=st(); s.f.lines.push(blank(s.flow).lines[0]); keep(); render(); },
  fdLDel:d=>{ const s=st(); s.f.lines.splice(+d.a,1); keep(); render(); },
  fdWAdd:d=>{ const x=document.querySelector('[data-fdw="'+d.a+'"]'); addWeigh(+d.a,x?x.value:''); },
  fdWDel:d=>{ const l=st().f.lines[+d.a]; l.weighs.splice(+d.b,1); keep(); render(); },
  fdPhDel:d=>{ const L=PH[d.a]||[]; const x=L.splice(+d.b,1)[0]; if(x&&x.url) URL.revokeObjectURL(x.url); keepPhotos(); render(); },
  fdAgain:()=>{ const s=st(), a=s.done.again, fl=s.done.flow; clearPhotos(); s.done=null; s.flow=fl; s.f=Object.assign(blank(fl),{date:a.date,warehouseId:a.warehouseId,[pkOf(fl)]:a.party},a.pay?{pay:a.pay}:{}); s.msgs=[]; keep(); render(); },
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
  fdRole:d=>{ if(!isAdm()) return; const t=roleTpl().find(x=>x[0]===d.a); if(!t||S.roles[t[0]]) return;
    S.roles[t[0]]={perms:t[1].slice(),desc:t[2]}; aud('Tạo vai trò',t[0],'',t[1].join(', '),''); toast('Đã tạo vai trò '+t[0]); commit(); },
});
/* ---- Quét mã vạch (public/app/scan.js gọi vào) ---- */
function scanBar(flow){ return window.SF_SCAN?'<div class="fd-scan"><button class="btn" data-act="scan">'+ico('scan')+(flow==='buy'?'Quét mã chọn sản phẩm':'Quét mã vạch thêm hàng')+'</button></div>':''; }
function scanTarget(){ if(ROUTE[0]!=='field'&&!(fieldOnly()&&(!ROUTE[0]||ROUTE[0]==='dashboard'))) return ''; const s=st();
  if(s.tab==='stock') return 'stock'; if(s.tab==='new'&&!s.done&&s.flow&&s.f&&flows().some(x=>x[0]===s.flow)) return 'form'; return ''; }
function scanApply(r,mult){
  const s=st(), f=s.f, flow=s.flow; if(!f) return {ok:false,msg:'Chưa mở phiếu.'};
  if(!r||(r.type!=='product'&&r.type!=='lot')) return {ok:false,unknown:!!r&&r.type==='none',msg:r?(r.type==='location'?'Đây là mã vị trí kho, phiếu hiện trường không dùng.':r.type==='doc'?'Đây là số phiếu '+r.doc.no+'.':'Không tìm thấy mã '+r.code):'Mã trống.'};
  const p=r.p; if(p.status!=='Active') return {ok:false,msg:p.name+' đang ngừng dùng.'};
  const units=(r.count>0?r.count:1)*(mult>0?mult:1), add=r3(units*r.factor), lot=flow==='recv'?(r.lot||''):'';
  let i=-1; for(let j=f.lines.length-1;j>=0;j--){ const l=f.lines[j]; if(l.productId===p.id&&(!lot||!l.lot||l.lot===lot)){ i=j; break; } }
  if(i<0){ i=f.lines.findIndex(l=>!l.productId); if(i<0){ f.lines.push(blank(flow).lines[0]); i=f.lines.length-1; } const l=f.lines[i]; l.productId=p.id;
    if(!int(l.price)){ const pr=lastPrice(flow,p.id,f[flow==='sell'?'customerId':'supplierId']); if(pr) l.price=String(pr); } }
  const l=f.lines[i];
  if(flow==='recv'){ if(lot&&!l.lot) l.lot=lot; if(r.mfg&&!l.mfgDate) l.mfgDate=r.mfg; if(r.exp&&!l.expDate) l.expDate=r.exp;
    if(l.mfgDate&&!l.expDate&&+p.shelfMonths>0){ const d=new Date(l.mfgDate+'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth()+ +p.shelfMonths); l.expDate=d.toISOString().slice(0,10); } }
  keep(); 
  if(flow==='buy'){ render(); return {ok:true,msg:'Dòng '+(i+1)+': '+p.name,sub:'Nhập số cân cho dòng này.',short:p.name,close:0}; }
  l.qty=String(r3(num(l.qty)+add)); keep(); render();
  let warn=''; if(flow==='sell'){ const av=availQty(p.id,f.warehouseId); if(num(l.qty)>av+1e-9) warn='Vượt tồn khả dụng (còn '+fq(av)+' '+p.unit+').'; }
  return {ok:true,warn:!!warn,msg:'+'+fq(units)+' '+(r.unit||p.unit)+(r.factor!==1?' (= '+fq(add)+' '+p.unit+')':'')+' · '+p.name,sub:'Dòng '+(i+1)+(l.lot?' · LOT '+l.lot:'')+': '+fq(num(l.qty))+' '+p.unit+(warn?'. '+warn:''),short:'+'+fq(units)+' '+(r.unit||p.unit)+' '+p.name};
}
function scanFind(r,code){ const s=st(); if(r&&r.p){ s.q=r.p.name; s.qPid=r.p.id; } else { s.q=code; s.qPid=''; } render(); }
Object.assign(window.SF_FIELD,{scanTarget,scanApply,scanFind,scanMult:()=>st().flow!=='buy'});

})();
