/* Quét mã vạch / QR để nhập liệu nhanh trên điện thoại.
 * - Camera điện thoại: dùng BarcodeDetector có sẵn của trình duyệt (Chrome Android), máy không có (iPhone, Firefox)
 *   thì tự tải bộ giải mã dự phòng /app/vendor/zxing.js. Đọc EAN-13/8, UPC, Code 128/39/93, ITF, Codabar, QR, Data Matrix.
 * - Máy quét cầm tay (USB/Bluetooth, gõ như bàn phím rồi Enter): quét thẳng trên phiếu, không cần bấm gì.
 * - Một mã tìm được: mã vạch sản phẩm, mã vạch đơn vị quy đổi (thùng, bao: cộng theo hệ số quy đổi), mã sản phẩm, mã phụ,
 *   số LOT, mã vị trí kho, số phiếu; mã GS1 (01 GTIN, 10 LOT, 11 ngày SX, 17 hạn dùng, 30/37 số lượng) tự tách.
 * - Trên phiếu nhập, tồn đầu kỳ, xuất, hoàn, hủy, điều chỉnh: mỗi lần quét cộng số lượng vào dòng cùng sản phẩm (và LOT),
 *   chưa có thì thêm dòng. Quét mã vị trí kho trước thì các dòng sau cất vào vị trí đó.
 * - Mã chưa có trong hệ thống: gán ngay cho một sản phẩm (người có quyền Danh mục), lần sau quét là nhận.
 * Lớp quét nằm ngoài #app nên không mất khi ứng dụng vẽ lại. */
(function(){
'use strict';
IC.scan='M3 7V5a2 2 0 012-2h2M17 3h2a2 2 0 012 2v2M21 17v2a2 2 0 01-2 2h-2M7 21H5a2 2 0 01-2-2v-2M7 8v8M10.5 8v8M14 8v8M17 8v8';
const VER=(document.querySelector('meta[name="app-version"]')||{}).content||'';
const FORMATS=['ean_13','ean_8','upc_a','upc_e','code_128','code_39','code_93','itf','codabar','qr_code','data_matrix'];
const fold=s=>String(s==null?'':s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();

/* =====================  TÁCH MÃ, TRA MÃ  ===================== */
const splitCodes=v=>String(v==null?'':v).split(/[,;\s]+/).map(x=>x.trim()).filter(Boolean);
const gtin14=s=>/^\d{8,14}$/.test(s)?s.padStart(14,'0'):null; // EAN-8/UPC-A/EAN-13/GTIN-14 so khớp với nhau
const ymd=v=>{ if(!/^\d{6}$/.test(v||'')) return ''; const y=2000+ +v.slice(0,2), m=+v.slice(2,4); let d=+v.slice(4,6); if(m<1||m>12) return '';
  if(!d) d=new Date(Date.UTC(y,m,0)).getUTCDate(); return y+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0'); };
/** Tách mã GS1-128 / GS1 DataMatrix / GS1 QR, dạng máy đọc (ký tự FNC1 = \x1d) hoặc dạng in "(01)…(10)…". */
function gs1(raw){
  let s=String(raw||'').replace(/^\](C1|d2|Q3|e0)/,''); const o={};
  if(/^\(\d{2,4}\)/.test(s)){ const re=/\((\d{2,4})\)([^(]*)/g; let m; while((m=re.exec(s))) o[m[1]]=m[2].trim(); }
  else { if(!/^(01|02)\d{14}/.test(s)) return null;
    const FIX={'00':18,'01':14,'02':14,'11':6,'12':6,'13':6,'15':6,'16':6,'17':6,'20':2}, VAR=['10','21','22','30','37','240','241','250','400'];
    let i=0; while(i<s.length){ if(s[i]==='\x1d'){ i++; continue; } const a2=s.substr(i,2);
      if(FIX[a2]){ o[a2]=s.substr(i+2,FIX[a2]); i+=2+FIX[a2]; continue; }
      if(/^3[1-6]\d\d$/.test(s.substr(i,4))){ o[s.substr(i,4)]=s.substr(i+4,6); i+=10; continue; }
      const ai=VAR.find(a=>s.startsWith(a,i)); if(!ai) break;
      let j=s.indexOf('\x1d',i+ai.length); if(j<0) j=s.length; o[ai]=s.slice(i+ai.length,j); i=j; } }
  const gt=o['01']||o['02']; if(!gt&&!o['10']) return null;
  return {gtin:gt||'',lot:o['10']||'',mfg:ymd(o['11']),exp:ymd(o['17']),count:+(o['30']||o['37']||0)||0,serial:o['21']||''};
}
function lotIndex(){ const m=new Map(); try{ allLayers(S).forEach(L=>{ const k=String(L.lot||'').toLowerCase(); if(k&&!m.has(k)) m.set(k,{lot:L.lot,productId:L.productId}); }); }catch(_){}
  ['receipts','openings'].forEach(k=>(S.docs[k]||[]).forEach(d=>(d.lines||[]).forEach(l=>{ const c=String(l.lot||'').toLowerCase(); if(c&&!m.has(c)&&l.productId) m.set(c,{lot:l.lot,productId:l.productId}); })));
  return m; }
/** Tìm mã quét được trong dữ liệu. Trả về {type:'product'|'lot'|'location'|'doc'|'none', …}. */
function resolve(raw){
  const code=String(raw==null?'':raw).replace(/[\r\n]+$/,'').trim(); if(!code) return null;
  const g=gs1(code), key=g&&g.gtin?g.gtin:code, lc=key.toLowerCase(), dg=gtin14(key);
  const same=c=>{ c=String(c).trim(); if(!c) return false; if(c.toLowerCase()===lc) return true; const d=gtin14(c); return !!(d&&dg&&d===dg); };
  const base={code,gs1:g,lot:g?g.lot:'',mfg:g?g.mfg:'',exp:g?g.exp:'',count:g?g.count:0};
  const P=S.products||[];
  let p=P.find(x=>splitCodes(x.barcode).some(same)); if(p) return Object.assign(base,{type:'product',p,factor:1,unit:p.unit,via:'barcode'});
  p=P.find(x=>splitCodes(x.altBarcode).some(same)); if(p){ const f=+p.altFactor>0?+p.altFactor:1; return Object.assign(base,{type:'product',p,factor:f,unit:p.altUnit&&+p.altFactor>0?p.altUnit:p.unit,via:'pack'}); }
  p=P.find(x=>String(x.code||'').toLowerCase()===code.toLowerCase())||P.find(x=>String(x.alias||'').split(/[,;]+/).some(c=>c.trim()&&c.trim().toLowerCase()===code.toLowerCase()));
  if(p) return Object.assign(base,{type:'product',p,factor:1,unit:p.unit,via:'code'});
  const L=lotIndex().get((g&&g.lot&&!g.gtin?g.lot:code).toLowerCase());
  if(L){ const lp=prod(L.productId); if(lp) return Object.assign(base,{type:'lot',p:lp,lot:L.lot,factor:1,unit:lp.unit}); }
  const loc=(S.locations||[]).find(x=>String(x.code||'').toLowerCase()===code.toLowerCase()); if(loc) return Object.assign(base,{type:'location',loc});
  for(const k of Object.keys(S.docs||{})){ const d=(S.docs[k]||[]).find(x=>x.no&&String(x.no).toLowerCase()===code.toLowerCase()); if(d) return Object.assign(base,{type:'doc',kind:k,doc:d}); }
  return Object.assign(base,{type:'none'});
}
/** Các mã vạch đang dùng ở sản phẩm khác (để chặn trùng). */
function barcodeOwner(c,exceptId){ const d=gtin14(c), lc=String(c).toLowerCase();
  return (S.products||[]).find(p=>p.id!==exceptId&&splitCodes(p.barcode).concat(splitCodes(p.altBarcode)).some(x=>x.toLowerCase()===lc||(d&&gtin14(x)===d))); }

/* =====================  LỚP QUÉT CAMERA  ===================== */
let zxP=null;
function loadZX(){ if(window.SFZX) return Promise.resolve(); if(zxP) return zxP;
  zxP=new Promise((ok,no)=>{ const s=document.createElement('script'); s.src='/app/vendor/zxing.js?v='+VER; s.onload=()=>window.SFZX?ok():no(new Error('zxing')); s.onerror=()=>{ zxP=null; no(new Error('Không tải được bộ giải mã')); }; document.head.appendChild(s); });
  return zxP; }
let nativeDet=null;
async function detector(){
  if(nativeDet===null){ nativeDet=false; if('BarcodeDetector' in window){ try{ const sup=await BarcodeDetector.getSupportedFormats(); const f=FORMATS.filter(x=>sup.includes(x)); if(f.length) nativeDet=new BarcodeDetector({formats:f}); }catch(_){ nativeDet=false; } } }
  if(nativeDet) return {name:'native',run:async(cv)=>{ const r=await nativeDet.detect(cv); return r&&r[0]?{rawValue:r[0].rawValue,format:r[0].format}:null; }};
  await loadZX(); return {name:'zxing',run:async(cv,ctx)=>window.SFZX.decode(ctx.getImageData(0,0,cv.width,cv.height))};
}
let audio=null;
function beep(ok){ try{ audio=audio||new (window.AudioContext||window.webkitAudioContext)(); const o=audio.createOscillator(), g=audio.createGain(); o.frequency.value=ok?1760:330; o.type='square'; g.gain.value=0.06; o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime+(ok?0.07:0.22)); }catch(_){}
  try{ if(navigator.vibrate) navigator.vibrate(ok?40:[60,60,60]); }catch(_){} }

let ov=null;
function css(){ if(document.getElementById('scx-css')) return; const st=document.createElement('style'); st.id='scx-css'; st.textContent=
  '.scx-wrap{position:fixed;inset:0;z-index:1000;background:#0d1210;display:flex;justify-content:center;align-items:stretch;color:#fff;font-family:inherit}'
  +'.scx{width:100%;max-width:560px;display:flex;flex-direction:column;padding:max(10px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom));gap:10px;overflow:auto}'
  +'.scx-top{display:flex;align-items:center;gap:8px}.scx-top b{flex:1;font-size:17px}'
  +'.scx button{font:inherit;cursor:pointer}.scx-ib{background:rgba(255,255,255,.14);border:0;color:#fff;border-radius:10px;padding:8px 12px;font-size:14px}.scx-ib.on{background:#f5c542;color:#222}'
  +'.scx-cam{position:relative;border-radius:14px;overflow:hidden;background:#000;aspect-ratio:4/3;flex:0 0 auto;max-height:48vh}'
  +'.scx-cam video{width:100%;height:100%;object-fit:cover;display:block}'
  +'.scx-box{position:absolute;left:8%;right:8%;top:22%;bottom:22%;border:2px solid rgba(255,255,255,.85);border-radius:10px;box-shadow:0 0 0 999px rgba(0,0,0,.35);transition:border-color .15s}'
  +'.scx-box i{position:absolute;left:6%;right:6%;top:50%;height:2px;background:#ff5a4f;box-shadow:0 0 8px #ff5a4f;animation:scxl 1.6s ease-in-out infinite}'
  +'@keyframes scxl{0%,100%{transform:translateY(-38px)}50%{transform:translateY(38px)}}'
  +'.scx-cam.hit .scx-box{border-color:#3ddc84}.scx-cam.miss .scx-box{border-color:#ff5a4f}'
  +'.scx-msg{position:absolute;left:0;right:0;bottom:8px;text-align:center;font-size:13px;color:#ddd;padding:0 10px}'
  +'.scx-res{min-height:44px;border-radius:10px;padding:10px 12px;background:rgba(255,255,255,.08);font-size:15px;line-height:1.4}'
  +'.scx-res.ok{background:#1f6f43}.scx-res.bad{background:#a5342a}.scx-res.warn{background:#8a6400}.scx-res small{display:block;opacity:.85;font-size:12.5px}'
  +'.scx-man{display:flex;gap:6px}.scx-man input{flex:1;min-width:0;border-radius:10px;border:0;padding:12px;font-size:16px;color:#111;background:#fff}'
  +'.scx-man button,.scx-done{border:0;border-radius:10px;padding:0 16px;background:#3ddc84;color:#06301a;font-weight:700;font-size:15px}.scx-done{padding:13px;width:100%}'
  +'.scx-opt{display:flex;align-items:center;gap:8px;font-size:14px;flex-wrap:wrap}.scx-opt input{width:80px;border-radius:8px;border:0;padding:8px;font-size:16px;color:#111}'
  +'.scx-as{background:rgba(255,255,255,.08);border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:6px;font-size:14px}.scx-as div{display:flex;gap:6px}.scx-as input{flex:1;min-width:0;border-radius:8px;border:0;padding:10px;font-size:16px;color:#111}'
  +'.scx-as select{border-radius:8px;border:0;padding:8px;font-size:15px;color:#111}'
  +'.scx-as button{border:0;border-radius:8px;padding:0 12px;background:#f5c542;color:#222;font-weight:700}'
  +'.scx-log{font-size:13px;opacity:.85;display:flex;flex-direction:column;gap:3px;max-height:22vh;overflow:auto}.scx-log span{display:flex;justify-content:space-between;gap:8px;border-bottom:1px solid rgba(255,255,255,.08);padding:3px 0}'
  +'.scan-in{display:flex;gap:6px}.scan-in input{flex:1;min-width:0}.scan-in .btn{flex:0 0 auto}'
  +'.scan-btn svg{width:16px;height:16px}'
  +'.scan-top{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 10px;border:1px solid var(--line,#ccd);border-radius:9px;background:var(--surface,#fff);color:inherit;cursor:pointer;font:inherit;font-size:13.5px;margin-left:6px}'
  +'.scan-top svg{width:18px;height:18px}@media(max-width:760px){.scan-top span{display:none}.scan-top{padding:0 8px}}'
  +'.fd-scan{display:flex;gap:8px;margin:0 0 10px}.fd-scan .btn{flex:1;justify-content:center;min-height:48px;font-size:16px}';
  document.head.appendChild(st); }

/**
 * Mở máy quét. o = {title, hint, continuous, mult (hiện ô "SL mỗi lần quét"), onCode(code, fmt, ctx) → {ok, warn, msg, sub, unknown, close}}.
 * ctx.mult = số lượng mỗi lần quét. Trả về hàm đóng.
 */
function open(o){
  close(); css(); o=o||{};
  const w=document.createElement('div'); w.className='scx-wrap';
  w.innerHTML='<div class="scx" role="dialog" aria-modal="true" aria-label="'+esc(o.title||'Quét mã')+'">'
    +'<div class="scx-top"><b>'+esc(o.title||'Quét mã')+'</b><button class="scx-ib" data-scx="torch" hidden>Đèn</button><button class="scx-ib" data-scx="close" aria-label="Đóng">Đóng ✕</button></div>'
    +'<div class="scx-cam"><video playsinline muted autoplay></video><div class="scx-box"><i></i></div><div class="scx-msg">Đang mở camera…</div></div>'
    +'<div class="scx-res" aria-live="polite">'+esc(o.hint||'Đưa mã vạch hoặc QR vào khung.')+'</div>'
    +'<div class="scx-asw"></div>'
    +(o.mult?'<label class="scx-opt">Số lượng mỗi lần quét <input type="number" inputmode="decimal" step="any" min="0" value="1" data-scx="mult"><small>(mã thùng, bao tự nhân theo quy đổi)</small></label>':'')
    +'<form class="scx-man" data-scx="man"><input placeholder="Gõ mã, hoặc dùng máy quét cầm tay" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"><button type="submit">OK</button></form>'
    +'<div class="scx-log"></div>'
    +(o.continuous?'<button class="scx-done" data-scx="close">Xong</button>':'')+'</div>';
  document.body.appendChild(w);
  const $=s=>w.querySelector(s), video=$('video'), cam=$('.scx-cam'), msg=$('.scx-msg'), res=$('.scx-res'), log=$('.scx-log'), man=$('.scx-man input');
  const st={w,o,video,stream:null,timer:0,stopped:false,last:{c:'',t:0},paused:0};
  ov=st;
  const show=(r,code)=>{ r=r||{}; res.className='scx-res '+(r.ok?(r.warn?'warn':'ok'):'bad'); res.innerHTML=esc(r.msg||'')+(r.sub?'<small>'+esc(r.sub)+'</small>':'');
    cam.classList.remove('hit','miss'); void cam.offsetWidth; cam.classList.add(r.ok?'hit':'miss'); setTimeout(()=>cam.classList.remove('hit','miss'),500);
    if(o.continuous&&r.ok){ const s=document.createElement('span'); s.innerHTML='<b>'+esc(r.short||r.msg||code)+'</b><em>'+new Date().toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',second:'2-digit'})+'</em>'; log.prepend(s); }
    const as=$('.scx-asw'); as.innerHTML=''; if(r.unknown&&o.assign!==false&&typeof can==='function'&&can('master')) assignBox(as,code,o,handle); };
  async function handle(code,fmt){
    if(st.stopped) return; code=String(code==null?'':code).trim(); if(!code) return;
    // Camera: cùng một mã còn nằm trong khung thì chỉ tính một lần; đưa ra khỏi khung (≥ 0,9 giây) rồi quét lại mới cộng tiếp.
    if(fmt!=='manual'){ const now=Date.now(); if(code===st.last.c&&now-st.last.t<900&&fmt!=='assign'){ st.last.t=now; return; } st.last={c:code,t:now}; }
    const mult=o.mult?Math.max(0,+(($('[data-scx="mult"]')||{}).value)||1):1;
    let r; try{ r=o.onCode(code,fmt,{mult})||{}; if(r&&typeof r.then==='function') r=await r; }catch(e){ console.error(e); r={ok:false,msg:'Lỗi: '+e.message}; }
    beep(!!r.ok); show(r,code);
    if(r.ok&&(r.close!==undefined||!o.continuous)) setTimeout(close,r.close===0?0:350);
  }
  st.handle=handle;
  w.addEventListener('click',e=>{ const b=e.target.closest('[data-scx]'); if(!b) return; const a=b.dataset.scx;
    if(a==='close'){ e.preventDefault(); close(); }
    if(a==='torch'){ const t=st.stream&&st.stream.getVideoTracks()[0]; if(!t) return; st.torch=!st.torch; t.applyConstraints({advanced:[{torch:st.torch}]}).catch(()=>{}); b.classList.toggle('on',st.torch); } });
  $('.scx-man').addEventListener('submit',e=>{ e.preventDefault(); const v=man.value; man.value=''; handle(v,'manual'); });
  w.addEventListener('keydown',e=>{ if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); close(); } });
  startCam(st,msg).then(ok=>{ if(!ok&&!matchMedia('(pointer:coarse)').matches) man.focus(); });
  if(!matchMedia('(pointer:coarse)').matches) setTimeout(()=>{ if(!st.stopped&&document.activeElement===document.body) man.focus(); },50);
  return close;
}
async function startCam(st,msg){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){ msg.textContent=isSecureContext?'Trình duyệt này không mở được camera. Hãy gõ mã hoặc dùng máy quét cầm tay ở ô bên dưới.':'Camera chỉ chạy khi trang mở bằng https. Hãy gõ mã ở ô bên dưới.'; return false; }
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}});
    if(st.stopped){ stream.getTracks().forEach(t=>t.stop()); return false; }
    st.stream=stream; st.video.srcObject=stream; await st.video.play().catch(()=>{});
    const tr=stream.getVideoTracks()[0]; try{ const c=tr.getCapabilities&&tr.getCapabilities(); if(c&&c.torch) st.w.querySelector('[data-scx="torch"]').hidden=false; if(c&&c.focusMode&&c.focusMode.includes('continuous')) tr.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(()=>{}); }catch(_){}
    msg.textContent='Đang tải bộ đọc mã…';
    let det; try{ det=await detector(); }catch(e){ msg.textContent='Không tải được bộ đọc mã. Kiểm tra mạng, hoặc gõ mã ở ô bên dưới.'; return false; }
    msg.textContent='Giữ mã vạch nằm ngang trong khung, cách 10–20 cm';
    const cv=document.createElement('canvas'), ctx=cv.getContext('2d',{willReadFrequently:true});
    let busy=false;
    const tick=async()=>{ if(st.stopped) return;
      const v=st.video; if(!busy&&v.readyState>=2&&v.videoWidth){ busy=true;
        try{ // cắt vùng giữa khung (giống khung trên màn hình), thu nhỏ còn tối đa 960px để giải mã nhanh
          const vw=v.videoWidth, vh=v.videoHeight, sx=vw*0.06, sy=vh*0.18, sw=vw*0.88, sh=vh*0.64, k=Math.min(1,960/sw);
          cv.width=Math.round(sw*k); cv.height=Math.round(sh*k); ctx.drawImage(v,sx,sy,sw,sh,0,0,cv.width,cv.height);
          const r=await det.run(cv,ctx); if(r&&r.rawValue) await st.handle(r.rawValue,r.format);
        }catch(_){} busy=false; }
      st.timer=setTimeout(tick,det.name==='native'?90:160); };
    tick(); return true;
  }catch(e){
    msg.textContent=e&&e.name==='NotAllowedError'?'Chưa cho phép dùng camera. Bấm biểu tượng ổ khóa (hoặc aA) trên thanh địa chỉ, cho phép Camera rồi mở lại.':e&&(e.name==='NotFoundError'||e.name==='OverconstrainedError')?'Máy không có camera. Gõ mã hoặc dùng máy quét cầm tay ở ô bên dưới.':'Không mở được camera ('+(e&&e.name||'lỗi')+'). Gõ mã ở ô bên dưới.';
    return false; }
}
function close(){ const st=ov; if(!st) return; ov=null; st.stopped=true; clearTimeout(st.timer);
  if(st.stream) st.stream.getTracks().forEach(t=>t.stop()); st.w.remove(); if(st.o.onClose) try{ st.o.onClose(); }catch(_){} }
document.addEventListener('visibilitychange',()=>{ if(document.hidden&&ov) close(); });

/* Gán mã lạ cho một sản phẩm ngay trong lớp quét */
function assignBox(box,code,o,handle){
  const g=gs1(code), c=g&&g.gtin?g.gtin:code;
  const P=(S.products||[]).filter(p=>p.status==='Active');
  const id='scx-dl-'+Date.now();
  box.innerHTML='<div class="scx-as"><span>Mã <b>'+esc(c)+'</b> chưa gán cho sản phẩm nào. Gán cho:</span>'
    +'<div><input list="'+id+'" placeholder="Gõ tên hoặc mã sản phẩm"><datalist id="'+id+'">'+P.map(p=>'<option value="'+esc(p.code+' – '+p.name)+'">').join('')+'</datalist></div>'
    +'<div><select><option value="barcode">là mã của 1 '+'đơn vị tính chính</option><option value="altBarcode">là mã của thùng / bao (đơn vị quy đổi)</option></select><button type="button">Gán mã</button></div></div>';
  const inp=box.querySelector('input'), sel=box.querySelector('select');
  box.querySelector('button').onclick=()=>{ const v=fold(inp.value.trim()); const p=P.find(x=>fold(x.code+' – '+x.name)===v)||P.find(x=>fold(x.code)===v)||P.find(x=>fold(x.name)===v);
    if(!p){ toast('Chọn một sản phẩm trong danh sách.',true); return; }
    const f=sel.value; if(f==='altBarcode'&&!(p.altUnit&&+p.altFactor>0)){ toast(p.name+' chưa khai báo đơn vị quy đổi. Gán làm mã đơn vị chính hoặc sửa sản phẩm trước.',true); return; }
    const own=barcodeOwner(c,p.id); if(own){ toast('Mã đã gán cho '+own.code+' – '+own.name+'.',true); return; }
    const before=p[f]||''; p[f]=splitCodes(before).concat(c).join(', ');
    aud('Gán mã vạch',p.code,before,p[f],'Quét mã'); save(); box.innerHTML=''; toast('Đã gán mã '+c+' cho '+p.name);
    handle(code,'assign'); };
  setTimeout(()=>inp.focus(),30);
}

/* =====================  ÁP VÀO CHỨNG TỪ  ===================== */
const DOC_KINDS=['receipts','openings','outbounds','returns','disposals','adjustments'];
const LOC_KINDS=['receipts','openings'];
const fqx=n=>fq(r6(n));
function docCtx(){ return ROUTE[0]==='doc'&&ED&&ED.doc&&DOC_KINDS.includes(ED.kind); }
function applyDoc(r,mult){
  if(!docCtx()) return {ok:false,msg:'Không ở trên phiếu.'};
  if(locked()) return {ok:false,msg:'Phiếu không còn ở trạng thái nháp hoặc bạn không có quyền sửa.'};
  const d=ED.doc, k=ED.kind;
  if(!r) return {ok:false,msg:'Mã trống.'};
  if(r.type==='location'){
    if(!LOC_KINDS.includes(k)) return {ok:false,msg:'Phiếu này không dùng vị trí kho (mã vị trí '+r.loc.code+').'};
    if(d.warehouseId&&r.loc.warehouseId&&r.loc.warehouseId!==d.warehouseId) return {ok:false,msg:'Vị trí '+r.loc.code+' thuộc kho '+wName(r.loc.warehouseId)+', không phải kho của phiếu.'};
    if(r.loc.status&&r.loc.status!=='Active') return {ok:false,msg:'Vị trí '+r.loc.code+' đang ngừng dùng.'};
    ED.scanLoc=r.loc.code; let n=0; d.lines.forEach(l=>{ if(l.productId&&!l.location){ l.location=r.loc.code; n++; } }); render();
    return {ok:true,msg:'Vị trí '+r.loc.code+(r.loc.name?' – '+r.loc.name:''),sub:'Hàng quét tiếp theo cất vào vị trí này'+(n?'; đã gán cho '+n+' dòng chưa có vị trí.':'.'),short:'Vị trí '+r.loc.code}; }
  if(r.type==='doc') return {ok:false,msg:'Đây là số phiếu '+r.doc.no+', không phải mã hàng.'};
  if(r.type!=='product'&&r.type!=='lot') return {ok:false,unknown:true,msg:'Không tìm thấy mã '+r.code,sub:'Không khớp mã vạch, mã sản phẩm, LOT hay vị trí kho nào.'};
  const p=r.p; if(p.status&&p.status!=='Active') return {ok:false,msg:p.code+' – '+p.name+' đang ngừng dùng (Inactive).'};
  const units=(r.count>0?r.count:1)*mult, add=r6(units*r.factor); if(!(add>0)) return {ok:false,msg:'Số lượng mỗi lần quét phải lớn hơn 0.'};
  let lot=k==='outbounds'?'':(r.lot||'');
  const real=k==='outbounds'?r.lot||'':'', exp=k==='outbounds'?r.exp||(real&&(allLayers(S).find(L=>L.productId===p.id&&L.lot===real&&L.expDate)||{}).expDate)||'':'';
  if(exp&&exp<(d.date||todayISO())&&d.outType==='Sales') return {ok:false,msg:'HẾT HẠN '+fd(exp)+'. Không giao lô này.',sub:p.name+(real?' · LOT '+real:'')};
  const qk=l=>k==='adjustments'&&l.adj==='qty'?'delta':'qty';
  let l, idx;
  if(k==='returns'){
    idx=d.lines.findIndex(x=>x.productId===p.id&&(!lot||x.lot===lot));
    if(idx<0) return {ok:false,msg:p.name+(lot?' (LOT '+lot+')':'')+' không có trong phiếu xuất gốc.'};
    l=d.lines[idx];
  } else {
    const ok=x=>x.productId===p.id&&(k!=='adjustments'||x.adj!=='price')&&(!LOC_KINDS.includes(k)||!ED.scanLoc||(x.location||'')===ED.scanLoc)&&(k==='outbounds'?!real||!x.realLot||x.realLot===real:!lot||!x.lot||x.lot===lot);
    for(let i=d.lines.length-1;i>=0;i--){ if(ok(d.lines[i])&&(!lot||d.lines[i].lot===lot)){ idx=i; break; } }
    if(idx==null) for(let i=d.lines.length-1;i>=0;i--){ if(ok(d.lines[i])){ idx=i; break; } }
    if(idx==null){ idx=d.lines.findIndex(x=>!x.productId); if(idx<0){ d.lines.push(blankLine(k)); idx=d.lines.length-1; } const n=d.lines[idx]; n.productId=p.id; n[qk(n)]=''; }
    l=d.lines[idx];
    if(lot&&'lot' in l&&!l.lot) l.lot=lot; if(real){ l.realLot=real; if(exp) l.realExp=exp; }
    if(LOC_KINDS.includes(k)&&ED.scanLoc&&!l.location) l.location=ED.scanLoc;
    if(k==='receipts'){ if(r.mfg&&!l.mfgDate) l.mfgDate=r.mfg; if(r.exp&&!l.expDate) l.expDate=r.exp;
      if(l.mfgDate&&!l.expDate&&+p.shelfMonths>0){ const t=new Date(l.mfgDate+'T00:00:00Z'); t.setUTCMonth(t.getUTCMonth()+ +p.shelfMonths); l.expDate=t.toISOString().slice(0,10); } }
  }
  const key=qk(l); l[key]=String(r6((+l[key]||0)+add));
  render();
  const u=r.unit||p.unit, packTxt=r.factor!==1?' (= '+fqx(add)+' '+p.unit+')':'';
  let warn='';
  if(k==='outbounds'||k==='disposals'){ const av=k==='disposals'&&l.lot?layersOf(p.id,d.warehouseId).filter(x=>x.lot===l.lot).reduce((s,x)=>s+x.remaining,0):availQty(p.id,d.warehouseId); if(+l[key]>av+1e-9) warn='Vượt tồn khả dụng (còn '+fqx(av)+' '+p.unit+').'; }
  if(real&&window.SF_FIELD){ const F=SF_FIELD.fifoLots(p.id,d.warehouseId,+l.qty); if(F.length&&!F.includes(real)) warn=(warn?warn+' ':'')+'LOT '+real+' khác LOT phần mềm chọn ('+F.join(', ')+').'; }
  return {ok:true,warn:!!warn,msg:'+'+fqx(units)+' '+u+packTxt+' · '+p.name,sub:'Dòng '+(idx+1)+(l.lot?' · LOT '+l.lot:'')+(l.location?' · '+l.location:'')+': '+fqx(+l[key])+' '+p.unit+(warn?'. '+warn:''),short:'+'+fqx(units)+' '+u+' '+p.name};
}

/* =====================  TÌM NHANH  ===================== */
function findIt(r){
  if(!r) return {ok:false,msg:'Mã trống.'};
  UI.drawer=[]; UI.modal=null;
  if(r.type==='product'){ setTimeout(()=>{ UI.drawer=[{t:'product',p:r.p.id,w:''}]; render(); },0); return {ok:true,close:0,msg:r.p.name}; }
  if(r.type==='lot'){ setTimeout(()=>{ UI.layers.lot=r.lot; UI.layers.st=''; if(parseRoute()[0]==='layers') render(); else go('layers'); },0); return {ok:true,close:0,msg:'LOT '+r.lot}; }
  if(r.type==='doc'){ setTimeout(()=>ACT.goDoc({a:r.kind,b:r.doc.id}),0); return {ok:true,close:0,msg:r.doc.no}; }
  if(r.type==='location'){ setTimeout(()=>{ if(UI.loc){ UI.loc.q=r.loc.code; UI.loc.view='loc'; } if(ROUTE[0]==='r'&&ROUTE[1]==='loc') render(); else go('r/loc'); },0); return {ok:true,close:0,msg:'Vị trí '+r.loc.code}; }
  if(window.SMART_SEARCH){ setTimeout(()=>SMART_SEARCH.open(r.code),0); return {ok:true,close:0,msg:'Tìm '+r.code}; }
  return {ok:false,unknown:true,msg:'Không tìm thấy mã '+r.code};
}

/* =====================  NGỮ CẢNH & NÚT  ===================== */
const fieldApi=()=>window.SF_FIELD&&SF_FIELD.scanTarget&&SF_FIELD.scanTarget();
function scanHere(){
  if(docCtx()&&!locked()) return open({title:'Quét hàng vào '+(KIND_ROUTE[ED.kind]||'phiếu').toLowerCase(),hint:'Mỗi lần quét cộng số lượng vào dòng. Quét mã vị trí kho để đổi vị trí cất.',continuous:true,mult:true,onCode:(c,f,x)=>applyDoc(resolve(c),x.mult)});
  const F=fieldApi();
  if(F==='form') return open({title:'Quét hàng vào phiếu',hint:'Mỗi lần quét cộng vào dòng cùng sản phẩm.',continuous:true,mult:SF_FIELD.scanMult(),onCode:(c,f,x)=>SF_FIELD.scanApply(resolve(c),x.mult)});
  if(F==='stock') return open({title:'Quét để tra tồn',assign:false,onCode:c=>{ const r=resolve(c); SF_FIELD.scanFind(r,c); return {ok:true,close:0,msg:r&&r.p?r.p.name:c}; }});
  return open({title:'Quét để tìm',hint:'Quét mã sản phẩm, LOT, vị trí kho hoặc số phiếu.',onCode:c=>findIt(resolve(c))});
}
ACT.scan=()=>scanHere();
/* Quét một ô trong form danh mục (mã vạch sản phẩm) */
ACT.scanField=d=>{ const k=d.a; if(!UI.mf) return;
  open({title:'Quét mã vạch',assign:false,onCode:c=>{ const g=gs1(c), code=g&&g.gtin?g.gtin:String(c).trim(); const m=UI.mf; if(!m) return {ok:false,msg:'Form đã đóng.'};
    const own=barcodeOwner(code,m.id); if(own) return {ok:false,msg:'Mã '+code+' đã gán cho '+own.code+' – '+own.name+'.'};
    const cur=splitCodes(m.data[k]); if(!cur.includes(code)) cur.push(code); m.data[k]=cur.join(', ');
    const i=document.querySelector('[data-mf="'+k+'"]'); if(i) i.value=m.data[k];
    return {ok:true,msg:'Đã nhận mã '+code}; }}); };

/* Nút quét trên thanh trên (mọi màn hình) */
const _shell=shell;
shell=function(c){ return _shell(c).replace('<span class="sp"></span>','<button class="scan-top" type="button" data-act="scan" title="Quét mã vạch / QR" aria-label="Quét mã vạch">'+ico('scan')+'<span>Quét mã</span></button><span class="sp"></span>'); };
/* Nút "Quét mã" cạnh "Thêm dòng" trên các phiếu */
window.SCAN_BTN=()=>docCtx()&&!locked()?'<button class="btn sm scan-btn" data-act="scan" title="Quét mã vạch bằng camera hoặc máy quét cầm tay">'+ico('scan')+'Quét mã</button> ':'';
css();

/* =====================  MÁY QUÉT CẦM TAY (gõ như bàn phím)  ===================== */
// Ký tự đến rất nhanh (< 40 ms/ký tự) và kết thúc bằng Enter/Tab khi không đứng trong ô nhập nào → coi là một lần quét.
let buf='', lastT=0;
document.addEventListener('keydown',e=>{
  if(ov||e.ctrlKey||e.metaKey||e.altKey) return;
  const t=e.target; if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  if(UI.modal) return;
  const now=performance.now(); if(now-lastT>60) buf=''; lastT=now;
  if(e.key==='Enter'||e.key==='Tab'){ if(buf.length>=4){ const code=buf; buf=''; e.preventDefault(); wedge(code); } else buf=''; return; }
  if(e.key.length===1){ buf+=e.key; if(buf.length>=4) e.preventDefault(); }
},true);
function wedge(code){
  let r;
  if(docCtx()&&!locked()) r=applyDoc(resolve(code),1);
  else if(fieldApi()==='form') r=SF_FIELD.scanApply(resolve(code),1);
  else if(fieldApi()==='stock'){ SF_FIELD.scanFind(resolve(code),code); return; }
  else r=findIt(resolve(code));
  beep(!!(r&&r.ok)); if(r&&r.msg&&!r.close&&r.close!==0) toast(r.msg+(r.sub?' · '+r.sub:''),!r.ok);
}

window.SF_SCAN={open,close,resolve,gs1,splitCodes,barcodeOwner,applyDoc};
})();
