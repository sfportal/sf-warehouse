/* Kiểm kê theo LOT (#/count, #/count/<id>): đếm → giải trình → duyệt → lập phiếu xử lý.
 * Số sổ sách lấy từ sổ kho đến hết ngày chốt. Phiếu kiểm kê không tự đổi tồn: duyệt xong lập phiếu điều chỉnh, phiếu hủy ở dạng nháp,
 * hai phiếu đó đi tiếp các bước duyệt, ghi sổ như mọi chứng từ. Quyền kiểm ở máy chủ: functions/_lib/sync.js (countProblem). */
(function(){
const CAUSE={hao:['Hao hụt tự nhiên','info','adj'],hong:['Hỏng, lập phiếu hủy','bad','disp'],mat:['Mất, thiếu hàng','bad','adj'],nhap:['Ghi sổ nhầm','info','adj'],cho:['Chưa rõ, chờ xử lý','warn','']};
const ST={DRAFT:['Đang đếm','warn'],SUBMITTED:['Chờ duyệt','info'],APPROVED:['Đã duyệt','ok']};
const L=()=>S.counts=S.counts||[], byId=id=>L().find(c=>c.id===id), r3=n=>Math.round((+n||0)*1000)/1000, blank=v=>v===''||v==null;
const make=()=>can('create_adjust')||can('create_disposal');
const sees=()=>make()||can('approve')||can('post')||can('debt')||can('audit')||!(((S.roles||{})[me().role]||{}).perms||[]).length;
const diff=l=>blank(l.counted)?null:r3(+l.counted-+l.book);
const pill=(c,t)=>'<span class="pill '+c+'">'+esc(t)+'</span>';
const slip=(k,id)=>id&&(S.docs[k]||[]).find(d=>d.id===id);
/* Tồn theo LOT đến hết ngày chốt, giá vốn bình quân của LOT để ước giá trị chênh lệch */
function bookLines(wid,date){
  const m=new Map(); allLedger(S).forEach(x=>{ if(x.warehouseId!==wid||x.date>date) return; const k=x.productId+'|'+x.lot, r=m.get(k)||{productId:x.productId,lot:x.lot,q:0,v:0}; const q=x.qin+x.qret-x.qout-x.qdis; r.q+=q; r.v+=x.value; m.set(k,r); });
  return [...m.values()].filter(r=>r.q>0.0005).map(r=>({productId:r.productId,lot:r.lot,unit:(prod(r.productId)||{}).unit||'',book:r3(r.q),cost:Math.round(r.v/r.q),counted:'',cause:'',note:''})).sort((a,b)=>pName(a.productId).localeCompare(pName(b.productId),'vi')||(a.lot<b.lot?-1:1));
}
const stage=c=>{ const a=slip('adjustments',c.adjId), h=slip('disposals',c.dispId); return c.status!=='APPROVED'?c.status:needs(c).length&&!(c.adjId||c.dispId)?'APPROVED':[a,h].filter(Boolean).every(d=>d.status==='POSTED')&&!left(c).length?'DONE':'APPROVED'; };
const needs=c=>c.lines.filter(l=>diff(l)&&CAUSE[l.cause]&&CAUSE[l.cause][2]);
const left=c=>needs(c).filter(l=>CAUSE[l.cause][2]==='disp'?!slip('disposals',c.dispId):!slip('adjustments',c.adjId));
const problem=l=>{ const d=diff(l); if(d===null) return 'chưa đếm'; if(d&&!CAUSE[l.cause]) return 'chưa giải trình'; if(l.cause==='hong'&&d>0) return 'thừa hàng nhưng ghi là hỏng'; if((l.cause==='hao'||l.cause==='mat')&&d>0) return 'thừa hàng nhưng ghi là thiếu'; return ''; };

function vList2(){
  const rows=L().slice().sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:a.no<b.no?1:-1);
  return head('Kiểm kê','Đếm từng LOT, giải trình chênh lệch, duyệt rồi mới lập phiếu hủy, phiếu điều chỉnh.',make()?'<button class="btn p" data-act="ctNew">'+ico('plus')+'Lập phiếu kiểm kê</button>':'')
    +'<div class="panel"><div class="tw"><table class="t"><thead><tr><th>Số phiếu</th><th>Ngày chốt</th><th>Kho</th><th class="n">Số LOT</th><th class="n">LOT lệch</th><th class="n">Giá trị lệch (đ)</th><th>Tình trạng</th><th>Người lập</th></tr></thead><tbody>'
    +(rows.map(c=>{ const s=stage(c), df=c.lines.filter(l=>diff(l)); return '<tr><td><a class="lnk" href="#/count/'+esc(c.id)+'">'+esc(c.no)+'</a></td><td>'+fd(c.date)+'</td><td>'+esc(wName(c.warehouseId))+'</td><td class="n">'+c.lines.length+'</td><td class="n">'+df.length+'</td><td class="n">'+fm(df.reduce((t,l)=>t+diff(l)*(+l.cost||0),0))+'</td><td>'+(s==='DONE'?pill('ok','Hoàn tất'):pill(ST[s][1],ST[s][0]))+'</td><td>'+esc(c.createdBy||'')+'</td></tr>'; }).join('')||'<tr><td colspan="8">'+empty('Chưa có phiếu kiểm kê','')+'</td></tr>')+'</tbody></table></div></div>';
}
function vOne(c){
  const edit=c.status==='DRAFT'&&make(), D=c.lines.map(diff), counted=D.every(d=>d!==null), done=stage(c)==='DONE', unit=new Set(c.lines.map(l=>l.unit)).size===1?c.lines[0]&&c.lines[0].unit:'', sum=k=>c.lines.reduce((t,l)=>t+(+l[k]||0),0);
  const cur=c.status==='DRAFT'?(counted?1:0):c.status==='SUBMITTED'?2:done?4:3, steps=['Đếm kho','Giải trình chênh lệch','Duyệt','Hủy, điều chỉnh sổ'];
  const rows=c.lines.map((l,i)=>{ const d=D[i], bad=edit&&problem(l)&&d!==null; return '<tr><td style="min-width:130px"><b>'+esc(l.lot)+'</b><div class="hint">'+esc(pName(l.productId))+'</div></td><td class="n">'+fq(l.book)+(unit?'':' '+esc(l.unit||''))+'</td><td class="n">'+(edit?'<input type="number" min="0" step="any" data-ct="'+i+'.counted" value="'+esc(l.counted)+'" aria-label="Đếm được LOT '+esc(l.lot)+'" style="width:110px;text-align:right">':blank(l.counted)?'—':fq(l.counted))+'</td><td class="n">'+(d===null?'—':(d>0?'+':'')+fq(d))+'</td><td>'
      +(d===null?'':!d?pill('ok','Khớp'):edit?'<select data-ct="'+i+'.cause" style="min-width:170px" aria-label="Nguyên nhân LOT '+esc(l.lot)+'">'+opt(Object.entries(CAUSE).filter(([k])=>d<0||k==='nhap'||k==='cho').map(([v,x])=>({v,l:x[0]})),l.cause,'— chọn nguyên nhân —')+'</select>'+(bad&&l.cause?'<div class="hint warnc">'+esc(problem(l))+'</div>':''):pill((CAUSE[l.cause]||[0,'warn'])[1],(CAUSE[l.cause]||['Chưa giải trình'])[0]))+'</td><td>'+(edit?'<input data-ct="'+i+'.note" value="'+esc(l.note||'')+'" style="min-width:120px" aria-label="Ghi chú LOT '+esc(l.lot)+'">':esc(l.note||''))+'</td></tr>'; }).join('');
  const val=c.lines.reduce((t,l,i)=>t+(D[i]||0)*(+l.cost||0),0), wait=c.lines.filter((l,i)=>D[i]&&l.cause==='cho');
  const acts=[]; if(edit) acts.push('<button class="btn d" data-act="ctDel" data-a="'+c.id+'">Xóa</button>','<button class="btn p" data-act="ctGo" data-a="'+c.id+'" data-b="SUBMITTED">Gửi duyệt</button>');
  if(c.status==='SUBMITTED'){ if(can('approve')||make()) acts.push('<button class="btn" data-act="ctGo" data-a="'+c.id+'" data-b="DRAFT">Trả về đếm lại</button>'); if(can('approve')) acts.push('<button class="btn p" data-act="ctGo" data-a="'+c.id+'" data-b="APPROVED">Duyệt</button>'); }
  if(c.status==='APPROVED'&&make()&&left(c).length) acts.push('<button class="btn p" data-act="ctMake" data-a="'+c.id+'">Lập phiếu xử lý</button>');
  const h=slip('disposals',c.dispId), a=slip('adjustments',c.adjId), F=h&&window.DOC_FILES&&DOC_FILES.has?DOC_FILES.has('disposals',h.id):null;
  const doc=(k,d,t)=>d?'<div class="tx-row"><div class="tx-b"><b>'+t+' '+esc(d.no)+'</b><p>'+esc(d.lines.length)+' dòng</p></div>'+(typeof STATUS!=='undefined'&&STATUS[d.status]?'<span class="pill '+STATUS[d.status][1]+'">'+STATUS[d.status][0]+'</span>':'')+'<div class="tx-a"><a class="btn sm" href="#/doc/'+k+'/'+esc(d.id)+'">Mở</a></div></div>':'';
  const pr=(k,id,f)=>'<button class="btn sm" data-act="docPdf" data-a="'+k+'" data-b="'+esc(id)+'" data-c="'+f+'|dl">In mẫu</button>';
  const paper=[['count','Biên bản kiểm kê','Thủ kho, kế toán ký',pr('counts',c.id,'count')]].concat(h?[['value','Biên bản xác định giá trị','Số lượng, giá trị hàng hỏng, kèm ảnh',pr('disposals',h.id,'value')],['decision','Quyết định hủy','Người đại diện ký, đóng dấu',pr('disposals',h.id,'decision')],['record','Biên bản hủy','Lập khi hủy xong',pr('disposals',h.id,'record')]]:[]);
  return head('Kiểm kê '+esc(c.no),esc(wName(c.warehouseId))+', chốt số ngày '+fd(c.date)+'.','<a class="btn" href="#/count">Danh sách</a>'+acts.join(''))
    +'<ol class="tx-st">'+steps.map((s,i)=>'<li class="'+(i<cur?'y':i===cur?'c':'')+'"><b>'+(i+1)+'</b>'+s+(i<cur?', xong':'')+'</li>').join('')+'</ol>'
    +'<div class="tx-g"><div><div class="panel"><div class="ph"><h2>Chênh lệch theo LOT</h2><span class="sp"></span>'+(edit?'<button class="btn sm" data-act="ctFill" data-a="'+c.id+'">Điền số khớp cho LOT chưa đếm</button>':'')+'</div><div class="tw"><table class="t"><thead><tr><th>LOT</th><th class="n">Sổ sách'+(unit?' ('+esc(unit)+')':'')+'</th><th class="n">Đếm được'+(unit?' ('+esc(unit)+')':'')+'</th><th class="n">Lệch</th><th>Xử lý</th><th>Ghi chú</th></tr></thead><tbody>'+rows+'</tbody><tfoot><tr><td>Tổng</td><td class="n">'+(unit?fq(sum('book')):'')+'</td><td class="n">'+(unit?fq(sum('counted')):'')+'</td><td class="n">'+(unit&&counted?fq(r3(sum('counted')-sum('book'))):'')+'</td><td colspan="2">Giá trị lệch '+fm(val)+' đ</td></tr></tfoot></table></div></div>'
    +'<div class="alert info mt"><div>'+(wait.length?wait.length+' LOT chưa rõ nguyên nhân được để chờ xử lý, phần mềm không tự cân số.':'Chênh lệch chưa rõ nguyên nhân phải để chờ xử lý, phần mềm không tự cân số.')+'</div></div></div>'
    +'<div><div class="panel"><div class="ph"><h2>Giấy tờ</h2></div><div class="tx-l">'+doc('disposals',h,'Phiếu hủy')+doc('adjustments',a,'Phiếu điều chỉnh')+paper.map(p=>'<div class="tx-row"><div class="tx-b"><b>'+p[1]+'</b><p>'+p[2]+'</p></div>'+(h&&F?pill(F[p[0]]?'ok':'warn',F[p[0]]?'Đã đính kèm':'Chưa đính kèm'):'')+'<div class="tx-a">'+p[3]+'</div></div>').join('')+'</div>'+(h?'<div class="tx-f"><span class="hint">Đính kèm bản đã ký vào phiếu hủy '+esc(h.no)+'.</span></div>':'')+'</div>'
    +'<div class="panel mt"><div class="ph"><h2>Người thực hiện</h2></div><div class="pb"><dl class="kv"><dt>Lập phiếu</dt><dd>'+esc(c.createdBy||'')+'</dd><dt>Gửi duyệt</dt><dd>'+esc(c.submittedBy||'—')+'</dd><dt>Duyệt</dt><dd>'+esc(c.approvedBy||'—')+'</dd></dl></div></div></div></div>';
}
const vCount=r=>'<div data-vi>'+(!sees()?empty('Vai trò của bạn không xem được phiếu kiểm kê','Cần quyền lập phiếu điều chỉnh, phiếu hủy hoặc phê duyệt.'):r[1]?(byId(r[1])?vOne(byId(r[1])):empty('Không tìm thấy phiếu kiểm kê','')):vList2())+'</div>';
(NAV.find(g=>g.h==='Hoàn & Hủy')||NAV[0]).i.push(['count','Kiểm kê','check']);
const _view=view; view=function(r){ return r[0]==='count'?'<div data-vi>'+vCount(r)+'</div>':_view(r); };
const _titleOf=titleOf; titleOf=function(){ return ROUTE[0]==='count'?'Kiểm kê':_titleOf(); };
const _nav=navHtml; navHtml=function(){ const g=NAV.find(x=>x.i.some(i=>i[0]==='count')); if(!g||sees()) return _nav.apply(this,arguments); const k=g.i; g.i=k.filter(x=>x[0]!=='count'); try{ return _nav.apply(this,arguments); } finally{ g.i=k; } };

document.addEventListener('change',e=>{ const t=e.target, k=t&&t.dataset&&t.dataset.ct; if(!k) return; const c=byId(ROUTE[1]); if(!c||c.status!=='DRAFT') return; const [i,f]=k.split('.'), l=c.lines[+i];
  if(f==='counted'){ if(t.value!==''&&!(+t.value>=0)){ toast('Số đếm phải từ 0 trở lên.',true); render(); return; } l.counted=t.value===''?'':r3(t.value); const d=diff(l); if(!d) l.cause=''; else if(d>0&&!['nhap','cho'].includes(l.cause)) l.cause=''; } else if(f==='cause') l.cause=t.value; else if(f==='note') l.note=t.value;
  const nx=e.target.dataset.ct; commit(); const n=document.querySelector('[data-ct="'+nx+'"]'); if(n) n.focus({preventScroll:true}); });
const deny=t=>toast('Bạn không có quyền '+t+'.',true);
Object.assign(ACT,{
  ctNew:()=>{ if(!make()) return deny('lập phiếu kiểm kê'); const w=S.warehouses.filter(x=>x.status==='Active');
    openModal({title:'Lập phiếu kiểm kê',html:'<div class="fg"><div class="f w2"><label class="req">Kho</label><select id="ctWh">'+whOpts(w.length===1?w[0].id:'','— chọn kho —',true)+'</select></div><div class="f"><label class="req">Ngày chốt số</label><input id="ctDate" type="date" value="'+todayISO()+'" max="'+todayISO()+'"></div></div><p class="hint">Phần mềm lấy số tồn từng LOT theo sổ kho đến hết ngày chốt. Ghi sổ hết phiếu của ngày đó trước khi đếm.</p>',actions:[{label:'Hủy',fn:closeModal},{label:'Tạo phiếu',cls:'p',fn:()=>{
      const wid=document.getElementById('ctWh').value, date=document.getElementById('ctDate').value; if(!wid||!date){ toast('Chọn kho và ngày chốt.',true); return; } if(date>todayISO()){ toast('Ngày chốt không được ở tương lai.',true); return; }
      const lines=bookLines(wid,date); if(!lines.length){ toast('Kho này không còn hàng đến ngày '+fd(date)+'.',true); return; }
      let n=0; L().forEach(c=>{ const x=/^KK(\d+)$/.exec(c.no||''); if(x) n=Math.max(n,+x[1]); });
      const c={id:'KK'+Date.now().toString(36)+uid(),no:'KK'+String(n+1).padStart(3,'0'),date,warehouseId:wid,status:'DRAFT',lines,createdBy:me().name,createdAt:new Date().toISOString()}; L().push(c); aud('Lập phiếu kiểm kê',c.no,'',wName(wid)+', chốt '+fd(date),''); UI.modal=null; save(); go('count/'+c.id); render(); }}]}); },
  ctFill:d=>{ const c=byId(d.a); if(!c||c.status!=='DRAFT'||!make()) return; const n=c.lines.filter(l=>blank(l.counted)); if(!n.length){ toast('LOT nào cũng đã có số đếm.'); return; } openModal({title:'Điền số khớp',html:'<p style="margin-top:0">Ghi số đếm bằng số sổ sách cho '+n.length+' LOT chưa đếm? Chỉ dùng khi đã đếm và khớp thật.</p>',actions:[{label:'Quay lại',fn:closeModal},{label:'Đã đếm, điền số khớp',cls:'p',fn:()=>{ n.forEach(l=>{ l.counted=l.book; l.cause=''; }); aud('Điền số khớp kiểm kê',c.no,'',n.length+' LOT',''); UI.modal=null; commit(); }}]}); },
  ctDel:d=>{ const c=byId(d.a); if(!c||c.status!=='DRAFT'||!make()) return; openModal({title:'Xóa phiếu kiểm kê',html:'<p style="margin-top:0">Xóa '+esc(c.no)+' và số đếm đã nhập?</p>',actions:[{label:'Quay lại',fn:closeModal},{label:'Xóa',cls:'d',fn:()=>{ S.counts=L().filter(x=>x!==c); aud('Xóa phiếu kiểm kê',c.no,'','',''); UI.modal=null; save(); go('count'); render(); }}]}); },
  ctGo:d=>{ const c=byId(d.a), to=d.b; if(!c) return; if(to==='APPROVED'&&!can('approve')) return deny('duyệt phiếu kiểm kê');
    if(to!=='DRAFT'){ const p=c.lines.filter(l=>problem(l)); if(p.length){ toast('LOT '+p[0].lot+' '+problem(p[0])+(p.length>1?', và '+(p.length-1)+' LOT khác':'')+'.',true); return; } }
    const at=new Date().toISOString(), old=c.status; c.status=to; if(to==='SUBMITTED') Object.assign(c,{submittedBy:me().name,submittedAt:at}); else if(to==='APPROVED') Object.assign(c,{approvedBy:me().name,approvedAt:at}); else ['submittedBy','submittedAt','approvedBy','approvedAt'].forEach(k=>delete c[k]);
    aud(to==='DRAFT'?'Trả phiếu kiểm kê':to==='APPROVED'?'Duyệt phiếu kiểm kê':'Gửi duyệt kiểm kê',c.no,ST[old][0],ST[to][0],''); toast(to==='APPROVED'?'Đã duyệt '+c.no:to==='SUBMITTED'?'Đã gửi duyệt '+c.no:'Đã trả '+c.no+' về bước đếm'); commit(); },
  ctMake:d=>{ const c=byId(d.a); if(!c||c.status!=='APPROVED'||!make()) return; const Q=left(c), base={warehouseId:c.warehouseId}, made=[], skip=[];
    const X=Q.filter(l=>CAUSE[l.cause][2]==='disp'), A=Q.filter(l=>CAUSE[l.cause][2]==='adj');
    if(X.length){ if(can('create_disposal')){ const p=createDoc(S,'disposals',Object.assign({},base,{date:todayISO(),reason:'Hàng hỏng theo kiểm kê '+c.no,approver:c.approvedBy||'',countId:c.id,lines:X.map(l=>({productId:l.productId,lot:l.lot,qty:-diff(l),unit:l.unit}))}),me().name); c.dispId=p.id; made.push(p.no); } else skip.push('phiếu hủy'); }
    if(A.length){ if(can('create_adjust')){ const p={date:c.date,warehouseId:c.warehouseId,reason:'Chênh lệch kiểm kê '+c.no,countId:c.id,lines:A.map(l=>({adj:'qty',productId:l.productId,lot:l.lot,delta:diff(l),unit:l.unit,note:CAUSE[l.cause][0]+(l.note?': '+l.note:'')}))}; p.lines.forEach(l=>mapAdj(l,p)); const z=createDoc(S,'adjustments',p,me().name); c.adjId=z.id; made.push(z.no); } else skip.push('phiếu điều chỉnh'); }
    if(made.length) aud('Lập phiếu xử lý kiểm kê',c.no,'',made.join(', '),''); toast((made.length?'Đã lập '+made.join(', ')+' ở dạng nháp. ':'')+(skip.length?'Bạn chưa có quyền lập '+skip.join(', ')+'.':''),!made.length); commit(); },
});
// Tên trang, nút của Kiểm kê và Thuế & tuân thủ khi dùng giao diện tiếng Anh. Nội dung hai phần này giữ tiếng Việt (data-vi).
Object.assign(I18N_EN,{'Kiểm kê':'Stocktake','Phiếu kiểm kê':'Stocktake sheet','Lập phiếu kiểm kê':'New stocktake','Thuế & tuân thủ':'Tax & compliance','Việc cần làm':'To do','Tiền mặt':'Cash','Thuế suất':'VAT rates','Hóa đơn':'Invoices','Lịch nộp thuế':'Tax calendar','Hồ sơ Bảng kê 02':'Form 02 records','Hoàn thuế':'VAT refund','Ngưỡng doanh thu':'Revenue thresholds','Quy định mới':'New regulations','Cẩm nang':'Handbook','Ghi số hóa đơn cho phiếu xuất':'Enter invoice numbers','Duyệt đổi thuế suất 8% sang 10%':'Approve VAT change from 8% to 10%','Kiểm kê từng bước':'Stocktake step by step','Kiểm tra thuế trong tháng':'Monthly tax check'});
window.COUNTS={list:L,make,sees,state:c=>stage(c),ST,wName,bookLines,diff,needs,left,CAUSE,byId};
})();
