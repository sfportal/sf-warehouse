// TỆP SINH TỰ ĐỘNG từ public/app/app.js bởi scripts/gen-engine.mjs. Không sửa tay.
/* eslint-disable */
const LANG = 'vi';
const OUT_TYPES_SAFE = {Sales:'Bán hàng',Internal:'Xuất nội bộ',Other:'Xuất khác',Custom:'Tự tạo lý do'};
/* =====================================================================
   MANAGEMENT INVENTORY – FIFO ENGINE (thuần logic, không phụ thuộc DOM)
   Product → Warehouse → LOT → FIFO Layer → Transaction → Phân bổ → Sổ kho
   ===================================================================== */
const COST_TYPES = {
  freight:{label:'Vận chuyển',cap:true,sign:1,note:'Vốn hóa, phân bổ vào giá nhập'},
  loading:{label:'Bốc xếp',cap:true,sign:1,note:'Vốn hóa nếu liên quan trực tiếp'},
  port:{label:'Phí cảng',cap:true,sign:1,note:'Vốn hóa, phân bổ'},
  customs:{label:'Phí thông quan',cap:true,sign:1,note:'Vốn hóa, phân bổ'},
  insurance:{label:'Bảo hiểm hàng mua',cap:true,sign:1,note:'Vốn hóa, phân bổ'},
  direct:{label:'Chi phí trực tiếp khác',cap:true,sign:1,note:'Vốn hóa, phân bổ'},
  discount:{label:'Chiết khấu thương mại',cap:true,sign:-1,note:'Giảm giá trị hàng tồn kho'},
  vat:{label:'VAT được khấu trừ',cap:false,sign:1,note:'Không cộng vào giá HTK'},
  penalty:{label:'Phạt vi phạm',cap:false,sign:1,note:'Chi phí riêng, không vào HTK'},
  selling:{label:'Chi phí bán hàng',cap:false,sign:1,note:'Không vào HTK'},
  admin:{label:'Chi phí quản lý',cap:false,sign:1,note:'Không vào HTK'}
};
const ALLOC_METHODS = {
  qty:'Theo số lượng', weight:'Theo trọng lượng', value:'Theo giá trị hàng',
  percent:'Theo tỷ lệ %', lot:'Theo LOT (chọn dòng)', invoice:'Theo invoice', manual:'Phân bổ thủ công'
};
const KIND_INFO = {
  openings:{prefix:'TDK',label:'Tồn đầu kỳ'}, receipts:{prefix:'NK',label:'Phiếu nhập'},
  costs:{prefix:'CP',label:'Chi phí thu mua'}, outbounds:{prefix:'XK',label:'Phiếu xuất'},
  returns:{prefix:'HH',label:'Phiếu hoàn'}, disposals:{prefix:'HUY',label:'Phiếu hủy'},
  adjustments:{prefix:'DC',label:'Điều chỉnh tồn'}
};
const NOLOT = '(không LOT)';

function emptyState(){
  return {
    ver:3,
    meta:{seq:0,counters:{},idn:0},
    settings:{backdatePolicy:'warn',requireApproval:true,requireLocation:false,agingDays:90,company:'Công ty TNHH Thương mại ABC'},
    categories:[], units:['Kg','Tấn','Bao','Cái','Thùng','Lít','Can','Chai','Hộp'],
    products:[], warehouses:[], suppliers:[], customers:[], locations:[],
    docs:{openings:[],receipts:[],costs:[],outbounds:[],returns:[],disposals:[],adjustments:[]},
    derived:{}, audit:[], recalcLogs:[],
    users:[], currentUser:null
  };
}
const pk = (p,w)=>p+'|'+w;
const eps = 1e-9;
const lotOf = l => (l.lot && String(l.lot).trim()) || NOLOT;
const cmpLayer = (a,b)=> a.receiptDate<b.receiptDate?-1 : a.receiptDate>b.receiptDate?1 : a.seq-b.seq;
const round0 = x => Math.round(x);

/* Đuôi ngẫu nhiên để hai máy cùng lập phiếu không ra cùng một id. */
/* Id mới không trùng id đã có (dữ liệu nhập từ ngoài hoặc dữ liệu mẫu có thể có meta.idn thấp hơn id thực tế) */
function idTaken(S,id){ if(['products','warehouses','suppliers','customers','locations','users'].some(k=>(S[k]||[]).some(x=>x&&x.id===id))) return true; return Object.values(S.docs||{}).some(a=>(a||[]).some(d=>d&&d.id===id)); }
function nextId(S,prefix){ let id; do{ S.meta.idn=(+S.meta.idn||0)+1; id=prefix+S.meta.idn+'-'+Math.random().toString(36).slice(2,7); } while(idTaken(S,id)); return id; }

/* ---------- Chi phí thu mua ---------- */
function costReceiptIds(d){ return (d.receiptIds&&d.receiptIds.length)?d.receiptIds:(d.receiptId?[d.receiptId]:[]); }
/* Gộp dòng của nhiều phiếu nhập thành 1 danh sách để phân bổ. Một phiếu: khóa = số dòng (tương thích cũ); nhiều phiếu: khóa = mã phiếu#số dòng */
function costTarget(S,d){
  const ids=costReceiptIds(d), multi=ids.length>1, lines=[], recs=[];
  ids.forEach(id=>{ const r=S.docs.receipts.find(x=>x.id===id); if(!r) return; recs.push(r);
    r.lines.forEach((l,i)=>{ const ln=l.lineNo||i+1; lines.push(Object.assign({},l,{lineNo:multi?id+'#'+ln:ln,_rid:id,_rno:r.no,_ln:ln})); }); });
  return recs.length?{lines,receipts:recs,multi}:null;
}
function costAllocFor(S,receiptId,lineNo,asOf){
  let t=0;
  for(const c of S.docs.costs){
    if(c.status!=='POSTED') continue;
    const ids=costReceiptIds(c); if(!ids.includes(receiptId)) continue;
    if(asOf && c.date>asOf) continue;
    const key=ids.length>1?receiptId+'#'+lineNo:lineNo;
    for(const cl of c.lines){
      if(!cl.capitalize) continue;
      const v=cl.alloc && cl.alloc[key];
      if(v) t += (cl.sign||1)*v;
    }
  }
  return t;
}
const WEIGHT_UNITS={kg:1,g:0.001,gram:0.001,'tấn':1000,tan:1000,ton:1000,tonne:1000};
function unitWeightKg(p){ p=p||{}; const w=u=>WEIGHT_UNITS[String(u||'').trim().toLowerCase()];
  if(w(p.unit)) return w(p.unit);
  if(w(p.altUnit)&&+p.altFactor>0) return w(p.altUnit)/(+p.altFactor);
  if(+p.weightKg>0) return +p.weightKg; if(+p.conversion>0) return +p.conversion; return 1; }
function computeAlloc(S,receipt,cl){
  const lines=receipt.lines, amt=+cl.amount||0, p=cl.params||{};
  const prod=id=>S.products.find(x=>x.id===id)||{};
  let w;
  switch(cl.method){
    case 'qty': w=lines.map(l=>+l.qty||0); break;
    case 'weight': w=lines.map(l=>(+l.qty||0)*unitWeightKg(prod(l.productId))); break;
    case 'value': case 'invoice': w=lines.map(l=>(+l.qty||0)*(+l.price||0)); break;
    case 'percent': w=lines.map(l=>+p[l.lineNo]||0); break;
    case 'lot': w=lines.map(l=>p[l.lineNo]?(+l.qty||0):0); break;
    case 'manual': {
      const a={}; lines.forEach(l=>{ a[l.lineNo]=+p[l.lineNo]||0; }); return a;
    }
    default: w=lines.map(()=>0);
  }
  const tot=w.reduce((a,b)=>a+b,0), a={};
  if(tot<=0){ lines.forEach(l=>a[l.lineNo]=0); return a; }
  let used=0, last=-1; w.forEach((x,i)=>{ if(x>0) last=i; });
  lines.forEach((l,i)=>{
    if(i===last){ a[l.lineNo]=round0((amt-used)*100)/100; }
    else { const v=round0(amt*w[i]/tot); a[l.lineNo]=v; used+=v; }
  });
  return a;
}

/* ---------- Dựng chuỗi sự kiện cho 1 cặp Product + Warehouse ---------- */
function buildEvents(S,pid,wid,asOf){
  const ev=[]; const ok=d=>d.status==='POSTED' && (!asOf || d.date<=asOf);
  const each=(kind,list,o,fn)=>{ for(const d of list){ if(!ok(d)) continue;
    if(d.warehouseId!==wid) continue;
    d.lines.forEach((l,i)=>{ if(l.productId!==pid) return; const e=fn(d,l,i); if(e){ e.d=d; e.l=l; e.i=i; e.date=d.date; ev.push(e);} }); } };
  each('openings',S.docs.openings,0,()=>({k:'OPEN',o:0}));
  each('receipts',S.docs.receipts,1,()=>({k:'IN',o:1}));
  each('adjustments',S.docs.adjustments,1,(d,l)=>({IN:{k:'ADJ_IN',o:1},RELOT:{k:'RELOT',o:2},OUT:{k:'ADJ_OUT',o:3},COST:{k:'COST',o:0.5}})[l.type]);
  each('outbounds',S.docs.outbounds,3,()=>({k:'OUT',o:3}));
  each('disposals',S.docs.disposals,3,()=>({k:'DISP',o:3}));
  each('returns',S.docs.returns,4,()=>({k:'RET',o:4}));
  ev.sort((a,b)=> a.date<b.date?-1:a.date>b.date?1 : a.o-b.o || a.d.seq-b.d.seq || a.i-b.i);
  return ev;
}

/* ---------- ENGINE: replay toàn bộ giao dịch → layer / allocation / ledger ---------- */
function replay(S,pid,wid,opt){
  opt=opt||{}; const asOf=opt.asOf;
  const ev=buildEvents(S,pid,wid,asOf);
  const layers=[],allocs=[],ledger=[],errors=[],outMap={};
  const costOv={}; ev.forEach(e=>{ if(e.k==='COST') costOv[lotOf(e.l)]=+e.l.newUnitCost; });
  let bal=0;
  const rem=L=>L.origQty-L.allocQty+L.returnedQty-L.disposedQty-L.relotOut;
  const avail=()=>layers.filter(L=>rem(L)>eps).sort(cmpLayer);
  const mk=(id,lot,date,qty,unit,seq,src,e,extra)=>{
    const L=Object.assign({id,productId:pid,warehouseId:wid,lot,receiptDate:date,origQty:qty,unitCost:unit,seq,source:src,
      docId:e.d.id,docNo:e.d.no,docKind:e.k,allocQty:0,returnedQty:0,disposedQty:0,relotOut:0,remaining:qty},extra||{});
    layers.push(L); return L; };
  const row=(e,L,q,type,unit,ref)=>{
    const qin=q.in||0,qout=q.out||0,qret=q.ret||0,qdis=q.dis||0;
    bal+=qin+qret-qout-qdis;
    ledger.push({id:e.d.no+'-'+(ledger.length+1),date:e.date,docId:e.d.id,docNo:e.d.no,kind:e.k,type,
      productId:pid,warehouseId:wid,lot:L.lot,layerId:L.id,receiptDate:L.receiptDate,
      qin,qout,qret,qdis,balance:bal,unitCost:unit,value:round0((qin+qret-qout-qdis)*unit),
      ref:ref||'',user:e.d.postedBy||e.d.createdBy||'',ts:e.d.postedAt||e.d.createdAt||'',order:e.o});
  };
  const take=(lot,need,field)=>{ // lấy theo LOT, layer cũ trước
    const av=avail().filter(L=>L.lot===lot); const tot=av.reduce((s,L)=>s+rem(L),0);
    if(tot+eps<need) return {short:need-tot,have:tot};
    const out=[]; let left=need;
    for(const L of av){ if(left<=eps)break; const t=Math.min(rem(L),left); L[field]+=t; left-=t; out.push([L,t]); }
    return {taken:out};
  };
  for(const e of ev){
    const {d,l,i}=e; const lot=lotOf(l); const seq=d.seq*1000+i;
    if(e.k==='OPEN'){
      const total=l.qty*l.price+(+l.allocCost||0), unit=costOv[lot]!==undefined?costOv[lot]:total/l.qty;
      const L=mk(d.no+'#'+(i+1),lot,l.originalDate||d.date,+l.qty,unit,seq,'Tồn đầu kỳ',e,{basePrice:+l.price,purchaseCost:+l.allocCost||0,location:l.location||''});
      row(e,L,{in:L.origQty},'Tồn đầu kỳ',unit,l.srcDoc||'');
    } else if(e.k==='IN'){
      const alloc=costAllocFor(S,d.id,l.lineNo||i+1,asOf), total=l.qty*l.price+alloc;
      const unit=costOv[lot]!==undefined?costOv[lot]:total/l.qty;
      const L=mk(d.no+'#'+(i+1),lot,d.date,+l.qty,unit,seq,'Nhập kho',e,{basePrice:+l.price,purchaseCost:alloc,receiptLineNo:l.lineNo||i+1,mfgDate:l.mfgDate,expDate:l.expDate,supplierId:d.supplierId,location:l.location||''});
      row(e,L,{in:L.origQty},'Nhập kho',unit,d.invoiceNo||'');
    } else if(e.k==='ADJ_IN'){
      const made=d.prodId?prodUnit(S,d.prodId,pid):undefined; // thành phẩm: giá thành thật nếu phiếu sản xuất đã hoàn tất, chưa thì giá tạm trên dòng
      const unit=costOv[lot]!==undefined?costOv[lot]:made!==undefined?made:+l.unitCost||0, name=d.prodId?'Nhập từ sản xuất':'Điều chỉnh tăng';
      const L=mk(d.no+'#'+(i+1),lot,l.receiptDate||d.date,+l.qty,unit,seq,name,e,Object.assign({basePrice:unit,purchaseCost:0},d.prodId?{prodId:d.prodId,mfgDate:l.mfgDate||'',expDate:l.expDate||'',location:l.location||''}:{}));
      row(e,L,{in:L.origQty},name,unit,d.reason||'');
    } else if(e.k==='OUT'){
      const pin=String(l.pickLot||'').trim(), need=+l.qty, av=pin?avail().filter(L=>L.lot===pin):avail(), tot=av.reduce((s,L)=>s+rem(L),0); // pickLot: người lập chỉ định lô, trống thì theo FIFO
      if(tot+eps<need){ errors.push({type:'SHORT',lot:pin,docId:d.id,docNo:d.no,kind:'outbounds',productId:pid,warehouseId:wid,date:d.date,need,available:tot,short:need-tot}); continue; }
      let left=need;
      for(const L of av){ if(left<=eps)break; const t=Math.min(rem(L),left); L.allocQty+=t; left-=t;
        const a={id:d.no+'-'+(i+1)+'-'+L.id,outboundId:d.id,outboundNo:d.no,lineNo:i+1,productId:pid,warehouseId:wid,layerId:L.id,lot:L.lot,
          receiptDate:L.receiptDate,srcKind:L.docKind,srcNo:L.docNo,srcId:L.docId,srcLine:L.receiptLineNo||'',location:L.location||'',qty:t,returnedQty:0,unitCost:L.unitCost,totalCost:round0(t*L.unitCost),date:d.date,createdAt:d.postedAt||d.createdAt||''};
        if(d.prodId) a.prodId=d.prodId;
        allocs.push(a); (outMap[d.id]=outMap[d.id]||[]).push(a);
        row(e,L,{out:t},d.prodId?'Xuất sản xuất':'Xuất kho',L.unitCost,d.customerId||''); }
    } else if(e.k==='RET'){
      const al=(outMap[d.outboundId]||[]).filter(a=>a.lot===lot);
      if(!al.length){ errors.push({type:'RET_NOORIG',docId:d.id,docNo:d.no,kind:'returns',productId:pid,lot,warehouseId:wid}); continue; }
      let left=+l.qty;
      for(const a of al){ if(left<=eps)break; const can=a.qty-a.returnedQty; const t=Math.min(can,left); if(t<=eps)continue;
        const L=layers.find(x=>x.id===a.layerId); L.returnedQty+=t; a.returnedQty+=t; left-=t;
        row(e,L,{ret:t},'Hoàn hàng',a.unitCost,d.outboundNo||''); }
      if(left>eps) errors.push({type:'RET_EXCEED',docId:d.id,docNo:d.no,kind:'returns',productId:pid,lot,over:left,warehouseId:wid});
    } else if(e.k==='DISP'||e.k==='ADJ_OUT'){
      const r=take(lot,+l.qty,'disposedQty');
      if(r.short){ errors.push({type:e.k==='DISP'?'DISP_EXCEED':'ADJ_EXCEED',docId:d.id,docNo:d.no,kind:e.k==='DISP'?'disposals':'adjustments',productId:pid,lot,warehouseId:wid,over:r.short,have:r.have}); continue; }
      for(const [L,t] of r.taken) row(e,L,{dis:e.k==='DISP'?t:0,out:e.k==='ADJ_OUT'?t:0},e.k==='DISP'?'Hủy hàng':'Điều chỉnh giảm',L.unitCost,d.reason||'');
    } else if(e.k==='RELOT'){
      const r=take(lot,+l.qty,'relotOut');
      if(r.short){ errors.push({type:'ADJ_EXCEED',docId:d.id,docNo:d.no,kind:'adjustments',productId:pid,lot,warehouseId:wid,over:r.short,have:r.have}); continue; }
      let k=0;
      for(const [L,t] of r.taken){ k++;
        row(e,L,{out:t},'Chuyển layer (−)',L.unitCost,d.reason||'');
        const N=mk(d.no+'#'+(i+1)+'.'+k,l.newLot?String(l.newLot).trim():L.lot,l.newDate||L.receiptDate,t,L.unitCost,seq+k/100,'Chuyển layer',e,{basePrice:L.basePrice,purchaseCost:L.purchaseCost,fromLayer:L.id});
        row(e,N,{in:t},'Chuyển layer (+)',N.unitCost,d.reason||''); }
    }
  }
  const lg=new Map(); allocs.forEach(a=>lg.set(a.layerId,(lg.get(a.layerId)||0)+(a.qty-a.returnedQty)*a.unitCost));
  layers.forEach(L=>{ L.remaining=rem(L); L.allocatedCost=round0(lg.get(L.id)||0); L.remainingValue=round0(L.remaining*L.unitCost);
    L.status=L.remaining>eps?'Open':'Exhausted'; L.disposedTotal=L.disposedQty; });
  return {layers,allocs,ledger,errors};
}

function errMsg(S,e){
  const P=S.products.find(x=>x.id===e.productId), W=S.warehouses.find(x=>x.id===e.warehouseId);
  const pn=(P?P.code+' – '+P.name:e.productId)+(W?' @ '+W.code:'');
  const f=n=>new Intl.NumberFormat(typeof LANG!=='undefined'&&LANG==='en'?'en-US':'vi-VN',{maximumFractionDigits:3}).format(n);
  switch(e.type){
    case 'SHORT': return 'Số lượng xuất vượt tồn khả dụng '+f(e.short)+' đơn vị ('+pn+(e.lot?', LOT '+e.lot:'')+', phiếu '+e.docNo+', ngày '+fdate(e.date)+'; cần '+f(e.need)+', khả dụng '+f(e.available)+'). Vui lòng kiểm tra tồn kho hoặc bổ sung phiếu nhập.';
    case 'RET_NOORIG': return 'Phiếu hoàn '+e.docNo+' không tìm thấy phiếu xuất gốc/LOT gốc '+(e.lot||'')+' ('+pn+'). Hãy đảo phiếu hoàn trước.';
    case 'RET_EXCEED': return 'Phiếu hoàn '+e.docNo+' vượt số lượng đã bán '+f(e.over)+' đơn vị (LOT '+e.lot+', '+pn+').';
    case 'DISP_EXCEED': return 'Phiếu hủy '+e.docNo+' vượt số lượng còn lại của LOT '+e.lot+' '+f(e.over)+' đơn vị (còn '+f(e.have)+', '+pn+').';
    case 'ADJ_EXCEED': return 'Điều chỉnh '+e.docNo+' vượt số lượng còn lại của LOT '+e.lot+' '+f(e.over)+' đơn vị (còn '+f(e.have)+', '+pn+').';
  }
  return 'Lỗi không xác định';
}
function fdate(s){ if(!s) return ''; const p=String(s).slice(0,10).split('-'); return p.length===3?p[2]+'/'+p[1]+'/'+p[0]:s; }

/* ---------- Sản xuất ----------
 * Phiếu sản xuất (S.productions) không tự đổi tồn kho. Nguyên liệu đi bằng phiếu xuất, thành phẩm về bằng phiếu điều chỉnh tăng, cùng mang prodId.
 * Hoàn tất phiếu thì chốt giá thành vào p.costed; sổ kho đọc đơn giá thành phẩm ở đó. */
const prodOf=(S,id)=>(S.productions||[]).find(p=>p&&p.id===id);
const prodDone=p=>!!p&&p.status==='DONE'&&!!p.costed;
function prodUnit(S,id,pid){ const p=prodOf(S,id); if(!prodDone(p)) return undefined; const u=(p.costed.units||{})[pid]; return u===undefined?undefined:+u; }
/* Nguyên liệu thật sự đã dùng: số lấy từ từng LOT trừ phần trả lại kho */
function prodInputs(S,p){
  const docs=S.docs.outbounds.filter(d=>d.prodId===p.id&&d.status==='POSTED'), ids=new Set(docs.map(d=>d.id)), pairs=new Map(), out=[];
  docs.forEach(d=>docPairs(S,'outbounds',d).forEach(([a,w])=>pairs.set(pk(a,w),[a,w])));
  pairs.forEach(([a,w],k)=>{ const r=(S.derived&&S.derived[k])||replay(S,a,w); r.allocs.forEach(x=>{ if(!ids.has(x.outboundId)) return; const q=x.qty-x.returnedQty; if(q>eps) out.push(Object.assign({},x,{net:q,cost:q*x.unitCost})); }); });
  return out;
}
/* Các dòng thành phẩm đã nhập kho */
function prodOutputs(S,p){
  const out=[]; S.docs.adjustments.forEach(d=>{ if(d.prodId!==p.id||d.status!=='POSTED') return; d.lines.forEach((l,i)=>{ if(l.type==='IN'&&+l.qty>0) out.push({docId:d.id,docNo:d.no,date:d.date,productId:l.productId,lot:lotOf(l),qty:+l.qty,temp:+l.unitCost||0,mfgDate:l.mfgDate||'',expDate:l.expDate||'',line:i+1}); }); });
  return out;
}
/* Giá thành: nguyên liệu + chi phí khác − phụ phẩm bán được − phần hỏng bất thường, chia cho các thành phẩm theo giá trị bán dự kiến (hoặc theo số lượng). */
function prodCalc(S,p){
  const inputs=prodInputs(S,p), outs=prodOutputs(S,p), sum=(L,f)=>(L||[]).reduce((s,x)=>s+(+f(x)||0),0);
  const material=round0(sum(inputs,x=>x.cost)), other=round0(sum(p.costs,x=>x.amount)), by=round0(sum(p.byproducts,x=>x.amount)), abnormal=round0(+p.abnormal||0), total=material+other-by-abnormal;
  const g=new Map(); outs.forEach(o=>{ const x=g.get(o.productId)||{productId:o.productId,qty:0,tempValue:0,lots:[]}; x.qty+=o.qty; x.tempValue+=o.qty*o.temp; if(!x.lots.includes(o.lot)) x.lots.push(o.lot); g.set(o.productId,x); });
  const rows=[...g.values()], plan=id=>(p.outs||[]).find(o=>o.productId===id)||{}, price=id=>+plan(id).price||0;
  const byQty=p.method==='qty'||rows.some(x=>!(price(x.productId)>0)); // thiếu giá bán dự kiến của một thành phẩm thì chia theo số lượng
  const w=x=>byQty?x.qty:x.qty*price(x.productId), tot=sum(rows,w); let used=0;
  rows.forEach((x,i)=>{ x.price=price(x.productId); x.share=tot>0?w(x)/tot:0; x.cost=i===rows.length-1?total-used:round0(total*x.share); used+=x.cost; x.unit=x.qty>0?x.cost/x.qty:0; });
  return {inputs,outs,rows,material,other,by,abnormal,total,byQty,units:Object.fromEntries(rows.map(x=>[x.productId,x.unit]))};
}
/* Giá trị đang nằm trong sản xuất: nguyên liệu đã đưa vào trừ phần đã về kho theo giá tạm */
function prodWip(S,p){ if(p.status!=='OPEN') return 0; const c=prodCalc(S,p); return Math.max(0,c.material-round0(c.rows.reduce((s,x)=>s+x.tempValue,0))); }
/* Sai khác giữa giá thành đã chốt và số liệu hiện tại (chi phí mua về muộn, phiếu nguồn vừa tính lại) */
function prodDrift(S,p){ if(!prodDone(p)) return 0; const c=prodCalc(S,p); return round0(c.total-(+p.costed.total||0)); }
/* Phiếu đã đóng thì không ghi sổ, đảo chứng từ kho của nó. openIds: các phiếu còn mở trước lần lưu này (máy chủ nhận nhiều bước dồn trong một lần lưu). */
const prodLocked=(S,d,o,openIds)=>{ const p=prodOf(S,(o||d).prodId); return p&&p.status!=='OPEN'&&!(openIds&&openIds.has(p.id))?p:null; };

/* ---------- Cặp Product + Warehouse bị ảnh hưởng ---------- */
function docPairs(S,kind,d){
  const out=new Map(); const add=(p,w)=>{ if(p&&w) out.set(pk(p,w),[p,w]); };
  if(kind==='costs'){ costReceiptIds(d).forEach(id=>{ const r=S.docs.receipts.find(x=>x.id===id); if(r) r.lines.forEach(l=>add(l.productId,r.warehouseId)); }); }
  else (d.lines||[]).forEach(l=>add(l.productId,d.warehouseId));
  return [...out.values()];
}
function allPairs(S){
  const m=new Map();
  for(const k of Object.keys(S.docs)) for(const d of S.docs[k]) if(d.status==='POSTED') docPairs(S,k,d).forEach(([p,w])=>m.set(pk(p,w),[p,w]));
  return [...m.values()];
}
function rebuildAll(S){ S.derived={}; allPairs(S).forEach(([p,w])=>{ S.derived[pk(p,w)]=replay(S,p,w); }); }
const dAll=(S,f)=>Object.values(S.derived).flatMap(r=>r[f]);
const allLayers=S=>dAll(S,'layers'), allAllocs=S=>dAll(S,'allocs'), allLedger=S=>dAll(S,'ledger');

/* ---------- Tạo & chuẩn hóa chứng từ ---------- */
function createDoc(S,kind,data,user){
  const info=KIND_INFO[kind]; const c=S.meta.counters; 
  let no=(data.no||'').trim();
  if(!no){ do{ c[kind]=(c[kind]||0)+1; no=info.prefix+String(c[kind]).padStart(3,'0'); } while(S.docs[kind].some(x=>x.no===no)); }
  S.meta.seq++;
  const d=Object.assign({},data,{id:nextId(S,'D'),no,seq:S.meta.seq,status:'DRAFT',createdBy:user||'system',createdAt:new Date().toISOString(),history:[]});
  d.lines=(d.lines||[]).map((l,i)=>Object.assign({},l,{lineNo:i+1}));
  S.docs[kind].push(d); return d;
}
function setStatusMeta(d,old,to,ctx){
  d.history=d.history||[]; d.history.push({from:old,to,by:ctx.user,at:new Date().toISOString(),reason:ctx.reason||''});
}
function reverseBlockers(S,kind,d,openIds){
  const m=[];
  if(kind==='receipts') S.docs.costs.filter(c=>c.status==='POSTED'&&costReceiptIds(c).includes(d.id)).forEach(c=>m.push('Phiếu nhập '+d.no+' còn chi phí thu mua '+c.no+' đã ghi sổ. Hãy đảo chi phí trước.'));
  if(kind==='outbounds') S.docs.returns.filter(c=>c.status==='POSTED'&&c.outboundId===d.id).forEach(c=>m.push('Phiếu xuất '+d.no+' còn phiếu hoàn '+c.no+' đã ghi sổ. Hãy đảo phiếu hoàn trước.'));
  const lk=prodLocked(S,d,kind==='returns'?S.docs.outbounds.find(o=>o.id===d.outboundId):null,openIds); if(lk) m.push('Phiếu sản xuất '+lk.no+(lk.status==='DONE'?' đã hoàn tất. Hãy mở lại phiếu sản xuất trước khi đảo '+d.no+'.':' đã hủy.'));
  return m;
}
function isBackdated(S,kind,d){
  return docPairs(S,kind,d).some(([p,w])=>{ const r=S.derived[pk(p,w)]; return r && r.ledger.some(x=>x.date>d.date && x.docId!==d.id); });
}
function sigOf(allocs,id){ return allocs.filter(a=>a.outboundId===id).map(a=>a.layerId+':'+a.qty+':'+a.unitCost.toFixed(4)).join(',')+'|'+allocs.filter(a=>a.outboundId===id).reduce((s,a)=>s+a.totalCost,0); }
function diffAlloc(before,after){
  const ids=new Set(); const ba=(before&&before.allocs)||[], aa=after.allocs;
  ba.forEach(a=>ids.add(a.outboundId)); aa.forEach(a=>ids.add(a.outboundId));
  const out=[];
  ids.forEach(id=>{ if(sigOf(ba,id)!==sigOf(aa,id)){
    const no=(aa.find(a=>a.outboundId===id)||ba.find(a=>a.outboundId===id)).outboundNo;
    out.push({id,no,before:ba.filter(a=>a.outboundId===id).reduce((s,a)=>s+a.totalCost,0),after:aa.filter(a=>a.outboundId===id).reduce((s,a)=>s+a.totalCost,0)}); } });
  return out;
}
function pushLog(S,rec){ S.recalcLogs.unshift(Object.assign({id:'RC'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),ts:new Date().toISOString()},rec)); if(S.recalcLogs.length>300) S.recalcLogs.length=300; }
function pushAudit(S,rec){ S.audit.unshift(Object.assign({id:'A'+Date.now().toString(36)+Math.random().toString(36).slice(2,7),ts:new Date().toISOString()},rec)); if(S.audit.length>1500) S.audit.length=1500; }

/* ---------- Đổi trạng thái chứng từ (POST / ĐẢO) – có khóa & tính lại FIFO ---------- */
const TRANS={DRAFT:['SUBMITTED','POSTED'],SUBMITTED:['APPROVED','DRAFT'],APPROVED:['POSTED','DRAFT'],POSTED:['CANCELLED'],CANCELLED:[]};
function changeStatus(S,kind,d,to,ctx){
  ctx=ctx||{}; const old=d.status;
  if(!(TRANS[old]||[]).includes(to)) return {ok:false,messages:[old==='POSTED'?'Chứng từ '+d.no+' đã ghi sổ: không được sửa trực tiếp. Hãy đảo chứng từ hoặc lập phiếu điều chỉnh.':'Không thể chuyển chứng từ '+d.no+' từ trạng thái '+old+' sang '+to+'.']};
  const touches=(to==='POSTED')||(old==='POSTED'&&to==='CANCELLED');
  if(!touches){ d.status=to; setStatusMeta(d,old,to,ctx); return {ok:true,logs:[]}; }
  if(to==='POSTED'){ const ve=validateDoc(S,kind,d,{forPost:true}); if(ve.length) return {ok:false,messages:ve};
    if(isBackdated(S,kind,d)){
      if(S.settings.backdatePolicy==='block') return {ok:false,messages:['Chứng từ '+d.no+' có ngày '+fdate(d.date)+' sớm hơn giao dịch đã ghi sổ. Chính sách hiện tại: CHẶN chứng từ lùi ngày.']};
      if(!ctx.confirmed) return {ok:false,needConfirm:true,messages:['Chứng từ '+d.no+' có ngày '+fdate(d.date)+' sớm hơn các giao dịch đã ghi sổ. Hệ thống sẽ tính lại FIFO cho các cặp Sản phẩm + Kho bị ảnh hưởng.']};
    } }
  else { const b=reverseBlockers(S,kind,d); if(b.length) return {ok:false,messages:b}; }
  const pairs=docPairs(S,kind,d), before={}, backdated=to==='CANCELLED'||isBackdated(S,kind,d);
  pairs.forEach(([p,w])=>before[pk(p,w)]=S.derived[pk(p,w)]||null);
  const keep={postedAt:d.postedAt,postedBy:d.postedBy};
  d.status=to; if(to==='POSTED'){ d.postedAt=new Date().toISOString(); d.postedBy=ctx.user; }
  const res=[],msgs=[]; const t0=Date.now();
  for(const [p,w] of pairs){ const r=replay(S,p,w); res.push([p,w,r]); r.errors.forEach(e=>msgs.push(errMsg(S,e))); }
  if(msgs.length){ d.status=old; d.postedAt=keep.postedAt; d.postedBy=keep.postedBy; return {ok:false,messages:[...new Set(msgs)]}; }
  const logs=[];
  for(const [p,w,r] of res){ const key=pk(p,w); const diff=diffAlloc(before[key],r);
    if(backdated||diff.length||['returns','disposals','adjustments','costs'].includes(kind)){
      const trig=(to==='CANCELLED'?'Đảo chứng từ ':backdated?'Chứng từ lùi ngày ':'Ghi sổ ')+KIND_INFO[kind].label.toLowerCase();
      pushLog(S,{user:ctx.user,trigger:trig,docNo:d.no,productId:p,warehouseId:w,affected:diff,layers:r.layers.length,ms:Date.now()-t0});
      logs.push({p,w,diff}); }
    S.derived[key]=r; }
  if(!Object.keys(S.derived).length||res.length===0) rebuildAll(S);
  setStatusMeta(d,old,to,ctx);
  if(to==='CANCELLED'){ d.reversed=true; d.reversedAt=new Date().toISOString(); d.reversedBy=ctx.user; d.reverseReason=ctx.reason||''; }
  return {ok:true,logs};
}
/* Tính lại FIFO thủ công */
function recalcPairs(S,pairs,ctx){
  const t0=Date.now(); const out=[];
  for(const [p,w] of pairs){ const before=S.derived[pk(p,w)]||null; const r=replay(S,p,w); const diff=diffAlloc(before,r);
    S.derived[pk(p,w)]=r; pushLog(S,{user:ctx.user,trigger:'Tính lại thủ công',docNo:'—',productId:p,warehouseId:w,affected:diff,layers:r.layers.length,ms:Date.now()-t0,errors:r.errors.length});
    out.push({p,w,diff,errors:r.errors}); }
  return out;
}
/* Mô phỏng ghi sổ (xem trước phân bổ FIFO) mà không đổi dữ liệu */
function simulatePost(S,kind,draft){
  const C=JSON.parse(JSON.stringify(S)); let d=C.docs[kind].find(x=>x.id===draft.id);
  const copy=JSON.parse(JSON.stringify(draft)); copy.status='POSTED'; copy.seq=C.meta.seq+1; copy.id=copy.id||'SIM';
  if(d){ Object.assign(d,copy); } else { d=copy; C.docs[kind].push(d); }
  d.lines.forEach((l,i)=>{ if(!l.lineNo) l.lineNo=i+1; });
  const errs=[],allocs=[],pairsOut=[];
  for(const [p,w] of docPairs(C,kind,d)){ const r=replay(C,p,w); r.errors.forEach(e=>errs.push(errMsg(C,e))); allocs.push(...r.allocs.filter(a=>a.outboundId===d.id)); pairsOut.push(r); }
  return {errors:[...new Set(errs)],allocs,pairs:pairsOut};
}
/* Ảnh chụp tồn tại một ngày */
function snapshot(S,asOf){ const L=[]; allPairs(S).forEach(([p,w])=>{ replay(S,p,w,{asOf}).layers.forEach(x=>L.push(x)); }); return L; }

/* ---------- Validation Engine ---------- */
function validateDoc(S,kind,d,opt){
  const e=[]; const P=id=>S.products.find(x=>x.id===id); const W=id=>S.warehouses.find(x=>x.id===id);
  if(!d.date) e.push('Thiếu ngày chứng từ.');
  if(S.docs[kind].some(x=>x.id!==d.id&&x.no===d.no&&x.status!=='CANCELLED')) e.push('Trùng số chứng từ '+d.no+'.');
  const wh=W(d.warehouseId);
  if(kind!=='costs'){ if(!wh) e.push('Kho không tồn tại hoặc chưa chọn.'); else if(wh.status!=='Active'&&opt&&opt.forPost) e.push('Kho '+wh.code+' đang Inactive.'); }
  const lines=d.lines||[];
  if(kind!=='costs'&&!lines.length) e.push('Chứng từ chưa có dòng chi tiết.');
  if(kind==='receipts'&&!S.suppliers.find(x=>x.id===d.supplierId)) e.push('Chưa chọn nhà cung cấp hợp lệ.');
  if(kind==='outbounds'&&d.outType==='Custom'&&!String(d.outReason||'').trim()) e.push('Vui lòng nhập lý do xuất.');
  if(kind==='outbounds'&&d.outType==='Sales'&&!S.customers.find(x=>x.id===d.customerId)) e.push('Xuất bán hàng phải có khách hàng.');
  if(kind==='disposals'&&!(d.reason||'').trim()) e.push('Phiếu hủy bắt buộc có lý do.');
  if(kind==='adjustments'&&!(d.reason||'').trim()) e.push('Phiếu điều chỉnh bắt buộc có lý do.');
  if(kind==='returns'){
    const o=S.docs.outbounds.find(x=>x.id===d.outboundId);
    if(!o||o.status!=='POSTED') e.push('Phiếu hoàn không có phiếu xuất gốc đã ghi sổ.');
    else if(d.date<o.date) e.push('Ngày hoàn ('+fdate(d.date)+') trước ngày xuất gốc ('+fdate(o.date)+').');
  }
  if(d.prodId){ const p=prodOf(S,d.prodId);
    if(!p) e.push('Không tìm thấy phiếu sản xuất của chứng từ này.');
    else if(kind!=='adjustments'&&p.warehouseId!==d.warehouseId) e.push('Chứng từ khác kho với phiếu sản xuất '+p.no+'.');
    if(kind==='adjustments'&&lines.some(l=>l.type!=='IN')) e.push('Phiếu nhập thành phẩm chỉ có dòng tăng tồn.');
    if(kind==='outbounds'&&!['Production','Internal'].includes(d.outType)) e.push('Phiếu đưa nguyên liệu vào sản xuất sai loại xuất.');
    if(kind==='returns'){ const o=S.docs.outbounds.find(x=>x.id===d.outboundId); if(!o||o.prodId!==d.prodId) e.push('Phiếu trả nguyên liệu không khớp phiếu đưa vào.'); }
  } else if(kind==='outbounds'&&d.outType==='Production') e.push('Phiếu xuất sản xuất phải thuộc một phiếu sản xuất.');
  if(opt&&opt.forPost){ const lk=prodLocked(S,d,kind==='returns'?S.docs.outbounds.find(x=>x.id===d.outboundId):null,opt.openIds); if(lk) e.push('Phiếu sản xuất '+lk.no+' '+(lk.status==='DONE'?'đã hoàn tất. Hãy mở lại phiếu sản xuất trước.':'đã hủy.')); }
  if(kind==='costs') return e.concat(validateCost(S,d));
  lines.forEach((l,i)=>{ const n='Dòng '+(i+1)+': ';
    const p=P(l.productId); if(!p){ e.push(n+'Mã SP không tồn tại.'); return; }
    if(p.status!=='Active'&&opt&&opt.forPost) e.push(n+'Sản phẩm '+p.code+' đang Inactive.');
    if(l.unit&&l.unit!==p.unit) e.push(n+'Sai ĐVT ('+l.unit+' ≠ '+p.unit+').');
    const needLot=p.trackLot && ['openings','receipts','disposals'].includes(kind);
    if(needLot&&!(l.lot||'').trim()) e.push(n+'LOT trống (sản phẩm '+p.code+' bắt buộc theo dõi LOT).');
    if(kind==='adjustments'){
      if(l.type==='COST'){ if(!(+l.newUnitCost>=0)||l.newUnitCost==='') e.push(n+'Thiếu đơn giá mới.'); if(!(l.lot||'').trim()) e.push(n+'Thiếu LOT.'); return; }
      if(!(l.lot||'').trim()) e.push(n+'Thiếu LOT.');
      if(l.type==='IN'&&!(+l.unitCost>=0)) e.push(n+'Thiếu đơn giá.');
      if(l.type==='IN'&&l.mfgDate&&l.expDate&&l.expDate<l.mfgDate) e.push(n+'Hạn sử dụng trước ngày sản xuất.');
      if(l.type==='RELOT'&&!((l.newLot||'').trim()||l.newDate)) e.push(n+'Cần LOT mới hoặc ngày nhập mới.');
    }
    if(kind==='disposals'&&!(l.lot||'').trim()) e.push(n+'Phải chọn LOT cần hủy.');
    if(!(+l.qty>0)) e.push(n+'Số lượng phải > 0.');
    if(kind==='openings'){ if(!l.originalDate) e.push(n+'Thiếu ngày nhập gốc (bắt buộc cho FIFO).'); else if(l.originalDate>d.date) e.push(n+'Ngày nhập gốc sau ngày kỳ.'); if(!(+l.price>=0)||l.price==='') e.push(n+'Thiếu đơn giá.'); }
    if(kind==='receipts'){ if(S.settings&&S.settings.requireLocation&&!String(l.location||'').trim()) e.push(n+'Thiếu vị trí lưu kho (bắt buộc khi nhập kho).'); if(!(+l.price>=0)||l.price==='') e.push(n+'Thiếu đơn giá mua.'); if(l.mfgDate&&l.expDate&&l.expDate<l.mfgDate) e.push(n+'Hạn sử dụng trước ngày sản xuất.'); }
  });
  return e;
}
function validateCost(S,d){
  const e=[]; const ids=costReceiptIds(d);
  if(!ids.length||ids.some(id=>{ const r=S.docs.receipts.find(x=>x.id===id); return !r||r.status!=='POSTED'; })){ e.push('Phải chọn phiếu nhập đã ghi sổ.'); return e; }
  if(!d.lines.length) e.push('Chưa có khoản chi phí nào.');
  d.lines.forEach((cl,i)=>{ const n='Chi phí '+(i+1)+': '; const T=COST_TYPES[cl.type];
    if(!T){ e.push(n+'Loại chi phí không hợp lệ.'); return; }
    if(!(+cl.amount>0)){ e.push(n+'Số tiền phải > 0.'); return; }
    if(!T.cap) return;
    const sum=Object.values(cl.alloc||{}).reduce((s,v)=>s+(+v||0),0);
    if(Math.abs(sum-cl.amount)>0.5) e.push(n+'Chi phí phân bổ không cân (phân bổ '+new Intl.NumberFormat(typeof LANG!=='undefined'&&LANG==='en'?'en-US':'vi-VN').format(sum)+' ≠ '+new Intl.NumberFormat(typeof LANG!=='undefined'&&LANG==='en'?'en-US':'vi-VN').format(cl.amount)+').');
    if(cl.method==='percent'){ const s=Object.values(cl.params||{}).reduce((a,v)=>a+(+v||0),0); if(Math.abs(s-100)>0.001) e.push(n+'Tổng tỷ lệ % phải bằng 100 (hiện '+s+').'); } });
  return e;
}
/* ---------- Đối soát số liệu ---------- */
function checkIntegrity(S){
  const out=[];
  for(const [k,r] of Object.entries(S.derived)){
    const [p,w]=k.split('|'); const lastBal=r.ledger.length?r.ledger[r.ledger.length-1].balance:0;
    const sumL=r.layers.reduce((s,L)=>s+L.remaining,0); const vL=r.layers.reduce((s,L)=>s+L.remainingValue,0);
    const vLed=r.ledger.reduce((s,x)=>s+x.value,0); const neg=r.layers.some(L=>L.remaining<-eps);
    out.push({p,w,qtyLedger:lastBal,qtyLayer:sumL,valLedger:vLed,valLayer:vL,ok:Math.abs(lastBal-sumL)<1e-6&&Math.abs(vLed-vL)<=Math.max(2,r.layers.length)&&!neg});
  }
  return out;
}
if(typeof module!=='undefined') module.exports={emptyState,createDoc,changeStatus,replay,rebuildAll,computeAlloc,simulatePost,snapshot,allLayers,allAllocs,allLedger,recalcPairs,checkIntegrity,validateDoc,COST_TYPES,pk,allPairs,docPairs,prodCalc,prodInputs,prodWip,prodDrift};
'use strict';
/* =====================  TIỆN ÍCH  ===================== */

export { COST_TYPES, KIND_INFO, OUT_TYPES_SAFE, NOLOT, pk, lotOf, replay, buildEvents, allPairs, docPairs, rebuildAll, allLayers, allAllocs, allLedger, createDoc, validateDoc, reverseBlockers, errMsg, checkIntegrity, costReceiptIds, nextId, idTaken, prodOf, prodCalc, prodInputs, prodOutputs, prodWip, prodDrift, prodDone };
