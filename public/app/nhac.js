/* Trang Thông báo: chọn loại tin, giờ yên lặng, bản tổng hợp cuối ngày, kiểm tra máy có nhận được tin không.
 * Mở từ thẻ trên Tổng quan, chân khung chuông hoặc menu tài khoản. Thiết lập theo tài khoản, lưu ngay khi bấm (máy chủ: _lib/prefs.js). */
(function(){
'use strict';
let D=null, G=null, T=null, CK=null, msg={}, saving=0, seen='';
const at=k=>ROUTE[0]==='nhac'&&(ROUTE[1]||'')===(k||'');
const HR=h=>String(h).padStart(2,'0')+':00';
async function call(a,body){ const r=await fetch('/api/push/'+a,body?{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{credentials:'same-origin',cache:'no-store'}); const j=await r.json().catch(()=>({})); if(!r.ok) throw new Error(j.message||'Lỗi '+r.status); return j; }
const LOAD={ // tải một lần, xong thì vẽ lại đúng chỗ đang xem
  D:()=>call('settings').then(j=>{ D=j; }), G:()=>call('digest').then(j=>{ G=j; }), T:()=>call('team').then(j=>{ T=j.people; }) };
const busy={};
function need(k){ if(busy[k]||msg[k]||VIA_SUPER) return; busy[k]=1; LOAD[k]().catch(e=>{ msg[k]=e.message||'Không tải được.'; }).finally(()=>{ busy[k]=0; redraw(); }); }
function redraw(){ if(ROUTE[0]==='nhac'){ if(!UI.modal) render(); return; } const b=document.querySelector('[data-nhbar]'); if(b) b.innerHTML=barIn(); }
const wait=k=>msg[k]?'<div class="alert bad">'+esc(msg[k])+' <button class="btn sm" data-act="nhRetry" data-a="'+k+'">Thử lại</button></div>':'<p class="hint" style="padding:14px 0">Đang tải…</p>';

function css(){ if(document.getElementById('nh-css')) return; const st=document.createElement('style'); st.id='nh-css'; st.textContent=
  '.nh{max-width:760px}.nh .panel{padding:16px 18px;margin-bottom:14px}.nh h2{font-size:16px;margin:0}.nh h2+.hint,.nh .nh-h+.hint{margin:8px 0 10px}.nh-h{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.nh-h h2{flex:1;min-width:150px}'
  +'.nh-r{display:flex;gap:14px;align-items:flex-start;padding:13px 0;border-top:1px solid var(--line-2,#eee)}.nh-r>div{flex:1;min-width:0}.nh-r b{font-weight:600}.nh-r p{margin:2px 0 0;font-size:13px;line-height:1.5;color:var(--muted)}.nh-r .lnk{font-size:13px;margin-top:4px;min-height:28px}'
  +'.nh-sw{flex:none;position:relative;width:50px;height:30px;border:0;border-radius:15px;background:#8b95a5;cursor:pointer;padding:0;transition:background .15s}.nh-sw:after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;transition:transform .15s}.nh-sw[aria-checked=true]{background:var(--ok,#0b7f57)}.nh-sw[aria-checked=true]:after{transform:translateX(20px)}.nh-sw:focus-visible{outline:3px solid var(--blue,#2563eb);outline-offset:2px}'
  +'.nh-t{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:10px;font-size:14px}.nh-t select{min-height:42px;width:auto;min-width:92px}.nh-t .btn{min-height:42px}'
  +'.nh-c{display:flex;gap:10px;padding:10px 0;border-top:1px solid var(--line-2,#eee)}.nh-c i{flex:0 0 24px;height:24px;border-radius:50%;display:grid;place-items:center;font-style:normal;font-weight:700;font-size:13px;color:#fff;background:#8b95a5}.nh-c.ok i{background:var(--ok,#0b7f57)}.nh-c.warn i{background:#b45309}.nh-c.bad i{background:#c0322b}.nh-c b{font-weight:600}.nh-c p{margin:2px 0 0;font-size:13px;color:var(--muted);line-height:1.5}'
  +'.nh-g{display:flex;gap:10px;justify-content:space-between;align-items:center;width:100%;min-height:48px;padding:10px 0;border:0;border-top:1px solid var(--line-2,#eee);background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}.nh-g span{flex:1;min-width:0}.nh-g b{display:block;font-weight:600}.nh-g small{display:block;font-size:13.5px;color:var(--muted);margin-top:2px}.nh-g.bad small{color:var(--bad,#b5302a);font-weight:600}.nh-g em{flex:none;font-style:normal;font-size:20px;color:var(--muted)}'
  +'.nh-bar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:0 0 14px;padding:10px 14px;border:1px solid var(--line);border-radius:12px;background:var(--surface)}.nh-bar:empty{display:none}.nh-bar>span{flex:1 1 220px;min-width:0;font-size:13.5px;line-height:1.45}.nh-bar b{display:block;font-size:14px}.nh-bar .btn{min-height:40px}.nh-bar>div{display:flex;gap:8px;flex-wrap:wrap}@media (max-width:640px){.nh-bar>div{width:100%}.nh-bar .btn{flex:1;justify-content:center}}';
  document.head.appendChild(st); }

const sw=(a,on,l)=>'<button type="button" class="nh-sw" role="switch" aria-checked="'+!!on+'" aria-label="'+esc(l)+'" data-act="nhSw" data-a="'+a+'"></button>';
const hours=(k,v,from,to)=>{ const H=[]; for(let h=from;h<=to;h++) H.push(h); if(!H.includes(v)) H.push(v); return '<select data-nh="'+k+'">'+H.sort((a,b)=>a-b).map(h=>'<option value="'+h+'"'+(h===v?' selected':'')+'>'+HR(h)+'</option>').join('')+'</select>'; };
const pushOn=()=>!!(window.SF_PUSH&&SF_PUSH.on());
const isMgr=()=>can('approve')||can('settings')||can('post');
const TODO=['duyet','dao','minh']; // gói "Chỉ việc cần xử lý"

function vSet(){
  if(!D){ need('D'); return '<div class="panel">'+wait('D')+'</div>'; }
  const p=D.prefs, off=p.off, K=D.topics.map(t=>t.k), nOn=K.filter(k=>!off.includes(k)).length, todo=K.every(k=>off.includes(k)!==TODO.includes(k));
  return (window.SF_PUSH?'<div class="panel"><div class="nh-h"><h2>Trên máy này</h2><button class="btn" data-act="nhCheck"'+(CK&&CK.run?' disabled':'')+'>'+(CK&&CK.run?'Đang kiểm tra…':'Kiểm tra thông báo')+'</button></div><div style="margin-top:10px">'+SF_PUSH.box()+'</div>'+ckHtml()+'</div>':'')
    +'<div class="panel"><div class="nh-h"><h2>Loại tin muốn nhận</h2><div class="db-per" role="group" aria-label="Chọn nhanh"><button data-act="nhSet" data-a="all" class="'+(nOn===K.length?'on':'')+'">Nhận đủ</button><button data-act="nhSet" data-a="todo" class="'+(todo?'on':'')+'">Chỉ việc cần xử lý</button></div></div><p class="hint">Áp dụng cho cả chuông và mọi điện thoại của bạn. Danh sách theo quyền của vai trò '+esc(me().role)+'. Việc bạn tự làm không báo lại cho bạn.</p>'
    +D.topics.map(t=>'<div class="nh-r"><div><b>'+esc(t.l)+'</b><p>'+esc(t.d)+'</p>'+(pushOn()&&!off.includes(t.k)?'<button class="lnk" data-act="nhTry" data-a="'+t.k+'">Gửi tin mẫu tới máy này</button>':'')+'</div>'+sw('t.'+t.k,!off.includes(t.k),t.l)+'</div>').join('')
    +(nOn?'':'<div class="alert warn" style="margin:10px 0 0">Bạn đang tắt mọi loại tin. Phiếu chờ duyệt chỉ còn thấy khi mở ứng dụng.</div>')+'</div>'
    +(D.canDigest?'<div class="panel"><div class="nh-h"><h2>Tổng hợp cuối ngày</h2>'+sw('digest',p.digest.on,'Tổng hợp cuối ngày')+'</div><p class="hint">Mỗi ngày một tin: nhập, bán, giao, thu chi, sản xuất trong ngày và việc còn chờ xử lý. Ngày không có gì thì không gửi.</p>'
      +(p.digest.on?'<div class="nh-t"><label for="nhH">Gửi sau</label>'+hours('digest.hour',p.digest.hour,15,22).replace('<select','<select id="nhH"')+(pushOn()?'<button class="btn" data-act="nhTry" data-a="tonghop">Gửi thử tới máy này</button>':'')+'<a class="btn ghost" href="#/nhac/today">Xem bản hôm nay</a></div><p class="hint">Giờ Việt Nam, có thể trễ vài phút đến nửa tiếng. Tin có số tiền: muốn ẩn khi khóa màn hình thì chỉnh ở phần thông báo trong Cài đặt của điện thoại.</p>':'')+'</div>':'')
    +'<div class="panel"><div class="nh-h"><h2>Giờ yên lặng</h2>'+sw('quiet',p.quiet.on,'Giờ yên lặng')+'</div><p class="hint">Trong khoảng này điện thoại không báo, tin vẫn nằm trong chuông. Bản tổng hợp vẫn gửi đúng giờ đã chọn.</p>'
      +(p.quiet.on?'<div class="nh-t"><label for="nhF">Từ</label>'+hours('quiet.from',p.quiet.from,0,23).replace('<select','<select id="nhF"')+'<label for="nhE">đến</label>'+hours('quiet.to',p.quiet.to,0,23).replace('<select','<select id="nhE"')+'</div>'+(p.quiet.from===p.quiet.to?'<div class="alert warn" style="margin:10px 0 0">Hai giờ đang trùng nhau nên giờ yên lặng chưa có tác dụng.</div>':''):'')+'</div>';
}

function vToday(){
  if(!G){ need('G'); return '<div class="panel">'+wait('G')+'</div>'; }
  const row=x=>'<button type="button" class="nh-g'+(x.bad?' bad':'')+'" data-act="goto" data-a="'+esc(x.go)+'"><span><b>'+esc(x.t)+'</b><small>'+esc(x.v)+'</small></span><em aria-hidden="true">›</em></button>';
  return '<div class="panel"><div class="nh-h"><h2>Cần xử lý</h2><button class="btn sm" data-act="nhRetry" data-a="G">Tính lại</button></div>'+(G.todo.length?'<div style="margin-top:8px">'+G.todo.map(row).join('')+'</div>':'<p class="hint">Không còn việc chờ.</p>')+'</div>'
    +'<div class="panel"><h2>Trong ngày '+fd(G.day)+'</h2>'+(G.today.length?'<div style="margin-top:8px">'+G.today.map(row).join('')+'</div>':'<p class="hint">Hôm nay chưa có phát sinh.</p>')+'<p class="hint" style="margin:10px 0 0">Tính theo ngày trên chứng từ. Tiền hàng là số lượng nhân đơn giá của phiếu đã ghi sổ.</p></div>';
}

function vTeam(){
  if(!T){ need('T'); return '<div class="panel">'+wait('T')+'</div>'; }
  const n=T.filter(x=>x.count).length;
  return '<div class="panel"><h2>'+n+'/'+T.length+' người đã bật thông báo</h2><p class="hint">Người chưa bật chỉ thấy tin khi đang mở ứng dụng. Mỗi người tự bật trên máy của mình: bấm chuông, chọn "Bật thông báo".</p>'
    +T.map(x=>'<div class="nh-r"><div><b>'+esc(x.name)+'</b><p>'+esc(x.role)+(x.count?' · '+esc(x.devices.join(', '))+' · mở lần cuối '+esc(new Date(x.at).toLocaleString('vi-VN',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})):'')+'</p></div><span class="pill '+(x.count?'ok':'warn')+'">'+(x.count?(x.count>1?x.count+' máy':'Đã bật'):'Chưa bật')+'</span></div>').join('')+'</div>';
}

function vNhac(r){ css();
  if(VIA_SUPER) return empty('Thiết lập này thuộc từng tài khoản của doanh nghiệp','Đang vào bằng quyền Superadmin nên không đổi được.');
  const tab=r[1]==='today'||r[1]==='team'?r[1]:'', tabs=[['','Thiết lập'],isMgr()||can('debt')||can('audit')||can('reverse')?['today','Tổng hợp hôm nay']:null,can('approve')||can('settings')?['team','Nhân sự']:null].filter(Boolean);
  return '<div class="nh" data-vi>'+head('Thông báo','Báo việc của nhân viên văn phòng và hiện trường tới chuông và điện thoại của bạn.')
    +(tabs.length>1?'<div class="tabs">'+tabs.map(([k,l])=>'<a href="#/nhac'+(k?'/'+k:'')+'"'+(tab===k?' class="on" aria-current="page"':'')+'>'+l+'</a>').join('')+'</div>':'')+(tab==='today'?vToday():tab==='team'?vTeam():vSet())+'</div>'; }

/* ---- Lưu ngay khi bấm; bấm liên tiếp thì chỉ lấy trả lời của lần cuối ---- */
async function save(){ const n=++saving; redraw(); try{ const j=await call('settings',D.prefs); if(n===saving){ D=j; redraw(); toast('Đã lưu thiết lập thông báo'); } }catch(e){ if(n===saving){ toast('Chưa lưu được: '+e.message,true); D=null; msg.D=''; redraw(); } } }

/* ---- Tự kiểm tra trên máy này ---- */
const ICO={ok:'✓',warn:'!',bad:'✕',run:'…'};
const ckHtml=()=>!CK?'':'<div style="margin-top:12px" role="status">'+CK.L.map(x=>'<div class="nh-c '+x.s+'"><i>'+ICO[x.s]+'</i><div><b>'+esc(x.t)+'</b>'+(x.d?'<p>'+esc(x.d)+'</p>':'')+'</div></div>').join('')+(CK.run?'':'<p class="hint" style="margin:8px 0 0">Kiểm tra lúc '+esc(CK.at)+'. '+(CK.L.some(x=>x.s==='bad')?'Sửa mục có dấu ✕ rồi kiểm tra lại.':CK.L.some(x=>x.s==='warn')?'Máy nhận được tin, xem lại mục có dấu !.':'Mọi mục đều ổn.')+'</p>')+'</div>';
let heard=null; if('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message',e=>{ if(e.data&&e.data.type==='sf-push'&&heard) heard(e.data.tag); });
const arrive=(tag,ms)=>new Promise(ok=>{ const t=setTimeout(()=>{ heard=null; ok(false); },ms); heard=x=>{ if(x!==tag) return; clearTimeout(t); heard=null; ok(true); }; });
async function check(){
  if(CK&&CK.run) return; CK={run:true,L:[]}; const add=(s,t,d)=>{ CK.L=CK.L.filter(x=>x.s!=='run').concat({s,t,d}); redraw(); }, P=SF_PUSH.state();
  const end=()=>{ CK.L=CK.L.filter(x=>x.s!=='run'); CK.run=false; CK.at=new Date().toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'}); redraw(); };
  add('run','Đang hỏi máy chủ');
  try{
    const c=await call('check',{endpoint:P.endpoint||''}); D=await call('settings');
    add('ok','Kết nối máy chủ');
    const off=D.prefs.off, K=D.topics, n=K.filter(t=>!off.includes(t.k)).length;
    n?add('ok','Đang nhận '+n+'/'+K.length+' loại tin',n<K.length?'Đang tắt: '+K.filter(t=>off.includes(t.k)).map(t=>t.l).join(', ')+'.':''):add('warn','Mọi loại tin đang tắt','Bật lại ở mục Loại tin muốn nhận.');
    if(D.quietNow) add('warn','Đang trong giờ yên lặng','Tin mới chỉ vào chuông đến '+HR(D.prefs.quiet.to)+'. Tin gửi thử vẫn tới máy.');
    if(!P.supported){ add('bad','Máy chưa nhận được thông báo',P.ios?(P.standalone?'Cần iOS 16.4 trở lên.':'iPhone, iPad phải mở ứng dụng từ biểu tượng trên màn hình chính. Làm theo hướng dẫn phía trên.'):'Mở trang bằng Chrome.'); return end(); }
    if(P.perm==='denied'){ add('bad','Thông báo đang bị chặn','Mở quyền theo hướng dẫn phía trên rồi mở lại ứng dụng.'); return end(); }
    if(!P.on){ add('bad','Máy này chưa bật thông báo','Bấm "Bật thông báo" phía trên.'); return end(); }
    add('ok','Quyền thông báo đã cho phép');
    if(!c.here){ add('bad','Máy chủ chưa ghi nhận máy này','Bấm Tắt rồi bật lại thông báo.'); return end(); }
    add('ok','Máy chủ đã ghi nhận máy này',c.devices>1?'Tài khoản đang bật ở '+c.devices+' máy.':'');
    add('run','Đang gửi thử, chờ tối đa 20 giây'); const got=arrive('sf-test',20000); got.catch(()=>{});
    try{ await call('test',{endpoint:P.endpoint}); }catch(e){ if(heard) heard('sf-test'); add('bad','Gửi thử không thành công',e.message); return end(); }
    await got?add('ok','Máy đã nhận tin gửi thử','Nếu không thấy thông báo hiện lên, kiểm tra chế độ Không làm phiền, Tập trung hoặc âm lượng của máy.'):add('warn','Đã gửi nhưng máy chưa báo nhận','Mạng yếu hoặc máy đang tiết kiệm pin. Tắt tiết kiệm pin cho ứng dụng rồi thử lại.');
  }catch(e){ add('bad','Không kiểm tra được',e.message); }
  end();
}

/* ---- Thẻ trên Tổng quan ---- */
function barIn(){
  if(!D) need('D'); const p=D&&D.prefs, n=D?D.topics.filter(t=>!p.off.includes(t.k)).length:0;
  return '<span><b>'+(pushOn()?'Máy này đang nhận thông báo':'Máy này chưa bật thông báo')+'</b>'+(D?(n===D.topics.length?'Nhận đủ '+n+' loại tin':'Nhận '+n+'/'+D.topics.length+' loại tin')+(D.canDigest?p.digest.on?' · tổng hợp sau '+HR(p.digest.hour):' · tổng hợp cuối ngày đang tắt':'')+(p.quiet.on?' · yên lặng '+HR(p.quiet.from)+' đến '+HR(p.quiet.to):''):'')+'</span><div><a class="btn" href="#/nhac/today">Tổng hợp hôm nay</a><a class="btn'+(pushOn()?'':' p')+'" href="#/nhac">'+(pushOn()?'Thiết lập thông báo':'Bật và thiết lập')+'</a></div>';
}
const bar=()=>{ if(VIA_SUPER||!isMgr()) return ''; css(); return '<div class="nh-bar" data-nhbar data-vi>'+barIn()+'</div>'; };
document.addEventListener('sf-push-change',()=>{ if(ROUTE[0]==='nhac'&&!at('')) return; redraw(); });

document.addEventListener('change',e=>{ const k=e.target.dataset&&e.target.dataset.nh; if(!k||!D) return; const [a,b]=k.split('.'); D.prefs[a][b]=+e.target.value; e.target.blur(); save(); });
Object.assign(ACT,{
  nhSw:d=>{ if(!D) return; const p=D.prefs, k=d.a.startsWith('t.')?d.a.slice(2):''; if(k) p.off=p.off.includes(k)?p.off.filter(x=>x!==k):p.off.concat(k); else p[d.a].on=!p[d.a].on; save(); },
  nhSet:d=>{ if(!D) return; D.prefs.off=d.a==='all'?[]:D.topics.map(t=>t.k).filter(k=>!TODO.includes(k)); save(); },
  nhTry:d=>{ const e=SF_PUSH.state().endpoint; if(!e) return; call('test',{endpoint:e,topic:d.a}).then(()=>toast('Đã gửi, thông báo sẽ hiện sau vài giây'),x=>toast(x.message,true)); },
  nhRetry:d=>{ msg[d.a]=''; if(d.a==='G') G=null; if(d.a==='T') T=null; render(); },
  nhCheck:()=>check(),
});
const _view=view; view=function(r){ const k=r[0]==='nhac'?r[1]||'set':''; if(k!==seen){ seen=k; if(k==='today') G=null; if(k==='team') T=null; } return k?vNhac(r):_view(r); }; // mở lại thì tính số mới
const _titleOf=titleOf; titleOf=function(){ return ROUTE[0]==='nhac'?'Thông báo':_titleOf(); };
window.NHAC={bar};
})();
