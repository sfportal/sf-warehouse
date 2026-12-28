/* Hàng chờ gửi của màn hiện trường (window.FDQ).
 * Phiếu và ảnh nằm trong IndexedDB của máy tới khi máy chủ xác nhận đã nhận, nên mất mạng, tắt ứng dụng, tắt máy đều không mất.
 * Tự gửi lại khi có mạng, khi mở lại ứng dụng và theo nhịp giãn dần. Mỗi mục thuộc về một tài khoản, chỉ tài khoản đó gửi.
 *  mục 'doc'   : {uid, acct, type, flow, submit, doc, party, form, title, photos, at, state, err, id, no, kind}
 *  mục 'photo' : ảnh bổ sung cho phiếu đã có sẵn trên máy chủ {uid, acct, type, kind, id, title, photos, ...}
 *  state: wait (chờ gửi) · fix (máy chủ từ chối, cần người sửa) · login (hết phiên đăng nhập) */
(function(){
'use strict';
const DB='sf-hien-truong', WAITS=[4000,10000,20000,40000,60000];
let dbp=null, items=[], acct='', busy=false, timer=0, tries=0, again=false, sending='', loaded=false;
const subs=new Set(), uid=()=>crypto.randomUUID();
function open(){ return dbp||(dbp=new Promise((ok,no)=>{ const r=indexedDB.open(DB,1);
  r.onupgradeneeded=()=>{ r.result.createObjectStore('queue',{keyPath:'uid'}); r.result.createObjectStore('draft'); };
  r.onsuccess=()=>{ r.result.onversionchange=()=>{ r.result.close(); dbp=null; }; ok(r.result); }; r.onerror=()=>{ dbp=null; no(r.error); }; })); }
async function tx(store,mode,fn){ const db=await open(); return new Promise((ok,no)=>{ const t=db.transaction(store,mode); let q; try{ q=fn(t.objectStore(store)); }catch(e){ no(e); return; }
  t.oncomplete=()=>ok(q&&q.result); t.onerror=t.onabort=()=>no(t.error||new Error('Không ghi được vào bộ nhớ của máy.')); }); }
// Safari cũ không giữ được File trong IndexedDB, nên cất dữ liệu thô.
const pack=async p=>({pid:p.pid||uid(),cat:p.cat,name:p.file.name,type:p.file.type,buf:await p.file.arrayBuffer()});
const unpack=p=>new File([p.buf],p.name,{type:p.type});
const tell=()=>subs.forEach(f=>{ try{ f(); }catch(e){ console.error(e); } });
const put=it=>tx('queue','readwrite',s=>s.put(it)), drop=id=>tx('queue','readwrite',s=>s.delete(id));

async function init(a){ if(acct===a&&loaded) return; acct=a; loaded=false; const all=await tx('queue','readonly',s=>s.getAll()); items=(all||[]).filter(x=>x.acct===a).sort((x,y)=>x.at-y.at); loaded=true;
  items.forEach(x=>{ if(x.state==='login') x.state='wait'; }); tell(); if(items.length) flush(); }
async function add(it,photos){ const x=Object.assign({uid:uid(),acct,at:Date.now(),state:'wait',err:''},it,{photos:await Promise.all((photos||[]).map(pack))});
  await put(x); items.push(x); try{ if(navigator.storage&&navigator.storage.persist) navigator.storage.persist(); }catch(e){} tell(); tries=0; flush(); return x.uid; }
async function remove(id){ const x=items.find(z=>z.uid===id); if(!x||sending===id) return null; await drop(id); items=items.filter(z=>z.uid!==id); tell(); return x; }

class Stop extends Error{ constructor(state,msg){ super(msg); this.state=state; } } // state '' = lỗi tạm thời, thử lại
async function call(url,opt){ let r;
  opt={...opt,headers:{...(opt&&opt.headers),'X-SF-Acct':encodeURIComponent(acct)}}; // máy chủ từ chối nếu phiên đang là tài khoản khác
  try{ r=await fetch(url,Object.assign({credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout?AbortSignal.timeout(60000):undefined},opt)); }catch(e){ throw new Stop('','Chưa có mạng.'); }
  const j=await r.json().catch(()=>null);
  if(r.ok&&j) return j;
  const m=(j&&(j.message||j.error))||('Máy chủ trả mã '+r.status);
  if(r.status===401) throw new Stop('login','Hết phiên đăng nhập. Đăng nhập lại để gửi tiếp.');
  if(r.ok||r.status>=500||r.status===409||r.status===429||r.status===408) throw new Stop('',m);
  throw new Stop('fix',m); }
async function sendOne(x){
  if(x.type==='doc'&&!x.id){
    const j=await call('/api/field/submit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({uid:x.uid,flow:x.flow,submit:x.submit,quick:x.quick,edit:x.edit,base:x.base,doc:x.doc,party:x.party||undefined})});
    x.id=j.id; x.no=j.no; x.kind=j.kind; x.warn=j.warn||''; await put(x); tell(); }
  if(x.photos.length&&x.tried){ // lần trước có thể ảnh đã lên mà mất phản hồi: bỏ ảnh đã có trên máy chủ
    const j=await call('/api/files?kind='+encodeURIComponent(x.kind)+'&doc='+encodeURIComponent(x.id)); const have=new Set((j.files||[]).map(f=>f.name));
    const n=x.photos.length; x.photos=x.photos.filter(p=>!have.has(fname(p))); x.up=(x.up||0)+n-x.photos.length; await put(x); }
  while(x.photos.length){ const p=x.photos[0], fd=new FormData(); fd.append('kind',x.kind); fd.append('doc',x.id); fd.append('category',p.cat); fd.append('file',unpack(p),fname(p));
    if(!x.tried){ x.tried=true; await put(x); }
    await call('/api/files',{method:'POST',body:fd}); x.photos.shift(); x.up=(x.up||0)+1; await put(x); tell(); }
}
const fname=p=>{ const i=p.name.lastIndexOf('.'), a=(i>0?p.name.slice(0,i):p.name).replace(/[\\/\r\n]/g,'_').slice(0,80); return a+'-'+p.pid.slice(0,8)+(i>0?p.name.slice(i,i+6):''); };
async function flush(){
  clearTimeout(timer); if(busy){ again=true; return; } if(!loaded||!acct) return; busy=true; const mine=acct;
  // Khóa giữa các tab để hai tab không cùng gửi một phiếu.
  const run=async()=>{ let soon=false, done=0;
    for(const x of items.slice()){ if(x.state!=='wait'||acct!==mine) continue; sending=x.uid; tell();
      try{ if(!(await tx('queue','readonly',s=>s.get(x.uid)))){ items=items.filter(z=>z!==x); continue; } // tab khác đã gửi xong
        await sendOne(x); await drop(x.uid); items=items.filter(z=>z!==x); done++; last.set(x.uid,{id:x.id,no:x.no,kind:x.kind,up:x.up||0,warn:x.warn||''}); }
      catch(e){ x.err=e.message||String(e); x.state=e.state||'wait'; try{ await put(x); }catch(_){} if(x.state==='wait'){ soon=true; if(!(e instanceof Stop)) console.error(e); break; } if(x.state==='login') break; }
      finally{ sending=''; tell(); } }
    if(soon){ timer=setTimeout(flush,WAITS[Math.min(tries++,WAITS.length-1)]); } else tries=0;
    if(done&&window.FDQ.onsent) window.FDQ.onsent(done); };
  try{ if(navigator.locks) await navigator.locks.request('sf-hien-truong',run); else await run(); }
  catch(e){ console.error(e); timer=setTimeout(flush,WAITS[2]); }
  finally{ busy=false; if(again){ again=false; flush(); } }
}
const last=new Map();
window.addEventListener('online',()=>{ tries=0; flush(); });
document.addEventListener('visibilitychange',()=>{ if(!document.hidden) flush(); });

window.FDQ={init,add,remove,flush,list:()=>items,sent:id=>last.get(id)||null,sending:()=>sending,unpack,on:f=>subs.add(f),ready:()=>loaded,
  retry(id){ const x=items.find(z=>z.uid===id); if(x){ x.state='wait'; x.err=''; tries=0; tell(); flush(); } },
  // Ảnh của phiếu đang nhập dở, mỗi tài khoản một bản.
  async saveDraft(ph){ const a=acct, L=[]; for(const c of Object.keys(ph)) for(const p of ph[c]) L.push(await pack({pid:p.pid,cat:c,file:p.file})); if(L.length) await tx('draft','readwrite',s=>s.put(L,a)); else await tx('draft','readwrite',s=>s.delete(a)); },
  async loadDraft(){ return ((await tx('draft','readonly',s=>s.get(acct)))||[]).map(p=>({pid:p.pid,cat:p.cat,file:unpack(p)})); }};
})();
