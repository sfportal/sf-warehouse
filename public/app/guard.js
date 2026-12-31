/* Bảo vệ dữ liệu đang nhập:
 * 1. Rời trang khi form còn thay đổi chưa lưu (bấm menu, liên kết, nút Quay lại của trình duyệt, đóng tab) → hỏi trước.
 * 2. Form dài: thanh thao tác (Lưu nháp, Gửi duyệt, Ghi sổ…) luôn nổi ở đáy màn hình khi nút trên đầu trang bị cuộn khuất. */
(function(){
const GUARD_ROUTES=new Set(['doc','setup']);
const SKIP='[data-ui],[data-e],[data-alt],[data-noguard],[type=search],[type=file],.filters *,.att-panel *,.pr-panel *,#sf-actbar *';
const rk=()=>ROUTE.join('/');
// Phiếu đang soạn: so với bản chụp lúc mở (hoặc lúc lưu gần nhất)
const edBase=new WeakMap();
const edSnap=()=>{ try{ return JSON.stringify(ED.doc); }catch(_){ return ''; } };
function edDirty(){
  if(ROUTE[0]!=='doc'||!ED||!ED.doc||ED.doc.status!=='DRAFT') return false;
  if(!edBase.has(ED)) return false;
  if(edBase.get(ED)!==edSnap()) return true;
  return !!(ED.isNew&&window.DOC_FILES&&DOC_FILES.pending&&DOC_FILES.pending(ED.kind));
}
// Các ô khác trên trang (thông tin xuất khẩu, thiết lập ban đầu…): so giá trị ô với lúc vẽ trang
const dom={route:'',snap:''};
function domSnap(){
  if(!GUARD_ROUTES.has(ROUTE[0])) return '';
  const p=document.getElementById('page'); if(!p) return '';
  return [...p.querySelectorAll('input,select,textarea')].filter(el=>!el.matches(SKIP)&&!el.disabled&&!el.readOnly)
    .map(el=>(el.type==='checkbox'||el.type==='radio')?(el.checked?'1':'0'):el.value).join('\u0001');
}
function resetBase(){ if(ED&&ED.doc) edBase.set(ED,edSnap()); dom.route=rk(); dom.snap=domSnap(); }
function isDirty(){ if(!GUARD_ROUTES.has(ROUTE[0])) return false; return edDirty()||(dom.route===rk()&&domSnap()!==dom.snap); }
window.SF_GUARD={isDirty,reset:resetBase};

// Hộp hỏi riêng (không gọi render, để không xóa nội dung đang nhập)
let asking=false;
function ask(onLeave){
  if(asking) return; asking=true;
  const wrap=document.createElement('div'); wrap.id='sf-leave';
  wrap.innerHTML='<div class="ov" style="z-index:60"></div><div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="sfLvT" style="z-index:61;width:min(460px,calc(100vw - 24px))">'
    +'<div class="mh" id="sfLvT">Rời trang khi chưa lưu?</div>'
    +'<div class="mb"><p style="margin:0">Bạn có nội dung <b>chưa lưu</b> trên trang này. Nếu rời trang, phần vừa nhập sẽ bị mất.</p></div>'
    +'<div class="mf"><button class="btn d" data-g="leave">Rời trang, bỏ thay đổi</button><button class="btn p" data-g="stay">Ở lại tiếp tục nhập</button></div></div>';
  const close=()=>{ asking=false; wrap.remove(); document.removeEventListener('keydown',key,true); };
  const key=e=>{ if(e.key==='Escape'){ e.stopPropagation(); e.preventDefault(); close(); } };
  wrap.addEventListener('click',e=>{ const b=e.target.closest('[data-g]'); if(e.target.classList.contains('ov')){ close(); return; } if(!b) return;
    e.stopPropagation(); close(); if(b.dataset.g==='leave') onLeave(); });
  document.addEventListener('keydown',key,true);
  document.body.appendChild(wrap); setTimeout(()=>{ const s=wrap.querySelector('[data-g="stay"]'); if(s) s.focus(); },0);
}
let allowOnce=false;
function leaveTo(hash){ allowOnce=true; if(ROUTE[0]==='doc') ED=null; location.hash=hash; } // bỏ bản đang sửa, lần mở sau lấy lại bản đã lưu

// Bấm liên kết trong ứng dụng (menu trái, Quay lại danh sách, tìm nhanh, tạo mới…)
document.addEventListener('click',e=>{
  if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey) return;
  const a=e.target.closest('a[href^="#/"]'); if(!a||a.target==='_blank'||a.closest('#sf-leave')) return;
  const h=a.getAttribute('href'); if(h==='#/'+rk()||!isDirty()) return;
  e.preventDefault(); e.stopImmediatePropagation(); ask(()=>leaveTo(h));
},true);
// Đổi địa chỉ bằng cách khác (nút Quay lại của trình duyệt, chuyển trang bằng mã): chặn trước khi vẽ lại trang
let cur=location.hash;
window.addEventListener('hashchange',e=>{
  const to=location.hash;
  if(allowOnce){ allowOnce=false; cur=to; return; }
  if(to!==cur&&isDirty()){ e.stopImmediatePropagation(); history.pushState(null,'',cur); ask(()=>leaveTo(to)); return; }
  cur=to;
},true);
// Đóng tab, tải lại trang, đăng xuất
window.addEventListener('beforeunload',e=>{ if(isDirty()){ e.preventDefault(); e.returnValue=''; } });

// Sau khi lưu (Lưu nháp, Gửi duyệt, Ghi sổ, lưu thiết lập…): coi trang là đã lưu
const SAVE_ACT=/^(docDo|modalDo|suCompany|suApproval|exSave)$|save|Save/;
// Gắn ở window (pha nổi bọt) để chạy SAU bộ xử lý data-act của ứng dụng gắn ở document
window.addEventListener('click',e=>{ const t=e.target.closest&&e.target.closest('[data-act]'); if(!t||!SAVE_ACT.test(t.dataset.act)) return;
  if(t.dataset.act==='modalDo') return; // xử lý ở afterRender (xóa nháp, đảo… đổi trạng thái chứng từ)
  if(t.dataset.act==='docDo'&&!/^(save|submit|post|approve|approvepost|return)$/.test(t.dataset.a||'')) return;
  if(t.dataset.act==='docDo'&&ED&&ED.msgs&&ED.msgs.length) return; // lưu không thành công: vẫn còn thay đổi
  resetBase(); });

/* ---------- Thanh thao tác nổi khi cuộn ---------- */
let io=null;
function actBar(){
  if(io){ io.disconnect(); io=null; }
  const old=document.getElementById('sf-actbar'); if(old) old.remove();
  if(ROUTE[0]!=='doc') return;
  const page=document.getElementById('page'), acts=page&&page.querySelector('.head .acts');
  if(!acts||!acts.querySelector('button')) return;
  const h1=page.querySelector('.head h1'), hc=h1?h1.cloneNode(true):null; if(hc) hc.querySelectorAll('.pill').forEach(x=>x.remove()); const title=hc?hc.textContent:'';
  const bar=document.createElement('div'); bar.id='sf-actbar'; bar.setAttribute('role','toolbar'); bar.setAttribute('aria-label','Thao tác chứng từ');
  bar.innerHTML='<div class="sab-t"><b>'+esc(title.trim())+'</b><span class="sab-d" hidden>Chưa lưu</span></div><div class="sab-a">'+acts.innerHTML+'</div><button class="btn ghost sm sab-up" type="button" title="Lên đầu trang" aria-label="Lên đầu trang">↑</button>';
  bar.querySelector('.sab-up').addEventListener('click',()=>page.scrollTo({top:0,behavior:'smooth'}));
  page.querySelector('.wrap').appendChild(bar);
  io=new IntersectionObserver(([en])=>{ bar.classList.toggle('show',!en.isIntersecting); },{root:page,threshold:0});
  io.observe(acts);
}
// Nhãn "Chưa lưu" trên thanh nổi
function markDirty(){ const d=document.querySelector('#sf-actbar .sab-d'); if(d) d.hidden=!isDirty(); }
document.addEventListener('input',()=>setTimeout(markDirty,0)); document.addEventListener('change',()=>setTimeout(markDirty,0));

// Trang vẽ lại (mở khung ghi kết quả xét nghiệm, lưu một khung khác…) thì giữ phần đang gõ dở ở các khung bên dưới phiếu
const KEEP=['exf','dlv','clf'], PANEL={exSave:'exf',dlvSave:'dlv',clSave:'clf'}; let typed={r:'',m:{}};
const keepKey=el=>{ const k=KEEP.find(x=>el.dataset&&el.dataset[x]!==undefined); if(!k) return ''; const row=el.closest('[data-cl]'); return k+'|'+(row?row.dataset.cl:'')+'|'+el.dataset[k]; };
['input','change'].forEach(t=>document.addEventListener(t,e=>{ const k=keepKey(e.target); if(!k) return; if(typed.r!==rk()) typed={r:rk(),m:{}}; typed.m[k]=e.target.value; }));
window.addEventListener('click',e=>{ const t=e.target.closest&&e.target.closest('[data-act]'), p=t&&PANEL[t.dataset.act]; if(p) Object.keys(typed.m).forEach(k=>{ if(k.startsWith(p+'|')) delete typed.m[k]; }); });
function putBack(){ if(typed.r!==rk()){ typed={r:'',m:{}}; return; } if(Object.keys(typed.m).length) document.querySelectorAll('#page [data-exf],#page [data-dlv],#page [data-clf]').forEach(el=>{ const v=typed.m[keepKey(el)]; if(v!==undefined) el.value=v; }); }

const _after=afterRender;
let lastStatus='';
afterRender=function(){
  const r=_after.apply(this,arguments);
  try{
    putBack();
    const st=ROUTE[0]==='doc'&&ED&&ED.doc?ED.kind+ED.key+ED.doc.status:'';
    if(ED&&ED.doc&&!edBase.has(ED)) edBase.set(ED,edSnap());
    if(st&&lastStatus&&st!==lastStatus) edBase.set(ED,edSnap()); // đổi trạng thái (gửi duyệt, ghi sổ…) = đã lưu
    lastStatus=st;
    if(dom.route!==rk()){ dom.route=rk(); dom.snap=domSnap(); }
    cur=location.hash;
    actBar(); markDirty();
  }catch(e){ console.error(e); }
  return r;
};
})();
