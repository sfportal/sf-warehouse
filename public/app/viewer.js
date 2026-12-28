/* Xem ảnh, PDF ngay trên trang (không mở tab mới).
 * Tệp được tải bằng phiên đăng nhập rồi giữ trong bộ nhớ của tab; địa chỉ hiện trên trang là blob: nên chép ra ngoài không mở được.
 * FV.img(tệp): thẻ ảnh thu nhỏ · FV.open(danh sách, vị trí): mở khung xem · FV.save(tệp): tải về máy.
 * Mỗi tệp: {id và/hoặc url | file, name, mime, note}; tệp đính kèm chỉ có id thì xin link mã hóa lúc mở. */
(function(){
const MAX_KEEP=60, PDFJS='/app/kyso/vendor/';
const blobs=new Map(), wait=[]; let running=0;
const isImg=f=>/^image\//.test(f.mime||'');
const keyOf=f=>f.id?'f'+f.id:f.url; // theo số tệp để tải lại danh sách (link mới) không phải tải lại ảnh
const drop=u=>{ const b=blobs.get(u); if(b&&b.src) URL.revokeObjectURL(b.src); blobs.delete(u); };
function pump(){ while(running<4&&wait.length){ running++; wait.shift()().finally(()=>{ running--; pump(); }); } }
async function linkOf(id){ const r=await fetch('/api/files?link='+id,{credentials:'same-origin'}); if(!r.ok) throw bad(r); return (await r.json()).url; }
const bad=r=>new Error(r.status===401?'Phiên đăng nhập đã hết. Hãy đăng nhập lại.':r.status===404?'Không mở được tệp. Hãy tải lại trang rồi thử lại.':'Không tải được tệp ('+r.status+').');
function get(f){
  if(f.file) return Promise.resolve(f.file);
  const url=keyOf(f), c=blobs.get(url); if(c){ blobs.delete(url); blobs.set(url,c); return c.p; }
  const e={}; blobs.set(url,e);
  e.p=new Promise((ok,no)=>{ wait.push(async()=>{ try{
    const r=await fetch(f.url||await linkOf(f.id),{credentials:'same-origin'}); if(!r.ok) throw bad(r);
    e.blob=await r.blob(); ok(e.blob); }catch(x){ blobs.delete(url); no(x); } }); pump(); });
  for(const u of blobs.keys()){ if(blobs.size<=MAX_KEEP) break; if(u!==url&&blobs.get(u).blob) drop(u); }
  return e.p;
}
const srcOf=url=>{ const e=blobs.get(url); if(!e||!e.blob) return ''; return e.src=e.src||URL.createObjectURL(e.blob); };
function img(f){
  const url=keyOf(f), s=srcOf(url);
  if(!s) get(f).then(()=>{ const v=srcOf(url); document.querySelectorAll('img[data-fv]').forEach(i=>{ if(i.dataset.fv===url) i.src=v; }); }).catch(()=>{ document.querySelectorAll('img[data-fv]').forEach(i=>{ if(i.dataset.fv===url) i.alt='Không tải được'; }); });
  return '<img data-fv="'+esc(url)+'"'+(s?' src="'+s+'"':'')+' alt="'+esc(f.name)+'">';
}
function save(f,b){ const a=document.createElement('a'), u=URL.createObjectURL(b); a.href=u; a.download=f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(u),4000); }

let V=null;
const q=s=>V.el.querySelector(s);
function close(){ if(!V) return; const v=V; V=null; if(v.io) v.io.disconnect(); if(v.task) v.task.destroy(); v.el.remove(); document.body.classList.remove('fv-on'); if(v.back&&v.back.isConnected) v.back.focus(); }
function open(list,i){
  close(); if(!list.length) return;
  const el=document.createElement('div'); el.className='fv'; el.setAttribute('role','dialog'); el.setAttribute('aria-modal','true'); el.setAttribute('aria-label','Xem tệp');
  const b=(k,ic,t)=>'<button type="button" class="fv-b" data-fvk="'+k+'" title="'+t+'" aria-label="'+t+'">'+ic+'</button>';
  el.innerHTML='<div class="fv-h"><div class="fv-t"><b></b><small></small></div><div class="fv-a">'+b('out','−','Thu nhỏ')+'<span class="fv-z" aria-live="polite"></span>'+b('in','+','Phóng to')+b('rot',ico('refresh'),'Xoay ảnh')+b('dl',ico('dl'),'Tải về máy')+b('x',ico('x'),'Đóng')+'</div></div>'
    +'<div class="fv-m" tabindex="0"></div>'+b('prev',ico('back'),'Tệp trước')+b('next',ico('back'),'Tệp sau');
  V={el,list,i:Math.max(0,i),z:1,rot:0,n:0,back:document.activeElement};
  el.addEventListener('click',e=>{ const t=e.target.closest('[data-fvk]'); if(t) act(t.dataset.fvk); else if(e.target.classList.contains('fv-m')) close(); });
  document.body.appendChild(el); document.body.classList.add('fv-on'); show(); q('[data-fvk="x"]').focus();
}
function act(k){
  if(k==='x') return close();
  if(k==='prev'||k==='next'){ const j=V.i+(k==='next'?1:-1); if(V.list[j]){ V.i=j; show(); } return; }
  if(k==='rot'){ V.rot=(V.rot+1)%4; draw(); return; }
  if(k==='in'||k==='out'){ V.z=Math.min(5,Math.max(.5,+(V.z*(k==='in'?1.25:.8)).toFixed(3))); size(); return; }
  if(k==='dl'){ if(V.blob) save(V.list[V.i],V.blob); }
}
async function show(){
  const me=V, f=V.list[V.i], n=++V.n, m=q('.fv-m'), live=()=>V===me&&me.n===n;
  if(V.task){ V.task.destroy(); V.task=null; } if(V.io){ V.io.disconnect(); V.io=null; }
  V.z=1; V.rot=0; V.pic=null; V.blob=null;
  q('.fv-t b').textContent=f.name; q('.fv-t small').textContent=[V.list.length>1?(V.i+1)+' / '+V.list.length:'',f.note].filter(Boolean).join(' · ');
  q('[data-fvk="prev"]').hidden=!V.i; q('[data-fvk="next"]').hidden=V.i>=V.list.length-1; q('[data-fvk="rot"]').hidden=!isImg(f);
  m.innerHTML='<p class="fv-s">Đang tải…</p>'; size();
  try{
    const blob=await get(f); if(!live()) return; V.blob=blob;
    if(isImg(f)){ const p=await createImageBitmap(blob); if(!live()) return; V.pic=p; draw(); }
    else await pdf(blob,m,live);
  }catch(e){ if(live()) m.innerHTML='<p class="fv-s">'+esc(e.message||'Không mở được tệp.')+'</p>'; }
}
function draw(){
  const p=V.pic; if(!p) return; const c=document.createElement('canvas'), side=V.rot%2;
  c.width=side?p.height:p.width; c.height=side?p.width:p.height; c.setAttribute('role','img'); c.setAttribute('aria-label',V.list[V.i].name);
  const g=c.getContext('2d'); g.translate(c.width/2,c.height/2); g.rotate(V.rot*Math.PI/2); g.drawImage(p,-p.width/2,-p.height/2);
  q('.fv-m').replaceChildren(c); size();
}
async function pdf(blob,m,live){
  const lib=await import(PDFJS+'pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc=PDFJS+'pdf.worker.min.mjs';
  const data=new Uint8Array(await blob.arrayBuffer()); if(!live()) return;
  const task=V.task=lib.getDocument({data,wasmUrl:PDFJS+'wasm/',iccUrl:PDFJS+'iccs/'}), doc=await task.promise; if(!live()) return;
  m.replaceChildren();
  // Chỉ vẽ trang ở gần chỗ đang xem, cuộn qua xa thì trả bộ nhớ: hợp đồng dài vẫn mở được trên điện thoại
  const io=V.io=new IntersectionObserver(es=>es.forEach(e=>{ const c=e.target; c.near=e.isIntersecting; if(c.near) paint(c); else if(c.job){ c.job.cancel(); c.job=null; c.width=c.height=0; } }),{root:m,rootMargin:'100% 0px'});
  const paint=c=>{ if(c.job) return; c.width=c.vp.width; c.height=c.vp.height; c.job=c.pg.render({canvasContext:c.getContext('2d'),viewport:c.vp}); c.job.promise.catch(()=>{}); };
  for(let i=1;i<=doc.numPages;i++){
    const pg=await doc.getPage(i); if(!live()) return;
    const v=pg.getViewport({scale:1600/pg.getViewport({scale:1}).width}), c=document.createElement('canvas'); c.pg=pg; c.vp=v; c.width=c.height=0; c.style.aspectRatio=v.width+'/'+v.height; c.className='fv-pg'; c.setAttribute('role','img'); c.setAttribute('aria-label','Trang '+i+' / '+doc.numPages);
    m.appendChild(c); size(); io.observe(c);
  }
}
// 100% = vừa khung (ảnh vừa cả hai chiều, PDF vừa bề ngang)
function size(){
  const m=q('.fv-m'), W=m.clientWidth-32, H=m.clientHeight-32; q('.fv-z').textContent=Math.round(V.z*100)+'%';
  m.querySelectorAll('canvas').forEach(c=>{ const fit=c.classList.contains('fv-pg')?Math.min(W,900):Math.min(W,c.width,H*c.width/c.height); c.style.width=Math.round(fit*V.z)+'px'; });
}
document.addEventListener('keydown',e=>{ if(!V) return;
  const k={Escape:'x',ArrowLeft:'prev',ArrowRight:'next','+':'in','=':'in','-':'out'}[e.key];
  if(k&&!e.ctrlKey&&!e.metaKey){ e.preventDefault(); e.stopPropagation(); act(k); return; }
  if(e.key==='Tab'){ const L=[...V.el.querySelectorAll('button:not([hidden]),.fv-m')], i=L.indexOf(document.activeElement); e.preventDefault(); e.stopPropagation(); L[(i+(e.shiftKey?-1:1)+L.length)%L.length].focus(); }
},true);
window.addEventListener('resize',()=>{ if(V) size(); });
window.addEventListener('hashchange',close);
window.FV={img,open,link:linkOf,save:f=>get(f).then(b=>save(f,b))};
})();
