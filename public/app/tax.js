/* Nhóm trang Thuế & tuân thủ (#/tax/…), cảnh báo ở Bảng tổng quan và nhắc tại phiếu chi, phiếu hủy, hồ sơ nhà cung cấp.
 * Phép tính và nội dung nằm ở taxrule.js; kiểm kê ở count.js. Trang chỉ nhắc, không chặn lưu và không sửa phiếu đã ghi sổ.
 * Ghi thêm: S.taxBook (số liệu ngoài phần mềm), taxInfo của phiếu xuất (hóa đơn, thuế đầu vào), vatNext của sản phẩm. */
(function(){
const R=window.TAX, D=()=>window.DEBT||{}, INP=()=>BIZ.isTrade();
const H=()=>({rcAmt:D().rcAmt,obAmt:D().obAmt,isBk:D().isBk,isPerson:D().supIsPerson});
const X=()=>({fresh:!INP(),isExport:o=>!!(window.OPS_EXPORT&&OPS_EXPORT.isExport(o))});
const lst=(a,n)=>a.slice(0,n||3).join(', ')+(a.length>(n||3)?' và '+(a.length-(n||3))+' mục khác':'');
const ty=n=>{ const v=(+n||0)/1e9; return (Math.abs(v)<10?v.toFixed(2):v.toFixed(1)).replace('.',',')+' tỷ'; };
const d2=s=>s?s.slice(8)+'/'+s.slice(5,7):'';
const addD=(s,n)=>{ const d=new Date(s+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); };
const U=()=>UI.tx=UI.tx||{m:'',st:'',inv:'90',q:'',o:'',y:'',bk:'',n:''};
const canW=()=>can('debt')||can('post');
const book=()=>S.taxBook=S.taxBook||{};
const files=(k,id)=>window.DOC_FILES&&DOC_FILES.has?DOC_FILES.has(k,id):null;
const link=(go,t)=>'<a class="lnk" href="#/'+go+'">'+esc(t)+'</a>';
const btn=(go,t,p)=>'<a class="btn sm'+(p?' p':'')+'" href="#/'+go+'">'+esc(t)+'</a>';
const pill=(c,t)=>'<span class="pill '+c+'">'+esc(t)+'</span>';
const tile=(l,v,s,c)=>'<div class="db-kpi '+(c||'')+'"><div class="t"><span>'+esc(l)+'</span></div><div class="vr"><b>'+v+'</b></div><div class="s">'+(s||'')+'</div></div>';
const tiles=a=>'<div class="db-kpis">'+a.join('')+'</div>';
const panel=(t,right,body)=>'<div class="panel"><div class="ph"><h2>'+esc(t)+'</h2><span class="sp"></span>'+(right||'')+'</div>'+body+'</div>';
const table=(cols,rows,foot,none)=>'<div class="tw"><table class="t"><thead><tr>'+cols.map(c=>c[0]==='>'?'<th class="n">'+esc(c.slice(1))+'</th>':'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+(rows.join('')||'<tr><td colspan="'+cols.length+'">'+empty(none||'Chưa có dữ liệu','')+'</td></tr>')+'</tbody>'+(foot?'<tfoot>'+foot+'</tfoot>':'')+'</table></div>';
const note=t=>'<div class="alert info mt"><div>'+t+'</div></div>';
const money=n=>fm(n)+' đ';
const months=()=>{ const t=todayISO().slice(0,7), m=new Set([t]); S.docs.receipts.forEach(d=>{ if(d.status==='POSTED') m.add(d.date.slice(0,7)); }); (S.payments||[]).forEach(p=>m.add(p.date.slice(0,7))); return [...m].filter(x=>x<=t).sort().reverse(); };
const mName=m=>'Tháng '+m.slice(5)+'/'+m.slice(0,4), mEnd=m=>new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7),0)).toISOString().slice(0,10);
const curM=()=>U().m||todayISO().slice(0,7);
const mSel=()=>'<select data-ui="tx.m" aria-label="Tháng">'+opt(months().map(m=>({v:m,l:mName(m)})),curM())+'</select>';

/* Khai theo tháng hay quý: kế toán chọn một lần cho cả đơn vị; chưa chọn thì đoán theo doanh thu năm trước */
function yearRev(y){ const b=book(), p=b['prev:'+y]; return p&&+p.total>0?+p.total:R.revenue(S,H(),y)+(+(b['rev:'+y]||{}).other||0); }
function period(){ const v=(book().period||{}).v; return v==='m'||v==='q'?v:yearRev(+todayISO().slice(0,4)-1)>5e10?'m':'q'; }
const nextDue=()=>{ const t=todayISO(), y=+t.slice(0,4), p=period(); return R.deadlines(p,y).concat(R.deadlines(p,y+1)).filter(x=>x.d>=t&&/GTGT, TNCN/.test(x.t))[0]; };
/* Kỳ tính thuế ứng với một hạn nộp: tháng trước hoặc quý trước của hạn gốc */
function rangeOf(x){ const y=+x.raw.slice(0,4), m=+x.raw.slice(5,7), n=period()==='m'?1:3, e=new Date(Date.UTC(y,m-1,0)), s=new Date(Date.UTC(y,m-1-n,1)); return [s.toISOString().slice(0,10),e.toISOString().slice(0,10)]; }

const invoiceRows=(from,to)=>{ const t=todayISO(), x=X(); return R.noInvoice(S,from,to).map(o=>({o,amt:D().obAmt(o),due:R.invoiceDue(x,o),late:R.lateDays(x,o,t),ex:x.isExport(o),rate:R.rateOf(S,x,o)})).sort((a,b)=>(b.late===null?-1:b.late)-(a.late===null?-1:a.late)||(a.o.date<b.o.date?-1:1)); };
const bkOf=(from,to)=>R.bkRows(S,H(),from,to,id=>files('receipts',id));
const hasExport=()=>{ const x=X(); return !INP()&&S.docs.outbounds.some(o=>o.status!=='CANCELLED'&&x.isExport(o)); };

/* ---- 0. Việc cần làm ---- */
const LV={bad:['Cần xử lý','bad'],warn:['Cần bổ sung','warn'],info:['Sắp tới','info'],ok:['Ổn','ok']};
function checks(){
  const t=todayISO(), y=t.slice(0,4), from=y+'-01-01', h=H(), out=[], over=t>R.VAT_END, names=a=>lst(a.map(p=>p.name)), nos=a=>lst(a.map(d=>d.no));
  const add=(lvl,n,ok,bad,why,go)=>out.push({lvl:n?lvl:'ok',n,t:n?bad:ok,why,go});
  const c=R.cashRows(S,h,from,t), risk=c.filter(r=>r.st==='rui'), free=c.filter(r=>r.st==='mien');
  add('bad',risk.length,'Không có khoản tiền mặt vượt ngưỡng 5 triệu đồng một ngày',new Set(risk.map(r=>r.s.id)).size+' người bán nhận tiền mặt cho lần mua từ 5 triệu đồng một ngày',
    risk.length?names([...new Set(risk.map(r=>r.s))])+'. '+money(R.sumOf(risk,'cash'))+' có thể bị loại chi phí.':'Tính theo từng người bán, từng ngày, trong năm '+y+'.'+(free.length?' '+free.length+' ngày mua được miễn vì người bán ở địa bàn khó khăn.':''),'tax/tienmat');
  const rcs=S.docs.receipts.filter(d=>d.status==='POSTED'&&d.date>=from&&d.date<=t);
  if(!INP()){
    const b=bkOf(from,t), who=b.filter(r=>r.it.idNo!=='ok'||r.it.address!=='ok');
    add('bad',who.length,'Người bán trên Bảng kê 02 đủ CCCD và địa chỉ',who.length+' người bán thiếu CCCD hoặc địa chỉ',who.length?names(who.map(r=>r.s))+'.':b.length+' người bán theo bảng kê trong năm '+y+'.','tax/bangke');
    const nb=rcs.filter(d=>h.isBk(d)&&!d.bkNo); add('warn',nb.length,'Phiếu mua không hóa đơn đã có số bảng kê',nb.length+' phiếu nhập chưa ghi số bảng kê',nb.length?nos(nb)+'.':'Mỗi tháng lập một bảng kê.','list/receipts');
  }
  const ni=rcs.filter(d=>!h.isBk(d)&&!d.invoiceNo);
  add(INP()?'bad':'warn',ni.length,'Phiếu nhập có hóa đơn đã ghi số hóa đơn',ni.length+' phiếu nhập thiếu số hóa đơn',ni.length?nos(ni)+'.':'Dùng để đối chiếu với hóa đơn đầu vào.','list/receipts');
  const iv=invoiceRows(from,t), lt=iv.filter(r=>r.late>0);
  add(lt.length?'bad':'warn',iv.length,'Phiếu xuất bán đều có số hóa đơn',iv.length+' phiếu xuất bán chưa có số hóa đơn',iv.length?nos(iv.map(r=>r.o))+'.'+(lt.length?' '+lt.length+' phiếu đã quá ngày phải lập.':''):'Trong năm '+y+'.','tax/hoadon');
  const v8=R.vat8(S), wait=v8.filter(p=>!p.vatNext);
  if(v8.length||over) add(over?'bad':'info',wait.length,v8.length?v8.length+' sản phẩm 8% đã duyệt đổi sang 10%':'Danh mục không còn sản phẩm ghi 8%',wait.length+' sản phẩm đang ghi thuế suất 8%',wait.length?names(wait)+'. '+(over?'Từ 01/01/2027 mức này là 10%.':'Duyệt trước, đến 01/01/2027 phần mềm mới đổi.'):v8.length?'Phần mềm tự đổi từ 01/01/2027.':'Mức giảm 2% đã hết hiệu lực.','tax/thuesuat');
  const vc=R.vatChem(S); if(vc.length) add('warn',vc.length,'',vc.length+' phân bón, thuốc BVTV không ghi 5%',names(vc)+'. Kiểm tra lại thuế suất trong danh mục.','m/products');
  const dp=R.noApprover(S,from,t); add('warn',dp.length,'Phiếu hủy hàng đều có người phê duyệt',dp.length+' phiếu hủy chưa ghi người phê duyệt',dp.length?nos(dp)+'. Cần quyết định hủy và biên bản hủy.':'Kèm biên bản xác định giá trị, quyết định hủy, biên bản hủy.','list/disposals');
  const rank={bad:0,warn:1,info:2,ok:3}; return out.sort((a,b)=>rank[a.lvl]-rank[b.lvl]);
}
function vTodo(){
  const t=todayISO(), L=checks(), n=L.filter(x=>x.lvl!=='ok').length, p=period(), y=+t.slice(0,4), next=R.deadlines(p,y).concat(R.deadlines(p,y+1)).filter(x=>x.d>=t).slice(0,4), v=yearRev(y), m=R.nearMark(v);
  return head('Thuế & tuân thủ','Dành cho ngành: '+esc(BIZ.label())+'. Cập nhật đến '+fd(R.UPDATED)+'.')
    +(t>=R.STALE?'<div class="alert warn"><div>Nội dung đã lâu chưa cập nhật, quy định có thể đã đổi. Kiểm tra văn bản mới trước khi áp dụng.</div></div>':'')
    +'<div class="tx-g">'+panel('Tự kiểm trên số liệu của đơn vị',pill(n?'warn':'ok',n?n+' việc':'Không có việc'),'<div class="tx-l">'+L.map(x=>'<div class="tx-row">'+pill(LV[x.lvl][1],LV[x.lvl][0])+'<div class="tx-b"><b>'+esc(x.t)+'</b><p>'+esc(x.why)+'</p></div>'+(x.n?'<div class="tx-a">'+btn(x.go,'Mở')+'</div>':'')+'</div>').join('')+'</div>')
    +'<div>'+panel('Hạn nộp sắp tới',btn('tax/lich','Xem cả năm'),'<div class="tx-l">'+next.map(x=>dueRow(x,t)).join('')+'</div>')
    +'<div class="mt">'+panel('Doanh thu năm '+y,btn('tax/doanhthu','Mở'),'<div class="pb"><b class="tx-big">'+ty(v)+' đồng</b><p class="hint" style="margin:6px 0 0">'+esc(m?'Gần mốc '+ty(m[0])+'. '+m[1]:'Chưa gần mốc thuế nào.')+'</p></div>')+'</div>'+tinBox()+'</div></div>';
}
function dueRow(x,t){ const n=daysBetween(t,x.d); return '<div class="tx-row tx-d"><time>'+fd(x.d)+'</time><div class="tx-b"><b>'+esc(x.t)+'</b>'+(x.n?'<p>'+esc(x.n)+'</p>':'')+'</div>'+pill(n<=2?'bad':n<=7?'warn':'mute',n===0?'Hôm nay':'Còn '+n+' ngày')+'</div>'; }

/* ---- 1. Tiền mặt ---- */
const CST={rui:['bad','Có rủi ro'],mien:['info','Được miễn'],duoi:['ok','Dưới ngưỡng'],ck:['mute','Chuyển khoản'],chua:['mute','Chưa trả']};
function vCash(){
  const f=U(), m=curM(), all=R.cashRows(S,H(),m+'-01',mEnd(m)), risk=all.filter(r=>r.st==='rui'), free=all.filter(r=>r.st==='mien'), L=all.filter(r=>!f.st||r.st===f.st);
  return head('Tiền mặt theo người bán, theo ngày','Cộng tất cả lần mua của một người trong ngày, không xét từng phiếu.',expBtn('tienmat','','taxCsv','Xuất CSV'))
    +tiles([tile('Có rủi ro bị loại chi phí',money(R.sumOf(risk,'cash')),new Set(risk.map(r=>r.s.id)).size+' người bán',risk.length?'neg':''),tile('Được miễn',money(R.sumOf(free,'cash')),'Người bán ở địa bàn khó khăn'),tile('Ngưỡng áp dụng',money(R.CASH_LIMIT),'Mỗi người bán, mỗi ngày')])
    +panel('Mua trong tháng',mSel()+' <select data-ui="tx.st" aria-label="Kết quả">'+opt(Object.entries(CST).map(([v,x])=>({v,l:x[1]})),f.st,'Tất cả kết quả')+'</select>',
      table(['Người bán','Ngày','>Tổng mua (đ)','>Tiền mặt (đ)','>Chuyển khoản (đ)','Kết quả','Chứng từ'],L.map(r=>'<tr><td><b>'+esc(r.s.name)+'</b></td><td>'+fd(r.date)+'</td><td class="n">'+(r.adv?'<span class="hint">Ứng trước</span>':fm(r.buy))+'</td><td class="n">'+fm(r.cash)+'</td><td class="n">'+fm(r.bank)+'</td><td>'+pill(CST[r.st][0],CST[r.st][1])+'</td><td>'+r.docs.slice(0,3).map(d=>docLk('receipts',d.id,d.no)).join(' ')+(r.docs.length>3?' +'+(r.docs.length-3):'')+(r.ps.length?'<div class="hint">'+esc(lst(r.ps.map(p=>p.no),3))+'</div>':'')+'</td></tr>'),'','Không có lần mua nào trong tháng'))
    +note('Khoản trả được chia vào phiếu nhập giống trang Công nợ: phiếu được chọn trước, phần còn lại trừ vào phiếu cũ nhất. Căn cứ Nghị định 320/2025/NĐ-CP, sửa đổi bởi Nghị định 441/2026/NĐ-CP.');
}

/* ---- 2. Thuế suất ---- */
function vVat(){
  const t=todayISO(), over=t>R.VAT_END, L=R.vat8(S), wait=L.filter(p=>!p.vatNext), done=S.products.filter(p=>p.vat==='10%'&&p.vatFrom), rest=S.products.filter(p=>p.status==='Active'&&p.vat!=='8%'&&!p.vatFrom), ok=can('master')||can('post');
  const why=p=>p.ptype==='Phân bón'||p.ptype==='Thuốc bảo vệ thực vật'?(p.vat==='5%'?'Phân bón, thuốc BVTV chịu 5%, không thuộc diện giảm 2%':'Phân bón, thuốc BVTV thường chịu 5%, cần kiểm tra lại'):p.vat==='10%'?'Đang ở mức 10%':p.vat?'Không thuộc diện giảm 2%':'Chưa ghi thuế suất, cần bổ sung';
  return head('Chuyển thuế suất 8% về 10%','Áp dụng cho hàng giao từ 01/01/2027. Chứng từ đã lập giữ nguyên.',wait.length&&ok?'<button class="btn p" data-act="taxVat">'+(over?'Đổi sang 10%':'Duyệt đổi từ 01/01/2027')+'</button>':'')
    +'<div class="alert '+(wait.length?'warn':'info')+'"><div>'+(over?(wait.length?'Mức 8% đã hết hiệu lực từ 01/01/2027, còn '+wait.length+' sản phẩm chưa đổi.':'Danh mục không còn sản phẩm ghi 8%.'):'Còn '+daysBetween(t,'2027-01-01')+' ngày. Kế toán duyệt trước, đến 01/01/2027 phần mềm mới đổi.')+'</div></div>'
    +panel(L.length+' sản phẩm cần đổi',L.length?pill(wait.length?'warn':'ok','Đã duyệt '+(L.length-wait.length)+'/'+L.length):'',table([wait.length&&ok?'Chọn':'','Mã','Sản phẩm','Đang ghi','Đổi thành','Tình trạng'],L.map(p=>'<tr><td>'+(!p.vatNext&&ok?'<input type="checkbox" class="txVat" value="'+esc(p.id)+'" checked aria-label="Chọn '+esc(p.name)+'">':'')+'</td><td>'+esc(p.code)+'</td><td><b>'+esc(p.name)+'</b></td><td>8%</td><td>10%</td><td>'+(p.vatNext?pill('ok','Đã duyệt')+' <span class="hint">'+esc(p.vatBy||'')+'</span>'+(ok?' '+lk('taxVatUndo',p.id,'','Bỏ duyệt'):''):pill('warn','Chưa duyệt'))+'</td></tr>'),'','Không có sản phẩm nào ghi 8%'))
    +(done.length?'<div class="mt">'+panel('Đã đổi','',table(['Mã','Sản phẩm','Từ ngày','Người duyệt'],done.map(p=>'<tr><td>'+esc(p.code)+'</td><td>'+esc(p.name)+'</td><td>'+fd(p.vatFrom)+'</td><td>'+esc(p.vatBy||'')+'</td></tr>')))+'</div>':'')
    +'<div class="mt">'+panel('Giữ nguyên','',table(['Mã','Sản phẩm','Thuế suất','Lý do'],rest.map(p=>'<tr><td>'+esc(p.code)+'</td><td>'+esc(p.name)+'</td><td>'+esc(p.vat||'—')+'</td><td>'+esc(why(p))+'</td></tr>')))+'</div>'
    +note('Hàng giao đến hết 31/12/2026 vẫn lập hóa đơn 8%, dù ngày lập đã sang năm 2027. '+link('tax/camnang','Xem từng tình huống'));
}
/* Đến ngày thì đổi danh mục cho các sản phẩm kế toán đã duyệt */
let vatBusy=false;
function applyVat(){
  if(vatBusy||typeof S==='undefined'||!S||!S.products||!(can('master')||can('post'))) return; const t=todayISO(), L=S.products.filter(p=>p.vatNext&&p.vatFrom&&p.vatFrom<=t); if(!L.length) return;
  vatBusy=true; setTimeout(()=>{ vatBusy=false; L.forEach(p=>{ if(!p.vatNext) return; const old=p.vat; p.vat=p.vatNext; delete p.vatNext; aud('Đổi thuế suất',p.code,old,p.vat,'Đã duyệt trước, áp dụng từ '+fd(p.vatFrom)); }); save(); toast('Đã đổi thuế suất '+L.length+' sản phẩm theo danh sách đã duyệt'); if(!UI.modal) render(); },0);
}

/* ---- 3. Hóa đơn ---- */
const canInv=()=>canW()||can('create_outbound')||can('approve');
function vInv(){
  const f=U(), t=todayISO(), from=f.inv==='y'?t.slice(0,4)+'-01-01':addD(t,-(+f.inv||90)), L=invoiceRows(from,t), late=L.filter(r=>r.late>0), today=L.filter(r=>r.late===0), wait=L.filter(r=>r.late===null), old=L.filter(r=>r.o.date<=R.VAT_END&&t>R.VAT_END&&r.rate.includes('8%')), sum=a=>a.reduce((s,r)=>s+r.amt,0), W=canInv();
  return head('Phiếu xuất chưa có số hóa đơn','Hàng giao ngày nào phải lập hóa đơn ngày đó. Hàng xuất khẩu lập chậm nhất ngày làm việc tiếp theo sau khi thông quan.',W&&L.length?'<button class="btn p" data-act="taxInv">Lưu số hóa đơn</button>':'')
    +tiles([tile('Đã trễ',late.length+' phiếu',money(sum(late)),late.length?'neg':''),tile('Cần lập hôm nay',today.length+' phiếu',money(sum(today)))].concat(X().fresh?[tile('Chờ ngày thông quan',wait.length+' phiếu',wait.length?'Ghi ngày thông quan để tính hạn':'')]:[],[tile('Rủi ro','Lập sai thời điểm','Khung phạt theo Nghị định 310/2025/NĐ-CP')]))
    +(old.length?'<div class="alert warn"><div>'+old.length+' phiếu giao trong năm 2026 phải lập hóa đơn 8%, dù nay đã sang 2027.</div></div>':'')
    +panel(L.length+' phiếu','<select data-ui="tx.inv" aria-label="Khoảng thời gian">'+opt([{v:'30',l:'30 ngày gần đây'},{v:'90',l:'90 ngày gần đây'},{v:'y',l:'Từ đầu năm'}],f.inv||'90')+'</select>',
      table(['Phiếu','Khách hàng','Ngày giao','>Tiền hàng (đ)','Thuế dự kiến','Trễ','Số hóa đơn','Ngày lập'],L.map(r=>'<tr><td>'+docLk('outbounds',r.o.id,r.o.no)+(r.o.containerNo?'<div class="hint">'+esc(r.o.containerNo)+'</div>':'')+'</td><td>'+esc((cus(r.o.customerId)||{}).name||'')+'</td><td>'+fd(r.o.date)+(r.ex&&r.due?'<div class="hint">Thông quan '+fd(r.o.exportInfo.customsDate)+', hạn '+fd(r.due)+'</div>':'')+'</td><td class="n">'+fm(r.amt)+'</td><td>'+esc(r.rate.map(v=>v==='KKKNT'?'Không kê khai':v==='?'?'Chưa ghi':v).join(', '))+'</td><td>'+(r.late===null?pill('mute','Chờ thông quan'):r.late?pill('bad',r.late+' ngày'):pill('warn',r.due>t?'Hạn '+d2(r.due):'Hôm nay'))+'</td><td>'+(W?'<input class="txNo" data-id="'+esc(r.o.id)+'" aria-label="Số hóa đơn của '+esc(r.o.no)+'" style="width:130px">':'')+'</td><td>'+(W?'<input type="date" class="txDt" data-id="'+esc(r.o.id)+'" aria-label="Ngày lập hóa đơn của '+esc(r.o.no)+'" value="'+t+'" style="width:140px">':'')+'</td></tr>'),
        L.length?'<tr><td colspan="3">Tổng</td><td class="n">'+fm(sum(L))+'</td><td colspan="4"></td></tr>':'','Phiếu xuất bán nào cũng có số hóa đơn'))
    +note('Thuế dự kiến tính theo mặt hàng, ngày giao và loại khách. Kế toán kiểm tra trước khi lập. Phần mềm chỉ ghi số hóa đơn, không phát hành hóa đơn điện tử.');
}

/* ---- 4. Lịch nộp ---- */
function vCal(){
  const t=todayISO(), p=period(), y=+(U().y||(t>='2026-12-01'&&t<'2027-01-01'?2027:t.slice(0,4))), all=R.deadlines(p,y), nx=nextDue(), W=canW();
  const cal=Array.from({length:12},(_,i)=>{ const L=all.filter(x=>+x.d.slice(5,7)===i+1); return '<div class="tx-m'+(L.some(x=>nx&&x.d===nx.d)?' on':'')+'"><b>Tháng '+(i+1)+'</b>'+(L.map(x=>'<p'+(x.d<t?' class="past"':'')+'><em>'+x.d.slice(8)+'</em><span>'+esc(x.t)+(x.n?'<small>'+esc(x.n)+'</small>':'')+'</span></p>').join('')||'<p><span class="hint">Không có hạn</span></p>')+'</div>'; }).join('');
  let prep='';
  if(nx){ const [a,b]=rangeOf(nx), inR=d=>d.date>=a&&d.date<=b, h=H();
    const dr=Object.keys(S.docs).flatMap(k=>S.docs[k].filter(d=>['DRAFT','SUBMITTED','APPROVED'].includes(d.status)&&inR(d)).map(d=>({k,d}))), rc=S.docs.receipts.filter(d=>d.status==='POSTED'&&inR(d)), ni=rc.filter(d=>!h.isBk(d)&&!d.invoiceNo), nb=rc.filter(d=>h.isBk(d)&&!d.bkNo), iv=R.noInvoice(S,a,b), ca=R.cashRows(S,h,a,b).filter(r=>r.st==='rui'), n=daysBetween(t,nx.d);
    const it=[['Ghi sổ hết chứng từ trong kỳ',dr.length,dr.length?lst(dr.map(x=>x.d.no)):'Không còn phiếu nháp, chờ duyệt',dr.length?'list/'+dr[0].k:''],['Đủ số hóa đơn đầu vào',ni.length,ni.length?lst(ni.map(d=>d.no)):rc.filter(d=>!h.isBk(d)).length+' phiếu nhập có hóa đơn','list/receipts'],['Đủ số hóa đơn đầu ra',iv.length,iv.length?lst(iv.map(d=>d.no)):'Phiếu xuất bán đã đủ số','tax/hoadon']].concat(INP()?[]:[['Lập Bảng kê 02',nb.length,nb.length?lst(nb.map(d=>d.no))+' chưa có số bảng kê':'Phiếu mua không hóa đơn đã có số bảng kê','debt/bk02']],[['Khoản tiền mặt vượt ngưỡng',ca.length,ca.length?lst([...new Set(ca.map(r=>r.s.name))]):'Không có','tax/tienmat']]);
    prep=panel('Chuẩn bị cho hạn '+fd(nx.d),pill(n<=2?'bad':n<=7?'warn':'mute','Còn '+n+' ngày'),'<div class="tx-l"><p class="hint" style="margin:8px 0 0">Kỳ tính thuế '+fd(a)+' đến '+fd(b)+'</p>'+it.map(x=>'<div class="tx-row">'+pill(x[1]?'warn':'ok',x[1]?'Còn '+x[1]:'Xong')+'<div class="tx-b"><b>'+esc(x[0])+'</b><p>'+esc(x[2])+'</p></div>'+(x[1]&&x[3]?'<div class="tx-a">'+btn(x[3],'Mở')+'</div>':'')+'</div>').join('')+'</div>'); }
  return head('Lịch hạn nộp thuế '+y,'Hạn trùng ngày nghỉ đã dời sang ngày làm việc kế tiếp.','<div class="db-per" role="group" aria-label="Kỳ khai thuế">'+[['q','Khai theo quý'],['m','Khai theo tháng']].map(([k,l])=>'<button data-act="taxPer" data-a="'+k+'"'+(W?'':' disabled')+' class="'+(p===k?'on':'')+'" aria-pressed="'+(p===k)+'">'+l+'</button>').join('')+'</div>')
    +(y!==2027?'<div class="alert warn"><div>Phần mềm mới có lịch nghỉ lễ của năm 2027. Năm khác chỉ dời theo cuối tuần, cần đối chiếu thông báo nghỉ lễ.</div></div>':'')
    +'<div class="tx-g">'+panel('Cả năm','','<div class="tx-cal">'+cal+'</div>')+'<div>'+prep+note('Bảng tổng quan nhắc trước hạn 7 ngày và nhắc gấp khi còn 2 ngày. Doanh thu năm trước không quá 50 tỷ được chọn khai theo quý. Căn cứ Nghị định 252/2026/NĐ-CP, Thông tư 89/2026/TT-BTC.')+'</div></div>';
}

/* ---- 5. Hồ sơ người bán theo Bảng kê 02 ---- */
const BST={ok:['ok','Có'],miss:['bad','Thiếu'],sai:['bad','Sai số'],wait:['mute','Đang tải'],na:['mute','Không cần'],rui:['bad','Tiền mặt'],chua:['warn','Chưa trả đủ']};
function vBk(){
  const f=U(), m=curM(), all=bkOf(m+'-01',mEnd(m)), full=all.filter(r=>r.full), miss=all.filter(r=>!r.full), L=f.bk?miss:all, sum=a=>R.sumOf(a,'amt');
  return head('Hồ sơ người bán trên Bảng kê 02',mName(m)+'. Thiếu giấy tờ thì chi phí mua hàng có thể bị loại.',expBtn('bangke','','taxCsv','Tải danh sách thiếu')+'<a class="btn p" href="#/debt/bk02">Lập Bảng kê 02</a>')
    +tiles([tile('Đủ hồ sơ',full.length+' người bán',money(sum(full))),tile('Cần bổ sung',miss.length+' người bán',money(sum(miss)),miss.length?'neg':''),tile('Tổng mua theo bảng kê',money(sum(all)),all.length+' người bán')])
    +panel('Theo từng người bán',mSel()+' <button class="btn sm" data-act="setui" data-a="tx.bk" data-b="'+(f.bk?'':'1')+'" aria-pressed="'+!!f.bk+'">'+(f.bk?'Xem tất cả':'Chỉ xem người còn thiếu')+'</button>',
      table(['Người bán','>Đã mua (đ)'].concat(R.BK_ITEMS.map(x=>x[1]),['Điểm','']),L.map(r=>'<tr><td><b>'+esc(r.s.name)+'</b><div class="hint">'+esc(r.s.kind||'')+(r.over?' · mua trên 1 tỷ trong năm, cần hóa đơn':'')+'</div></td><td class="n">'+fm(r.amt)+'</td>'+R.BK_ITEMS.map(([k])=>'<td>'+pill(BST[r.it[k]][0],BST[r.it[k]][1])+'</td>').join('')+'<td><b>'+r.ok+'/'+r.all+'</b></td><td><button class="btn sm" data-act="mfEdit" data-a="suppliers" data-b="'+esc(r.s.id)+'">Hồ sơ</button></td></tr>'),'','Không có hàng mua theo bảng kê trong tháng'))
    +note('Phiếu cân tính theo tệp ở nhóm "Ảnh hàng hóa, phiếu cân" hoặc "Biên bản giao nhận" của từng phiếu nhập. Bảng kê chỉ dùng khi mua trực tiếp của người trồng hoặc người không phải lập hóa đơn. Hàng của thương lái có doanh thu trên 1 tỷ đồng một năm cần hóa đơn.');
}

/* ---- 6. Hoàn thuế ---- */
const vatInAuto=o=>R.vatInOf(S,allAllocs(S),o,costReceiptIds);
function dossier(o,cash){
  const ex=o.exportInfo||{}, x=X(), no=R.vatNoOf(o), late=no?R.lateDays(x,o,todayISO()):0, F=files('outbounds',o.id), has=c=>F===null||F[c]?'':'. Chưa đính kèm tệp', me2='doc/outbounds/'+o.id;
  const al=allAllocs(S).filter(a=>a.outboundId===o.id), viaProd=al.some(a=>a.srcKind!=='IN'&&a.srcKind!=='OPEN'), src=[...new Set(al.map(a=>a.srcId).concat(viaProd?TRACE.back(S,o).buys.map(b=>b.docId):[]))].map(id=>S.docs.receipts.find(r=>r.id===id)).filter(Boolean), nd=src.filter(r=>!(H().isBk(r)?r.bkNo:r.invoiceNo)), ids=new Set(src.map(r=>r.id));
  const rows=cash.filter(r=>r.docs.some(d=>ids.has(d.id))), badPay=rows.filter(r=>r.st==='rui'||r.cash+r.bank<r.buy-0.5), who=[...new Set(badPay.map(r=>r.s.name))], bp=OPS_EXPORT.bankPay(o), rev=D().obAmt(o)-S.docs.returns.filter(r=>r.status==='POSTED'&&r.outboundId===o.id).reduce((t,r)=>t+R.returnAmt(S,r),0);
  const it=[['Hợp đồng xuất khẩu',!!(ex.contractNo||o.refNo),ex.contractNo||o.refNo?'Số '+(ex.contractNo||o.refNo)+has('contract'):'Chưa ghi số hợp đồng',me2],
    ['Tờ khai hải quan',!!(ex.customsNo&&ex.customsDate),ex.customsNo?(ex.customsDate?'Số '+ex.customsNo+', thông quan '+fd(ex.customsDate)+has('customs'):'Số '+ex.customsNo+', chưa ghi ngày thông quan'):'Chưa ghi số tờ khai',me2],
    ['Hóa đơn xuất khẩu 0%',!!no,no?'Số '+no+(R.vatDateOf(o)?', lập '+fd(R.vatDateOf(o)):'')+(late?', trễ '+late+' ngày':R.vatDateOf(o)&&ex.customsDate?', đúng hạn':'')+has('vat'):'Chưa ghi số hóa đơn','tax/hoadon',late],
    ['Vận đơn',!!ex.bolNo,ex.bolNo?'Số '+ex.bolNo+has('bol'):'Chưa ghi số vận đơn',me2],
    ['Khách trả qua ngân hàng',!!(bp&&bp.st==='ok'),(bp&&bp.info)||'Chưa ghi nhận tiền về','debt/cus/'+o.customerId],
    ['Hóa đơn, bảng kê hàng mua vào',src.length>0&&!nd.length,!src.length?'Chưa xác định được LOT nguồn':nd.length?lst(nd.map(r=>r.no))+' chưa có số':src.length+' chứng từ','list/receipts'],
    ['Thanh toán cho người bán',src.length>0&&!badPay.length,badPay.length?lst(who)+' chưa trả đủ hoặc trả tiền mặt vượt ngưỡng':'Đủ chứng từ thanh toán','tax/tienmat']];
  const ti=o.taxInfo||{}, own=ti.vatIn!==undefined&&ti.vatIn!=='', auto=vatInAuto(o); return {o,it,ok:it.filter(x=>x[1]).length,vatIn:own?+ti.vatIn:auto,auto,own,rev};
}
const quarters=()=>{ const x=X(), q=new Set([R.quarterOf(todayISO())]); S.docs.outbounds.forEach(o=>{ if(o.status==='POSTED'&&x.isExport(o)) q.add(R.quarterOf(o.date)); }); return [...q].sort().reverse(); };
const curQ=()=>{ const L=quarters(); if(U().q) return U().q; const x=X(); return L.find(q=>{ const [a,b]=R.quarterRange(q); return S.docs.outbounds.some(o=>o.status==='POSTED'&&x.isExport(o)&&o.date>=a&&o.date<=b); })||L[0]; };
function refundData(q){
  const [a,b]=R.quarterRange(q), x=X(), cash=R.cashRows(S,H(),'0000-00-00','9999-12-31'), L=S.docs.outbounds.filter(o=>o.status==='POSTED'&&o.date>=a&&o.date<=b&&x.isExport(o)).sort((m,n)=>m.date<n.date?-1:1).map(o=>dossier(o,cash)), bk=book()['q:'+q]||{}, prev=+bk.carry||0, dom=+bk.dom||0, done=L.filter(c=>c.ok===7);
  const all=R.sumOf(L,'vatIn'), ready=R.sumOf(done,'vatIn');
  return {q,L,done,prev,dom,all,ready,rev:R.sumOf(L,'rev'),full:R.refund(all+prev,dom,R.sumOf(L,'rev')),now:R.refund(ready+prev,dom,R.sumOf(done,'rev'))};
}
function vRefund(){
  const f=U(), q=curQ(), Z=refundData(q), c=Z.L.find(x=>x.o.id===f.o)||Z.L.find(x=>x.ok<7)||Z.L[0], W=canW(), qn='quý '+q.slice(6)+'/'+q.slice(0,4), nm=o=>o.containerNo||o.no;
  const num=(id,l,v,h)=>'<div class="f"><label for="'+id+'">'+l+'</label><input id="'+id+'" type="number" min="0" step="1" value="'+(v||'')+'"'+(W?'':' disabled')+'>'+(h?'<span class="hint">'+h+'</span>':'')+'</div>';
  return head('Hồ sơ hoàn thuế theo container','Kỳ hoàn '+qn+', '+Z.L.length+' container.','<select data-ui="tx.q" aria-label="Kỳ hoàn">'+opt(quarters().map(v=>({v,l:'Quý '+v.slice(6)+'/'+v.slice(0,4)})),q)+'</select>'+expBtn('hoanthue','','taxCsv','Tải danh mục hồ sơ'))
    +tiles([tile('Thuế đầu vào của kỳ',money(Z.all),'Doanh thu xuất khẩu '+money(Z.rev)),tile('Đã đủ hồ sơ',money(Z.ready),Z.done.length+' trên '+Z.L.length+' container'),
      Z.now.ok?tile('Được đề nghị hoàn',money(Z.now.pay),Z.now.carry?'Chuyển kỳ sau '+money(Z.now.carry):'Tính trên hồ sơ đã đủ'):tile('Còn thiếu để đủ 300 triệu',money(Z.now.lack),Z.full.ok?'Bổ sung đủ hồ sơ thì được đề nghị hoàn '+money(Z.full.pay):'Chưa đủ thì chuyển sang kỳ sau','warn')])
    +'<div class="tx-g">'+(c?panel('Container '+nm(c.o),pill(c.ok===7?'ok':'warn',c.ok+'/7 giấy tờ'),'<div class="tx-l">'+c.it.map(x=>'<div class="tx-row"><span class="tx-i '+(x[1]?(x[4]?'w':'y'):'n')+'" aria-hidden="true">'+ico(x[1]?'check':'x')+'</span><div class="tx-b"><b>'+esc(x[0])+'</b><p>'+esc(x[2])+'</p></div><div class="tx-a">'+btn(x[3],x[1]?'Xem':'Bổ sung',!x[1])+'</div></div>').join('')+'</div>'
      +'<div class="pb"><div class="fg">'+num('txVi','Thuế đầu vào của container (đ)',c.vatIn,c.own?'Kế toán đã nhập. Phần mềm tính được '+money(c.auto):'Lấy từ khoản VAT được khấu trừ ở Chi phí thu mua')+'</div>'+(W?'<button class="btn sm" data-act="taxVatIn" data-a="'+esc(c.o.id)+'">Lưu thuế đầu vào</button>':'')+'</div>'):panel('Container','',empty('Chưa có container xuất khẩu trong kỳ','')))
    +'<div>'+panel('Các container trong kỳ','',table(['Container','>Thuế đầu vào (đ)','Hồ sơ'],Z.L.map(x=>'<tr class="clk" data-act="setui" data-a="tx.o" data-b="'+esc(x.o.id)+'"><td><button class="lnk" data-act="setui" data-a="tx.o" data-b="'+esc(x.o.id)+'">'+esc(nm(x.o))+'</button><div class="hint">'+fd(x.o.date)+'</div></td><td class="n">'+fm(x.vatIn)+'</td><td>'+pill(x.ok===7?'ok':'warn',x.ok+'/7')+'</td></tr>'),Z.L.length?'<tr><td>Tổng</td><td class="n">'+fm(Z.all)+'</td><td></td></tr>':''))
    +'<div class="mt">'+panel('Bù trừ của kỳ','','<div class="pb"><div class="fg">'+num('txCarry','Kỳ trước chuyển sang (đ)',Z.prev)+num('txDom','Thuế GTGT phải nộp của hàng bán trong nước (đ)',Z.dom)+'</div>'+(W?'<button class="btn sm" data-act="taxQ" data-a="'+q+'">Lưu</button>':'')+'</div>')+'</div>'
    +note('Số còn lại sau khi trừ thuế phải nộp trong nước phải từ 300 triệu đồng, số hoàn tối đa 10% doanh thu xuất khẩu của kỳ, phần dư chuyển kỳ sau. Căn cứ Luật 48/2024/QH15, Nghị định 181/2025/NĐ-CP.')+'</div></div>';
}

/* ---- 8. Doanh thu ---- */
function vRev(){
  const t=todayISO(), Y=+t.slice(0,4), y=+(U().y||Y), h=H(), ms=R.months(S,h,y), soft=ms.reduce((a,b)=>a+b,0), b=book(), other=+(b['rev:'+y]||{}).other||0, v=yearRev(y), pv=yearRev(y-1), nx=R.nextMark(v), top=nx?nx[0]:v, mx=Math.max(1,...ms), W=canW();
  const cut=v<=1e9?'Miễn thuế':v<=1e10&&(y===2026||y===2027)?'Giảm 30%':'Không giảm';
  return head('Doanh thu so với các ngưỡng thuế','Năm '+y+', tính theo phiếu xuất đã ghi sổ, đã trừ hàng trả lại.','<select data-ui="tx.y" aria-label="Năm">'+opt([Y,Y-1].map(n=>({v:n,l:'Năm '+n})),y)+'</select>')
    +'<div class="panel"><div class="pb"><div class="tx-rv"><b class="tx-big">'+ty(v)+' đồng</b><span>'+(nx?'Còn '+ty(nx[0]-v)+' là chạm mốc '+ty(nx[0]).replace(/,0+ /,' '):'Đã vượt các mốc')+'</span></div><div class="tx-bar" role="img" aria-label="Đạt '+Math.round(v/top*100)+'% mốc"><i style="width:'+Math.min(100,Math.max(0,v/top*100)).toFixed(1)+'%"></i></div><p class="hint" style="margin:8px 0 0">'+esc(nx?nx[1]:'')+'</p></div></div>'
    +'<div class="tx-g mt"><div>'+panel('Theo tháng','<span class="hint">tỷ đồng, theo phần mềm</span>','<div class="tx-ch">'+ms.map((m,i)=>'<div title="Tháng '+(i+1)+': '+money(m)+'"><span>'+(m?(m/1e9).toFixed(2).replace('.',','):'')+'</span><i style="height:'+Math.max(m>0?2:0,m/mx*120).toFixed(0)+'px"></i><em>T'+(i+1)+'</em></div>').join('')+'</div>')
    +'<div class="mt">'+panel('Thuế thu nhập doanh nghiệp dự kiến','',table(['Nội dung','Mức','Xét theo'],[['Thuế suất năm '+y,v<=1e9?'Miễn thuế':R.citRate(pv),'Doanh thu năm '+(y-1)+': '+ty(pv)],['Giảm 30% số thuế năm '+y,cut,'Doanh thu năm '+y+': '+ty(v)],['Thuế suất năm '+(y+1),R.citRate(v),'Doanh thu năm '+y+' tính đến nay']].map(r=>'<tr><td>'+r[0]+'</td><td><b>'+r[1]+'</b></td><td>'+r[2]+'</td></tr>')))+'</div></div>'
    +'<div>'+panel('Doanh thu ngoài phần mềm','','<div class="pb"><div class="fg"><div class="f wf"><label for="txOther">Doanh thu tài chính, thu nhập khác năm '+y+' (đ)</label><input id="txOther" type="number" min="0" value="'+(other||'')+'"'+(W?'':' disabled')+'></div><div class="f wf"><label for="txPrev">Tổng doanh thu năm '+(y-1)+' theo báo cáo (đ)</label><input id="txPrev" type="number" min="0" value="'+((b['prev:'+(y-1)]||{}).total||'')+'"'+(W?'':' disabled')+'><span class="hint">Để trống thì lấy theo phiếu xuất: '+ty(R.revenue(S,h,y-1))+'</span></div></div>'+(W?'<button class="btn sm p" data-act="taxRev" data-a="'+y+'">Lưu</button>':'')+'<p class="hint" style="margin:10px 0 0">Phiếu xuất: '+money(soft)+'. Cộng ngoài phần mềm: '+money(other)+'.</p></div>')
    +'<div class="mt">'+panel('Vượt mốc thì đổi gì','',table(['Mốc','Thay đổi'],R.MARKS.map(([m,s])=>'<tr><td><b>'+m/1e9+' tỷ</b></td><td style="white-space:normal">'+esc(s)+'</td></tr>')))+'</div>'+note('Công ty con, công ty liên kết có thể không được áp dụng mức ưu đãi. Tiền bán phải là giá chưa gồm thuế GTGT thì số mới đúng.')+'</div></div>';
}

/* ---- 9. Quy định mới, cẩm nang ---- */
const rkey=()=>'sf.tax.read.'+((typeof TENANT!=='undefined'&&TENANT&&TENANT.code)||''), readSet=()=>{ try{ return new Set(JSON.parse(localStorage.getItem(rkey())||'[]')); }catch(e){ return new Set(); } };
function impact(id){ // ảnh hưởng tính trên số liệu của chính đơn vị: [số, câu, trang]
  const t=todayISO(), from=t.slice(0,4)+'-01-01';
  if(id==='cash5'){ const r=R.cashRows(S,H(),from,t).filter(x=>x.st==='rui'), n=new Set(r.map(x=>x.s.id)).size; return [n,n?'Đơn vị đang có '+n+' người bán vượt mức, tổng tiền mặt '+money(R.sumOf(r,'cash'))+'.':'']; }
  if(id==='vat10'){ const n=R.vat8(S).length; return [n,n?n+' sản phẩm trong danh mục đang ghi 8%.':'']; }
  if(id==='bk02'){ const n=bkOf(from,t).filter(r=>!r.full).length; return [n,n?n+' người bán chưa đủ hồ sơ trong năm.':'']; }
  if(id==='hoan'&&hasExport()){ const Z=refundData(curQ()), n=Z.L.length-Z.done.length; return [n,n?n+' container của kỳ gần nhất còn thiếu hồ sơ.':'']; }
  if(id==='phathd'){ const n=invoiceRows(from,t).filter(r=>r.late>0).length; return [n,n?n+' phiếu xuất đã quá ngày phải lập hóa đơn.':'']; }
  if(id==='phanbon'){ const n=R.vatChem(S).length; return [n,n?n+' phân bón, thuốc BVTV trong danh mục không ghi 5%.':'']; }
  return [0,''];
}
function vNews(){
  const L=R.forBiz(R.NEWS,BIZ.type()).map(n=>({n,im:impact(n.id)})), rd=readSet(), cur=L.find(x=>x.n.id===U().n)||L.find(x=>x.im[0])||L[0], n=cur.n;
  return head('Quy định mới','Dành cho ngành: '+esc(BIZ.label())+'. Cập nhật đến '+fd(R.UPDATED)+'.',btn('tax/camnang','Cẩm nang'))
    +'<div class="tx-g tx-n">'+panel(L.length+' mục liên quan','','<div class="tx-li">'+L.map(({n:x,im})=>'<button data-act="setui" data-a="tx.n" data-b="'+x.id+'" class="'+(x===n?'on':'')+'" aria-pressed="'+(x===n)+'"><b>'+esc(x.t)+'</b><span>'+esc(x.when)+'</span>'+(im[0]?pill('warn','Có '+im[0]+' mục cần xử lý'):rd.has(x.id)?pill('mute','Đã đọc'):'')+'</button>').join('')+'</div>')
    +panel(n.t,'','<div class="pb tx-one"><p>'+esc(n.say)+'</p>'+(cur.im[1]?'<div class="alert warn"><div>'+esc(cur.im[1])+'</div></div>':'')+'<h3>Việc cần làm</h3><ul>'+n.do.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul><p class="hint">Căn cứ: '+esc(n.law)+'. <a class="lnk" href="'+esc(n.url)+'" target="_blank" rel="noopener noreferrer">Xem trên trang Chính phủ</a></p><div class="tx-a">'+(n.go?'<a class="btn p" href="#/'+n.go+'">'+esc(n.gl)+'</a>':'')+'<button class="btn" data-act="taxRead" data-a="'+n.id+'">'+(rd.has(n.id)?'Bỏ đánh dấu đã đọc':'Đánh dấu đã đọc')+'</button></div></div>')+'</div>';
}
function vGuide(){
  return head('Cẩm nang','Các tình huống hay gặp của ngành '+esc(BIZ.label())+'.',btn('tax/quydinh','Quy định mới'))+R.forBiz(R.GUIDES,BIZ.type()).map(g=>'<div class="panel tx-guide"><div class="ph"><h2>'+esc(g.t)+'</h2></div>'
    +(g.rows?'<div class="tw"><table class="t tx-t"><thead><tr>'+g.cols.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+g.rows.map(r=>'<tr>'+r.map((c,i)=>'<td data-l="'+esc(g.cols[i])+'">'+(i===1?'<b>'+esc(c)+'</b>':esc(c))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
      :'<ol class="tx-ol">'+g.list.map(([x,go])=>'<li>'+esc(x)+(go?' '+link(go,'Mở'):'')+'</li>').join('')+'</ol>')+'</div>').join('');
}

/* ---- 10. Tin thuế từ trang nhà nước ----
 * Máy chủ đọc ba trang của Chính phủ thứ Ba, Năm, Bảy (functions/_lib/tin-thue.js); ở đây lọc theo ngành, loại hình và ghép với số liệu của đơn vị. */
let TN=null, tnAt=0, tnBusy=false, tnErr=false;
async function tnLoad(){
  if(tnBusy||Date.now()-tnAt<36e5) return; tnBusy=true;
  const call=async m=>{ const r=await fetch('/api/tin-thue',{method:m,credentials:'same-origin',cache:'no-store'}); if(!r.ok) throw new Error('HTTP '+r.status); return r.json(); };
  const show=()=>{ if(ROUTE[0]==='tax'&&['','tin'].includes(pg(ROUTE))&&!UI.modal) render(); };
  try{ TN=await call('GET'); tnErr=false; tnAt=Date.now(); if(TN.due){ show(); for(let i=0,more=true;i<3&&more;i++){ const n=await call('POST'); more=n.more; TN=n; } } }
  catch(e){ tnErr=!TN; tnAt=Date.now(); }
  tnBusy=false; show();
}
const tnTopics=x=>x.top.map(id=>TN.topics.find(t=>t.id===id)).filter(t=>t&&t.for.includes(BIZ.type())&&(!t.org||BIZ.isHtx()));
const tnKind=x=>x.k==='duthao'?pill('warn','Dự thảo, chưa áp dụng'):x.k==='hopnhat'?pill('mute','Văn bản hợp nhất'):x.eff&&x.eff>todayISO()?pill('info','Có hiệu lực từ '+fd(x.eff)):'';
const tnFresh=(x,rd)=>x.seen>=addD(todayISO(),-6)&&!rd.has(x.u);
const TN_OWN={hoadon:'phathd',tienmat:'cash5',gtgt:'vat10',hoan:'hoan',vattu:'phanbon'}, TN_TAB=[['','Liên quan'],['dt','Dự thảo'],['all','Tất cả']];
const tnOrg=()=>BIZ.isHtx()?'hợp tác xã':'công ty', out=(u,t,p)=>'<a class="btn'+(p?' p':'')+'" href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+esc(t)+'</a>';
function vTin(){
  tnLoad(); const h=(b)=>head('Tin thuế mới','Tự cập nhật thứ Ba, thứ Năm, thứ Bảy từ ba trang của Chính phủ. Lọc cho '+tnOrg()+', ngành '+esc(BIZ.label())+'.',btn('tax/quydinh','Quy định mới')+btn('tax/camnang','Cẩm nang'))+b;
  if(!TN) return h(tnErr?'<div class="alert warn"><div>Chưa tải được tin thuế. Kiểm tra mạng rồi bấm thử lại. <button class="btn sm" data-act="tinTai">Thử lại</button></div></div>':'<div class="panel"><div class="pb"><p class="hint" style="margin:0">Đang tải tin thuế…</p></div></div>');
  const f=U().tf||'', rd=readSet(), rel=TN.items.map(x=>({x,tp:tnTopics(x)})), pick={'':r=>r.tp.length&&r.x.k!=='duthao',dt:r=>r.tp.length&&r.x.k==='duthao',all:()=>true}, L=rel.filter(f==='dt'?pick.dt:f==='all'?pick.all:pick['']), cur=L.find(r=>r.x.u===U().tu)||L[0];
  const tabs='<div class="db-per" role="group" aria-label="Lọc tin">'+TN_TAB.map(([k,l])=>'<button data-act="setui" data-a="tx.tf" data-b="'+k+'" class="'+(f===k?'on':'')+'" aria-pressed="'+(f===k)+'">'+l+'</button>').join('')+'</div>';
  const src=panel('Nguồn tin',TN.due&&tnBusy?pill('info','Đang đọc'):'','<div class="tx-l">'+TN.sources.map(s=>'<div class="tx-row">'+(s.err?pill('warn','Chưa đọc được'):s.at?pill('ok','Đã cập nhật'):pill('mute','Đang chờ'))+'<div class="tx-b"><b>'+esc(s.name)+'</b><p>'+(s.err?esc(s.err)+'. '+(s.at?'Đang hiện tin đọc ngày '+fd(vnDay(s.at))+'. ':'')+'Phần mềm sẽ tự thử lại.':s.at?'Cập nhật lần cuối '+fd(vnDay(s.at)):'Tin được đọc vào buổi sáng thứ Ba, thứ Năm, thứ Bảy.')+'</p></div><div class="tx-a">'+'<a class="btn sm" href="'+esc(s.home)+'" target="_blank" rel="noopener noreferrer">Mở trang</a></div></div>').join('')
    +'</div><div class="pb"><p class="hint" style="margin:0">Lần cập nhật kế tiếp: '+fd(TN.next)+'. Trang của Cục Thuế không cho phần mềm đọc tự động, mở bằng tay tại <a class="lnk" href="https://www.gdt.gov.vn" target="_blank" rel="noopener noreferrer">gdt.gov.vn</a>.</p></div>');
  const list=panel(L.length+' tin',tabs,L.length?'<div class="tx-li tx-news">'+L.map(({x,tp})=>'<button data-act="setui" data-a="tx.tu" data-b="'+esc(x.u)+'" class="'+(cur.x===x?'on':'')+'" aria-pressed="'+(cur.x===x)+'"><b>'+esc(x.t)+'</b><span>'+fd(x.d)+(x.no?' · '+esc(x.no):'')+(tp.length?' · '+esc(tp.map(t=>t.t).join(', ')):'')+'</span>'+(tnFresh(x,rd)?'<em class="nw">Mới</em>':rd.has(x.u)?pill('mute','Đã đọc'):'')+'</button>').join('')+'</div>':empty('Chưa có tin trong mục này','Bấm Tất cả để xem các tin khác.'));
  if(!cur) return h('<div class="tx-g tx-n">'+list+'<div>'+src+'</div></div>');
  const {x,tp}=cur, s=TN.sources.find(z=>z.id===x.src)||{}, own=[...new Set(tp.map(t=>impact(TN_OWN[t.id]||'')[1]).filter(Boolean))], go=tp.filter(t=>t.go&&!hidden().includes(t.go));
  const one=panel('Khuyến nghị cho đơn vị',tnKind(x),'<div class="pb tx-one"><p><b>'+esc(x.t)+'</b></p><p class="hint">'+(x.no?'Số '+esc(x.no)+'. ':'')+(x.src==='cs'?'Đăng ngày ':'Ban hành ngày ')+fd(x.d)+'. '+(x.eff?'Có hiệu lực từ '+fd(x.eff)+'. ':x.k==='duthao'?'':'Ngày có hiệu lực xem trong văn bản gốc. ')+'Nguồn: '+esc(s.name||'')+'.</p>'
    +(x.k==='duthao'?'<div class="alert info"><div>Đây là dự thảo hoặc đề xuất. Chưa cần đổi cách làm, chỉ nên theo dõi và góp ý nếu ảnh hưởng tới đơn vị.</div></div>':'')+(own.length?'<div class="alert warn"><div>'+own.map(esc).join('<br>')+'</div></div>':'')
    +(tp.length?'<h3>Việc nên làm</h3><ul><li>Đọc văn bản gốc, xem đối tượng áp dụng có gồm '+tnOrg()+' không.</li>'+tp.map(t=>'<li>'+esc(t.act)+'</li>').join('')+'</ul><h3>Lưu ý</h3><ul>'+tp.map(t=>'<li>'+esc(t.note)+'</li>').join('')+'</ul>':'<p>Tin này ít liên quan tới '+tnOrg()+' ngành '+esc(BIZ.label())+'. Mở văn bản gốc nếu cần.</p>')
    +'<div class="tx-a">'+out(x.u,'Mở văn bản gốc',true)+go.slice(0,2).map(t=>'<a class="btn" href="#/'+t.go+'">'+esc(t.gl)+'</a>').join('')+'<button class="btn" data-act="taxRead" data-a="'+esc(x.u)+'">'+(rd.has(x.u)?'Bỏ đánh dấu đã đọc':'Đánh dấu đã đọc')+'</button></div><p class="hint" style="margin:14px 0 0">Khuyến nghị soạn sẵn theo chủ đề của tin, không thay cho nội dung văn bản.</p></div>');
  return h('<div class="tx-g tx-n">'+list+'<div>'+one+'<div class="mt">'+src+'</div></div></div>');
}
const vnDay=s=>new Date(Date.parse(s)+7*36e5).toISOString().slice(0,10);
/* Khung nhỏ ở trang Việc cần làm */
function tinBox(){
  tnLoad(); if(!TN) return ''; const L=TN.items.filter(x=>x.k!=='duthao'&&tnTopics(x).length).slice(0,3); if(!L.length) return ''; const rd=readSet();
  return '<div class="mt">'+panel('Tin thuế mới',btn('tax/tin','Xem tất cả'),'<div class="tx-li tx-news">'+L.map(x=>'<button data-act="tinMo" data-a="'+esc(x.u)+'"><b>'+esc(x.t)+'</b><span>'+fd(x.d)+(x.no?' · '+esc(x.no):'')+'</span>'+(tnFresh(x,rd)?'<em class="nw">Mới</em>':'')+'</button>').join('')+'</div>')+'</div>';
}

/* ---- Khung trang ---- */
const PAGES={'':['Việc cần làm','check',vTodo],tin:['Tin thuế mới','bell',vTin],tienmat:['Tiền mặt','coin',vCash],thuesuat:['Thuế suất','refresh',vVat],hoadon:['Hóa đơn','log',vInv],lich:['Lịch nộp thuế','flag',vCal],bangke:['Hồ sơ Bảng kê 02','user',vBk],hoanthue:['Hoàn thuế','undo',vRefund],doanhthu:['Ngưỡng doanh thu','chart',vRev],quydinh:['Quy định mới','book',vNews],camnang:['Cẩm nang','book',vGuide]};
const OLD={moi:'quydinh'}, pg=r=>{ const k=OLD[r[1]]||r[1]||''; return PAGES[k]?k:''; };
NAV.push({h:'Thuế & tuân thủ',i:Object.entries(PAGES).filter(([k])=>k!=='camnang').map(([k,[l,ic]])=>['tax'+(k?'/'+k:''),l,ic])});
const _view=view; view=function(r){ applyVat(); return r[0]==='tax'?'<div data-vi>'+PAGES[pg(r)][2]()+'<p class="hint tx-note">Nội dung để nhắc việc, căn cứ văn bản đăng trên trang của cơ quan nhà nước. Kế toán đọc văn bản gốc trước khi kê khai.</p></div>':_view(r); };
const _titleOf=titleOf; titleOf=function(){ return ROUTE[0]==='tax'?PAGES[pg(ROUTE)][0]:_titleOf(); };
// Ẩn trang không dùng tới: Bảng kê 02 với ngành có hóa đơn, Hoàn thuế khi chưa có hàng xuất khẩu
const hidden=()=>(INP()?['tax/bangke']:[]).concat(hasExport()?[]:['tax/hoanthue']);
const _nav=navHtml; navHtml=function(){ const g=NAV.find(x=>x.i.some(i=>i[0]==='tax')); if(!g) return _nav.apply(this,arguments); const keep=g.i, hide=hidden(); g.i=keep.filter(x=>!hide.includes(x[0])); try{ return _nav.apply(this,arguments); } finally{ g.i=keep; } };

const val=id=>{ const e=document.getElementById(id); return e?e.value.trim():''; };
const deny=()=>{ toast('Bạn không có quyền sửa số liệu thuế.',true); };
const putBook=(k,v,label,old,now)=>{ book()[k]=v; aud(label,k.replace(/^\w+:/,''),old,now,''); };
Object.assign(ACT,{
  taxPer:d=>{ if(!canW()) return deny(); if((book().period||{}).v===d.a) return; putBook('period',{v:d.a},'Chọn kỳ khai thuế',period()==='m'?'Theo tháng':'Theo quý',d.a==='m'?'Theo tháng':'Theo quý'); commit(); },
  taxVat:()=>{ if(!(can('master')||can('post'))) return deny(); const pick=new Set([...document.querySelectorAll('.txVat:checked')].map(x=>x.value)), L=R.vat8(S).filter(p=>!p.vatNext&&pick.has(p.id)); if(!L.length){ toast('Chưa chọn sản phẩm nào.',true); return; }
    const over=todayISO()>R.VAT_END;
    openModal({title:over?'Đổi thuế suất 8% sang 10%':'Duyệt đổi thuế suất từ 01/01/2027',html:'<p style="margin-top:0">'+L.length+' sản phẩm: '+esc(lst(L.map(p=>p.name),8))+'.</p><p class="hint" style="margin:0">Chỉ đổi danh mục. Chứng từ và hóa đơn đã lập giữ nguyên.</p>',actions:[{label:'Quay lại',fn:closeModal},{label:over?'Đổi sang 10%':'Duyệt',cls:'p',fn:()=>{ L.forEach(p=>{ Object.assign(p,{vatFrom:'2027-01-01',vatBy:me().name}); if(over){ p.vat='10%'; delete p.vatNext; } else p.vatNext='10%'; aud(over?'Đổi thuế suất':'Duyệt đổi thuế suất',p.code,'8%','10%','Hết thời hạn giảm thuế GTGT, áp dụng từ 01/01/2027'); }); UI.modal=null; toast((over?'Đã đổi ':'Đã duyệt ')+L.length+' sản phẩm'); commit(); }}]}); },
  taxVatUndo:d=>{ const p=prod(d.a); if(!p||!p.vatNext||!(can('master')||can('post'))) return; ['vatNext','vatFrom','vatBy'].forEach(k=>{ delete p[k]; }); aud('Bỏ duyệt đổi thuế suất',p.code,'10%',p.vat,''); commit(); },
  taxInv:()=>{ if(!canInv()) return deny(); const x=X(), used=new Map(), done=[]; S.docs.outbounds.forEach(o=>{ const n=R.vatNoOf(o); if(n&&o.status!=='CANCELLED') used.set(n.toLowerCase(),o.no); });
    const L=[...document.querySelectorAll('.txNo')].map(e=>({id:e.dataset.id,no:e.value.trim(),dt:(document.querySelector('.txDt[data-id="'+e.dataset.id+'"]')||{}).value||todayISO()})).filter(r=>r.no); if(!L.length){ toast('Chưa nhập số hóa đơn nào.',true); return; }
    for(const r of L){ const o=S.docs.outbounds.find(z=>z.id===r.id), k=r.no.toLowerCase(); if(used.has(k)){ toast('Số '+r.no+' đã ghi ở phiếu '+used.get(k)+'. Mỗi lần giao lập một hóa đơn.',true); return; } used.set(k,o.no);
      if(r.dt>todayISO()){ toast('Ngày lập hóa đơn của '+o.no+' ở tương lai.',true); return; } if(r.dt<o.date&&!x.isExport(o)){ toast('Ngày lập hóa đơn của '+o.no+' trước ngày giao. Kiểm tra lại.',true); return; } }
    L.forEach(r=>{ const o=S.docs.outbounds.find(z=>z.id===r.id), at=new Date().toISOString(), key=x.isExport(o)&&(can('post')||can('approve')||can('create_outbound'))?'exportInfo':'taxInfo'; o[key]=Object.assign({},o[key],{vatNo:r.no,vatDate:r.dt,by:me().name,at}); aud('Ghi số hóa đơn',o.no,'',r.no+' ngày '+fd(r.dt),''); done.push(o.no); });
    toast('Đã lưu số hóa đơn cho '+done.length+' phiếu'); commit(); },
  taxVatIn:d=>{ if(!canW()) return deny(); const o=S.docs.outbounds.find(z=>z.id===d.a), v=val('txVi'); if(!o) return; if(v!==''&&!(+v>=0)){ toast('Số tiền không hợp lệ.',true); return; } const t=Object.assign({},o.taxInfo,{by:me().name,at:new Date().toISOString()}), old=(o.taxInfo||{}).vatIn; if(v===''||+v===vatInAuto(o)) delete t.vatIn; else t.vatIn=Math.round(+v); if(old===t.vatIn){ toast('Không có thay đổi.'); return; } o.taxInfo=t; aud('Ghi thuế đầu vào',o.no,old==null?'':fm(old),t.vatIn==null?'Tự tính':fm(t.vatIn),''); toast('Đã lưu'); commit(); },
  taxQ:d=>{ if(!canW()) return deny(); const old=book()['q:'+d.a]||{}, n={carry:Math.round(+val('txCarry')||0),dom:Math.round(+val('txDom')||0)}; if(n.carry<0||n.dom<0){ toast('Số tiền không hợp lệ.',true); return; } putBook('q:'+d.a,n,'Bù trừ thuế GTGT',fm(old.carry)+' / '+fm(old.dom),fm(n.carry)+' / '+fm(n.dom)); toast('Đã lưu'); commit(); },
  taxRev:d=>{ if(!canW()) return deny(); const y=+d.a, a=Math.round(+val('txOther')||0), p=Math.round(+val('txPrev')||0), oa=+(book()['rev:'+y]||{}).other||0, op=+(book()['prev:'+(y-1)]||{}).total||0; if(a<0||p<0){ toast('Số tiền không hợp lệ.',true); return; } if(a!==oa) putBook('rev:'+y,{other:a},'Doanh thu ngoài phần mềm',fm(oa),fm(a)); if(p!==op) putBook('prev:'+(y-1),{total:p},'Doanh thu năm trước',fm(op),fm(p)); toast('Đã lưu'); commit(); },
  tinTai:()=>{ tnErr=false; tnAt=0; TN=null; render(); },
  tinMo:d=>{ U().tf=''; U().tu=d.a; go('tax/tin'); },
  taxRead:d=>{ const s=readSet(); s.has(d.a)?s.delete(d.a):s.add(d.a); try{ localStorage.setItem(rkey(),JSON.stringify([...s])); }catch(e){} render(); },
  taxCsv:d=>{ if(noExport()) return; const m=curM();
    if(d.a==='tienmat') return csvOut('tien-mat-theo-nguoi-ban-'+m,[['Người bán','Mã','Ngày','Tổng mua','Tiền mặt','Chuyển khoản','Kết quả','Phiếu nhập','Phiếu chi'],...R.cashRows(S,H(),m+'-01',mEnd(m)).map(r=>[r.s.name,r.s.code,r.date,r.buy,r.cash,r.bank,CST[r.st][1],r.docs.map(x=>x.no).join(' '),r.ps.map(x=>x.no).join(' ')])]);
    if(d.a==='bangke') return csvOut('ho-so-nguoi-ban-thieu-'+m,[['Người bán','Mã','Đã mua',...R.BK_ITEMS.map(x=>x[1]),'Điểm'],...bkOf(m+'-01',mEnd(m)).filter(r=>!r.full).map(r=>[r.s.name,r.s.code,r.amt,...R.BK_ITEMS.map(([k])=>BST[r.it[k]][1]),r.ok+' trên '+r.all])]);
    const q=curQ(), Z=refundData(q); csvOut('ho-so-hoan-thue-'+q,[['Phiếu xuất','Container','Ngày','Doanh thu','Thuế đầu vào','Giấy tờ','Tình trạng','Chi tiết'],...Z.L.flatMap(c=>c.it.map(x=>[c.o.no,c.o.containerNo||'',c.o.date,c.rev,c.vatIn,x[0],x[1]?'Có':'Thiếu',x[2]]))]); },
  payBank:()=>{ const s=document.getElementById('pyMethod'); if(!s) return; s.value='Chuyển khoản'; s.dispatchEvent(new Event('change',{bubbles:true})); },
});

/* ---- Cảnh báo ở Bảng tổng quan (theo kỳ đang xem) ---- */
window.EXTRA_ALERTS=(window.EXTRA_ALERTS||[]).concat([function(from,to,add){
  const t=todayISO(), c=R.cashRows(S,H(),from,to).filter(r=>r.st==='rui');
  if(c.length) add('warn','acc',c.length+' lần mua trả tiền mặt vượt ngưỡng 5 triệu đồng một ngày','Tiền mặt '+money(R.sumOf(c,'cash'))+' ('+lst([...new Set(c.map(r=>r.s.name))],4)+'). Mua của một người bán từ 5 triệu đồng một ngày phải chuyển khoản mới được tính chi phí.','tax/tienmat');
  const v=R.vat8(S).filter(p=>!p.vatNext); if(v.length&&t>='2026-12-15') add(t>R.VAT_END?'bad':'info','acc',v.length+' sản phẩm đang ghi thuế 8%',t>R.VAT_END?'Mức 8% đã hết hiệu lực, từ 01/01/2027 là 10%.':'Hàng giao từ 01/01/2027 áp dụng 10%. Duyệt trước để phần mềm đổi đúng ngày.','tax/thuesuat');
  const x=invoiceRows(from,to).filter(r=>r.late>0); if(x.length) add('warn','acc',x.length+' phiếu xuất quá ngày phải lập hóa đơn',lst(x.map(r=>r.o.no),4)+'. Ghi số hóa đơn vào phiếu hoặc lập ngay nếu chưa có.','tax/hoadon');
  const dp=R.noApprover(S,from,to); if(dp.length) add('warn','acc',dp.length+' phiếu hủy chưa ghi người phê duyệt',lst(dp.map(d=>d.no),4)+'. Thiếu giấy tờ hủy hàng thì khó giải trình khi quyết toán.','list/disposals');
  R.upcoming(period(),t,7).forEach(z=>{ const n=daysBetween(t,z.d); add(n<=2?'bad':'info','acc',(n===0?'Hôm nay':'Còn '+n+' ngày')+': '+z.t,z.n||'Chuẩn bị số liệu và chốt chứng từ trong kỳ.','tax/lich'); });
  const rv=yearRev(+t.slice(0,4)), m=R.nearMark(rv); if(m) add('info','acc','Doanh thu năm gần mốc '+m[0]/1e9+' tỷ','Đang là '+ty(rv)+'. '+m[1],'tax/doanhthu');
}]);

/* ---- Nhắc tại chỗ nhập ---- */
// Hồ sơ nhà cung cấp: nơi ở thuộc địa bàn khó khăn, giấy tờ đất (chỉ ngành mua của cá nhân)
const ms=MASTER.suppliers, at=ms.f.findIndex(f=>f.k==='idNo');
ms.f.splice(at+1,0,{k:'hardArea',l:'Nơi ở thuộc địa bàn khó khăn',type:'bool'},{k:'landDoc',l:'Giấy tờ đất (số sổ, thửa, hợp đồng thuê)'});
// Phiếu chi: chọn Tiền mặt mà người bán đã tới ngưỡng thì báo ngay trong hộp thoại, không chặn lưu
function payHint(){
  const g=id=>document.getElementById(id), sel=g('pyMethod'); if(!sel) return; let el=g('pyTax');
  const s=sup((g('pyParty')||{}).value), amt=+(g('pyAmt')||{}).value||0, docIds=[...document.querySelectorAll('.pyDoc:checked')].map(x=>x.value);
  let msg='', risk=false;
  if(s&&sel.value==='Tiền mặt'&&amt>0){
    const p={id:'?',no:'?',type:'PAY',party:'supplier',partyId:s.id,date:g('pyDate').value,amount:amt,method:'Tiền mặt',docIds,status:'POSTED'};
    const L=R.cashRows(Object.assign({},S,{payments:(S.payments||[]).concat([p])}),H(),'0000-00-00','9999-12-31').filter(r=>r.ps.includes(p)), bad=L.filter(r=>r.st==='rui'); risk=bad.length>0;
    if(risk) msg=(bad[0].adv?'Tiền mặt ứng trước trong ngày của người này đã tới '+money(bad[0].cash):'Ngày '+fd(bad[0].date)+' đã mua của người này '+money(bad[0].buy))+', chạm mức 5 triệu một ngày. Trả tiền mặt có thể bị loại chi phí.';
    else if(L.some(r=>r.st==='mien')) msg='Người bán ở địa bàn khó khăn nên được trả tiền mặt. Giữ giấy tờ chứng minh nơi ở hiện tại.';
  }
  if(!msg){ if(el) el.remove(); return; }
  if(!el){ el=document.createElement('div'); el.id='pyTax'; el.setAttribute('role','status'); el.style.margin='0'; sel.closest('.fg').appendChild(el); }
  const h='<div>'+esc(msg)+(risk?' <button type="button" class="btn sm" data-act="payBank">Đổi sang chuyển khoản</button>':'')+'</div>'; el.className='alert '+(risk?'warn':'info')+' f wf'; if(el.dataset.m!==msg){ el.dataset.m=msg; el.innerHTML=h; }
}
['input','change'].forEach(ev=>document.addEventListener(ev,e=>{ if(e.target&&(/^py/.test(e.target.id||'')||(e.target.classList&&e.target.classList.contains('pyDoc')))) setTimeout(payHint,0); }));
// Phiếu hủy: giấy tờ cần kèm
const _fDisposal=fDisposal;
fDisposal=function(){ return _fDisposal()+'<div class="alert info mt" data-vi><div>Giấy tờ cần kèm: biên bản kiểm kê, biên bản xác định giá trị, quyết định hủy, biên bản hủy có chữ ký, ảnh chụp. '+link('tax/camnang','Xem Cẩm nang')+'</div></div>'; };
window.TAX_UI={todo:()=>checks().filter(x=>x.lvl!=='ok').length,hidden,refundData,yearRev,invoiceRows,bkOf,period,rangeOf,nextDue,H,X};
})();
