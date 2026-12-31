/* Thông báo đẩy trên từng máy: cài ứng dụng lên màn hình chính, bật / tắt / gửi thử thông báo.
 * Máy đã bật nhận thông báo của máy chủ kể cả khi ứng dụng đang đóng hoặc điện thoại khóa màn hình (xem /sw.js).
 * Hiện ở 3 nơi: đầu màn Nhập liệu hiện trường, chân khung chuông, trang Thông báo (nhac.js). */
(function(){
'use strict';
const UA=navigator.userAgent;
const IOS=/iPad|iPhone|iPod/.test(UA)||(/Macintosh/.test(UA)&&navigator.maxTouchPoints>1);
const INAPP=/FBAN|FBAV|FB_IAB|Zalo|Instagram|; wv\)/i.test(UA);
const standalone=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const supported='serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const APP=(document.querySelector('meta[name="apple-mobile-web-app-title"]')||{}).content||'SF Kho'; // tên biểu tượng trên màn hình chính
const OFF='sf.push.off'; // người dùng tự tắt trên máy này: không tự bật lại
let reg=null, sub=null, busy=false, install=null, err='', was=false;

function css(){ if(document.getElementById('pu-css')) return; const st=document.createElement('style'); st.id='pu-css'; st.textContent=
  '.pu{display:block;font-size:13px;line-height:1.5;color:var(--text,#1b2430)}.pu b{display:block;font-size:14.5px}.pu p{margin:3px 0 0;color:var(--muted,#667)}.pu ol{margin:6px 0 0;padding-left:20px}.pu li{margin:3px 0}'
  +'.pu-a{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.pu .btn{min-height:40px}.pu .pu-err{color:var(--bad,#b5302a)}'
  +'.pu-on{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.pu-on span{flex:1;min-width:150px;font-weight:600;color:var(--ok,#0b7f57)}.pu-on .btn{min-height:34px}'
  +'.pu-card{margin:0 0 14px;padding:14px 16px;border:1px solid var(--line,#dde);border-radius:14px;background:var(--surface,#fff)}'
  +'.pu-foot{padding:12px 14px;border-top:1px solid var(--line,#eee)}.pu-card:empty,.pu-foot:empty{display:none}';
  document.head.appendChild(st); }

const btn=(a,l,p)=>'<button type="button" class="btn'+(p?' p':'')+'" data-push="'+a+'"'+(busy?' disabled':'')+'>'+l+'</button>';
function inner(){
  if(typeof VIA_SUPER!=='undefined'&&VIA_SUPER) return '';
  const e=err?'<p class="pu-err" role="alert">'+esc(err)+'</p>':'', wrap=h=>'<div class="pu">'+h+e+'</div>';
  if(on()) return wrap('<div class="pu-on"><span>Máy này đang nhận thông báo</span>'+btn('test','Gửi thử')+btn('off','Tắt')+'</div>'+(install?'<div class="pu-a">'+btn('install','Cài lên màn hình chính')+'</div>':''));
  const title='<b>Nhận thông báo trên máy này</b>';
  if(!supported){
    if(IOS&&INAPP) return wrap(title+'<p>Mở trang này bằng Safari để cài ứng dụng và nhận thông báo.</p>');
    if(IOS&&!standalone()) return wrap(title+'<p>iPhone, iPad cần cài ứng dụng lên màn hình chính trước (iOS 16.4 trở lên):</p><ol><li>Bấm nút Chia sẻ của Safari.</li><li>Chọn "Thêm vào MH chính", bấm Thêm.</li><li>Mở '+APP+' từ màn hình chính, đăng nhập lại, bấm "Bật thông báo".</li></ol>');
    if(IOS) return wrap(title+'<p>Máy cần iOS 16.4 trở lên. Vào Cài đặt → Cài đặt chung → Cập nhật phần mềm.</p>');
    return wrap(title+'<p>Trình duyệt này không nhận được thông báo. Mở trang bằng Chrome.</p>');
  }
  if(Notification.permission==='denied') return wrap(title+'<p>Thông báo đang bị chặn. '+(IOS?'Vào Cài đặt → Thông báo → '+APP+', bật Cho phép thông báo.':'Bấm biểu tượng bên trái địa chỉ trang (hoặc giữ biểu tượng ứng dụng → Thông tin ứng dụng) → Thông báo → Cho phép.')+' Sau đó mở lại ứng dụng.</p>');
  return wrap(title+'<p>Báo ngay khi nhân viên lập phiếu, giao hàng, gửi duyệt hoặc phiếu của bạn được xử lý, kể cả khi khóa màn hình.</p><div class="pu-a">'+btn('on',busy?'Đang bật…':'Bật thông báo',1)+(install?btn('install','Cài lên màn hình chính'):'')+'</div>');
}
const box=cls=>{ css(); return '<div class="'+cls+'" data-pushbox>'+inner()+'</div>'; };
const redraw=()=>{ document.querySelectorAll('[data-pushbox]').forEach(x=>{ x.innerHTML=inner(); }); const k=on(); if(k!==was){ was=k; document.dispatchEvent(new Event('sf-push-change')); } };
const on=()=>!!sub&&Notification.permission==='granted';

async function call(a,body){
  const r=await fetch('/api/push/'+a,body?{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{credentials:'same-origin',cache:'no-store'});
  const j=await r.json().catch(()=>({})); if(!r.ok) throw new Error(j.message||'Lỗi '+r.status); return j;
}
const b64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
async function enroll(){
  reg=reg||await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready;
  const {key}=await call('key');
  let s=await reg.pushManager.getSubscription();
  if(s&&s.options&&s.options.applicationServerKey&&b64(s.options.applicationServerKey)!==key){ await s.unsubscribe(); s=null; } // khóa máy chủ đã đổi
  s=s||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
  await call('subscribe',s.toJSON()); sub=s; localStorage.removeItem(OFF);
}
async function run(fn){ if(busy) return; busy=true; err=''; redraw(); try{ await fn(); }catch(e){ err=(e&&e.message)||String(e); } busy=false; redraw(); }
const DO={
  on(){ const ask=Notification.requestPermission(); // gọi ngay trong lần bấm, iPhone mới cho hỏi quyền
    run(async()=>{ if(await ask!=='granted') return; await enroll(); toast('Đã bật thông báo trên máy này'); }); },
  off(){ run(async()=>{ const s=sub; localStorage.setItem(OFF,'1'); sub=null; if(s){ await call('unsubscribe',{endpoint:s.endpoint}).catch(()=>{}); await s.unsubscribe(); } toast('Đã tắt thông báo trên máy này'); }); },
  test(){ run(async()=>{ await call('test',{endpoint:sub.endpoint}); toast('Đã gửi, thông báo sẽ hiện sau vài giây'); }); },
  install(){ const p=install; install=null; if(p) p.prompt(); redraw(); },
};
document.addEventListener('click',e=>{ const t=e.target.closest('[data-push]'); if(!t||t.disabled) return; e.preventDefault(); DO[t.dataset.push](); });
window.addEventListener('beforeinstallprompt',e=>{ e.preventDefault(); install=e; redraw(); });
window.addEventListener('appinstalled',()=>{ install=null; redraw(); });

/* ---- Bấm vào thông báo → mở phiếu ---- */
// Tin không phải phiếu kho mở trang riêng.
function route(k,id){ return '#/'+(k==='productions'?'prod/'+id:k==='counts'?'count/'+id:k==='payments'?'debt/payments':k==='digest'?'nhac/today':k==='nhac'?'nhac':k==='ketoan'?id.replace(/\./g,'/'):'doc/'+k+'/'+id); }
function target(url){ const m=/^([a-z]+)\/([\w.-]+)$/.exec(new URL(url,location.origin).searchParams.get('open')||''); return m?route(m[1],m[2]):''; }
const first=target(location.href); if(first) history.replaceState(null,'','/'+first); // mở từ trạng thái đóng: đổi địa chỉ trước khi ứng dụng khởi động
if('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message',async e=>{
  if(!e.data||e.data.type!=='sf-open') return; const h=target(e.data.url); if(!h) return;
  if(window.SF_NOTIFY) await SF_NOTIFY.poll(); // lấy phiếu mới nhất trước khi mở
  location.hash=h; });

/* ---- Khởi động: đăng ký lại với máy chủ mỗi lần mở (sau khi đăng nhập lại, đổi mật khẩu, đổi người dùng máy) ---- */
(function wait(){
  if(typeof API_READY==='undefined'||!API_READY){ setTimeout(wait,500); return; }
  if(!supported||VIA_SUPER) return;
  if(Notification.permission==='granted'&&!localStorage.getItem(OFF)) run(enroll); else navigator.serviceWorker.register('/sw.js').then(r=>{ reg=r; }).catch(()=>{});
})();

window.SF_PUSH={on,route,box:()=>box('pu-in'),state:()=>({supported,ios:IOS,standalone:standalone(),perm:supported?Notification.permission:'',on:on(),endpoint:sub?sub.endpoint:''}),card:()=>box('pu-card'),foot:()=>box('pu-foot')};
})();
