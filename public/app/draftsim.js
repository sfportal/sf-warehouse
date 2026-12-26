/* Số liệu tạm tính cho Tổng quan: coi mọi chứng từ chưa ghi sổ (nháp, chờ duyệt, đã duyệt) như đã ghi sổ rồi chạy lại FIFO.
 * Trả về một bản trạng thái riêng, không đổi dữ liệu gốc và không bao giờ được lưu. */
(function(){
const PENDING=['DRAFT','SUBMITTED','APPROVED'];
const lineOk=(k,l)=>k==='costs'?+l.amount>0:!!l.productId&&(k==='adjustments'&&l.type==='COST'?l.newUnitCost!==''&&+l.newUnitCost>=0:+l.qty>0);
// E: các hàm của engine FIFO {docPairs, replay, pk}
window.draftSim=function(S,E){
  const used=[], skipped=[], docs={};
  Object.keys(S.docs).forEach(k=>{ docs[k]=S.docs[k].map(d=>{
    if(!PENDING.includes(d.status)) return d;
    const lines=(d.lines||[]).map((l,i)=>l.lineNo?l:Object.assign({},l,{lineNo:i+1})).filter(l=>lineOk(k,l));
    if(!d.date||!lines.length||(k!=='costs'&&!d.warehouseId)){ skipped.push({k,d}); return d; }
    used.push({k,d}); return Object.assign({},d,{status:'POSTED',lines}); }); });
  const sim=Object.assign({},S,{docs,derived:Object.assign({},S.derived)}), pairs=new Map();
  used.forEach(({k,d})=>E.docPairs(sim,k,docs[k].find(x=>x.id===d.id)).forEach(([p,w])=>pairs.set(E.pk(p,w),[p,w])));
  const errors=[];
  pairs.forEach(([p,w],key)=>{ const r=E.replay(sim,p,w); sim.derived[key]=r; errors.push(...r.errors); });
  // Phiếu xuất vượt tồn không lấy được LOT nào: ước giá vốn theo giá nhập bình quân của sản phẩm để lãi không bị thổi phồng.
  const avg=L=>{ const q=L.reduce((s,x)=>s+x.origQty,0); return q>0?L.reduce((s,x)=>s+x.origQty*x.unitCost,0)/q:0; };
  const shorts=errors.filter(e=>e.type==='SHORT').map(e=>{
    const r=sim.derived[E.pk(e.productId,e.warehouseId)];
    const unit=avg(r.layers)||avg(Object.values(sim.derived).flatMap(x=>x.layers).filter(L=>L.productId===e.productId));
    r.allocs.push({id:'EST-'+e.docId+'-'+r.allocs.length,outboundId:e.docId,outboundNo:e.docNo,productId:e.productId,warehouseId:e.warehouseId,layerId:'',lot:'',qty:e.need,returnedQty:0,unitCost:unit,totalCost:Math.round(e.need*unit),date:e.date,est:true});
    return Object.assign({unit},e); });
  return {S:sim,used,skipped,shorts,others:errors.filter(e=>e.type!=='SHORT')};
};
window.draftSim.PENDING=PENDING;
})();
