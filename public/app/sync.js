/* Lưu từng phần: so dữ liệu trên máy với bản đã đồng bộ, chỉ gửi bản ghi vừa đổi (máy chủ: functions/_lib/sync.js).
 *  - RAW  mã băm của bản ghi đúng như máy chủ gửi, để máy chủ biết mình sửa trên bản nào.
 *  - NOW  chuỗi JSON của bản ghi sau khi ứng dụng chuẩn hóa, để biết cái gì vừa đổi. */
const SYNC=(function(){
'use strict';
const DOCS=['openings','receipts','costs','outbounds','returns','disposals','adjustments'];
const LISTS=['products','warehouses','suppliers','customers','locations','users','payments','counts','productions','dossiers','recipes'], MAPS=['settings','roles','bankMarks','taxBook'], SETS=['categories','units'];
const canon=v=>Array.isArray(v)?'['+v.map(canon).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().filter(k=>v[k]!==undefined).map(k=>JSON.stringify(k)+':'+canon(v[k])).join(',')+'}':JSON.stringify(v===undefined?null:v);
function hash(v){ const s=canon(v); let a=0xdeadbeef,b=0x41c6ce57;
  for(let i=0;i<s.length;i++){ const c=s.charCodeAt(i); a=Math.imul(a^c,2654435761); b=Math.imul(b^c,1597334677); }
  a=Math.imul(a^(a>>>16),2246822507)^Math.imul(b^(b>>>13),3266489909);
  b=Math.imul(b^(b>>>16),2246822507)^Math.imul(a^(a>>>13),3266489909);
  return (4294967296*(2097151&b)+(a>>>0)).toString(36); }
let RAW=new Map(), NOW=new Map(), SENT=new Map(), LIST={}, AUD=new Set(), LOG=new Set();
const key=(c,id)=>c+'/'+id;
const listOf=(S,c)=>DOCS.includes(c)?S.docs[c]:(Array.isArray(S[c])?S[c]:[]);
function each(S,fn){ DOCS.concat(LISTS).forEach(c=>listOf(S,c).forEach(r=>{ if(r&&r.id&&!r.virtual) fn(c,r.id,r); })); MAPS.forEach(c=>Object.keys(S[c]||{}).forEach(k=>{ if(S[c][k]!==undefined) fn(c,k,S[c][k]); })); }
/* Dữ liệu vừa tải, trước khi ứng dụng chuẩn hóa. */
function base(o){ RAW=new Map(); SENT=new Map(); each(o,(c,id,r)=>RAW.set(key(c,id),hash(r))); }
/* Sau khi chuẩn hóa: phần chuẩn hóa không tính là người dùng sửa. */
function settle(S){ NOW=new Map(); each(S,(c,id,r)=>NOW.set(key(c,id),JSON.stringify(r))); SETS.forEach(c=>{ LIST[c]=(S[c]||[]).slice(); });
  AUD=new Set((S.audit||[]).map(x=>x.id)); LOG=new Set((S.recalcLogs||[]).map(x=>x.id)); }
const was=k=>[...(RAW.has(k)?[RAW.get(k)]:[]),...(RAW.has(k)?SENT.get(k)||[]:[])];
function diff(S){
  const up=[],del=[],sets={},js=new Map(),seen=new Set();
  each(S,(c,id,r)=>{ const k=key(c,id), j=JSON.stringify(r); seen.add(k); if(NOW.get(k)===j||(j==='{}'&&!NOW.has(k))) return; // ô cấu hình rỗng do màn hình tự tạo khi vẽ
    js.set(k,j); up.push({c,id,r:JSON.parse(j),was:was(k)}); });
  NOW.forEach((_,k)=>{ if(!seen.has(k)){ const i=k.indexOf('/'); del.push({c:k.slice(0,i),id:k.slice(i+1),was:was(k)}); } });
  SETS.forEach(c=>{ const a=S[c]||[], b=LIST[c]||[], add=a.filter(x=>!b.includes(x)), d=b.filter(x=>!a.includes(x)); if(add.length||d.length) sets[c]={add,del:d}; });
  const audit=(S.audit||[]).filter(x=>!AUD.has(x.id)).slice(0,300), logs=(S.recalcLogs||[]).filter(x=>!LOG.has(x.id)).slice(0,300);
  if(!up.length&&!del.length&&!Object.keys(sets).length&&!audit.length&&!logs.length) return null;
  up.sort((a,b)=>((a.r&&a.r.seq)||0)-((b.r&&b.r.seq)||0));
  // Nhớ các bản đã gửi: mất phản hồi rồi gửi lại thì máy chủ nhận ra đó là bản của chính mình.
  up.forEach(x=>{ const k=key(x.c,x.id), L=SENT.get(k)||[]; const h=hash(x.r); if(!L.includes(h)) L.push(h); SENT.set(k,L.slice(-8)); });
  const lists={}; SETS.forEach(c=>{ lists[c]=(S[c]||[]).slice(); });
  return {patch:{up,del,sets,audit,logs,meta:{idn:S.meta.idn,counters:S.meta.counters}},js,lists,aud:audit.map(x=>x.id),log:logs.map(x=>x.id)};
}
function put(S,c,id,r){ if(MAPS.includes(c)&&!S[c]) S[c]={}; // giữ nguyên đối tượng đang được màn hình dùng
  if(MAPS.includes(c)){ if(r==null) delete S[c][id]; else S[c][id]=r; return; }
  if(!DOCS.includes(c)&&!Array.isArray(S[c])) S[c]=[];
  const L=listOf(S,c), o=L.find(x=>x.id===id);
  if(r==null){ if(o) L.splice(L.indexOf(o),1); return; }
  if(!o){ L.push(r); return; }
  Object.keys(o).forEach(k=>{ if(!(k in r)) delete o[k]; }); Object.assign(o,r);
}
const mark=(S,c,id)=>{ const k=key(c,id); const r=MAPS.includes(c)?(S[c]||{})[id]:listOf(S,c).find(x=>x.id===id); if(r===undefined) NOW.delete(k); else NOW.set(k,JSON.stringify(r)); };
function done(S,P,j){
  let again=false;
  P.patch.up.forEach(x=>{ const k=key(x.c,x.id); RAW.set(k,hash(x.r)); NOW.set(k,P.js.get(k)); SENT.delete(k); });
  P.patch.del.forEach(x=>{ const k=key(x.c,x.id); RAW.delete(k); NOW.delete(k); SENT.delete(k); });
  Object.assign(LIST,P.lists); P.aud.forEach(x=>AUD.add(x)); P.log.forEach(x=>LOG.add(x));
  (j.recs||[]).forEach(({c,id,r})=>{ if(!r) return; const k=key(c,id), sent=JSON.parse(P.js.get(k)||'null'), o=listOf(S,c).find(x=>x.id===id); RAW.set(k,hash(r));
    if(!sent||!o) return; const late=JSON.stringify(o)!==P.js.get(k);
    new Set([...Object.keys(sent),...Object.keys(r)]).forEach(f=>{ if(canon(sent[f])===canon(r[f])) return; const keep=late&&canon(o[f])!==canon(sent[f]); if(keep) return; if(r[f]===undefined) delete o[f]; else o[f]=r[f]; again=true; });
    const n={...sent}; Object.keys(r).forEach(f=>{ n[f]=r[f]; }); Object.keys(n).forEach(f=>{ if(!(f in r)) delete n[f]; }); NOW.set(k,late?JSON.stringify(n):JSON.stringify(o)); });
  if(Array.isArray(j.audit)&&j.audit.length){ const ids=new Set(j.audit.map(x=>x.id)); S.audit=j.audit.concat(S.audit.filter(x=>!ids.has(x.id))); j.audit.forEach(x=>AUD.add(x.id)); }
  if(again){ rebuildAll(S); }
  if((j.renamed||[]).length){ if(typeof ED!=='undefined'&&ED&&ED.doc&&!ED.isNew){ const n=j.renamed.find(x=>x.id===ED.doc.id); if(n&&n.c===ED.kind) ED.doc.no=n.to; }
    toast(j.renamed.map(x=>'Số '+x.from+' vừa có người dùng, đã đổi thành '+x.to).join('. ')); if(canDraw()) render(); }
}
const canDraw=()=>{ const a=document.activeElement; return !UI.modal&&!(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); };
/* Bản ghi người khác vừa sửa trước: lấy bản của họ, phần còn lại của mình vẫn lưu. */
function take(S,list){
  const names=[];
  list.forEach(({c,id,now})=>{ const old=MAPS.includes(c)?null:listOf(S,c).find(x=>x.id===id), k=key(c,id); names.push((now&&(now.no||now.code||now.name))||(old&&(old.no||old.code||old.name))||id);
    put(S,c,id,now==null?null:JSON.parse(JSON.stringify(now))); if(now==null) RAW.delete(k); else RAW.set(k,hash(now)); SENT.delete(k); mark(S,c,id); });
  S.audit=S.audit.filter(x=>AUD.has(x.id)||!names.includes(x.doc)); // nhật ký của phần không được lưu
  rebuildAll(S); if(typeof ED!=='undefined'&&ED&&ED.doc&&!ED.isNew&&list.some(x=>x.id===ED.doc.id)) ED=null;
  openModal({title:'Có người vừa sửa trước bạn',html:'<p><b>'+names.map(esc).join(', ')+'</b> vừa được người khác lưu. Hệ thống giữ bản của họ và đang hiện bản đó.</p><p>Phần bạn vừa sửa trên các mục này chưa được lưu, hãy kiểm tra rồi nhập lại nếu cần. Các phần khác của bạn vẫn được lưu bình thường.</p>',actions:[{label:'Đã hiểu',cls:'p',fn:closeModal}]});
  render();
}
return {base,settle,diff,done,take,hash,canon};
})();
