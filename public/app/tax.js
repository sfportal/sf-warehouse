/* Trang Thuế & tuân thủ (#/tax, #/tax/moi, #/tax/camnang), cảnh báo ở Bảng tổng quan và nhắc ngay tại phiếu chi, phiếu hủy, hồ sơ nhà cung cấp.
 * Nội dung và phép kiểm nằm ở taxrule.js. Trang chỉ đọc chứng từ đã ghi sổ; thao tác ghi duy nhất là đổi thuế suất 8% sang 10%. */
(function(){
const R=window.TAX, D=()=>window.DEBT||{}, INP=()=>BIZ.isTrade();
const lst=(a,n)=>a.slice(0,n||3).join(', ')+(a.length>(n||3)?' và '+(a.length-(n||3))+' mục khác':'');
const H=()=>({rcAmt:D().rcAmt,obAmt:D().obAmt,isBk:D().isBk,isPerson:D().supIsPerson});
const ty=n=>(n/1e9).toFixed(1).replace('.',',')+' tỷ';

/* Khai theo tháng hay quý: nhớ trên máy; chưa chọn thì đoán theo doanh thu năm trước (trên 50 tỷ khai theo tháng) */
const pkey=()=>'sf.tax.ky.'+((typeof TENANT!=='undefined'&&TENANT&&TENANT.code)||'');
function period(){ let v=''; try{ v=localStorage.getItem(pkey())||''; }catch(e){} return v==='m'||v==='q'?v:R.revenue(S,H(),+todayISO().slice(0,4)-1)>5e10?'m':'q'; }

/* ---- Tự kiểm: [mã, mức, tên việc, giải thích, nơi xử lý, nút phụ] ---- */
function checks(){
  const t=todayISO(), y=t.slice(0,4), from=y+'-01-01', h=H(), out=[], over=t>R.VAT_END, names=a=>lst(a.map(p=>p.name)), nos=a=>lst(a.map(d=>d.no));
  const add=(lvl,n,ok,bad,why,go,btn)=>out.push({lvl:n?lvl:'ok',n,t:n?bad:ok,why,go,btn:n&&btn||''});
  const c=R.cashRisk(S,h,from,t);
  add('bad',c.risk.length,'Không có khoản tiền mặt vượt ngưỡng 5 triệu đồng một ngày',c.risk.length+' phiếu chi tiền mặt cho người bán có tiền mua từ 5 triệu đồng một ngày',
    (c.risk.length?nos(c.risk)+'. Tổng '+fm(c.risk.reduce((s,p)=>s+(+p.amount),0))+' đ có thể bị loại chi phí.':'Tính theo từng người bán, từng ngày, trong năm '+y+'.')+(c.exempt.length?' Không tính '+c.exempt.length+' phiếu cho người bán ở địa bàn khó khăn.':''),'debt/payments');
  const rcs=S.docs.receipts.filter(d=>d.status==='POSTED'&&d.date>=from&&d.date<=t), bk=INP()?[]:rcs.filter(h.isBk);
  if(!INP()){
    const who=[...new Set(bk.map(d=>d.supplierId))].map(sup).filter(s=>s&&(!s.idNo||!s.address));
    add('bad',who.length,'Người bán trên Bảng kê 02 đủ CCCD và địa chỉ',who.length+' người bán thiếu CCCD hoặc địa chỉ',who.length?names(who)+'.':bk.length+' phiếu mua theo bảng kê trong năm '+y+'.','m/suppliers');
    const nb=bk.filter(d=>!d.bkNo); add('warn',nb.length,'Phiếu mua không hóa đơn đã có số bảng kê',nb.length+' phiếu nhập chưa ghi số bảng kê',nb.length?nos(nb)+'.':'Mỗi tháng lập một bảng kê.','list/receipts');
  }
  const ni=rcs.filter(d=>!(INP()?d.purchaseDoc==='bk02':h.isBk(d))&&!d.invoiceNo);
  add(INP()?'bad':'warn',ni.length,'Phiếu nhập có hóa đơn đã ghi số hóa đơn',ni.length+' phiếu nhập thiếu số hóa đơn',ni.length?nos(ni)+'.':'Dùng để đối chiếu với hóa đơn đầu vào.','list/receipts');
  if(INP()&&t<='2027-01-31'){ const x=R.noInvoice(S,'2026-12-01',R.VAT_END); add(over?'bad':'warn',x.length,'Phiếu giao tháng 12/2026 đã có số hóa đơn',x.length+' phiếu giao tháng 12/2026 chưa có số hóa đơn',x.length?nos(x)+'. Hàng giao năm 2026 phải lập hóa đơn 8% trong ngày giao.':'Hàng giao năm 2026 áp dụng 8%.','list/outbounds'); }
  const v8=R.vat8(S);
  if(v8.length||over) add(over?'bad':'info',v8.length,'Danh mục không còn sản phẩm ghi 8%',v8.length+' sản phẩm đang ghi thuế suất 8%',v8.length?names(v8)+'. '+(over?'Từ 01/01/2027 mức này là 10%.':'Giữ nguyên đến hết 31/12/2026, sang 01/01/2027 đổi thành 10%.'):'Mức giảm 2% đã hết hiệu lực.','m/products',over&&can('master')?'<button class="btn sm p" data-act="taxVat">Đổi sang 10%</button>':'');
  const vc=R.vatChem(S); if(vc.length) add('warn',vc.length,'',vc.length+' phân bón, thuốc BVTV không ghi 5%',names(vc)+'. Kiểm tra lại thuế suất trong danh mục.','m/products');
  const dp=R.noApprover(S,from,t); add('warn',dp.length,'Phiếu hủy hàng đều có người phê duyệt',dp.length+' phiếu hủy chưa ghi người phê duyệt',dp.length?nos(dp)+'. Cần quyết định hủy và biên bản hủy.':'Kèm biên bản xác định giá trị, quyết định hủy, biên bản hủy.','list/disposals');
  const rank={bad:0,warn:1,info:2,ok:3}; return out.sort((a,b)=>rank[a.lvl]-rank[b.lvl]);
}

/* ---- Trang ---- */
const TABS=[['','Việc cần làm'],['moi','Quy định mới'],['camnang','Cẩm nang']];
const LV={bad:['Cần xử lý','bad'],warn:['Cần bổ sung','warn'],info:['Sắp tới','info'],ok:['Ổn','ok']};
const link=(go,t)=>'<a class="lnk" href="#/'+go+'">'+esc(t)+'</a>';
function vTodo(){
  const t=todayISO(), L=checks(), p=period(), all=R.deadlines(p), next=all.filter(x=>x.d>=t).slice(0,UI.taxAll?99:5), bad=L.filter(x=>x.lvl!=='ok').length;
  const v=R.revenue(S,H(),t.slice(0,4)), m=R.nearMark(v);
  const rows=L.map(x=>'<div class="tx-row"><span class="pill '+LV[x.lvl][1]+'">'+LV[x.lvl][0]+'</span><div class="tx-b"><b>'+esc(x.t)+'</b><p>'+esc(x.why)+'</p></div><div class="tx-a">'+x.btn+(x.n?'<a class="btn sm" href="#/'+x.go+'">Mở</a>':'')+'</div></div>').join('');
  return '<div class="tx-g"><div class="panel"><div class="ph"><h2>Tự kiểm trên số liệu của đơn vị</h2><span class="sp"></span><span class="pill '+(bad?'warn':'ok')+'">'+(bad?bad+' việc':'Không có việc')+'</span></div><div class="tx-l">'+rows+'</div></div>'
    +'<div class="panel"><div class="ph"><h2>Hạn nộp năm 2027</h2><span class="sp"></span><div class="db-per" role="group" aria-label="Kỳ khai thuế">'+[['q','Theo quý'],['m','Theo tháng']].map(([k,l])=>'<button data-act="taxPer" data-a="'+k+'" class="'+(p===k?'on':'')+'" aria-pressed="'+(p===k)+'">'+l+'</button>').join('')+'</div></div><div class="tx-l">'
    +(next.map(x=>{ const n=daysBetween(t,x.d); return '<div class="tx-row tx-d"><time>'+fd(x.d)+'</time><div class="tx-b"><b>'+esc(x.t)+'</b>'+(x.n?'<p>'+esc(x.n)+'</p>':'')+'</div><span class="pill '+(n<=7?'warn':'mute')+'">'+(n===0?'Hôm nay':'Còn '+n+' ngày')+'</span></div>'; }).join('')||empty('Chưa có lịch của năm tiếp theo',''))
    +'</div><div class="tx-f">'+(all.filter(x=>x.d>=t).length>5?'<button class="lnk" data-act="taxAll">'+(UI.taxAll?'Thu gọn':'Xem cả năm')+'</button>':'')+'<span class="hint">Doanh thu năm trước đến 50 tỷ được khai theo quý. Căn cứ Nghị định 252/2026/NĐ-CP.</span></div>'
    +(m?'<div class="alert info" style="margin:0 16px 16px"><div>Doanh thu năm nay theo phiếu xuất: <b>'+ty(v)+'</b>. '+esc(m[1])+'</div></div>':'')+'</div></div>';
}
function vNews(){
  return '<div class="tx-cards">'+R.forBiz(R.NEWS,BIZ.type()).map(n=>'<article class="panel tx-card"><span class="pill info">'+esc(n.when)+'</span><h2>'+esc(n.t)+'</h2><p>'+esc(n.say)+'</p><ul>'+n.do.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul><footer>'+(n.go?link(n.go,n.gl):'')+'<span class="hint">'+esc(n.law)+'</span></footer></article>').join('')+'</div>';
}
function vGuide(){
  return R.forBiz(R.GUIDES,BIZ.type()).map(g=>'<div class="panel tx-guide"><div class="ph"><h2>'+esc(g.t)+'</h2></div>'
    +(g.rows?'<div class="tw"><table class="t tx-t"><thead><tr>'+g.cols.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+g.rows.map(r=>'<tr>'+r.map((c,i)=>'<td data-l="'+esc(g.cols[i])+'">'+(i===1?'<b>'+esc(c)+'</b>':esc(c))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
      :'<ol class="tx-ol">'+g.list.map(([x,go])=>'<li>'+esc(x)+(go?' '+link(go,'Mở'):'')+'</li>').join('')+'</ol>')+'</div>').join('');
}
function vTax(tab){
  const k=TABS.some(x=>x[0]===tab)?tab:'', old=todayISO()>=R.STALE;
  return '<div data-vi>'+head('Thuế & tuân thủ','Dành cho ngành: '+esc(BIZ.label())+'. Cập nhật đến '+fd(R.UPDATED)+'.','')
    +(old?'<div class="alert warn"><div>Nội dung đã lâu chưa cập nhật, quy định có thể đã đổi. Kiểm tra văn bản mới trước khi áp dụng.</div></div>':'')
    +'<nav class="tabs tx-tabs" aria-label="Thuế và tuân thủ">'+TABS.map(([r,l])=>'<a href="#/tax'+(r?'/'+r:'')+'" class="'+(r===k?'on':'')+'"'+(r===k?' aria-current="page"':'')+'>'+l+'</a>').join('')+'</nav>'
    +(k==='moi'?vNews():k==='camnang'?vGuide():vTodo())
    +'<p class="hint tx-note">Nội dung để nhắc việc, tổng hợp từ báo chí và đơn vị tư vấn thuế. Kế toán đối chiếu văn bản gốc trước khi kê khai.</p></div>';
}
NAV.find(g=>g.h==='Tổng quan').i.push(['tax','Thuế & tuân thủ','shield']);
const _view=view; view=function(r){ return r[0]==='tax'?vTax(r[1]||''):_view(r); };
const _titleOf=titleOf; titleOf=function(){ return ROUTE[0]==='tax'?'Thuế & tuân thủ':_titleOf(); };
Object.assign(ACT,{
  taxPer:d=>{ try{ localStorage.setItem(pkey(),d.a); }catch(e){} render(); },
  taxAll:()=>{ UI.taxAll=!UI.taxAll; render(); },
  taxVat:()=>{ if(!can('master')){ toast('Cần quyền Danh mục để đổi thuế suất.',true); return; }
    const L=R.vat8(S); if(!L.length||todayISO()<=R.VAT_END) return;
    openModal({title:'Đổi thuế suất 8% sang 10%',html:'<p style="margin-top:0">Đổi '+L.length+' sản phẩm: '+esc(lst(L.map(p=>p.name),8))+'.</p><p class="hint" style="margin:0">Chỉ đổi danh mục. Chứng từ và hóa đơn đã lập giữ nguyên.</p>',
      actions:[{label:'Quay lại',fn:closeModal},{label:'Đổi sang 10%',cls:'p',fn:()=>{ L.forEach(p=>{ p.vat='10%'; aud('Đổi thuế suất',p.code,'8%','10%','Hết thời hạn giảm thuế GTGT'); }); UI.modal=null; toast('Đã đổi '+L.length+' sản phẩm sang 10%'); commit(); }}]}); },
});

/* ---- Cảnh báo ở Bảng tổng quan (theo kỳ đang xem) ---- */
window.EXTRA_ALERTS=(window.EXTRA_ALERTS||[]).concat([function(from,to,add){
  const t=todayISO(), c=R.cashRisk(S,H(),from,to).risk;
  if(c.length) add('warn','acc',c.length+' phiếu chi tiền mặt vượt ngưỡng 5 triệu đồng một ngày','Tổng '+fm(c.reduce((s,p)=>s+(+p.amount),0))+' đ ('+lst(c.map(p=>p.no),4)+'). Mua của một người bán từ 5 triệu đồng một ngày phải chuyển khoản mới được tính chi phí.','tax');
  const v=R.vat8(S); if(v.length&&t>='2026-12-15') add(t>R.VAT_END?'bad':'info','acc',v.length+' sản phẩm đang ghi thuế 8%',t>R.VAT_END?'Mức 8% đã hết hiệu lực, từ 01/01/2027 là 10%. Đổi ở trang Thuế & tuân thủ.':'Hàng giao từ 01/01/2027 áp dụng 10%. Chuẩn bị bảng giá và báo khách.','tax');
  if(INP()&&t<='2027-01-31'){ const x=R.noInvoice(S,from>'2026-12-01'?from:'2026-12-01',to<R.VAT_END?to:R.VAT_END); if(x.length) add('warn','acc',x.length+' phiếu giao tháng 12/2026 chưa có số hóa đơn',lst(x.map(d=>d.no),4)+'. Hàng giao năm 2026 lập hóa đơn 8% trong ngày giao.','list/outbounds'); }
  const dp=R.noApprover(S,from,to); if(dp.length) add('warn','acc',dp.length+' phiếu hủy chưa ghi người phê duyệt',lst(dp.map(d=>d.no),4)+'. Thiếu giấy tờ hủy hàng thì khó giải trình khi quyết toán.','list/disposals');
  R.upcoming(period(),t,7).forEach(x=>add('info','acc',fd(x.d)+': '+x.t,x.n||'Chuẩn bị số liệu và chốt chứng từ trong kỳ.','tax'));
  const rv=R.revenue(S,H(),t.slice(0,4)), m=R.nearMark(rv); if(m) add('info','acc','Doanh thu năm gần mốc '+ty(m[0]),'Đang là '+ty(rv)+' theo phiếu xuất. '+m[1],'tax');
}]);

/* ---- Nhắc tại chỗ nhập ---- */
// Hồ sơ nhà cung cấp: nơi ở thuộc địa bàn khó khăn (chỉ ngành mua của cá nhân)
const ms=MASTER.suppliers, at=ms.f.findIndex(f=>f.k==='idNo');
ms.f.splice(at+1,0,{k:'hardArea',l:'Nơi ở thuộc địa bàn khó khăn',type:'bool'});
// Phiếu chi: chọn Tiền mặt mà người bán đã tới ngưỡng thì báo ngay trong hộp thoại, không chặn lưu
function payHint(){
  const g=id=>document.getElementById(id), sel=g('pyMethod'); if(!sel) return; let el=g('pyTax');
  const s=sup((g('pyParty')||{}).value), amt=+(g('pyAmt')||{}).value||0, docIds=[...document.querySelectorAll('.pyDoc:checked')].map(x=>x.value);
  let msg='';
  if(s&&sel.value==='Tiền mặt'&&amt>0){
    const p={id:'?',type:'PAY',partyId:s.id,date:g('pyDate').value,amount:amt,method:'Tiền mặt',docIds,status:'POSTED'};
    const r=R.cashRisk(Object.assign({},S,{payments:(S.payments||[]).concat([p])}),H(),p.date,p.date);
    if(r.risk.includes(p)) msg='Khoản này vượt ngưỡng 5 triệu đồng một ngày của một người bán. Trả tiền mặt có thể bị loại chi phí, nên chuyển khoản.';
    else if(r.exempt.includes(p)) msg='Người bán ở địa bàn khó khăn nên được trả tiền mặt. Giữ giấy tờ chứng minh nơi ở hiện tại.';
  }
  if(!msg){ if(el) el.remove(); return; }
  if(!el){ el=document.createElement('div'); el.id='pyTax'; el.className='alert warn f wf'; el.setAttribute('role','status'); el.style.margin='0'; sel.closest('.fg').appendChild(el); }
  if(el.textContent!==msg) el.textContent=msg;
}
['input','change'].forEach(ev=>document.addEventListener(ev,e=>{ if(e.target&&(/^py/.test(e.target.id||'')||(e.target.classList&&e.target.classList.contains('pyDoc')))) setTimeout(payHint,0); }));
// Phiếu hủy: giấy tờ cần kèm
const _fDisposal=fDisposal;
fDisposal=function(){ return _fDisposal()+'<div class="alert info mt" data-vi><div>Giấy tờ cần kèm: biên bản xác định giá trị hàng hỏng, quyết định hủy, biên bản hủy có chữ ký, ảnh chụp. '+link('tax/camnang','Xem Cẩm nang')+'</div></div>'; };
})();
