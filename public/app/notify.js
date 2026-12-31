/* Thông báo và cập nhật realtime.
 * - Vài giây hỏi máy chủ một lần (/api/notify): có thông báo mới thì hiện thẻ nổi góc phải, chuông có số chưa đọc,
 *   tab đang ẩn thì hiện thông báo của hệ điều hành (nếu người dùng cho phép; máy đã bật thông báo đẩy thì để push.js lo).
 * - Dữ liệu trên máy chủ đổi (người khác vừa lưu) thì tự tải lại và vẽ lại màn hình, trừ khi đang nhập dở.
 * Quản lý, kế toán dùng laptop thấy ngay phiếu nhân viên hiện trường vừa quét và gửi về. */
(function(){
'use strict';
IC.bell='M6 8a6 6 0 1112 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 003.4 0';
const KIND_IC={receipts:'in',outbounds:'out',returns:'log',disposals:'trash',adjustments:'log',openings:'in',costs:'coin',productions:'factory',counts:'check',payments:'coin',digest:'chart'};
const EV={created:['Mới','#2563eb'],submitted:['Chờ duyệt','#d97706'],approved:['Đã duyệt','#059669'],posted:['Đã ghi sổ','#059669'],returned:['Trả về','#dc2626'],reversed:['Hủy, đảo','#dc2626'],delivered:['Đã giao','#0e7490'],prodnew:['Mở mẻ','#7c3aed'],prodstep:['Sản xuất','#7c3aed'],prodlog:['Nhật ký','#7c3aed'],proddone:['Hoàn tất','#059669'],received:['Thu','#059669'],paid:['Chi','#b45309'],digest:['Tổng hợp','#1d4ed8']};
const FAST=4000, SLOW=30000;
let items=[], last=0, timer=0, busy=false, started=false, panel=null;
const key=()=>'sf.notif.seen.'+((typeof TENANT!=='undefined'&&TENANT&&TENANT.code)||'')+'.'+((me()||{}).id||'');
const seen=()=>+(localStorage.getItem(key())||0);
const unread=()=>items.filter(n=>n.id>seen()).length;
const ago=iso=>{ const s=Math.max(0,(Date.now()-Date.parse(iso))/1000); if(s<50) return 'vừa xong'; if(s<3600) return Math.round(s/60)+' phút trước'; if(s<86400) return Math.round(s/3600)+' giờ trước'; return new Date(iso).toLocaleDateString('vi-VN'); };

function css(){ if(document.getElementById('nt-css')) return; const st=document.createElement('style'); st.id='nt-css'; st.textContent=
  '.nt-bell{position:relative;display:inline-flex;align-items:center;justify-content:center;border:1px solid var(--line,#ccd);border-radius:9px;background:var(--surface,#fff);color:inherit;cursor:pointer}'
  +'.nt-bell svg{width:19px;height:19px}.nt-bell.ring svg{animation:ntring .9s ease-in-out 2}@keyframes ntring{0%,100%{transform:rotate(0)}20%{transform:rotate(14deg)}40%{transform:rotate(-12deg)}60%{transform:rotate(8deg)}80%{transform:rotate(-5deg)}}'
  +'.nt-badge{position:absolute;top:-6px;right:-6px;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#e11d48;color:#fff;font-size:11px;font-weight:700;line-height:18px;text-align:center;box-shadow:0 0 0 2px var(--surface,#fff)}'
  +'.nt-panel{position:fixed;z-index:900;top:56px;right:12px;width:min(400px,calc(100vw - 24px));max-height:min(560px,calc(100vh - 80px));display:flex;flex-direction:column;background:var(--surface,#fff);color:var(--text,#1b2430);border:1px solid var(--line,#dde);border-radius:14px;box-shadow:0 18px 50px rgba(15,23,42,.22);overflow:hidden}'
  +'.nt-ph{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--line,#eee)}.nt-ph b{flex:1;font-size:15px}.nt-ph button{border:0;background:none;color:var(--accent,#4f46e5);cursor:pointer;font:inherit;font-size:13px}'
  +'.nt-list{overflow:auto}.nt-empty{padding:28px 16px;text-align:center;color:var(--muted,#667)}'
  +'.nt-it{display:flex;gap:10px;width:100%;text-align:left;border:0;border-bottom:1px solid var(--line,#f0f0f0);background:none;color:inherit;padding:11px 14px;cursor:pointer;font:inherit}.nt-it:hover{background:var(--surface-2,#f6f7fb)}'
  +'.nt-it.new{background:rgba(79,70,229,.06)}.nt-it i{flex:0 0 34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#fff}.nt-it i svg{width:18px;height:18px}'
  +'.nt-it span{flex:1;min-width:0}.nt-it b{display:block;font-size:13.5px;font-weight:600;line-height:1.35}.nt-it small{display:block;font-size:12.5px;color:var(--muted,#667);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.nt-it em{font-style:normal;font-size:11.5px;color:var(--muted,#889)}'
  +'.nt-tag{display:inline-block;font-size:10.5px;font-weight:700;padding:1px 6px;border-radius:6px;margin-right:6px;color:#fff;vertical-align:1px}'
  +'.nt-stack{position:fixed;z-index:950;top:64px;right:14px;display:flex;flex-direction:column;gap:10px;width:min(380px,calc(100vw - 28px));pointer-events:none}'
  +'.nt-card{pointer-events:auto;display:flex;gap:10px;align-items:flex-start;background:var(--surface,#fff);color:var(--text,#1b2430);border:1px solid var(--line,#dde);border-left:4px solid #4f46e5;border-radius:12px;padding:12px 12px 12px 12px;box-shadow:0 14px 40px rgba(15,23,42,.2);cursor:pointer;transform:translateX(120%);opacity:0;transition:transform .45s cubic-bezier(.2,.9,.3,1.1),opacity .3s}'
  +'.nt-card.in{transform:none;opacity:1}.nt-card i{flex:0 0 34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#fff}.nt-card i svg{width:18px;height:18px}'
  +'.nt-card span{flex:1;min-width:0}.nt-card b{display:block;font-size:14px;line-height:1.35}.nt-card small{display:block;font-size:12.5px;color:var(--muted,#667);margin-top:3px}.nt-card u{display:inline-block;margin-top:6px;text-decoration:none;font-size:12.5px;font-weight:600;color:var(--accent,#4f46e5)}'
  +'.nt-card .x{border:0;background:none;color:var(--muted,#889);cursor:pointer;font-size:16px;line-height:1;padding:2px}'
  +'.nt-live{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;color:#059669;font-weight:600}.nt-live:before{content:"";width:7px;height:7px;border-radius:50%;background:#10b981;box-shadow:0 0 0 0 rgba(16,185,129,.6);animation:ntpulse 1.8s infinite}@keyframes ntpulse{70%{box-shadow:0 0 0 7px rgba(16,185,129,0)}100%{box-shadow:0 0 0 0 rgba(16,185,129,0)}}';
  document.head.appendChild(st); }

const color=n=>(EV[n.event]||['','#4f46e5'])[1];
const tag=n=>EV[n.event]?'<span class="nt-tag" style="background:'+EV[n.event][1]+'">'+EV[n.event][0]+'</span>':'';
function itemHtml(n,isNew){ return '<button class="nt-it'+(isNew?' new':'')+'" data-nt="'+n.id+'"><i style="background:'+color(n)+'">'+ico(KIND_IC[n.doc_kind]||'bell')+'</i><span><b>'+tag(n)+esc(n.title)+'</b>'+(n.body?'<small>'+esc(n.body)+'</small>':'')+'<em>'+esc(ago(n.at))+'</em></span></button>'; }

/* ---- Chuông trên thanh trên ---- */
const bellHtml=()=>{ const u=unread(); return '<button class="nt-bell" type="button" data-act="ntOpen" title="Thông báo" aria-label="Thông báo'+(u?' ('+u+' chưa đọc)':'')+'">'+ico('bell')+(u?'<span class="nt-badge">'+(u>99?'99+':u)+'</span>':'')+'</button>'; };
TOPBAR.bell=bellHtml;
function refreshBell(ring){ document.querySelectorAll('.nt-bell').forEach(b=>{ const tmp=document.createElement('div'); tmp.innerHTML=bellHtml(); const nb=tmp.firstChild; if(ring) nb.classList.add('ring'); b.replaceWith(nb); }); }

function openPanel(){ css(); if(panel){ closePanel(); return; } if(stack) stack.textContent='';
  panel=document.createElement('div'); panel.className='nt-panel'; panel.setAttribute('role','dialog'); panel.setAttribute('aria-label','Thông báo');
  drawPanel(); document.body.appendChild(panel);
  setTimeout(()=>document.addEventListener('mousedown',outside,true),0);
}
function drawPanel(){ if(!panel) return; const sn=seen();
  panel.innerHTML='<div class="nt-ph"><b>Thông báo</b><span class="nt-live">Trực tiếp</span>'+(VIA_SUPER?'':'<button data-ntset="1">Thiết lập</button>')+(unread()?'<button data-ntall="1">Đánh dấu đã đọc</button>':'')+'</div>'
    +'<div class="nt-list">'+(items.length?items.map(n=>itemHtml(n,n.id>sn)).join(''):'<div class="nt-empty">Chưa có thông báo. Khi đồng nghiệp lập, gửi duyệt hay ghi sổ phiếu liên quan đến bạn, thông báo hiện ở đây ngay.</div>')+'</div>'
    +(window.SF_PUSH?SF_PUSH.foot():''); }
function closePanel(){ if(!panel) return; panel.remove(); panel=null; document.removeEventListener('mousedown',outside,true); }
function outside(e){ if(panel&&!panel.contains(e.target)&&!e.target.closest('.nt-bell')) closePanel(); }
function markAll(){ if(items.length) localStorage.setItem(key(),String(Math.max(seen(),items[0].id))); refreshBell(); drawPanel(); }
function openDoc(n){ closePanel(); if(n&&n.id>seen()&&n.id===(items[0]||{}).id) markAll();
  if(n&&['productions','counts','payments','digest','ketoan'].includes(n.doc_kind)){ if(['productions','counts'].includes(n.doc_kind)&&!(S[n.doc_kind]||[]).some(x=>x.id===n.doc_id)){ toast((n.doc_no||'Mục này')+' không còn trên hệ thống.',true); return; } go(SF_PUSH.route(n.doc_kind,n.doc_id).slice(2)); return; }
  if(n&&n.doc_kind&&n.doc_id){ const d=(S.docs[n.doc_kind]||[]).find(x=>x.id===n.doc_id); if(d){ ACT.goDoc({a:n.doc_kind,b:n.doc_id}); return; } toast('Phiếu '+(n.doc_no||'')+' không còn trên hệ thống.',true); } }
document.addEventListener('click',e=>{ const t=e.target.closest('[data-nt],[data-ntall],[data-ntset]'); if(!t) return; e.preventDefault();
  if(t.dataset.ntset){ closePanel(); go('nhac'); return; }
  if(t.dataset.ntall){ markAll(); return; }
  const n=items.find(x=>String(x.id)===t.dataset.nt); if(n&&n.id>seen()){ /* đọc riêng mục này: coi các mục cũ hơn là đã đọc */ } openDoc(n); });
ACT.ntOpen=()=>openPanel();

/* ---- Thẻ nổi khi có thông báo mới ---- */
let stack=null;
function pop(n){ css(); if(!stack){ stack=document.createElement('div'); stack.className='nt-stack'; stack.setAttribute('aria-live','polite'); document.body.appendChild(stack); }
  const c=document.createElement('div'); c.className='nt-card'; c.style.borderLeftColor=color(n);
  c.innerHTML='<i style="background:'+color(n)+'">'+ico(KIND_IC[n.doc_kind]||'bell')+'</i><span><b>'+tag(n)+esc(n.title)+'</b>'+(n.body?'<small>'+esc(n.body)+'</small>':'')+(n.doc_id?'<u>'+(n.doc_kind==='digest'?'Xem chi tiết':'Mở phiếu')+' →</u>':'')+'</span><button class="x" aria-label="Đóng">✕</button>';
  c.addEventListener('click',e=>{ if(e.target.closest('.x')){ hide(); return; } hide(); openDoc(n); });
  stack.prepend(c); while(stack.children.length>(innerWidth<641?1:3)) stack.lastChild.remove(); // điện thoại: một thẻ, khỏi che màn hình đang làm
  requestAnimationFrame(()=>requestAnimationFrame(()=>c.classList.add('in')));
  let t=setTimeout(hide,9000); c.addEventListener('mouseenter',()=>clearTimeout(t)); c.addEventListener('mouseleave',()=>{ t=setTimeout(hide,4000); });
  function hide(){ clearTimeout(t); c.classList.remove('in'); setTimeout(()=>c.remove(),400); }
  chime();
  if(document.hidden&&!(window.SF_PUSH&&SF_PUSH.on())&&('Notification' in window)&&Notification.permission==='granted'){ try{ const o=new Notification(n.title,{body:n.body||'',tag:'sf-'+n.id,icon:'/assets/favicons/favicon-180.png'}); o.onclick=()=>{ window.focus(); openDoc(n); o.close(); }; }catch(_){} }
}
let actx=null;
function chime(){ try{ actx=actx||new (window.AudioContext||window.webkitAudioContext)(); if(actx.state==='suspended') return; const t=actx.currentTime;
  [[880,0],[1320,0.12]].forEach(([f,d])=>{ const o=actx.createOscillator(), g=actx.createGain(); o.type='sine'; o.frequency.value=f; g.gain.setValueAtTime(0.0001,t+d); g.gain.exponentialRampToValueAtTime(0.08,t+d+0.02); g.gain.exponentialRampToValueAtTime(0.0001,t+d+0.35); o.connect(g); g.connect(actx.destination); o.start(t+d); o.stop(t+d+0.4); }); }catch(_){} }
document.addEventListener('pointerdown',()=>{ try{ actx=actx||new (window.AudioContext||window.webkitAudioContext)(); if(actx.state==='suspended') actx.resume(); }catch(_){} },{once:true,capture:true});

/* ---- Hỏi máy chủ ---- */
function canReload(){
  if(SAVE_T||SAVE_BUSY||SAVE_BLOCKED||SAVE_ERR) return false;              // còn thay đổi của mình chưa lưu xong
  if(UI.modal) return false;                                    // đang mở hộp sửa
  if(window.SF_GUARD&&SF_GUARD.isDirty()) return false;          // đang nhập dở phiếu
  const a=document.activeElement; if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&a.closest('#app')) return false; // đang gõ
  if(document.querySelector('.scx-wrap')) return false;         // đang quét mã
  return true;
}
async function reloadState(){
  const n=SAVE_N, j=await fetchState();
  if(SAVE_N!==n||!canReload()) return; // trong lúc tải, người dùng đã sửa hoặc lưu: bỏ bản cũ này, lần hỏi sau tải lại
  const keepEd=ED&&ED.doc&&!ED.isNew?[ED.kind,ED.key]:null;
  useState(j);
  if(keepEd){ ED=null; } // mở lại phiếu theo dữ liệu mới
  render();
}
async function poll(){
  clearTimeout(timer); if(busy) return; busy=true;
  try{
    const r=await fetch('/api/notify?since='+last,{credentials:'same-origin',cache:'no-store'});
    if(r.ok){ const j=await r.json();
      const fresh=(j.items||[]).filter(n=>!items.some(x=>x.id===n.id));
      if(!started){ started=true; items=fresh.sort((a,b)=>b.id-a.id).slice(0,40); if(!localStorage.getItem(key())&&items.length) localStorage.setItem(key(),String(items[0].id)); refreshBell(); }
      else if(fresh.length){ items=fresh.concat(items).sort((a,b)=>b.id-a.id).slice(0,60); fresh.slice(0,3).reverse().forEach(pop); refreshBell(true); drawPanel(); }
      last=Math.max(last,+j.last||0);
      if(j.rev!=null&&API_REV!=null&&+j.rev>+API_REV&&canReload()){ try{ await reloadState(); }catch(e){ console.warn('reload',e); } }
    }
  }catch(_){}
  busy=false; timer=setTimeout(poll,document.hidden?SLOW:FAST);
}
document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&API_READY){ clearTimeout(timer); timer=setTimeout(poll,300); } });
(function wait(){ if(typeof API_READY!=='undefined'&&API_READY){ css(); poll(); } else setTimeout(wait,500); })();

window.SF_NOTIFY={poll,canReload,open:openPanel,items:()=>items};
})();
