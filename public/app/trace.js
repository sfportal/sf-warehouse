/* Truy xuất nguồn gốc: phần tính, không đụng màn hình (test/trace.test.js chạy bằng node).
 *  back(S, o)      từ phiếu xuất dò ngược: lô giao đi → mẻ sản xuất (nhiều cấp) → lô nguyên liệu → phiếu nhập, nhà cung cấp.
 *  forward(S,p,l)  từ một lô dò xuôi: lô này đã đi vào mẻ nào, bán cho ai, còn bao nhiêu. Dùng khi phải thu hồi.
 * Lô nào ra khỏi kho lấy theo thứ tự: người dùng đã xác nhận (lotCheck) → lô chỉ định khi lập phiếu (pickLot) → lô quét khi giao (realLot) → suy theo FIFO.
 * Chỉ dùng chứng từ đã ghi sổ. Đứt nguồn (tồn đầu kỳ, điều chỉnh tăng) thì nói rõ, không đoán. */
window.TRACE=(function(){
'use strict';
const EPS=1e-6, txt=v=>String(v==null?'':v).trim(), key=(p,w)=>p+'|'+w;
const worst=(a,b)=>{ const R={ok:0,fifo:1,gap:2}; return R[b]>R[a]?b:a; };
function index(S){
  const layer=new Map(), byOut=new Map(), byLayer=new Map(), pairLayers=new Map();
  Object.keys(S.derived||{}).forEach(k=>{ const r=S.derived[k]; pairLayers.set(k,r.layers);
    r.layers.forEach(L=>layer.set(k+'|'+L.id,L));
    r.allocs.forEach(a=>{ const q=a.qty-a.returnedQty, x=Object.assign({net:q},a); (byOut.get(a.outboundId)||byOut.set(a.outboundId,[]).get(a.outboundId)).push(x); const lk=k+'|'+a.layerId; (byLayer.get(lk)||byLayer.set(lk,[]).get(lk)).push(x); }); });
  const doc=(kind,id)=>((S.docs||{})[kind]||[]).find(d=>d.id===id);
  return {S,layer,byOut,byLayer,pairLayers,doc,prod:id=>(S.productions||[]).find(p=>p.id===id),made:new Map()};
}
const lineOf=(d,n)=>(d.lines||[]).find((l,i)=>(l.lineNo||i+1)===n)||{};
/* Những lô mà một dòng xuất đã lấy: [{L, qty, conf}] */
function picks(X,d,lineNo){
  const l=lineOf(d,lineNo), al=(X.byOut.get(d.id)||[]).filter(a=>a.lineNo===lineNo), k=key(l.productId,d.warehouseId);
  const said=d.lotCheck&&d.lotCheck.lines&&d.lotCheck.lines[lineNo], real=txt(l.realLot);
  const fifo=conf=>al.filter(a=>a.net>EPS).map(a=>({L:X.layer.get(k+'|'+a.layerId),qty:a.net,conf}));
  const named=list=>{ const out=[]; list.forEach(x=>{ const lot=txt(x.lot), Ls=(X.pairLayers.get(k)||[]).filter(L=>L.lot===lot&&L.receiptDate<=d.date); let left=+x.qty||0;
      const hit=al.filter(a=>a.lot===lot&&a.net>EPS); // ưu tiên đúng lớp hàng sổ kho đã lấy
      hit.forEach(a=>{ const t=Math.min(left,a.net); if(t>EPS){ out.push({L:X.layer.get(k+'|'+a.layerId),qty:t,conf:'ok'}); left-=t; } });
      if(left>EPS){ const L=Ls.find(y=>!hit.some(a=>a.layerId===y.id))||Ls[0]; out.push({L:L||null,lot,qty:left,conf:L?'ok':'gap',differs:true}); } }); return out; };
  if(Array.isArray(said)&&said.length) return named(said);
  if(txt(l.pickLot)) return fifo('ok');
  if(real){ const q=al.reduce((s,a)=>s+a.net,0); return al.length&&al.every(a=>a.lot===real)?fifo('ok'):named([{lot:real,qty:q}]); }
  return fifo('fifo');
}
const base=(L,qty,conf)=>({productId:L.productId,warehouseId:L.warehouseId,lot:L.lot,layerId:L.id,date:L.receiptDate,mfgDate:L.mfgDate||'',expDate:L.expDate||'',qty,conf,children:[]});
/* Dựng nhánh nguồn của một lớp hàng */
function source(X,L,qty,conf,path){
  const n=base(L,qty,conf);
  if(L.docKind==='IN'){ const r=X.doc('receipts',L.docId); return Object.assign(n,{kind:'buy',docId:L.docId,docNo:L.docNo,supplierId:L.supplierId||(r&&r.supplierId)||''}); }
  if(L.docKind==='OPEN') return Object.assign(n,{kind:'open',docId:L.docId,docNo:L.docNo,conf:worst(conf,'gap')});
  if(L.docKind==='RELOT'){ const F=X.layer.get(key(L.productId,L.warehouseId)+'|'+L.fromLayer); if(!F||path.includes(L.id)) return Object.assign(n,{kind:'gap',docId:L.docId,docNo:L.docNo,conf:'gap'});
    const s=source(X,F,qty,conf,path.concat(L.id)); return Object.assign({},s,{relot:{docId:L.docId,docNo:L.docNo,from:F.lot},lot:L.lot}); }
  if(L.prodId){ const p=X.prod(L.prodId); if(!p||path.includes(p.id)) return Object.assign(n,{kind:'gap',docId:L.docId,docNo:L.docNo,conf:'gap'});
    const m=make(X,p,path); return Object.assign(n,{kind:'make',docId:L.docId,docNo:L.docNo,prodId:p.id,prodNo:p.no,children:m.inputs,open:p.status==='OPEN',conf:m.inputs.reduce((c,x)=>worst(c,x.conf),m.inputs.length?conf:'gap')}); }
  return Object.assign(n,{kind:'gap',docId:L.docId,docNo:L.docNo,conf:'gap'});
}
/* Một mẻ sản xuất: mọi lô nguyên liệu đã đưa vào (đã trừ phần trả lại). Trong một mẻ các lô trộn lẫn nên lô thành phẩm mang nguồn của cả mẻ. */
function make(X,p,path){
  if(X.made.has(p.id)) return X.made.get(p.id);
  const m=new Map(), at=(path||[]).concat(p.id);
  (X.S.docs.outbounds||[]).filter(d=>d.prodId===p.id&&d.status==='POSTED').forEach(d=>(d.lines||[]).forEach((l,i)=>picks(X,d,l.lineNo||i+1).forEach(x=>{ if(!x.L){ m.set('?'+x.lot,{productId:l.productId,lot:x.lot,qty:x.qty,conf:'gap',kind:'gap',children:[]}); return; }
    const k=key(x.L.productId,x.L.warehouseId)+'|'+x.L.id, o=m.get(k); if(o){ o.qty+=x.qty; o.conf=worst(o.conf,x.conf); } else m.set(k,source(X,x.L,x.qty,x.conf,at)); })));
  const inputs=[...m.values()], tot={}; inputs.forEach(n=>{ tot[n.productId]=(tot[n.productId]||0)+n.qty; }); inputs.forEach(n=>{ n.share=tot[n.productId]?n.qty/tot[n.productId]:0; });
  const outs=[]; (X.S.docs.adjustments||[]).filter(d=>d.prodId===p.id&&d.status==='POSTED').forEach(d=>(d.lines||[]).forEach(l=>{ if(l.type==='IN') outs.push({productId:l.productId,lot:txt(l.lot),qty:+l.qty||0,date:d.date,mfgDate:l.mfgDate||'',expDate:l.expDate||'',docId:d.id,docNo:d.no}); }));
  const r={prod:p,inputs,outs}; X.made.set(p.id,r); return r;
}
function flat(nodes,f){ nodes.forEach(n=>{ f(n); flat(n.children||[],f); }); }
/* Tổng hợp một cây nguồn thành danh sách mua vào, mẻ sản xuất, chỗ đứt nguồn */
function digest(X,nodes){
  const buys=new Map(), prods=new Map(), gaps=[], seen=new Set();
  const walk=(L,direct,certain)=>L.forEach(n=>{ const sure=certain&&n.conf==='ok';
    if(n.kind==='buy'){ const k=n.docId+'|'+n.productId+'|'+n.lot, o=buys.get(k); if(!o) buys.set(k,Object.assign({},n,{direct,share:n.share})); else if(direct){ o.qty+=n.qty; o.conf=worst(o.conf,n.conf); } }
    else if(n.kind==='make'){ if(!prods.has(n.prodId)) prods.set(n.prodId,Object.assign({lots:[]},make(X,X.prod(n.prodId)))); const P=prods.get(n.prodId); if(!P.lots.includes(n.lot)) P.lots.push(n.lot); if(!seen.has(n.prodId)){ seen.add(n.prodId); walk(n.children,false,sure); } }
    else { const k=n.docId+'|'+n.lot; if(!gaps.some(g=>g.docId+'|'+g.lot===k)) gaps.push(n); } });
  walk(nodes,true,true);
  const B=[...buys.values()].sort((a,b)=>a.date<b.date?-1:1), sup=new Map();
  B.forEach(b=>{ const s=(X.S.suppliers||[]).find(x=>x.id===b.supplierId)||{id:b.supplierId,name:'Chưa rõ người bán'}, o=sup.get(s.id)||{supplier:s,buys:[],qty:0,direct:true,conf:'ok',pack:true}; o.buys.push(b); o.pack=o.pack&&!!(window.NORM&&NORM.isPackCat((X.S.products||[]).find(p=>p.id===b.productId))); /* pack: chỉ bán bao bì, không cần mã số vùng trồng */ o.qty+=b.qty; o.direct=o.direct&&b.direct; o.conf=worst(o.conf,b.conf); sup.set(s.id,o); });
  return {buys:B,prods:[...prods.values()].sort((a,b)=>a.prod.date<b.prod.date?-1:a.prod.date>b.prod.date?1:0),suppliers:[...sup.values()],gaps};
}
function back(S,o){
  const X=index(S), lines=(o.lines||[]).map((l,i)=>{ const n=l.lineNo||i+1, nodes=o.status!=='POSTED'?[]:picks(X,o,n).map(x=>x.L?Object.assign(source(X,x.L,x.qty,x.conf,[]),x.differs?{differs:true}:{}):{productId:l.productId,lot:x.lot,qty:x.qty,conf:'gap',kind:'gap',children:[]});
    return {lineNo:n,productId:l.productId,qty:+l.qty||0,net:nodes.reduce((s,x)=>s+x.qty,0),nodes}; });
  const all=lines.flatMap(l=>l.nodes), d=digest(X,all);
  // Độ chắc: "ok" khi mọi lô trên đường đi đều được chỉ định hoặc xác nhận; "fifo" khi có chỗ suy theo FIFO; "gap" khi có chỗ đứt nguồn.
  return Object.assign({order:o,lines,posted:o.status==='POSTED',conf:all.length?all.reduce((c,n)=>worst(c,n.conf),'ok'):'gap',shipConf:lines.flatMap(l=>l.nodes).every(n=>n.conf!=='fifo')},d,
    {costs:(S.docs.costs||[]).filter(c=>c.status==='POSTED'&&((c.receiptIds&&c.receiptIds.length?c.receiptIds:[c.receiptId]).some(id=>d.buys.some(b=>b.docId===id))))});
}
function backLot(S,pid,lot){ const X=index(S), nodes=[]; X.pairLayers.forEach((Ls,k)=>{ if(k.split('|')[0]===pid) Ls.filter(L=>L.lot===lot).forEach(L=>{ if(!(L.docKind==='RELOT'&&nodes.some(n=>n.lot===lot))) nodes.push(source(X,L,L.origQty,'ok',[])); }); });
  return Object.assign({nodes,conf:nodes.length?nodes.reduce((c,n)=>worst(c,n.conf),'ok'):'gap'},digest(X,nodes)); }
/* Dò xuôi theo lô, qua cả các mẻ sản xuất đã dùng lô đó */
function forward(S,pid,lot){
  const X=index(S), lots=new Map(), prods=new Map(), sales=[], other=[], queue=[[pid,lot,0]];
  while(queue.length){ const [p,l,lv]=queue.shift(), k=p+'|'+l; if(lots.has(k)) continue;
    const z={productId:p,lot:l,level:lv,made:0,remaining:0,disposed:0,out:0}; lots.set(k,z);
    const child=[]; X.pairLayers.forEach((Ls,pk)=>{ if(pk.split('|')[0]!==p) return; Ls.forEach(L=>{ if(L.lot!==l) return; if(L.docKind!=='RELOT') z.made+=L.origQty; z.remaining+=L.remaining; z.disposed+=L.disposedQty;
      Ls.forEach(N=>{ if(N.docKind==='RELOT'&&N.fromLayer===L.id&&N.lot!==l) queue.push([p,N.lot,lv]); }); }); });
    (S.docs.outbounds||[]).forEach(d=>{ if(d.status!=='POSTED') return; (d.lines||[]).forEach((ln,i)=>{ if(ln.productId!==p) return; const no=ln.lineNo||i+1, hit=picks(X,d,no).filter(x=>(x.L?x.L.lot:x.lot)===l); if(!hit.length) return;
      const q=hit.reduce((s,x)=>s+x.qty,0), conf=hit.reduce((c,x)=>worst(c,x.conf),'ok'), al=(X.byOut.get(d.id)||[]).filter(a=>a.lineNo===no&&a.lot===l); z.out+=q;
      const back=al.reduce((s,a)=>s+a.returnedQty,0);
      if(d.prodId){ const P=X.prod(d.prodId); if(!P) return; if(!prods.has(P.id)) prods.set(P.id,{prod:P,used:0,productId:p}); prods.get(P.id).used+=q; make(X,P).outs.forEach(o=>child.push([o.productId,o.lot,lv+1])); }
      else (d.outType==='Sales'?sales:other).push({order:d,customerId:d.customerId||'',productId:p,lot:l,qty:q,returned:back,conf,level:lv}); }); });
    child.forEach(c=>queue.push(c)); }
  const cus=new Map(); sales.forEach(s=>{ const o=cus.get(s.customerId)||{customerId:s.customerId,qty:0,returned:0,orders:new Set(),conf:'ok',rows:[]}; o.qty+=s.qty; o.returned+=s.returned; o.orders.add(s.order.id); o.conf=worst(o.conf,s.conf); o.rows.push(s); cus.set(s.customerId,o); });
  return {lots:[...lots.values()],prods:[...prods.values()],sales,other,customers:[...cus.values()]};
}
return {back,backLot,forward,index,make:(S,p)=>make(index(S),p),worst};
})();
