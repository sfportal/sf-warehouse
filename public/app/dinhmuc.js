/* Định mức sản xuất: phần tính, không đụng giao diện và không đổi dữ liệu. Dùng chung cho trình duyệt (prod.js, congthuc.js) và kiểm thử (test/dinh-muc.test.js).
 * Công thức (S.recipes) viết cho một mẻ chuẩn: ra bao nhiêu thành phẩm (outs), cần gì (lines), nước và chất không theo dõi tồn (extras), chi phí (costs).
 *   qty  = lượng tinh: phần thật sự nằm trong thành phẩm, sau khi gọt, ép, sấy.
 *   loss = hao hụt định mức, tính trên lượng ĐƯA VÀO: 100 kg trái bỏ vỏ 36% còn 64 kg. Vì vậy cần cấp = lượng tinh ÷ (1 − hao hụt), không phải nhân (1 + hao hụt).
 *   recipe.loss = hao hụt chung của cả mẻ (dính bồn, rơi vãi), chỉ tính cho nguyên liệu và phụ gia, không tính cho bao bì.
 * Mẻ giữ một bản chụp công thức (p.std) lúc lập phiếu: sửa công thức về sau không làm đổi định mức của mẻ cũ.
 * So sánh thực tế với định mức CỦA SẢN LƯỢNG THỰC RA, không phải của kế hoạch: ra ít hàng hơn mà dùng đủ nguyên liệu thì phần chênh phải lộ ra. */
(function(){
'use strict';
const n0=v=>+v||0, sum=(a,f)=>(a||[]).reduce((s,x)=>s+n0(f(x)),0), rn=(v,d)=>{ const k=Math.pow(10,d); return Math.round(v*k)/k; };
const KG={kg:1,g:0.001,gram:0.001,'tấn':1000,tan:1000,ton:1000,tonne:1000}, unitOf=u=>String(u||'').trim().toLowerCase();
/** Trọng lượng một đơn vị tính; null khi chưa khai nên không quy ra kg được. */
function weight(p){ p=p||{}; const w=u=>KG[unitOf(u)]; if(w(p.unit)) return w(p.unit); if(w(p.altUnit)&&+p.altFactor>0) return w(p.altUnit)/+p.altFactor; if(+p.weightKg>0) return +p.weightKg; return +p.conversion>0?+p.conversion:null; }
const extraKg=L=>sum(L,x=>n0(x.qty)*(KG[unitOf(x.unit)]||1)); // nước: 1 lít tính 1 kg
const isPackCat=p=>/bao bì|tem nhãn|nhãn mác|đóng gói/i.test((p||{}).category||'');
const whole=u=>!KG[unitOf(u)]&&!/^(lít|lit|l|ml|m|mét)$/.test(unitOf(u)); // thùng, chai, cái: không lĩnh lẻ
/** Hao hụt gộp của một dòng, từ 0 đến dưới 1. */
const lossOf=(l,R)=>1-(1-n0(l.loss)/100)*(1-(l.kind==='bb'?0:n0(R.loss)/100));
const gross=(l,R)=>n0(l.qty)/(1-lossOf(l,R));
/** Sản lượng ở đây bằng mấy lần mẻ chuẩn. qty: {mã thành phẩm: số lượng}. Thành phẩm không có trong công thức thì không tính là hàng đạt. */
function scale(R,qty,prod,forId){
  const O=R.outs||[], q=o=>n0(qty[o.productId]); if(!O.length) return 0;
  if(forId){ const o=O.find(x=>x.productId===forId); return o&&+o.qty>0?q(o)/+o.qty:0; }
  if(O.length===1) return +O[0].qty>0?q(O[0])/+O[0].qty:0;
  const W=O.map(o=>weight(prod(o.productId))), same=new Set(O.map(o=>unitOf((prod(o.productId)||{}).unit))).size===1, w=W.every(x=>x!=null)?W:same?O.map(()=>1):O.map((o,i)=>i?0:1);
  const t=sum(O,(o)=>n0(o.qty)*w[O.indexOf(o)]); return t>0?sum(O,o=>q(o)*w[O.indexOf(o)])/t:0;
}
/** Cần cấp cho sản lượng qty: gộp theo mặt hàng. round: làm tròn lên hàng đếm theo cái để lĩnh kho. */
function need(R,qty,prod,round){
  const m=new Map(); (R.lines||[]).forEach(l=>{ if(!l.productId) return; const f=scale(R,qty,prod,l.for), o=m.get(l.productId)||{productId:l.productId,kind:l.kind||'nl',net:0,qty:0}; o.net+=n0(l.qty)*f; o.qty+=gross(l,R)*f; m.set(l.productId,o); });
  const L=[...m.values()]; if(round) L.forEach(o=>{ o.qty=whole((prod(o.productId)||{}).unit)?Math.ceil(rn(o.qty,6)):rn(o.qty,3)||rn(o.qty,6); }); return L;
}
const planQty=(R,main)=>{ const o=(R.outs||[])[0], f=o&&+o.qty>0?n0(main)/+o.qty:0; return Object.fromEntries((R.outs||[]).map(x=>[x.productId,n0(x.qty)*f])); };
/** Cân bằng khối lượng của công thức: phần ruột (đã trừ hao hụt) cộng nước phải bằng thành phẩm. null khi có hàng chưa khai trọng lượng. */
function balance(R,prod){
  const C=(R.lines||[]).filter(l=>l.productId&&l.kind!=='bb'&&+l.qty>0), O=(R.outs||[]).filter(o=>o.productId&&+o.qty>0), w=x=>weight(prod(x.productId));
  if(!C.length||!O.length||C.concat(O).some(x=>w(x)==null)) return null; const water=extraKg(R.extras), into=sum(C,x=>n0(x.qty)*w(x))+water*(1-n0(R.loss)/100), out=sum(O,x=>n0(x.qty)*w(x)), feed=sum(C,x=>gross(x,R)*w(x))+water;
  return {into,out,feed,water,diff:into-out,pct:out>0?(into-out)/out*100:0,yield:feed>0?out/feed*100:0,share:l=>l.kind==='bb'||into<=0?null:n0(l.qty)*w(l)/into*100};
}
/** So thực tế với định mức. used: [{productId,qty,cost}] đã trừ phần trả kho; outs: [{productId,qty}] đã về kho; cost: đơn giá dùng khi mặt hàng chưa đưa vào. */
function compare(R,used,outs,prod,cost,costs){
  const U=new Map(), got={}, plan={}; used.forEach(x=>{ const o=U.get(x.productId)||{q:0,v:0}; o.q+=n0(x.qty); o.v+=n0(x.cost); U.set(x.productId,o); }); outs.forEach(o=>{ got[o.productId]=(got[o.productId]||0)+n0(o.qty); });
  const f=scale(R,got,prod), allow=n0(R.allow), rows=need(R,got,prod).map(z=>{ const u=U.get(z.productId)||{q:0,v:0}; U.delete(z.productId); const price=u.q>0?u.v/u.q:n0(cost&&cost(z.productId)), diff=u.q-z.qty, pct=z.qty>0?diff/z.qty*100:0;
    /* bao bì đếm theo cái: lệch chưa tới một cái là do làm tròn */
    const tiny=Math.abs(diff)<1e-6||(whole((prod(z.productId)||{}).unit)&&Math.abs(diff)<1);
    return {productId:z.productId,kind:z.kind,net:z.net,need:z.qty,used:u.q,diff,pct,price,value:diff*price,lossStd:z.qty>0?(1-z.net/z.qty)*100:0,lossReal:u.q>0?(1-z.net/u.q)*100:null,level:z.qty<=1e-9?(u.q>0?'extra':'ok'):u.q<=1e-9?'miss':tiny||Math.abs(pct)<=allow+1e-9?'ok':diff>0?'over':'under'}; });
  U.forEach((u,id)=>rows.push({productId:id,kind:isPackCat(prod(id))?'bb':'nl',net:0,need:0,used:u.q,diff:u.q,pct:null,price:u.q>0?u.v/u.q:0,value:u.v,lossStd:null,lossReal:null,level:'extra'}));
  const C=new Map(); (R.costs||[]).forEach(k=>{ const o=C.get(k.type)||{type:k.type,std:0,real:0}; o.std+=n0(k.amount)*f; C.set(k.type,o); }); (costs||[]).forEach(k=>{ const o=C.get(k.type||'Khác')||{type:k.type||'Khác',std:0,real:0}; o.real+=n0(k.amount); C.set(o.type,o); });
  const cs=[...C.values()].map(o=>({...o,diff:o.real-o.std})), stdMat=sum(rows,r=>r.need*r.price), realMat=sum(rows,r=>r.used*r.price), extraOuts=Object.keys(got).filter(id=>!(R.outs||[]).some(o=>o.productId===id));
  return {f,rows,costs:cs,stdMat,realMat,stdCost:sum(cs,c=>c.std),realCost:sum(cs,c=>c.real),over:Math.round(sum(rows.filter(r=>r.level==='over'),r=>r.value)),bad:rows.filter(r=>r.level!=='ok'),extraOuts,
    mix:(R.outs||[]).map(o=>({productId:o.productId,std:n0(o.qty)*f,real:got[o.productId]||0}))};
}
/** Lập nháp công thức từ mẻ đã làm. Mọi thứ quy ra kg được thì hao hụt lấy theo thu hồi cả mẻ; không thì để 0 và lấy đúng lượng đã dùng. */
function fromBatch(used,outs,prod,extras){
  const g=(L)=>{ const m=new Map(); L.forEach(x=>m.set(x.productId,(m.get(x.productId)||0)+n0(x.qty))); return [...m].map(([productId,qty])=>({productId,qty})); }, U=g(used), O=g(outs), bb=x=>isPackCat(prod(x.productId)), C=U.filter(x=>!bb(x)), w=x=>weight(prod(x.productId)), ok=C.length&&C.concat(O).every(x=>w(x)!=null);
  const y=ok?sum(O,x=>x.qty*w(x))/(sum(C,x=>x.qty*w(x))+extraKg(extras)):1, k=y>0&&y<1?y:1, loss=rn((1-k)*100,1), kk=1-loss/100, dry=!(extras||[]).length;
  return {loss:dry?0:loss,outs:O.map(o=>({productId:o.productId,qty:rn(o.qty,3)})),lines:U.map(x=>bb(x)?{productId:x.productId,kind:'bb',qty:rn(x.qty,3),loss:0,for:''}:{productId:x.productId,kind:'nl',qty:rn(x.qty*kk,4),loss:dry?loss:0,for:''}),extras:(extras||[]).map(e=>({name:e.name,qty:e.qty,unit:e.unit})),costs:[]};
}
/** Phần của công thức được chụp vào phiếu sản xuất. Máy chủ đối chiếu đúng các mục này (functions/_lib/sync.js). */
const SNAP=['no','name','ver','allow','loss','outs','lines','extras','costs'], snap=r=>JSON.parse(JSON.stringify(Object.assign({id:r.id},Object.fromEntries(SNAP.map(k=>[k,r[k]===undefined?null:r[k]])))));
/** Lỗi của công thức, rỗng là hợp lệ. */
function problems(R,prod){
  const e=[], bad=v=>!(v===''||v==null||(Number.isFinite(+v)&&+v>=0)), L=(R.lines||[]), O=(R.outs||[]);
  if(!String(R.name||'').trim()) e.push('Đặt tên cho công thức.'); if(!O.length||O.some(o=>!o.productId||!(+o.qty>0))) e.push('Chọn thành phẩm và nhập số lượng của một mẻ chuẩn.'); if(new Set(O.map(o=>o.productId)).size!==O.length) e.push('Thành phẩm bị lặp, hãy gộp vào một dòng.');
  if(!L.length||L.some(l=>!l.productId||!(+l.qty>0))) e.push('Mỗi dòng nguyên liệu cần chọn hàng và lượng tinh lớn hơn 0.'); if(L.concat([R]).some(l=>bad(l.loss)||+l.loss>=100)) e.push('Hao hụt phải từ 0 đến dưới 100%.'); if(bad(R.allow)||+R.allow>100) e.push('Mức lệch cho phép phải từ 0 đến 100%.');
  if(L.some(l=>l.for&&!O.some(o=>o.productId===l.for))) e.push('Có dòng dành riêng cho một thành phẩm không còn trong công thức.'); if(L.some(l=>O.some(o=>o.productId===l.productId))) e.push('Thành phẩm không thể là nguyên liệu của chính nó.'); if((R.extras||[]).some(x=>bad(x.qty))||(R.costs||[]).some(x=>bad(x.amount))) e.push('Số lượng và số tiền phải từ 0 trở lên.'); return e; }
window.NORM={weight,extraKg,isPackCat,whole,lossOf,gross,scale,need,planQty,balance,compare,fromBatch,snap,problems,SNAP};
})();
