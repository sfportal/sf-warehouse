/* =====================  CÔNG NỢ & THU CHI  =====================
 * Phân hệ bổ sung cho app.js (chạy sau app.js, trước khi ứng dụng khởi động).
 * - Loại nhà cung cấp: Nhà vườn / Lái cá nhân / Lái doanh nghiệp / Dịch vụ
 * - Phiếu nhập: chứng từ mua (Bảng kê 02 hoặc Hóa đơn), số bảng kê, hạn thanh toán
 * - Phiếu xuất: giá bán từng dòng, số container, seal, chênh lệch cân, hạn thanh toán
 * - S.payments: phiếu chi (trả NCC) và phiếu thu (khách trả tiền)
 * - Báo cáo: công nợ phải trả, phải thu, bảng kê 02, lãi lỗ theo container
 */
(function(){
const SUP_KINDS=['Nhà vườn','Lái cá nhân','Hộ kinh doanh','Lái doanh nghiệp','Doanh nghiệp','Hợp tác xã','Dịch vụ'];
const NO_INVOICE_KINDS=['Nhà vườn','Lái cá nhân','Thành viên HTX'];
// Nhà cung cấp là cá nhân (không có hóa đơn) → Bảng kê 02; doanh nghiệp, HTX, hộ kinh doanh có pháp nhân/MST → hóa đơn.
// Chưa chọn loại thì đoán theo tên và MST.
const LEGAL_RE=/^(c[oô]ng\s*ty|cty|htx|h[ợo]p\s*t[áa]c\s*x[ãa]|dntn|doanh\s*nghi[ệe]p|chi\s*nh[áa]nh|t[ổo]ng\s*c[ôo]ng\s*ty)(?=\s|$)/i;
const supIsPerson=s=>{ if(!s) return false; if(s.kind) return NO_INVOICE_KINDS.includes(s.kind); if(LEGAL_RE.test(String(s.name||'').trim())) return false; if(/^\d{10}(-\d{3})?$/.test(String(s.tax||'').trim())) return false; return !!s.idNo; };
const CUS_KINDS=['Xuất khẩu','Nội địa'];
const PAY_METHODS=['Chuyển khoản','Tiền mặt'];
// Ngành phân bón, thuốc BVTV: loại nhà cung cấp / khách hàng riêng, không dùng Bảng kê 02, không có container.
const INP=()=>!!(window.BIZ&&BIZ.isTrade()); // ngành mua bán có hóa đơn: vật tư nông nghiệp, FMCG
const supKinds=()=>BIZ.withMember(INP()?BIZ.supKinds():SUP_KINDS), cusKinds=()=>BIZ.withMember(INP()?BIZ.cusKinds():CUS_KINDS,true);

/* ---- Quyền ---- */
PERMS.debt='Công nợ & thu chi';
PERM_HINT.debt='Lập phiếu thu, phiếu chi; xem công nợ phải trả, phải thu, bảng kê 02 và lãi lỗ container.';
PERM_GROUPS.forEach(g=>{ if(g[0]==='Duyệt và ghi sổ'&&!g[1].includes('debt')) g[1].push('debt'); });
const canDebt=()=>can('debt')||can('post');

/* ---- Menu ---- */
const iX=NAV.findIndex(g=>g.h==='Xuất kho');
NAV.splice(iX+1,0,{h:'Công nợ',i:[['debt/payable','Phải trả nhà cung cấp','coin'],['debt/receivable','Phải thu khách hàng','coin'],['debt/payments','Phiếu thu / chi','book'],['debt/bk02','Bảng kê 02','log'],['debt/container','Lãi lỗ theo container','chart']]});

/* ---- Danh mục ---- */
const ms=MASTER.suppliers, mc=MASTER.customers;
ms.f.splice(2,0,{k:'kind',l:'Loại nhà cung cấp',type:'sel',o:()=>supKinds(),req:1});
ms.f.splice(ms.f.findIndex(f=>f.k==='address')+1,0,{k:'idNo',l:'CCCD (người bán cá nhân)'},{k:'bank',l:'Tài khoản ngân hàng',w:'w2'});
ms.cols=['code','name','kind','tax','phone','contact','status'];
const msDef=ms.def; ms.def=()=>Object.assign(msDef(),{kind:BIZ.isFmcg()||(BIZ.isHtx()&&!BIZ.isTrade())?supKinds()[0]:'Nhà vườn'});
if(mc){ mc.f.splice(2,0,{k:'kind',l:'Loại khách hàng',type:'sel',o:()=>cusKinds()}); mc.f.push({k:'country',l:'Quốc gia'}); mc.cols=['code','name','kind','tax','phone','contact','status']; }

/* ---- Tính toán ---- */
const r0=n=>Math.round(+n||0);
const addDays=(iso,n)=>{ const d=new Date(iso+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); };
const pays=()=>(S.payments=Array.isArray(S.payments)?S.payments:[]);
const rcAmt=d=>r0(d.lines.reduce((s,l)=>s+(+l.qty||0)*(+l.price||0),0));
const obAmt=d=>r0(d.lines.reduce((s,l)=>s+(+l.qty||0)*(+l.price||0),0));
const isBk=d=>{ if(d.purchaseDoc) return d.purchaseDoc==='bk02'; return supIsPerson(sup(d.supplierId)); };
const dueOf=(d,def)=>d.dueDate||addDays(d.date,def);
/** Công nợ của một đối tượng: chứng từ phát sinh, thanh toán, phân bổ thanh toán vào chứng từ (chỉ định trước, còn lại theo thứ tự ngày). */
function ledgerOf(party,id){
  const docs=party==='supplier'
    ? S.docs.receipts.filter(d=>d.status==='POSTED'&&d.supplierId===id).map(d=>({kind:'receipts',d,amt:rcAmt(d),due:dueOf(d,0)}))
    : S.docs.outbounds.filter(d=>d.status==='POSTED'&&d.outType==='Sales'&&d.customerId===id).map(d=>({kind:'outbounds',d,amt:obAmt(d),due:dueOf(d,7)}));
  if(!SCOPE.pay) docs.length=0; // vai trò không nhận phiếu thu chi: không suy ra công nợ sai
  docs.sort((a,b)=>a.d.date<b.d.date?-1:a.d.date>b.d.date?1:a.d.seq-b.d.seq);
  docs.forEach(x=>{ x.paid=0; });
  const ps=pays().filter(p=>p.status!=='CANCELLED'&&p.party===party&&p.partyId===id).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
  let credit=0;
  ps.forEach(p=>{ let left=+p.amount||0;
    (p.docIds||[]).forEach(did=>{ const x=docs.find(z=>z.d.id===did); if(!x||left<=0) return; const t=Math.min(left,x.amt-x.paid); x.paid+=t; left-=t; });
    for(const x of docs){ if(left<=0) break; const t=Math.min(left,x.amt-x.paid); if(t>0){ x.paid+=t; left-=t; } }
    credit+=left; });
  const today=todayISO();
  docs.forEach(x=>{ x.rem=x.amt-x.paid; x.overdue=x.rem>0.5&&x.due<today; });
  const total=docs.reduce((s,x)=>s+x.amt,0), paid=ps.reduce((s,p)=>s+(+p.amount||0),0);
  return {docs,ps,total,paid,bal:total-paid,overdue:docs.filter(x=>x.overdue).reduce((s,x)=>s+x.rem,0),credit};
}
window.DEBT={ledgerOf,rcAmt,obAmt,isBk,supIsPerson,openPay:(t,p)=>openPay(t,p),partyName:p=>partyName(p)};

/* ---- Giao diện chung ---- */
const kpi=(l,v,sub,cls)=>'<div class="panel" style="padding:14px 16px"><div class="hint">'+l+'</div><div style="font-size:22px;font-weight:700;margin-top:4px'+(cls==='bad'?';color:var(--bad)':'')+'">'+v+'</div>'+(sub?'<div class="hint">'+sub+'</div>':'')+'</div>';
const kpis=a=>'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-bottom:14px">'+a.join('')+'</div>';
const money=n=>fm(n)+' đ';
const payPill=x=>x.rem<=0.5?'<span class="pill ok">Đã thanh toán</span>':x.paid>0?'<span class="pill warn">Trả một phần</span>':x.overdue?'<span class="pill bad">Quá hạn</span>':'<span class="pill mute">Chưa thanh toán</span>';
UI.debt=UI.debt||{};

function vDebt(sub,id){
  if(sub==='payable') return vParties('supplier');
  if(sub==='receivable') return vParties('customer');
  if(sub==='sup') return vParty('supplier',id);
  if(sub==='cus') return vParty('customer',id);
  if(sub==='payments') return vPayments();
  if(sub==='bk02') return vBk02();
  if(sub==='container') return vContainers();
  return vParties('supplier');
}

function vParties(party){
  const f=UI.debt; const isSup=party==='supplier';
  const list=(isSup?S.suppliers:S.customers).filter(x=>!f.kind||x.kind===f.kind);
  const rows=list.map(x=>({x,L:ledgerOf(party,x.id)})).filter(r=>r.L.docs.length||r.L.ps.length).filter(r=>f.only!=='open'||r.L.bal>0.5);
  rows.sort((a,b)=>b.L.bal-a.L.bal);
  const tot=rows.reduce((s,r)=>s+r.L.total,0), paid=rows.reduce((s,r)=>s+r.L.paid,0), od=rows.reduce((s,r)=>s+r.L.overdue,0);
  const kinds=isSup?supKinds():cusKinds();
  return head(isSup?'Công nợ phải trả nhà cung cấp':'Công nợ phải thu khách hàng',isSup?'Giá trị phiếu nhập đã ghi sổ trừ các phiếu chi đã trả. Chi phí dịch vụ (xe, bốc xếp…) theo dõi ở '+KIND_INFO.costs.label+'.':'Doanh thu phiếu xuất bán đã ghi sổ (số lượng × giá bán) trừ các phiếu thu.',
      canDebt()?'<button class="btn p" data-act="payNew" data-a="'+(isSup?'PAY':'RECEIPT')+'">'+ico('plus')+(isSup?'Lập phiếu chi':'Lập phiếu thu')+'</button>':'')
   +kpis([kpi(isSup?'Tổng giá trị mua':'Tổng doanh thu',money(tot)),kpi(isSup?'Đã trả':'Đã thu',money(paid)),kpi(isSup?'Còn phải trả':'Còn phải thu',money(tot-paid)),kpi('Quá hạn',money(od),'',od>0?'bad':'')])
   +'<div class="panel"><div class="ph"><h2>Theo '+(isSup?'nhà cung cấp':'khách hàng')+'</h2><span class="sp"></span>'
   +'<select data-ui="debt.kind" aria-label="Loại">'+opt(kinds,f.kind,'Tất cả loại')+'</select> <select data-ui="debt.only" aria-label="Lọc">'+opt([{v:'open',l:'Chỉ còn nợ'}],f.only,'Tất cả')+'</select></div>'
   +'<div class="tw"><table class="t"><thead><tr><th>Mã</th><th>Tên</th><th>Loại</th><th class="n">Số chứng từ</th><th class="n">'+(isSup?'Giá trị mua':'Doanh thu')+'</th><th class="n">'+(isSup?'Đã trả':'Đã thu')+'</th><th class="n">Còn nợ</th><th class="n">Quá hạn</th></tr></thead><tbody>'
   +(rows.length?rows.map(r=>'<tr class="clk" data-act="goDebt" data-a="'+(isSup?'sup':'cus')+'/'+esc(r.x.id)+'"><td>'+esc(r.x.code)+'</td><td><b>'+esc(r.x.name)+'</b></td><td>'+esc(r.x.kind||'—')+'</td><td class="n">'+r.L.docs.length+'</td><td class="n">'+fm(r.L.total)+'</td><td class="n">'+fm(r.L.paid)+'</td><td class="n"><b>'+fm(r.L.bal)+'</b></td><td class="n'+(r.L.overdue>0?' failc':'')+'">'+(r.L.overdue>0?fm(r.L.overdue):'—')+'</td></tr>').join(''):'<tr><td colspan="8">'+empty('Chưa có công nợ','')+'</td></tr>')
   +'</tbody><tfoot><tr><td colspan="4">Tổng cộng</td><td class="n">'+fm(tot)+'</td><td class="n">'+fm(paid)+'</td><td class="n">'+fm(tot-paid)+'</td><td class="n">'+fm(od)+'</td></tr></tfoot></table></div></div>';
}

function vParty(party,id){
  const isSup=party==='supplier', x=isSup?sup(id):cus(id); if(!x) return empty('Không tìm thấy đối tượng');
  const L=ledgerOf(party,id), kind=isSup?'receipts':'outbounds';
  return '<p class="hint" style="margin:0 0 8px"><a href="#/debt/'+(isSup?'payable':'receivable')+'">← '+(isSup?'Công nợ phải trả':'Công nợ phải thu')+'</a></p>'
   +head(esc(x.code+' – '+x.name),esc([x.kind,x.address,x.phone,x.idNo?'CCCD '+x.idNo:'',x.tax?'MST '+x.tax:'',x.bank].filter(Boolean).join(' · ')),
      canDebt()?'<button class="btn p" data-act="payNew" data-a="'+(isSup?'PAY':'RECEIPT')+'" data-b="'+esc(id)+'">'+ico('plus')+(isSup?'Lập phiếu chi':'Lập phiếu thu')+'</button>':'')
   +kpis([kpi(isSup?'Giá trị mua':'Doanh thu',money(L.total)),kpi(isSup?'Đã trả':'Đã thu',money(L.paid)),kpi('Còn nợ',money(L.bal)),kpi('Quá hạn',money(L.overdue),'',L.overdue>0?'bad':'')])
   +'<div class="panel"><div class="ph"><h2>Chứng từ phát sinh</h2></div><div class="tw"><table class="t"><thead><tr><th>Chứng từ</th><th>Ngày</th><th>'+(isSup?'Hóa đơn / Bảng kê':'Container / Số HĐ')+'</th><th class="n">Số lượng (kg)</th><th class="n">Giá trị</th><th class="n">Đã thanh toán</th><th class="n">Còn lại</th><th>Hạn</th><th>Tình trạng</th></tr></thead><tbody>'
   +(L.docs.map(z=>'<tr><td>'+docLk(kind,z.d.id,z.d.no)+'</td><td>'+fd(z.d.date)+'</td><td>'+esc(isSup?(isBk(z.d)?'Bảng kê '+(z.d.bkNo||''):z.d.invoiceNo||''):[z.d.containerNo,z.d.refNo].filter(Boolean).join(' · '))+'</td><td class="n">'+fq(z.d.lines.reduce((s,l)=>s+(+l.qty||0),0))+'</td><td class="n">'+fm(z.amt)+'</td><td class="n">'+fm(z.paid)+'</td><td class="n"><b>'+fm(z.rem)+'</b></td><td>'+fd(z.due)+'</td><td>'+payPill(z)+'</td></tr>').join('')||'<tr><td colspan="9" class="hint">Chưa có chứng từ.</td></tr>')
   +'</tbody></table></div></div>'
   +'<div class="panel mt"><div class="ph"><h2>'+(isSup?'Phiếu chi đã trả':'Phiếu thu đã nhận')+'</h2></div><div class="tw"><table class="t"><thead><tr><th>Số phiếu</th><th>Ngày</th><th>Hình thức</th><th>Nội dung</th><th class="n">Số tiền</th><th></th></tr></thead><tbody>'
   +(L.ps.map(p=>payRow(p,false)).join('')||'<tr><td colspan="6" class="hint">Chưa có phiếu nào.</td></tr>')
   +'</tbody></table></div></div>'+(L.credit>0.5?'<div class="alert info mt">Trả/thu dư '+money(L.credit)+' so với chứng từ đã ghi sổ (ứng trước).</div>':'');
}

const partyName=p=>{ const x=p.party==='supplier'?sup(p.partyId):cus(p.partyId); return x?x.name:'(đã xóa)'; };
function payRow(p,showParty){
  return '<tr'+(p.status==='CANCELLED'?' style="opacity:.55"':'')+'><td><b>'+esc(p.no)+'</b>'+(p.status==='CANCELLED'?' <span class="pill bad">Đã hủy</span>':'')+'</td><td>'+fd(p.date)+'</td>'
   +(showParty?'<td>'+(p.type==='PAY'?'<span class="pill warn">Chi</span>':'<span class="pill ok">Thu</span>')+'</td><td>'+lk('goDebt',(p.party==='supplier'?'sup/':'cus/')+p.partyId,'',partyName(p))+'</td>':'')
   +'<td>'+esc(p.method||'')+(p.account?'<div class="hint">'+esc(p.account)+'</div>':'')+'</td><td>'+esc(p.note||'')+((p.docIds||[]).length?'<div class="hint">Cho: '+p.docIds.map(id=>{ const d=(S.docs.receipts.find(x=>x.id===id)||S.docs.outbounds.find(x=>x.id===id)); return esc(d?d.no:id); }).join(', ')+'</div>':'')+'</td>'
   +'<td class="n"><b>'+fm(p.amount)+'</b></td><td>'+(p.status!=='CANCELLED'&&canDebt()?'<button class="btn ghost sm" data-act="payCancel" data-a="'+esc(p.id)+'">Hủy phiếu</button>':'')+'</td></tr>';
}

/* ---- Tiền nhân viên hiện trường đã thu, đã trả: chờ kế toán xác nhận mới thành phiếu thu, phiếu chi ---- */
const settled=id=>pays().some(p=>p.collectDoc===id&&(p.status!=='CANCELLED'||p.collectNo));
const collects=()=>!SCOPE.pay?[]:['outbounds','receipts'].flatMap(k=>S.docs[k].filter(d=>d.collect&&+d.collect.amount>0&&d.status!=='CANCELLED'&&!settled(d.id)).map(d=>({k,d}))).sort((a,b)=>a.d.collect.at<b.d.collect.at?-1:1);
const collectBtns=d=>canDebt()?'<button class="btn sm p" data-act="colOk" data-a="'+esc(d.id)+'">Xác nhận</button> <button class="btn sm ghost" data-act="colNo" data-a="'+esc(d.id)+'">Không có khoản này</button>':'<span class="hint">Chờ kế toán</span>';
function collectBox(){ const L=collects(); if(!L.length) return '';
  return '<div class="panel" style="margin-bottom:14px"><div class="ph"><h2>Tiền hiện trường chờ xác nhận ('+L.length+')</h2><span class="hint">Đối chiếu tiền mặt, sao kê rồi xác nhận. Xác nhận xong mới trừ công nợ.</span></div><div class="tw"><table class="t"><thead><tr><th>Phiếu</th><th>Loại</th><th>Đối tượng</th><th>Người thu, trả</th><th>Hình thức</th><th class="n">Số tiền</th><th></th></tr></thead><tbody>'
    +L.map(({k,d})=>'<tr><td>'+docLk(k,d.id,d.no)+'</td><td>'+(k==='receipts'?'<span class="pill warn">Đã trả</span>':'<span class="pill ok">Đã thu</span>')+'</td><td>'+esc(((k==='receipts'?sup(d.supplierId):cus(d.customerId))||{}).name||'')+'</td><td>'+esc(d.collect.by)+'<div class="hint">'+new Date(d.collect.at).toLocaleString(LOC())+'</div></td><td>'+esc(d.collect.method)+'</td><td class="n"><b>'+fm(d.collect.amount)+'</b></td><td style="white-space:nowrap">'+collectBtns(d)+'</td></tr>').join('')+'</tbody></table></div></div>'; }
const colDoc=id=>{ for(const k of ['outbounds','receipts']){ const d=S.docs[k].find(x=>x.id===id); if(d) return {k,d}; } return null; };
function colSave(id,o){ const x=colDoc(id); if(!x||settled(id)){ toast('Khoản này đã được xử lý.',true); return; } const {k,d}=x, type=k==='receipts'?'PAY':'RECEIPT';
  // Mã phiếu cố định theo chứng từ: hai người cùng xác nhận thì máy chủ báo trùng, không ghi hai lần.
  const p=Object.assign({id:'PAYC'+d.id+'-'+pays().filter(q=>q.collectDoc===id).length,no:nextPayNo(type),type,party:type==='PAY'?'supplier':'customer',partyId:type==='PAY'?d.supplierId:d.customerId,date:todayISO(),amount:+d.collect.amount,method:d.collect.method,account:'',note:(type==='PAY'?'Trả':'Thu')+' tại hiện trường, '+d.collect.by,
    docIds:[d.id],collectDoc:d.id,status:'POSTED',createdBy:me().name,createdAt:new Date().toISOString()},o);
  pays().push(p); aud(p.status==='POSTED'?(type==='PAY'?'Lập phiếu chi':'Lập phiếu thu'):'Từ chối tiền hiện trường',p.no,'',fm(p.amount)+' đ · '+partyName(p)+' · phiếu '+d.no,''); UI.modal=null; toast(p.status==='POSTED'?'Đã lập '+p.no:'Đã bỏ khoản này'); commit(); }
Object.assign(ACT,{
  colOk:q=>{ const x=colDoc(q.a); if(!x) return; const c=x.d.collect, out=x.k==='receipts';
    openModal({title:'Xác nhận tiền '+(out?'đã trả':'đã thu')+' · '+x.d.no,html:'<p class="hint" style="margin-top:0">'+esc(c.by)+' báo '+(out?'đã trả ':'đã thu ')+fm(c.amount)+' đ. Sửa số tiền nếu thực nhận khác.</p><div class="fg"><div class="f"><label class="req">Số tiền (đ)</label><input id="colAmt" type="number" min="1" value="'+c.amount+'"></div><div class="f"><label class="req">Ngày</label><input id="colDate" type="date" value="'+todayISO()+'"></div></div>',
      actions:[{label:'Hủy',fn:closeModal},{label:out?'Lập phiếu chi':'Lập phiếu thu',cls:'p',fn:()=>{ const v=Math.round(+document.getElementById('colAmt').value), day=document.getElementById('colDate').value; if(!(v>0)||!day){ toast('Nhập số tiền và ngày.',true); return; } colSave(x.d.id,Object.assign({amount:v,date:day},v!==+c.amount?{note:(out?'Trả':'Thu')+' tại hiện trường, '+c.by+' báo '+fm(c.amount)+' đ'}:{})); }}]}); },
  colNo:q=>{ const x=colDoc(q.a); if(!x) return; openModal({title:'Không có khoản tiền này?',html:'<p>Khoản '+fm(x.d.collect.amount)+' đ do '+esc(x.d.collect.by)+' báo trên phiếu '+esc(x.d.no)+' sẽ được bỏ khỏi danh sách chờ và ghi vào nhật ký. Công nợ không đổi.</p>',actions:[{label:'Quay lại',fn:closeModal},{label:'Bỏ khoản này',cls:'d',fn:()=>colSave(x.d.id,{status:'CANCELLED',collectNo:true,cancelledBy:me().name,cancelledAt:new Date().toISOString(),cancelReason:'Kế toán không nhận được tiền'})}]}); },
});
window.COLLECT={list:collects,settled,btns:collectBtns};

const payShown=()=>{ const f=UI.debt; return pays().filter(p=>(!f.ptype||p.type===f.ptype)&&(!f.pfrom||p.date>=f.pfrom)&&(!f.pto||p.date<=f.pto)).sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0); };
window.PAY_SHOWN=payShown;
function vPayments(){
  const f=UI.debt; const list=payShown();
  const live=list.filter(p=>p.status!=='CANCELLED'), tin=live.filter(p=>p.type==='RECEIPT').reduce((s,p)=>s+ +p.amount,0), tout=live.filter(p=>p.type==='PAY').reduce((s,p)=>s+ +p.amount,0);
  return head('Phiếu thu / chi','Phiếu chi trả nhà vườn, lái; phiếu thu tiền khách hàng. Hủy phiếu thay vì xóa để giữ dấu vết.',
      expBtn('payments','','docExport','Xuất dữ liệu')+' '+(canDebt()?'<button class="btn" data-act="payNew" data-a="RECEIPT">'+ico('plus')+'Lập phiếu thu</button> <button class="btn p" data-act="payNew" data-a="PAY">'+ico('plus')+'Lập phiếu chi</button>':''))
   +kpis([kpi('Tổng thu',money(tin)),kpi('Tổng chi',money(tout)),kpi('Chênh lệch thu − chi',money(tin-tout))])
   +collectBox()
   +'<div class="panel"><div class="ph"><h2>Danh sách phiếu</h2><span class="sp"></span><select data-ui="debt.ptype" aria-label="Loại phiếu">'+opt([{v:'PAY',l:'Phiếu chi'},{v:'RECEIPT',l:'Phiếu thu'}],f.ptype,'Thu và chi')+'</select> '
   +'<input type="date" data-ui="debt.pfrom" value="'+esc(f.pfrom||'')+'" aria-label="Từ ngày"> <input type="date" data-ui="debt.pto" value="'+esc(f.pto||'')+'" aria-label="Đến ngày"></div>'
   +'<div class="tw"><table class="t"><thead><tr><th>Số phiếu</th><th>Ngày</th><th>Loại</th><th>Đối tượng</th><th>Hình thức</th><th>Nội dung</th><th class="n">Số tiền</th><th></th></tr></thead><tbody>'
   +(list.map(p=>payRow(p,true)).join('')||'<tr><td colspan="8">'+empty('Chưa có phiếu thu/chi','')+'</td></tr>')+'</tbody></table></div></div>';
}

function nextPayNo(type){ const pre=type==='PAY'?'PC':'PT'; let m=0; pays().forEach(p=>{ if(p.no.startsWith(pre)){ const n=parseInt(p.no.slice(pre.length),10); if(n>m) m=n; } }); return pre+String(m+1).padStart(4,'0'); }
function payForm(type,partyId){
  const isPay=type==='PAY', party=isPay?'supplier':'customer';
  const parties=(isPay?S.suppliers:S.customers).filter(x=>x.status==='Active'||x.id===partyId);
  const L=partyId?ledgerOf(party,partyId):null, open=L?L.docs.filter(x=>x.rem>0.5):[];
  const PF=window.PAY_PREFILL||null;
  return (PF&&PF.banner?'<div class="alert info" style="margin-top:0">'+PF.banner+'</div>':'')+'<div class="fg">'
   +'<div class="f w2"><label class="req">'+(isPay?'Trả cho nhà cung cấp':'Thu của khách hàng')+'</label><select id="pyParty" data-act-change="1">'+opt(parties.map(x=>({v:x.id,l:x.code+' – '+x.name+(x.kind?' ('+x.kind+')':'')})),partyId,'— chọn —')+'</select></div>'
   +'<div class="f"><label class="req">Ngày</label><input id="pyDate" type="date" value="'+(PF&&PF.date||todayISO())+'"></div>'
   +'<div class="f"><label class="req">Số tiền (đ)</label><input id="pyAmt" type="number" min="0" step="1" value="'+(PF&&PF.amount?r0(PF.amount):L&&L.bal>0?r0(L.bal):'')+'"></div>'
   +'<div class="f"><label>Hình thức</label><select id="pyMethod">'+opt(PAY_METHODS,'Chuyển khoản')+'</select></div>'
   +'<div class="f w2"><label>Tài khoản / người nhận tiền</label><input id="pyAcc" value="'+esc(PF&&PF.account||(isPay&&partyId?(sup(partyId)||{}).bank||'':''))+'"></div>'
   +'<div class="f wf"><label>Nội dung</label><input id="pyNote" value="'+esc(PF&&PF.note||(isPay?'Thanh toán tiền hàng':'Thu tiền hàng'))+'"></div>'
   +(partyId?'<div class="f wf"><label>Thanh toán cho chứng từ</label>'+(open.length?open.map(z=>'<label style="display:flex;gap:8px;align-items:center;font-weight:400"><input type="checkbox" class="pyDoc" value="'+esc(z.d.id)+'" data-rem="'+r0(z.rem)+'"'+(PF&&PF.docIds&&PF.docIds.includes(z.d.id)?' checked':'')+'> '+esc(z.d.no)+' · '+fd(z.d.date)+' · còn '+fm(z.rem)+' đ</label>').join('')+'<span class="hint">Không chọn: tự trừ vào chứng từ cũ nhất trước.</span>':'<span class="hint">Không còn chứng từ nợ. Số tiền sẽ ghi nhận là ứng trước.</span>')+'</div>':'<div class="f wf"><span class="hint">Chọn đối tượng để xem các chứng từ còn nợ.</span></div>')
   +'</div>';
}
function openPay(type,partyId){
  openModal({title:type==='PAY'?'Lập phiếu chi':'Lập phiếu thu',html:payForm(type,partyId),actions:[{label:'Hủy',fn:()=>{ window.PAY_PREFILL=null; closeModal(); }},{label:'Lưu phiếu',cls:'p',fn:()=>savePay(type)}]});
  const sel=document.getElementById('pyParty'); if(sel) sel.addEventListener('change',()=>openPay(type,sel.value));
  document.querySelectorAll('.pyDoc').forEach(c=>c.addEventListener('change',()=>{ const s=[...document.querySelectorAll('.pyDoc:checked')].reduce((a,x)=>a+ +x.dataset.rem,0); if(s>0) document.getElementById('pyAmt').value=s; }));
}
function savePay(type){
  const g=id=>document.getElementById(id); const partyId=g('pyParty').value, amount=+g('pyAmt').value, date=g('pyDate').value;
  if(!partyId){ toast('Chọn đối tượng.',true); return; }
  if(!(amount>0)){ toast('Số tiền phải lớn hơn 0.',true); return; }
  if(!date){ toast('Chọn ngày.',true); return; }
  const p={id:'PAY'+Date.now().toString(36)+uid(),no:nextPayNo(type),type,party:type==='PAY'?'supplier':'customer',partyId,date,amount:r0(amount),method:g('pyMethod').value,account:g('pyAcc').value.trim(),note:g('pyNote').value.trim(),
    docIds:[...document.querySelectorAll('.pyDoc:checked')].map(x=>x.value),status:'POSTED',createdBy:me().name,createdAt:new Date().toISOString()};
  const PF=window.PAY_PREFILL; if(PF&&PF.extra) Object.assign(p,PF.extra); window.PAY_PREFILL=null;
  if(p.bankTxnId&&pays().some(x=>x.status!=='CANCELLED'&&String(x.bankTxnId)===String(p.bankTxnId))){ toast('Giao dịch ngân hàng này đã được đối chiếu với phiếu khác.',true); return; }
  pays().push(p); aud(type==='PAY'?'Lập phiếu chi':'Lập phiếu thu',p.no,'',fm(p.amount)+' đ · '+partyName(p),'');
  UI.modal=null; toast('Đã lưu '+p.no); commit();
}

function vBk02(){
  const f=UI.debt; const months=[...new Set(S.docs.receipts.filter(d=>d.status==='POSTED').map(d=>d.date.slice(0,7)))].sort().reverse();
  const m=f.bkm||months[0]||todayISO().slice(0,7);
  const rows=bkRows(m);
  const tq=rows.reduce((s,r)=>s+r.qty,0), tv=rows.reduce((s,r)=>s+r.amt,0);
  return head('Bảng kê 02 – hàng mua không có hóa đơn','Tổng hợp hàng mua của nhà vườn và lái cá nhân (người bán không có hóa đơn) theo tháng, làm căn cứ ghi nhận chi phí. Đối chiếu biểu mẫu với kế toán trước khi nộp.',
      expBtn('','','bkExport','Tải Excel')+'<button class="btn" data-act="bkPdf" data-a="dl">'+ico('dl')+'Tải PDF</button><button class="btn p" data-act="bkPdf" data-a="sign">'+ico('check')+'Gửi sang Ký số</button>')
   +'<div class="panel"><div class="ph"><h2>Tháng</h2><select data-ui="debt.bkm">'+opt(months.length?months:[m],m)+'</select><span class="sp"></span><span class="hint">'+rows.length+' dòng · '+fq(tq)+' kg · '+money(tv)+'</span></div>'
   +'<div class="tw"><table class="t"><thead><tr><th>STT</th><th>Ngày mua</th><th>Người bán</th><th>Địa chỉ</th><th>CCCD</th><th>Tên hàng</th><th class="n">Số lượng (kg)</th><th class="n">Đơn giá</th><th class="n">Thành tiền</th><th>Phiếu nhập</th></tr></thead><tbody>'
   +(rows.map((r,i)=>'<tr><td>'+(i+1)+'</td><td>'+fd(r.date)+'</td><td><b>'+esc(r.name)+'</b><div class="hint">'+esc(r.kind)+'</div></td><td>'+esc(r.address)+'</td><td>'+esc(r.idNo)+'</td><td>'+esc(r.item)+'</td><td class="n">'+fq(r.qty)+'</td><td class="n">'+fm(r.price)+'</td><td class="n">'+fm(r.amt)+'</td><td>'+docLk('receipts',r.docId,r.docNo)+(r.bkNo?'<div class="hint">BK '+esc(r.bkNo)+'</div>':'')+'</td></tr>').join('')||'<tr><td colspan="10">'+empty('Không có hàng mua không hóa đơn trong tháng','')+'</td></tr>')
   +'</tbody><tfoot><tr><td colspan="6">Tổng cộng</td><td class="n">'+fq(tq)+'</td><td></td><td class="n">'+fm(tv)+'</td><td></td></tr></tfoot></table></div></div>';
}
function docBkRows(d){ const s=sup(d.supplierId)||{};
  return (d.lines||[]).filter(l=>l.productId&&+l.qty>0).map(l=>{ const p=prod(l.productId)||{}; return {date:d.date,name:s.name||'',kind:s.kind||'',address:s.address||'',idNo:s.idNo||'',phone:s.phone||'',unit:p.unit||'',item:p.name||'',qty:+l.qty||0,price:+l.price||0,amt:r0((+l.qty||0)*(+l.price||0)),docId:d.id,docNo:d.no||'',bkNo:d.bkNo||''}; }); }
function bkRows(m){
  const out=[];
  S.docs.receipts.filter(d=>d.status==='POSTED'&&d.date.slice(0,7)===m&&isBk(d)).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.seq-b.seq).forEach(d=>out.push(...docBkRows(d)));
  return out;
}

/* Bảng kê 02 → PDF theo mẫu (tải về hoặc gửi sang Ký số). Thông tin đơn vị nhớ lại cho lần sau. */
const BK_INFO_KEY=()=>'sf.bk02info.'+((typeof TENANT!=='undefined'&&TENANT&&TENANT.code)||'');
function bkInfo(){ let v={}; try{ v=JSON.parse(localStorage.getItem(BK_INFO_KEY())||'{}'); }catch(e){} const s=S.settings.bk02Info||{};
  return Object.assign({name:S.settings.company||(typeof TENANT!=='undefined'&&TENANT?TENANT.name:''),tax:'',address:'',phone:'',buyPlace:'',preparer:me().name||'',director:'',formCode:'Mẫu số: 02/TNDN',formNote:'(Ban hành kèm theo Thông tư số 20/2026/TT-BTC của Bộ trưởng Bộ Tài chính)'},s,v,
    /01\/TNDN/.test(v.formCode||'')?{formCode:'Mẫu số: 02/TNDN',formNote:'(Ban hành kèm theo Thông tư số 20/2026/TT-BTC của Bộ trưởng Bộ Tài chính)'}:{}); }
function bkMonth(){ return UI.debt.bkm||[...new Set(S.docs.receipts.filter(d=>d.status==='POSTED').map(d=>d.date.slice(0,7)))].sort().pop()||todayISO().slice(0,7); }
function bkPdfDialog(mode,scope){
  const one=scope==='doc'&&ED&&ED.kind==='receipts'?ED.doc:null; BK_SCOPE=one?JSON.parse(JSON.stringify(one)):null;
  const v=bkInfo(), m=one?(one.date||todayISO()).slice(0,7):bkMonth(); const last=new Date(+m.slice(0,4),+m.slice(5,7),0); const lastISO=last.getFullYear()+'-'+String(last.getMonth()+1).padStart(2,'0')+'-'+String(last.getDate()).padStart(2,'0');
  const f=(id,l,val,cls,ph)=>'<div class="f '+(cls||'')+'"><label for="bk_'+id+'">'+l+'</label><input id="bk_'+id+'" value="'+esc(val||'')+'" placeholder="'+esc(ph||'')+'"></div>';
  const rows=one?docBkRows(one):bkRows(m);
  if(one&&!rows.length){ toast('Phiếu chưa có dòng hàng (sản phẩm và số lượng).',true); return; }
  openModal({title:(mode==='sign'?'Gửi Bảng kê 02 sang Ký số':'Tải PDF Bảng kê 02')+(one?' · phiếu '+(one.no||'mới'):' · tháng '+m.slice(5)+'/'+m.slice(0,4)),wide:true,
    html:'<p class="hint" style="margin-top:0">'+rows.length+' dòng · '+money(rows.reduce((s,r)=>s+r.amt,0))+'. Thông tin dưới đây in ở đầu và cuối bảng kê, được nhớ cho lần sau.</p><div class="fg">'
      +f('name','Tên doanh nghiệp',v.name,'w2')+f('tax','Mã số thuế',v.tax)+f('address','Địa chỉ',v.address,'w3')
      +f('phone','Số điện thoại',v.phone)+f('buyPlace','Địa chỉ nơi tổ chức thu mua',v.buyPlace,'w2','VD: Điểm thu mua Krông Pắc, Đắk Lắk')
      +f('preparer','Người lập bảng kê',v.preparer)+f('director','Người đại diện / được ủy quyền',v.director)
      +'<div class="f"><label for="bk_date">Ngày lập</label><input id="bk_date" type="date" value="'+(one?(one.date||todayISO()):(v.lastDate&&v.lastDate.slice(0,7)===m?v.lastDate:lastISO))+'"></div>'
      +f('bkNo','Số bảng kê',one?(one.bkNo||''):(v.bkNo&&v.bkMonth===m?v.bkNo:''),'','VD: BK02-'+m.slice(5)+'/'+m.slice(0,4))
      +f('formCode','Mẫu số (in góc trên)',v.formCode,'w2')+f('formNote','Căn cứ ban hành mẫu',v.formNote,'w3')
      +'</div>'+(mode==='sign'?'<div class="alert info" style="margin-top:10px">Bảng kê được tạo PDF rồi lưu vào <b>Chứng từ và ký số → Hồ sơ ký số</b> (loại "Bảng kê 02"), sau đó mở trình ký để đặt chữ ký và ký số.</div>':''),
    actions:[{label:'Hủy',fn:closeModal},{label:mode==='sign'?'Tạo PDF và mở trình ký':'Tải PDF',cls:'p',fn:()=>bkPdfGo(mode)}]});
}
let BK_LIB=null, BK_SCOPE=null;
async function bkPdfGo(mode){
  const g=id=>{ const e=document.getElementById('bk_'+id); return e?e.value.trim():''; };
  const one=BK_SCOPE; const m=one?(one.date||todayISO()).slice(0,7):bkMonth(); const info={name:g('name'),tax:g('tax'),address:g('address'),phone:g('phone'),buyPlace:g('buyPlace'),preparer:g('preparer'),director:g('director'),formCode:g('formCode'),formNote:g('formNote')};
  const date=g('date'), bkNo=g('bkNo');
  try{ localStorage.setItem(BK_INFO_KEY(),JSON.stringify(Object.assign({},info,one?{}:{lastDate:date,bkNo,bkMonth:m}))); }catch(e){}
  const btns=[...document.querySelectorAll('.modal .mf button, .modal button')]; btns.forEach(b=>b.disabled=true);
  toast('Đang tạo PDF…');
  try{
    BK_LIB=BK_LIB||await import('/app/bk02-pdf.js?v='+(document.querySelector('meta[name="app-version"]')||{content:''}).content);
    const rows=one?docBkRows(one):bkRows(m);
    const bytes=await BK_LIB.makeBk02Pdf({company:{name:info.name,tax:info.tax,address:info.address,phone:info.phone},buyPlace:info.buyPlace,preparer:info.preparer,director:info.director,formCode:info.formCode,formNote:info.formNote,month:m,date,bkNo,rows,headDate:one?one.date:''});
    const fname='Bang-ke-02_'+(one?(one.no||'phieu-moi')+'_'+(one.date||''):m)+(bkNo?'_'+bkNo.replace(/[^\w.-]+/g,'-'):'')+'.pdf';
    const blob=new Blob([bytes],{type:'application/pdf'});
    if(mode==='sign'){
      const form=new FormData(); form.append('file',new File([blob],fname,{type:'application/pdf'})); form.append('title','Bảng kê 02 '+(one?'phiếu '+(one.no||'mới')+' ngày '+fd(one.date):'tháng '+m.slice(5)+'/'+m.slice(0,4))+(bkNo?' ('+bkNo+')':'')); form.append('category','Bảng kê 02'); form.append('note',rows.length+' dòng, tổng '+fm(rows.reduce((s,r)=>s+r.amt,0))+' đ');
      const r=await fetch('/api/kyso/docs',{method:'POST',body:form,credentials:'same-origin'}); const j=await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(j.message||j.error||('Lỗi '+r.status));
      aud('Gửi Bảng kê 02 sang Ký số',one?(one.no||'BK02'):'BK02 '+m,'',fname,'');
      UI.modal=null; save(); location.hash='#/kyso/edit/'+j.id; toast('Đã lưu vào Hồ sơ ký số. Đặt chữ ký rồi bấm Ký.');
    } else {
      const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=fname; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },1500);
      aud('Tải PDF Bảng kê 02',one?(one.no||'BK02'):'BK02 '+m,'',fname,''); UI.modal=null; commit(); toast('Đã tải '+fname);
    }
  }catch(e){ console.error(e); if(window.SF_LOG) SF_LOG(e,'bk02pdf'); toast('Không tạo được PDF: '+e.message,true); btns.forEach(b=>b.disabled=false); }
}

/* Lãi lỗ theo container: doanh thu (phiếu xuất có số container) − giá vốn FIFO − chi phí bán hàng gắn với phiếu xuất. */
function vContainers(){
  const outs=S.docs.outbounds.filter(d=>d.status==='POSTED'&&d.containerNo).sort((a,b)=>a.date<b.date?-1:1);
  const allocs=allAllocs(S);
  const rows=outs.map(o=>{ const qty=o.lines.reduce((s,l)=>s+(+l.qty||0),0), rev=obAmt(o);
    const cogs=r0(allocs.filter(a=>a.outboundId===o.id).reduce((s,a)=>s+a.totalCost-a.returnedQty*a.unitCost,0));
    const sell=r0(S.docs.costs.filter(c=>c.status==='POSTED'&&c.outboundRef===o.id).reduce((s,c)=>s+c.lines.reduce((t,cl)=>t+(cl.capitalize?0:(+cl.amount||0)),0),0));
    const L=o.customerId?ledgerOf('customer',o.customerId).docs.find(z=>z.d.id===o.id):null;
    return {o,qty,rev,cogs,sell,gp:rev-cogs-sell,rem:L?L.rem:0}; });
  const T=k=>rows.reduce((s,r)=>s+r[k],0);
  return head('Lãi lỗ theo container','Doanh thu theo giá bán trên phiếu xuất; giá vốn tính theo FIFO (gồm giá mua và chi phí thu mua vốn hóa); chi phí bán hàng là các khoản chi phí gắn với container (đóng gói, xe lạnh, kiểm dịch, hải quan, cửa khẩu).','')
   +kpis([kpi('Số container',String(rows.length),fq(T('qty'))+' kg'),kpi('Doanh thu',money(T('rev'))),kpi('Lãi gộp',money(T('gp')),T('rev')?(T('gp')/T('rev')*100).toFixed(1)+'% doanh thu':''),kpi('Khách còn nợ',money(T('rem')))])
   +'<div class="panel"><div class="tw"><table class="t"><thead><tr><th>Container</th><th>Ngày xuất</th><th>Khách hàng</th><th class="n">Khối lượng (kg)</th><th class="n">Chênh lệch cân</th><th class="n">Doanh thu</th><th class="n">Giá vốn FIFO</th><th class="n">Chi phí bán hàng</th><th class="n">Lãi gộp</th><th class="n">Lãi/kg</th><th class="n">Còn phải thu</th></tr></thead><tbody>'
   +(rows.map(r=>'<tr><td><b>'+esc(r.o.containerNo)+'</b><div class="hint">'+docLk('outbounds',r.o.id,r.o.no)+(r.o.sealNo?' · seal '+esc(r.o.sealNo):'')+'</div></td><td>'+fd(r.o.date)+'</td><td title="'+esc((cus(r.o.customerId)||{}).name||'')+'">'+esc((cus(r.o.customerId)||{}).code||'')+'</td><td class="n">'+fq(r.qty)+'</td><td class="n">'+(r.o.weighDiff?'−'+fq(r.o.weighDiff)+' kg':'—')+'</td><td class="n">'+fm(r.rev)+'</td><td class="n">'+fm(r.cogs)+'</td><td class="n">'+fm(r.sell)+'</td><td class="n'+(r.gp<0?' failc':'')+'"><b>'+fm(r.gp)+'</b></td><td class="n">'+(r.qty?fm(r.gp/r.qty):'—')+'</td><td class="n">'+fm(r.rem)+'</td></tr>').join('')||'<tr><td colspan="11">'+empty('Chưa có phiếu xuất nào ghi số container','Nhập số container ở phiếu xuất để theo dõi lãi lỗ.')+'</td></tr>')
   +'</tbody><tfoot><tr><td colspan="3">Tổng cộng</td><td class="n">'+fq(T('qty'))+'</td><td></td><td class="n">'+fm(T('rev'))+'</td><td class="n">'+fm(T('cogs'))+'</td><td class="n">'+fm(T('sell'))+'</td><td class="n">'+fm(T('gp'))+'</td><td class="n">'+(T('qty')?fm(T('gp')/T('qty')):'—')+'</td><td class="n">'+fm(T('rem'))+'</td></tr></tfoot></table></div></div>';
}

/* ---- Bổ sung vào phiếu nhập / phiếu xuất / chi phí ---- */
const headEnd='</div></div></div>';
// Chèn thêm ô vào lưới thông tin chung (sau ô cuối cùng, trước khi đóng lưới).
const injectHead=(html,extra)=>{ const i=html.indexOf(headEnd); return i>0?html.slice(0,i+6)+extra+html.slice(i+6):html; };
const _fReceipt=fReceipt;
fReceipt=function(){
  const d=ED.doc, s=sup(d.supplierId)||{};
  if(INP()&&d.purchaseDoc!=='bk02') return fReceiptInput(d,s);
  const def=supIsPerson(s)?'bk02':'invoice';
  // Tự chọn theo nhà cung cấp; đổi nhà cung cấp thì chọn lại, trừ khi người dùng đã tự đổi chứng từ mua.
  if(d.status==='DRAFT'&&d.supplierId&&(!d.purchaseDoc||(d.pdFor!==d.supplierId&&d.purchaseDoc===d.pdAuto))){ d.purchaseDoc=def; d.pdAuto=def; d.pdFor=d.supplierId; }
  const why=d.supplierId?(def==='bk02'?'Tự chọn: người bán cá nhân'+(s.kind?' ('+s.kind+')':'')+' không có hóa đơn':'Tự chọn: '+(s.kind||'người bán có pháp nhân / MST')+' xuất hóa đơn'):'';
  const extra=fSel('Chứng từ mua','h.purchaseDoc',opt([{v:'bk02',l:'Bảng kê 02 (người bán không có hóa đơn)'},{v:'invoice',l:'Hóa đơn, chứng từ của người bán'}],d.purchaseDoc||def),{w:'w2'}).replace(/<\/div>$/,(why&&d.purchaseDoc===def?'<small class="hint">'+esc(why)+'</small>':(why?'<small class="hint">Đã chọn khác gợi ý ('+(def==='bk02'?'Bảng kê 02':'hóa đơn')+')</small>':''))+'</div>')
    +fIn('Số bảng kê','h.bkNo',d.bkNo||'','text',{ph:'VD: BK02-11/2026'})+fIn('Hạn thanh toán','h.dueDate',d.dueDate||'','date')
    +((d.purchaseDoc||def)==='bk02'?'<div class="f w2"><label>Bảng kê 02 của phiếu này</label><div class="bk-acts"><button class="btn" type="button" data-act="bkPdf" data-a="dl" data-b="doc">'+ico('dl')+'Tải PDF bảng kê</button><button class="btn" type="button" data-act="bkPdf" data-a="sign" data-b="doc">'+ico('check')+'Gửi sang Ký số</button></div></div>':'');
  let html=injectHead(_fReceipt(),extra);
  if(d.status==='POSTED'&&d.supplierId){ const z=ledgerOf('supplier',d.supplierId).docs.find(x=>x.d.id===d.id); if(z) html+='<div class="panel mt"><div class="ph"><h2>Thanh toán</h2><span class="sp"></span>'+payPill(z)+'</div><div class="pb">Giá trị '+money(z.amt)+' · Đã trả '+money(z.paid)+' · Còn lại <b>'+money(z.rem)+'</b> · Hạn '+fd(z.due)+' · '+lk('goDebt','sup/'+d.supplierId,'','Xem công nợ '+(s.name||''))+'</div></div>'; }
  return html;
};
// Phiếu nhập vật tư nông nghiệp: luôn mua có hóa đơn GTGT, không có Bảng kê 02.
function fReceiptInput(d,s){
  if(d.status==='DRAFT'&&!d.purchaseDoc) d.purchaseDoc='invoice';
  const extra=fIn('Hạn thanh toán','h.dueDate',d.dueDate||'','date')+fIn('Số đơn đặt hàng / hợp đồng','h.poNo',d.poNo||'','text',{ph:'Nếu có'});
  let html=injectHead(_fReceipt(),extra).replace('>Số hóa đơn</label>','>Số hóa đơn GTGT</label>');
  if(d.status==='POSTED'&&d.supplierId){ const z=ledgerOf('supplier',d.supplierId).docs.find(x=>x.d.id===d.id); if(z) html+='<div class="panel mt"><div class="ph"><h2>Thanh toán</h2><span class="sp"></span>'+payPill(z)+'</div><div class="pb">Giá trị '+money(z.amt)+' · Đã trả '+money(z.paid)+' · Còn lại <b>'+money(z.rem)+'</b> · Hạn '+fd(z.due)+' · '+lk('goDebt','sup/'+d.supplierId,'','Xem công nợ '+(s.name||''))+'</div></div>'; }
  return html;
}
const _fOutbound=fOutbound;
fOutbound=function(){
  const d=ED.doc;
  const cont=!INP()||d.containerNo||d.sealNo||+d.weighDiff;
  const extra=(cont?fIn('Số container','h.containerNo',d.containerNo||'','text',{ph:'VD: TGHU 812345-6'})+fIn('Số seal','h.sealNo',d.sealNo||'')+fIn('Chênh lệch cân (kg)','h.weighDiff',d.weighDiff||'','number',{ph:'Cân khách thấp hơn cân kho'})+((cus(d.customerId)||{}).kind!=='Xuất khẩu'?fIn('Số hóa đơn GTGT','h.vatNo',d.vatNo||'','text',{ph:'Hóa đơn xuất cho khách'}):''):fIn('Số hóa đơn GTGT','h.vatNo',d.vatNo||'','text',{ph:'Hóa đơn xuất cho khách'}))+fIn('Hạn thanh toán','h.dueDate',d.dueDate||'','date');
  let html=injectHead(_fOutbound(),extra);
  const tq=d.lines.reduce((s,l)=>s+(+l.qty||0),0), tv=obAmt(d);
  html+='<div class="panel mt"><div class="ph"><h2>Giá bán & doanh thu</h2><span class="hint">Giá bán dùng để tính công nợ phải thu và lãi lỗ; không ảnh hưởng giá vốn FIFO.</span></div><div class="tw"><table class="t"><thead><tr><th>Sản phẩm</th><th class="n">Số lượng</th><th>Đơn giá bán (đ)</th><th class="n">Thành tiền</th></tr></thead><tbody>'
    +d.lines.map((l,i)=>'<tr><td>'+esc(l.productId?pName(l.productId):'—')+'</td><td class="n">'+fq(l.qty)+'</td><td class="in">'+cellIn('l.'+i+'.price',l.price,'number',140)+'</td><td class="n">'+fm((+l.qty||0)*(+l.price||0))+'</td></tr>').join('')
    +'</tbody><tfoot><tr><td>Tổng cộng</td><td class="n">'+fq(tq)+'</td><td></td><td class="n">'+fm(tv)+'</td></tr></tfoot></table></div></div>';
  if(d.status==='POSTED'&&d.outType==='Sales'&&d.customerId){ const z=ledgerOf('customer',d.customerId).docs.find(x=>x.d.id===d.id); if(z) html+='<div class="panel mt"><div class="ph"><h2>Thu tiền</h2><span class="sp"></span>'+payPill(z)+'</div><div class="pb">Doanh thu '+money(z.amt)+' · Đã thu '+money(z.paid)+' · Còn lại <b>'+money(z.rem)+'</b> · Hạn '+fd(z.due)+' · '+lk('goDebt','cus/'+d.customerId,'','Xem công nợ khách hàng')+'</div></div>'; }
  return html;
};
const _fCost=fCost;
fCost=function(){
  const d=ED.doc;
  if(INP()){ const os=S.docs.outbounds.filter(o=>o.status==='POSTED'&&o.outType==='Sales'||o.id===d.outboundRef).sort((a,b)=>a.date<b.date?1:-1).slice(0,300);
    return injectHead(_fCost(),fSel('Gắn với phiếu xuất bán (chi phí bán hàng)','h.outboundRef',opt(os.map(o=>({v:o.id,l:o.no+' · '+fd(o.date)+' · '+((cus(o.customerId)||{}).name||'')})),d.outboundRef,'— không gắn —'),{w:'w2'})); }
  const outs=S.docs.outbounds.filter(o=>o.status==='POSTED'&&o.containerNo||o.id===d.outboundRef);
  const extra=fSel('Gắn với container (chi phí bán hàng)','h.outboundRef',opt(outs.map(o=>({v:o.id,l:o.containerNo+' · '+o.no+' · '+fd(o.date)})),d.outboundRef,'— không gắn —'),{w:'w2'});
  return injectHead(_fCost(),extra);
};

/* ---- Điều hướng & thao tác ---- */
const _view=view;
view=function(r){ return r[0]==='debt'?vDebt(r[1],r[2]):_view(r); };
const _titleOf=titleOf;
titleOf=function(){ if(ROUTE[0]==='debt'){ const m={sup:'Công nợ nhà cung cấp',cus:'Công nợ khách hàng'}; if(m[ROUTE[1]]) return m[ROUTE[1]]; } return _titleOf(); };
Object.assign(ACT,{
  goDebt:d=>go('debt/'+d.a),
  payNew:d=>{ if(!canDebt()){ toast('Bạn không có quyền lập phiếu thu/chi.',true); return; } openPay(d.a,d.b||''); },
  payCancel:d=>{ const p=pays().find(x=>x.id===d.a); if(!p) return;
    openModal({title:'Hủy '+p.no,html:'<p>Hủy phiếu '+esc(p.no)+' ('+fm(p.amount)+' đ, '+esc(partyName(p))+')? Công nợ sẽ được tính lại. Phiếu vẫn được giữ trong danh sách với trạng thái Đã hủy.</p>',actions:[{label:'Quay lại',fn:closeModal},{label:'Hủy phiếu',cls:'d',fn:()=>{ p.status='CANCELLED'; p.cancelledBy=me().name; p.cancelledAt=new Date().toISOString(); aud('Hủy phiếu thu/chi',p.no,fm(p.amount),'Đã hủy',''); UI.modal=null; toast('Đã hủy '+p.no); commit(); }}]}); },
  bkPdf:d=>bkPdfDialog(d.a,d.b),
  bkPdfGo:d=>bkPdfGo(d.a),
  bkExport:()=>{ if(noExport()) return; const m=bkMonth(); const rows=bkRows(m); const v=bkInfo();
    if(typeof XLSX==='undefined'){ toast('Chưa tải được thư viện Excel.',true); return; }
    // Bố cục theo Mẫu số 02/TNDN (Thông tư 20/2026/TT-BTC)
    const aoa=[[v.formCode+'\n'+v.formNote],[],['BẢNG KÊ THU MUA HÀNG HÓA, DỊCH VỤ\nKHÔNG CÓ HÓA ĐƠN'],['(Tháng '+m.slice(5)+' năm '+m.slice(0,4)+')'],[],
      ['- Tên doanh nghiệp: '+(v.name||'')],['- Mã số thuế: '+(v.tax||'')],['- Địa chỉ: '+(v.address||'')],['- Số điện thoại: '+(v.phone||'')],['- Địa chỉ nơi tổ chức thu mua: '+(v.buyPlace||'')],
      ['Ngày tháng năm mua hàng','Người bán','','','','Hàng hóa, dịch vụ mua vào','','','','Ghi chú'],
      ['','Tên người bán','Địa chỉ','Số căn cước','Số điện thoại (nếu có)','Tên hàng hóa, dịch vụ','Số lượng, trọng lượng','Đơn giá','Tổng giá thanh toán',''],
      [1,2,3,4,5,6,7,8,9,10]];
    const r0i=aoa.length;
    rows.forEach(r=>aoa.push([fd(r.date),r.name,r.address,r.idNo,r.phone,r.item,r.qty,r.price,r.amt,r.docNo]));
    aoa.push(['','Tổng','','','','',rows.reduce((s,r)=>s+r.qty,0),'',rows.reduce((s,r)=>s+r.amt,0),'']);
    const sig=aoa.length+1;
    aoa.push([],['','','Người lập bảng kê','','','Ngày …. tháng …. năm '+m.slice(0,4)],['','','(Ký, ghi rõ họ tên)','','','Người đại diện hoặc người được ủy quyền của doanh nghiệp'],['','','','','','(Ký tên, đóng dấu)'],[],[],[],['','',v.preparer||'','','',v.director||''],[],
      ['Ghi chú:'],['- Căn cứ vào số thực tế các hàng hóa, dịch vụ mà doanh nghiệp mua của người bán không có hóa đơn, lập bảng kê khai theo thứ tự thời gian mua, doanh nghiệp ghi đầy đủ các chỉ tiêu trên bảng kê, tổng hợp bảng kê hàng tháng.']);
    const wb=XLSX.utils.book_new(), ws=XLSX.utils.aoa_to_sheet(aoa);
    const M=(r1,c1,r2,c2)=>({s:{r:r1,c:c1},e:{r:r2,c:c2}}); const hr=r0i-3, tr=r0i+rows.length;
    ws['!merges']=[M(0,0,0,3),M(2,0,2,9),M(3,0,3,9),M(5,0,5,9),M(6,0,6,9),M(7,0,7,9),M(8,0,8,9),M(9,0,9,9),M(hr,0,hr+1,0),M(hr,1,hr,4),M(hr,5,hr,8),M(hr,9,hr+1,9),M(tr,1,tr,5),M(aoa.length-1,0,aoa.length-1,9)];
    ws['!cols']=[{wch:12},{wch:28},{wch:32},{wch:15},{wch:14},{wch:26},{wch:13},{wch:12},{wch:16},{wch:10}];
    XLSX.utils.book_append_sheet(wb,ws,'02-TNDN'); XLSX.writeFile(wb,'Bang-ke-02-TNDN_'+m+'.xlsx'); }
});
})();
