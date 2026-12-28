/* Vào nhanh doanh nghiệp từ Superadmin (window.VISIT): đếm giờ còn lại, hết hạn thì hỏi vào lại ngay tại chỗ, phần đang nhập vẫn còn trên màn hình.
 * Mọi lời gọi API ghi kèm mã doanh nghiệp của thẻ này: trình duyệt đã chuyển sang doanh nghiệp khác ở thẻ khác thì máy chủ không nhận, tránh ghi nhầm. */
(function(){
'use strict';
const SOON=15*6e4, _fetch=window.fetch.bind(window);
let until=0, box=null;
const left=()=>until-Date.now();
const span=ms=>{ const m=Math.max(1,Math.ceil(ms/6e4)), h=Math.floor(m/60); return [h?h+' giờ':'',m%60||!h?m%60+' phút':''].filter(Boolean).join(' '); };
const clock=t=>new Date(t).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'});

window.fetch=async(url,opt)=>{
  const api=typeof url==='string'&&url.startsWith('/api/')&&!url.startsWith('/api/super/')&&!url.startsWith('/api/auth/'), acct=!!(opt&&opt.headers&&opt.headers['X-SF-Acct']); // hàng chờ hiện trường tự kiểm theo tài khoản
  if(api&&!acct&&TENANT&&url!==API_BASE+'mi_get_state') opt={...opt,headers:{...(opt&&opt.headers),'X-SF-Tenant':encodeURIComponent(TENANT.code)}};
  const r=await _fetch(url,opt);
  if(api&&!acct){
    if(r.status===401&&VIA_SUPER) ended();
    else if(r.status===409&&TENANT){ const j=await r.clone().json().catch(()=>null); if(j&&j.code==='OTHER_TENANT') moved(j.tenant); }
  }
  return r;
};

function show(title,html,btns){
  if(!box){ box=document.createElement('dialog'); box.className='sv-dlg'; box.addEventListener('cancel',e=>e.preventDefault()); document.body.appendChild(box); }
  box.innerHTML='<h3>'+esc(title)+'</h3>'+html+'<div class="alert bad" id="svErr" role="alert" hidden></div><div class="sv-acts"></div>';
  btns.forEach(([label,cls,fn])=>{ const b=document.createElement('button'); b.type='button'; b.className='btn '+cls; b.textContent=label; b.addEventListener('click',()=>fn(b)); box.lastChild.appendChild(b); });
  if(!box.open) box.showModal(); box.querySelector('.sv-acts .p').focus();
}
const name=t=>'<b>'+esc(t.name)+'</b> ('+esc(t.code)+')';
const toSuper=()=>{ location.href='/super'; };
function ended(){ if(box&&box.open) return;
  show('Phiên vào nhanh đã hết','<p>Mỗi lần vào nhanh có hiệu lực 3 giờ. Phần đang nhập vẫn còn trên màn hình này. Vào lại '+name(TENANT)+' để làm tiếp, lần vào mới được ghi vào nhật ký Superadmin.</p>',
    [['Về trang Superadmin','',toSuper],['Vào lại','p',again]]); }
function moved(t){ if(box&&box.open||!t) return;
  show('Trình duyệt đã chuyển sang doanh nghiệp khác','<p>Thẻ này đang mở '+name(TENANT)+', nhưng '+name(t)+' vừa được mở ở thẻ khác. Để không ghi nhầm, thao tác vừa rồi chưa được lưu.</p>',
    [['Mở '+t.code,'',()=>{ API_READY=false; location.reload(); }],VIA_SUPER?['Quay lại '+TENANT.code,'p',again]:['Đăng nhập lại '+TENANT.code,'p',()=>{ location.href='/login'; }]]); }
async function again(b){
  b.disabled=true; const err=box&&box.open&&document.getElementById('svErr'), bad=m=>{ if(err){ err.textContent=m; err.hidden=false; } else toast(m,true); b.disabled=false; };
  let r,j; try{ r=await _fetch('/api/super/tenants/'+TENANT.id+'/enter',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'}); j=await r.json(); }catch(e){ return bad('Chưa kết nối được máy chủ. Kiểm tra mạng rồi bấm lại.'); }
  if(r.status===401) return bad('Superadmin đã đăng xuất. Mở trang Superadmin ở thẻ khác, đăng nhập rồi bấm Vào lại.');
  if(!r.ok) return bad(j.message||'Không vào lại được.');
  until=Date.now()+j.left; b.disabled=false; if(box&&box.open) box.close(); tick(); toast('Đã vào lại, hiệu lực đến '+clock(until));
  if(SAVE_ERR&&!SAVE_BLOCKED) flushSave();
  if(window.FDQ) FDQ.list().forEach(x=>{ if(x.state==='login') FDQ.retry(x.uid); });
  if(window.SF_NOTIFY) SF_NOTIFY.poll();
}
const text=()=>left()>0?'Còn '+span(left())+', đến '+clock(until):'Đã hết hiệu lực';
const bar=()=>!VIA_SUPER?'':'<div class="super-bar'+(left()<SOON?' soon':'')+'">'+ico('shield')+'<span>Bạn đang vào <b>'+esc(TENANT?TENANT.name+' ('+TENANT.code+')':'doanh nghiệp')+'</b> bằng quyền Superadmin ('+esc(VIA_SUPER)+'). Mọi thao tác được ghi nhật ký. <b class="sv-left">'+esc(text())+'</b></span><button type="button" class="sv-more" data-act="svMore">Vào lại 3 giờ</button><a href="/super">Về trang Superadmin</a></div>';
function tick(){ if(!VIA_SUPER||!until) return;
  document.querySelectorAll('.super-bar').forEach(b=>{ b.classList.toggle('soon',left()<SOON); const t=b.querySelector('.sv-left'); if(t.textContent!==text()) t.textContent=text(); });
  if(left()<=0) ended(); }
setInterval(tick,15000);
document.addEventListener('visibilitychange',()=>{ if(!document.hidden) tick(); });
ACT.svMore=()=>again(document.querySelector('.sv-more'));
window.VISIT={bar,set:ms=>{ until=ms?Date.now()+ms:0; }};
})();
