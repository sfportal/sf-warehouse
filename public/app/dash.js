/* Bảng tổng quan kinh doanh: chỉ số chính, biểu đồ mua/bán, công nợ, container, tồn kho, việc cần làm. */
(function(){
const D=()=>window.DEBT||{};
const r0=n=>Math.round(+n||0);
const addD=(iso,n)=>{ const d=new Date(iso+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); };
const short=n=>{ const a=Math.abs(n); return a>=1e9?(n/1e9).toFixed(a>=1e10?1:2).replace('.',',')+' tỷ':a>=1e6?(n/1e6).toFixed(a>=1e8?0:1).replace('.',',')+' tr':fm(n); };
const tons=q=>q>=1000?(q/1000).toFixed(q>=1e5?0:1).replace('.',',')+' tấn':fq(q)+' kg';
const pct=(a,b)=>b?Math.round(a/b*1000)/10:0;
const tip=t=>' data-tip="'+esc(t)+'"';

const PER=[['7','7 ngày'],['30','30 ngày'],['m','Tháng này'],['all','Toàn bộ']];
function range(per){
  const to=todayISO();
  if(per==='7') return [addD(to,-6),to];
  if(per==='m') return [to.slice(0,8)+'01',to];
  if(per==='all'){ let mn=to; Object.keys(S.docs).forEach(k=>S.docs[k].forEach(d=>{ if(d.date&&d.date<mn) mn=d.date; })); return [mn,to]; }
  return [addD(to,-29),to];
}
function days(a,b){ const r=[]; for(let d=a;d<=b&&r.length<400;d=addD(d,1)) r.push(d); return r; }

function calc(from,to){
  const inR=d=>d.date>=from&&d.date<=to;
  const rcAmt=D().rcAmt||(d=>d.lines.reduce((s,l)=>s+(+l.qty||0)*(+l.price||0),0)), obAmt=D().obAmt||rcAmt;
  const allocs=allAllocs(S);
  const outs=S.docs.outbounds.filter(d=>d.status==='POSTED'&&d.outType==='Sales'&&inR(d));
  const rcs=S.docs.receipts.filter(d=>d.status==='POSTED'&&inR(d));
  const q=d=>d.lines.reduce((s,l)=>s+(+l.qty||0),0);
  const cogsOf=o=>r0(allocs.filter(a=>a.outboundId===o.id).reduce((s,a)=>s+a.totalCost-a.returnedQty*a.unitCost,0));
  const sellOf=o=>r0(S.docs.costs.filter(c=>c.status==='POSTED'&&c.outboundRef===o.id).reduce((s,c)=>s+c.lines.reduce((t,cl)=>t+(cl.capitalize?0:(+cl.amount||0)),0),0));
  const rows=outs.map(o=>{ const rev=obAmt(o), cg=cogsOf(o), se=sellOf(o); return {o,qty:q(o),rev,cogs:cg,sell:se,gp:rev-cg-se}; });
  const T=k=>rows.reduce((s,r)=>s+r[k],0);
  return {outs,rcs,rows,rev:T('rev'),cogs:T('cogs'),sell:T('sell'),gp:T('gp'),qOut:T('qty'),qIn:rcs.reduce((s,d)=>s+q(d),0),vIn:rcs.reduce((s,d)=>s+rcAmt(d),0),
    cont:rows.filter(r=>r.o.containerNo),q,rcAmt,obAmt};
}

function debts(){
  const L=D().ledgerOf; if(!L) return null;
  const side=(party,list)=>{ const a=list.map(x=>({x,l:L(party,x.id)})).filter(z=>z.l.bal>0.5); return {bal:a.reduce((s,z)=>s+z.l.bal,0),over:a.reduce((s,z)=>s+z.l.overdue,0),top:a.sort((p,q)=>q.l.bal-p.l.bal).slice(0,4)}; };
  return {ar:side('customer',S.customers),ap:side('supplier',S.suppliers)};
}

const spark=(vals,cls)=>{ if(vals.length<2) return ''; const mx=Math.max(1,...vals), w=96, h=28, st=w/(vals.length-1);
  const pts=vals.map((v,i)=>(i*st).toFixed(1)+','+(h-2-(v/mx)*(h-4)).toFixed(1)).join(' ');
  return '<svg class="db-spark '+(cls||'')+'" viewBox="0 0 '+w+' '+h+'" aria-hidden="true"><polyline points="'+pts+'" fill="none" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>'; };
let NODELTA=false;
const delta=(cur,prev)=>{ if(!prev||NODELTA) return ''; const p=Math.round((cur-prev)/prev*100); return '<span class="db-delta '+(p>=0?'up':'dn')+'">'+(p>=0?'▲ ':'▼ ')+Math.abs(p)+'%</span>'; };
const card=(o)=>'<'+(o.go?'button data-act="goto" data-a="'+o.go+'"':'div')+' class="db-kpi'+(o.cls?' '+o.cls:'')+'">'
  +'<div class="t"><i>'+ico(o.ic)+'</i><span>'+o.l+'</span>'+(o.d||'')+'</div><div class="vr"><b>'+o.v+'</b>'+(o.sp||'')+'</div><div class="s">'+o.s+'</div></'+(o.go?'button':'div')+'>';

function barsChart(ds,a,b){
  const W=720,H=230,pl=46,pr=8,pt=12,pb=26, iw=W-pl-pr, ih=H-pt-pb, n=ds.length;
  const mx=Math.max(1,...a,...b), step=Math.pow(10,Math.floor(Math.log10(mx))), top=Math.ceil(mx/step)*step;
  const y=v=>pt+ih-(v/top)*ih, gw=iw/n, bw=Math.max(1.5,Math.min(14,(gw-4)/2));
  let g='';
  for(let i=0;i<=3;i++){ const v=top*i/3, yy=y(v); g+='<line x1="'+pl+'" x2="'+(W-pr)+'" y1="'+yy+'" y2="'+yy+'" class="gr"/><text x="'+(pl-6)+'" y="'+(yy+4)+'" text-anchor="end">'+(v>=1000?r0(v/1000)+'t':r0(v))+'</text>'; }
  const every=Math.ceil(n/8);
  ds.forEach((d,i)=>{ const cx=pl+gw*i+gw/2;
    const t=fd(d)+' · Mua vào: '+fq(a[i])+' kg · Xuất bán: '+fq(b[i])+' kg';
    if(a[i]>0) g+='<rect class="si" x="'+(cx-bw-1)+'" y="'+y(a[i])+'" width="'+bw+'" height="'+Math.max(1,ih+pt-y(a[i]))+'" rx="2"/>';
    if(b[i]>0) g+='<rect class="so" x="'+(cx+1)+'" y="'+y(b[i])+'" width="'+bw+'" height="'+Math.max(1,ih+pt-y(b[i]))+'" rx="2"/>';
    g+='<rect class="hit" x="'+(pl+gw*i)+'" y="'+pt+'" width="'+gw+'" height="'+ih+'"'+tip(t)+'/>';
    if(i%every===0) g+='<text x="'+cx+'" y="'+(H-8)+'" text-anchor="middle">'+d.slice(8,10)+'/'+d.slice(5,7)+'</text>'; });
  return '<svg class="db-chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Khối lượng mua vào và xuất bán theo ngày">'+g+'</svg>';
}

function overview(){
  const f=UI.dash; f.per=f.per||'30';
  const [from,to]=f.per==='custom'&&f.from&&f.to?[f.from,f.to]:range(f.per);
  const len=daysBetween(from,to)+1, pFrom=addD(from,-len), pTo=addD(from,-1);
  let first=to; Object.keys(S.docs).forEach(k=>S.docs[k].forEach(d=>{ if(d.status==='POSTED'&&d.date<first) first=d.date; })); NODELTA=pFrom<first;
  const C=calc(from,to), P=calc(pFrom,pTo), dd=debts();
  const ds=days(from,to);
  const byDay=(list,fn)=>{ const m={}; list.forEach(d=>{ m[d.date]=(m[d.date]||0)+fn(d); }); return ds.map(x=>m[x]||0); };
  const inK=byDay(C.rcs,C.q), outK=byDay(C.outs,C.q), revD=byDay(C.outs,C.obAmt), inV=byDay(C.rcs,C.rcAmt);
  const open=allLayers(S).filter(L=>L.remaining>0), stQ=open.reduce((s,L)=>s+L.remaining,0), stV=open.reduce((s,L)=>s+L.remainingValue,0);
  const pend=Object.keys(S.docs).flatMap(k=>S.docs[k].filter(d=>['DRAFT','SUBMITTED','APPROVED'].includes(d.status)).map(d=>({k,d})));
  const low=S.products.filter(p=>p.status==='Active'&&p.minStock>0).map(p=>({p,q:open.filter(L=>L.productId===p.id).reduce((s,L)=>s+L.remaining,0)})).filter(x=>x.q<=x.p.minStock);
  const old=open.filter(L=>daysBetween(L.receiptDate,todayISO())>S.settings.agingDays);
  const mg=pct(C.gp,C.rev);

  const chips='<div class="db-per" role="group" aria-label="Khoảng thời gian">'+PER.map(p=>'<button class="'+(f.per===p[0]?'on':'')+'" data-act="dashPer" data-a="'+p[0]+'">'+p[1]+'</button>').join('')+'</div>';
  const quick=[can('create_receipt')?'<a href="#/doc/receipts/new" class="btn">'+ico('in')+'Mua hàng</a>':'',can('create_outbound')?'<a href="#/doc/outbounds/new" class="btn">'+ico('out')+'Xuất hàng</a>':'',(can('debt')||can('post'))?'<button class="btn" data-act="payNew" data-a="PAY">'+ico('coin')+'Phiếu chi</button>':''].join('');

  const kpis='<div class="db-kpis">'
    +card({ic:'coin',l:'Doanh thu',v:short(C.rev)+' đ',s:C.outs.length+' phiếu xuất',d:delta(C.rev,P.rev),sp:spark(revD,'o'),go:'debt/container'})
    +card({ic:'chart',l:'Lãi gộp',v:short(C.gp)+' đ',s:'Biên '+String(mg).replace('.',',')+'% doanh thu',cls:C.gp<0?'neg':'',d:delta(C.gp,P.gp),go:'debt/container'})
    +card({ic:'in',l:'Mua vào',v:tons(C.qIn),s:short(C.vIn)+' đ · '+C.rcs.length+' phiếu',d:delta(C.qIn,P.qIn),sp:spark(inK,'i'),go:'list/receipts'})
    +card({ic:'truck',l:'Container xuất',v:String(C.cont.length),s:tons(C.cont.reduce((s,r)=>s+r.qty,0)),d:delta(C.cont.length,P.cont.length),sp:spark(outK,'o'),go:'debt/container'})
    +card({ic:'calc',l:'Giá bán / giá mua BQ',v:(C.qOut?fm(C.rev/C.qOut):'—')+' / '+(C.qIn?fm(C.vIn/C.qIn):'—'),s:'đ/kg · chênh '+(C.qOut&&C.qIn?fm(C.rev/C.qOut-C.vIn/C.qIn):'—')+' đ/kg'})
    +card({ic:'box',l:'Tồn kho hiện tại',v:tons(stQ),s:short(stV)+' đ · '+open.length+' LOT',go:'stock'})
    +(dd?card({ic:'users',l:'Phải thu khách',v:short(dd.ar.bal)+' đ',s:dd.ar.over>0?'Quá hạn '+short(dd.ar.over)+' đ':'Không có quá hạn',cls:dd.ar.over>0?'warn':'',go:'debt/receivable'})
        +card({ic:'coin',l:'Phải trả NCC',v:short(dd.ap.bal)+' đ',s:dd.ap.over>0?'Quá hạn '+short(dd.ap.over)+' đ':'Không có quá hạn',cls:dd.ap.over>0?'warn':'',go:'debt/payable'}):'')
    +'</div>';

  const flow='<div class="panel db-p"><div class="ph"><h2>Mua vào và xuất bán theo ngày</h2><span class="sp"></span><span class="db-leg"><i class="si"></i>Mua vào (kg)<i class="so"></i>Xuất bán (kg)</span></div>'
    +'<div class="pb">'+(C.qIn+C.qOut?barsChart(ds,inK,outK):empty('Chưa có phát sinh trong kỳ'))
    +'<div class="db-sum"><span>Mua vào <b>'+tons(C.qIn)+'</b></span><span>Xuất bán <b>'+tons(C.qOut)+'</b></span><span>Chênh lệch <b>'+tons(Math.abs(C.qIn-C.qOut))+'</b> '+(C.qIn>=C.qOut?'tăng tồn':'giảm tồn')+'</span></div></div></div>';

  const pl='<div class="panel db-p"><div class="ph"><h2>Kết quả kinh doanh</h2></div><div class="pb">'
    +[['Doanh thu',C.rev,''],['Giá vốn FIFO',-C.cogs,''],['Chi phí bán hàng',-C.sell,''],['Lãi gộp',C.gp,'tot']].map(r=>'<div class="db-pl '+r[2]+'"><span>'+r[0]+'</span><b class="'+(r[1]<0?'m':'')+'">'+fm(r[1])+' đ</b></div>').join('')
    +'<div class="db-mg"><div><span style="width:'+Math.max(0,Math.min(100,mg))+'%"></span></div><small>Biên lãi gộp '+String(mg).replace('.',',')+'%'+(C.qOut?' · Lãi/kg '+fm(C.gp/C.qOut)+' đ':'')+'</small></div></div></div>';

  const debtBox=dd?'<div class="panel db-p"><div class="ph"><h2>Công nợ</h2><span class="sp"></span><a class="btn sm" href="#/debt/payments">Thu / chi</a></div><div class="pb">'
    +[['Phải thu khách hàng',dd.ar,'customer','receivable'],['Phải trả nhà cung cấp',dd.ap,'supplier','payable']].map(([t,s,party,rt])=>{
      const mx=Math.max(1,...s.top.map(z=>z.l.bal));
      return '<div class="db-debt"><div class="hd"><a href="#/debt/'+rt+'">'+t+'</a><b>'+fm(s.bal)+' đ</b></div>'
        +(s.top.length?s.top.map(z=>'<div class="db-hb"'+tip(z.x.name+': còn '+fm(z.l.bal)+' đ'+(z.l.overdue>0?' · quá hạn '+fm(z.l.overdue)+' đ':''))+'><span class="nm">'+esc(z.x.name)+'</span><span class="br"><i class="'+(party==='customer'?'o':'i')+'" style="width:'+(z.l.bal/mx*100).toFixed(1)+'%"></i></span><span class="v">'+short(z.l.bal)+(z.l.overdue>0?' <em>quá hạn</em>':'')+'</span></div>').join(''):'<p class="hint">Không còn khoản nợ.</p>')+'</div>'; }).join('')
    +'</div></div>':'';

  const cr=C.cont.slice().sort((a,b)=>a.o.date<b.o.date?1:-1).slice(0,6), cmx=Math.max(1,...cr.map(r=>Math.abs(r.gp)));
  const contBox='<div class="panel db-p"><div class="ph"><h2>Lãi gộp theo container</h2><span class="sp"></span><a class="btn sm" href="#/debt/container">Xem tất cả</a></div><div class="pb">'
    +(cr.length?cr.map(r=>'<div class="db-hb"'+tip(r.o.containerNo+' · '+fd(r.o.date)+' · '+fq(r.qty)+' kg · doanh thu '+fm(r.rev)+' đ · lãi gộp '+fm(r.gp)+' đ')+'><span class="nm"><b>'+esc(r.o.containerNo)+'</b><small>'+fd(r.o.date)+' · '+tons(r.qty)+'</small></span><span class="br"><i class="'+(r.gp<0?'neg':'o')+'" style="width:'+(Math.abs(r.gp)/cmx*100).toFixed(1)+'%"></i></span><span class="v">'+short(r.gp)+'<small>'+String(pct(r.gp,r.rev)).replace('.',',')+'%</small></span></div>').join(''):'<p class="hint">Chưa có container xuất trong kỳ.</p>')
    +'</div></div>';

  const byP={}; open.forEach(L=>{ const o=byP[L.productId]||(byP[L.productId]={q:0,v:0,n:0}); o.q+=L.remaining; o.v+=L.remainingValue; o.n++; });
  const pr=Object.entries(byP).sort((a,b)=>b[1].v-a[1].v).slice(0,6), pmx=Math.max(1,...pr.map(x=>x[1].v));
  const stockBox='<div class="panel db-p"><div class="ph"><h2>Tồn kho theo sản phẩm</h2><span class="sp"></span><a class="btn sm" href="#/stock">Chi tiết</a></div><div class="pb">'
    +(pr.length?pr.map(([pid,o])=>{ const p=prod(pid)||{}; return '<div class="db-hb"'+tip((p.name||'')+': '+fq(o.q)+' '+(p.unit||'')+' · '+fm(o.v)+' đ · '+o.n+' LOT')+'><span class="nm"><b>'+esc(p.name||p.code||'')+'</b><small>'+fq(o.q)+' '+esc(p.unit||'')+' · '+o.n+' LOT</small></span><span class="br"><i class="i" style="width:'+(o.v/pmx*100).toFixed(1)+'%"></i></span><span class="v">'+short(o.v)+'</span></div>'; }).join(''):'<p class="hint">Kho đang trống.</p>')
    +'</div></div>';

  const kinds={}; C.rcs.forEach(d=>{ const s=sup(d.supplierId)||{}; const k=s.kind||'Khác'; const o=kinds[k]||(kinds[k]={q:0,v:0}); o.q+=C.q(d); o.v+=C.rcAmt(d); });
  const kk=Object.entries(kinds).sort((a,b)=>b[1].q-a[1].q), kmx=Math.max(1,...kk.map(x=>x[1].q));
  const srcBox='<div class="panel db-p"><div class="ph"><h2>Nguồn hàng mua vào</h2></div><div class="pb">'
    +(kk.length?kk.map(([k,o])=>'<div class="db-hb"'+tip(k+': '+fq(o.q)+' kg · '+fm(o.v)+' đ · giá BQ '+fm(o.q?o.v/o.q:0)+' đ/kg')+'><span class="nm"><b>'+esc(k)+'</b><small>Giá BQ '+fm(o.q?o.v/o.q:0)+' đ/kg</small></span><span class="br"><i class="i" style="width:'+(o.q/kmx*100).toFixed(1)+'%"></i></span><span class="v">'+tons(o.q)+'<small>'+String(pct(o.q,C.qIn)).replace('.',',')+'%</small></span></div>').join(''):'<p class="hint">Chưa có phiếu nhập trong kỳ.</p>')
    +'</div></div>';

  const todo=[];
  const pS=pend.filter(x=>x.d.status==='SUBMITTED').length, pA=pend.filter(x=>x.d.status==='APPROVED').length, pD=pend.filter(x=>x.d.status==='DRAFT').length;
  if(pS) todo.push(['warn',pS+' chứng từ chờ duyệt','list/receipts']);
  if(pA) todo.push(['warn',pA+' chứng từ đã duyệt, chờ ghi sổ','list/receipts']);
  if(pD) todo.push(['mute',pD+' bản nháp chưa gửi','list/receipts']);
  if(dd&&dd.ar.over>0) todo.push(['bad','Khách quá hạn '+short(dd.ar.over)+' đ','debt/receivable']);
  if(dd&&dd.ap.over>0) todo.push(['bad','Nợ NCC quá hạn '+short(dd.ap.over)+' đ','debt/payable']);
  if(low.length) todo.push(['warn',low.length+' sản phẩm dưới tồn tối thiểu','stock']);
  if(old.length) todo.push(['warn',old.length+' LOT tồn quá '+S.settings.agingDays+' ngày','layers']);
  const todoBox='<div class="panel db-p"><div class="ph"><h2>Việc cần xử lý</h2></div><div class="pb">'
    +(todo.length?todo.map(t=>'<a class="db-todo" href="#/'+t[2]+'"><span class="pill '+t[0]+'">'+(t[0]==='bad'?'Gấp':t[0]==='warn'?'Cần làm':'Ghi chú')+'</span><span>'+t[1]+'</span>'+ico('chev')+'</a>').join(''):'<div class="db-ok">'+ico('check')+'<span>Mọi việc đã xử lý xong.</span></div>')
    +'</div></div>';

  const recent=Object.keys(S.docs).flatMap(k=>S.docs[k].map(d=>({k,d}))).sort((a,b)=>{ const x=a.d.postedAt||a.d.createdAt||a.d.date, y=b.d.postedAt||b.d.createdAt||b.d.date; return x<y?1:x>y?-1:0; }).slice(0,7);
  const actBox='<div class="panel db-p"><div class="ph"><h2>Hoạt động gần đây</h2></div><div class="pb">'
    +(recent.length?recent.map(x=>{ const who=x.d.postedBy||x.d.createdBy||''; const extra=x.k==='outbounds'&&x.d.containerNo?' · '+x.d.containerNo:x.k==='receipts'?' · '+((sup(x.d.supplierId)||{}).name||''):''; return '<div class="db-act"><span class="dot k-'+x.k+'"></span><div><div>'+docLk(x.k,x.d.id,x.d.no)+' <span class="hint">'+esc(KIND_ROUTE[x.k]||'')+esc(extra)+'</span></div><small>'+fd(x.d.date)+(who?' · '+esc(who):'')+'</small></div>'+pill(x.d.status,x.d)+'</div>'; }).join(''):'<p class="hint">Chưa có chứng từ.</p>')
    +'</div></div>';

  return {chips,quick,from,to,body:kpis
    +'<div class="db-g21">'+flow+pl+'</div>'
    +'<div class="db-g3">'+debtBox+contBox+todoBox+'</div>'
    +'<div class="db-g3">'+stockBox+srcBox+actBox+'</div>', canh:low.length+old.length};
}

const _vDashboard=vDashboard;
vDashboard=function(){
  const f=UI.dash; f.tab=f.tab||'tong';
  if(f.tab!=='tong') return _vDashboard();
  const o=overview();
  const tabs=[['tong','Tổng quan',0],['bien','Biến động tồn kho',0],['cocau','Cơ cấu & tuổi tồn',0],['fifo','Dòng FIFO theo LOT',0],['canh','Cảnh báo & giao dịch',o.canh]];
  const nav='<div class="tabs" role="tablist">'+tabs.map(t=>'<button role="tab" aria-selected="'+(f.tab===t[0])+'" class="'+(f.tab===t[0]?'on':'')+'" data-act="setui" data-a="dash.tab" data-b="'+t[0]+'">'+t[1]+(t[2]?' <span class="pill bad" style="height:18px;padding:0 6px">'+t[2]+'</span>':'')+'</button>').join('')+'</div>';
  const nm=(me()||{}).name||'';
  const h=new Date().getHours(), hi=h<11?'Chào buổi sáng':h<14?'Chào buổi trưa':h<18?'Chào buổi chiều':'Chào buổi tối';
  return '<div class="db-head"><div><h1>'+hi+(nm?', '+esc(nm):'')+'</h1><p class="sub">Tình hình kinh doanh từ '+fd(o.from)+' đến '+fd(o.to)+'. Bấm vào thẻ hoặc di chuột lên biểu đồ để xem chi tiết.</p></div></div>'
    +'<div class="db-bar">'+nav+o.chips+'</div>'+o.body;
};

ACT.dashPer=d=>{ UI.dash.per=d.a; const r=range(d.a); UI.dash.from=r[0]; UI.dash.to=r[1]; render(); };

/* Tooltip nhẹ cho biểu đồ */
let tt=null;
document.addEventListener('mouseover',e=>{ const el=e.target.closest&&e.target.closest('[data-tip]'); if(!el){ if(tt) tt.hidden=true; return; }
  if(!tt){ tt=document.createElement('div'); tt.className='db-tt'; document.body.appendChild(tt); }
  tt.textContent=el.getAttribute('data-tip'); tt.hidden=false; });
document.addEventListener('mousemove',e=>{ if(tt&&!tt.hidden){ const x=Math.min(e.clientX+14,innerWidth-tt.offsetWidth-8); tt.style.left=x+'px'; tt.style.top=(e.clientY+16)+'px'; } });
})();
