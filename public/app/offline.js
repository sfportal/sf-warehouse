/* Mở trang hiện trường khi không có mạng (window.OFFL).
 * Giao diện do service worker giữ (sw.js). Dữ liệu là bản đã lọc theo vai trò mà máy chủ gửi lần gần nhất, bỏ thu chi và nhật ký, mã hóa rồi cất ở IndexedDB.
 * Khóa mã hóa nằm trong máy và không xuất ra được. Xóa cả khóa lẫn dữ liệu khi đăng xuất, hết phiên, đăng nhập tài khoản khác, quá 7 ngày không có mạng.
 * Đang dùng bản trên máy (OFF_AT khác 0) thì chỉ lập phiếu hiện trường (vào hàng chờ của fieldq.js), các thay đổi khác phải có mạng. */
let OFF_AT=0, DATA_AT=0; // giờ của dữ liệu đang xem; OFF_AT=0 khi vừa lấy từ máy chủ
(function(){
'use strict';
const DB='sf-may', KEEP=7*864e5, WAIT=3000, OUT='sf-dang-xuat', on=document.documentElement.dataset.app==='field';
const VER=(document.querySelector('meta[name="app-version"]')||{}).content||'';
let dead=false, timer=0, tries=0, busy=false;
function open(){ return new Promise((ok,no)=>{ const r=indexedDB.open(DB,1); r.onupgradeneeded=()=>r.result.createObjectStore('kv'); r.onsuccess=()=>{ r.result.onversionchange=()=>r.result.close(); ok(r.result); }; r.onerror=()=>no(r.error); r.onblocked=()=>no(new Error('blocked')); }); }
async function tx(mode,fn){ const db=await open(); try{ return await new Promise((ok,no)=>{ const t=db.transaction('kv',mode), q=fn(t.objectStore('kv')); t.oncomplete=()=>ok(q&&q.result); t.onerror=t.onabort=()=>no(t.error||new Error('idb')); }); } finally{ db.close(); } }
async function wipe(){ dead=true; try{ await tx('readwrite',s=>s.clear()); }catch(e){ console.warn(e); } }
async function keep(j){
  if(!on||dead||j.viaSuper||!(window.crypto&&crypto.subtle)) return;
  try{
    const x={account:j.account,tenant:j.tenant,rev:j.rev,scope:{...(j.scope||{}),pay:false},state:{...j.state,payments:[],bankMarks:{},taxBook:{},audit:[],recalcLogs:[]}};
    const text=new TextEncoder().encode(JSON.stringify(x)), key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']), iv=crypto.getRandomValues(new Uint8Array(12));
    const buf=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,text);
    if(!dead) await tx('readwrite',s=>s.put({key,iv,buf,at:Date.now()},'ban'));
  }catch(e){ console.warn('offline',e); }
}
async function load(){
  try{ const r=await tx('readonly',s=>s.get('ban')); if(!r) return null;
    if(Date.now()-r.at>KEEP||r.at>Date.now()+864e5){ await wipe(); dead=false; return null; }
    return {at:r.at,j:JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:r.iv},r.key,r.buf)))};
  }catch(e){ console.warn('offline',e); return null; }
}

/* ---- Đăng xuất: xóa bản trên máy; đang mất mạng thì đánh dấu để lần có mạng tới đóng phiên ở máy chủ ---- */
const post=()=>fetch('/api/auth/logout',{method:'POST',credentials:'same-origin',signal:AbortSignal.timeout?AbortSignal.timeout(15000):undefined}).then(r=>{ if(!r.ok) throw new Error('HTTP '+r.status); });
async function logout(){ API_READY=false; clearTimeout(timer); await wipe();
  try{ await post(); }catch(e){ try{ localStorage.setItem(OUT,'1'); }catch(_){} if(on){ bye(); return; } }
  toLogin(); }
const toLogin=()=>{ location.href=VIA_SUPER?'/super':on?'/login?next=/hien-truong':'/login'; };
function bye(){ showBootError('Đã đăng xuất và xóa dữ liệu trên máy này. Khi có mạng, bấm Thử lại để đăng nhập.'); }
async function pending(){ let p=null; try{ p=localStorage.getItem(OUT); }catch(e){} if(!p) return false; await wipe();
  try{ await post(); localStorage.removeItem(OUT); toLogin(); }catch(e){ bye(); }
  return true; }

/* ---- Khởi động: chờ máy chủ tối đa 3 giây, chưa có thì mở bằng bản trên máy rồi cập nhật sau ---- */
async function boot(){
  tries=0; dead=false;
  const net=fetchState().then(j=>({j}),e=>({e})), late=new Promise(ok=>setTimeout(ok,WAIT));
  let r=await Promise.race([net,late]);
  if(!r||r.e&&!r.e.refused&&!dead){ const c=await load(); if(c&&!dead){ useState(c.j); OFF_AT=DATA_AT=c.at; startApp(); if(r) again(); else { busy=true; net.then(x=>{ busy=false; x.j?apply(x.j):again(); }); } return; } }
  r=r||await net; if(r.e) throw r.e;
  useState(r.j); startApp(); shell();
}
const acct=j=>((j.tenant||{}).code||'')+'/'+((j.state||{}).currentUser||'');
const mine=()=>((TENANT||{}).code||'')+'/'+(S.currentUser||'');
function again(){ clearTimeout(timer); if(OFF_AT) timer=setTimeout(refresh,Math.min(60000,5000*2**tries++)); }
async function refresh(){ clearTimeout(timer); if(!OFF_AT||busy) return; busy=true; let j=null;
  try{ j=await fetchState(); }catch(e){} busy=false; if(j) apply(j); else again(); }
// Có dữ liệu mới: đổi khi người dùng không gõ, không mở hộp, không quét dở.
function apply(j){ if(acct(j)!==mine()){ wipe().then(()=>location.reload()); return; }
  if(window.SF_NOTIFY&&!SF_NOTIFY.canReload()){ setTimeout(()=>apply(j),1500); return; }
  useState(j); tries=0; render(); shell(); if(window.FDQ) FDQ.flush(); if(window.SF_NOTIFY) SF_NOTIFY.poll(); }
window.addEventListener('online',()=>{ tries=0; refresh(); });
document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&OFF_AT){ tries=0; refresh(); } });

/* ---- Nhờ service worker giữ giao diện; máy không có bộ đọc mã vạch sẵn (iPhone) thì giữ thêm bộ giải mã ---- */
async function shell(){ if(!on||!('serviceWorker' in navigator)) return;
  try{ await navigator.serviceWorker.register('/sw.js'); const reg=await navigator.serviceWorker.ready, zx=!('BarcodeDetector' in window);
    reg.active.postMessage({type:'sf-shell',extra:zx?'/app/vendor/zxing.js?v='+VER:''}); }catch(e){ console.warn('sw',e); } }

const when=t=>{ const d=new Date(t), p=n=>String(n).padStart(2,'0'), h=p(d.getHours())+':'+p(d.getMinutes()); return d.toDateString()===new Date().toDateString()?h+' hôm nay':h+' ngày '+p(d.getDate())+'/'+p(d.getMonth()+1); };
window.OFFL={on,boot,keep,wipe,logout,pending,when,
  bar:()=>OFF_AT?'<div class="fd-off" role="status"><b>Đang dùng dữ liệu trên máy</b><span>Cập nhật lúc '+when(OFF_AT)+'. Vẫn lập phiếu, chụp ảnh, quét mã được. Có mạng sẽ tự cập nhật và gửi.</span></div>':''};
})();
