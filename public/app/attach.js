/* Tệp đính kèm chứng từ theo nhóm: hợp đồng mua bán, chứng từ thanh toán tiền mặt, biên bản giao nhận, hóa đơn / bảng kê, ảnh hàng hóa / phiếu cân, khác.
 * Ảnh hoặc PDF, mỗi tệp tối đa 1 MB (ảnh lớn tự nén), tối đa 3 tệp mỗi nhóm.
 * Chứng từ mới chưa lưu vẫn chọn tệp được: tệp chờ trong trình duyệt và tự tải lên ngay khi chứng từ được lưu (Lưu nháp, Gửi duyệt hoặc Ghi sổ). */
(function(){
const PER_CAT=3, MAXB=1024*1024, ATT={}, BUSY={};
const C={
  contract:{l:'Hợp đồng mua bán',h:'Hợp đồng, phụ lục, đơn đặt hàng: soạn, ký đủ trước khi giao dịch'},
  cash:{l:'Chứng từ thanh toán tiền mặt',h:'Phiếu chi có chữ ký người nhận, giấy biên nhận'},
  delivery:{l:'Biên bản giao nhận',h:'Biên bản có chữ ký người giao, nhận; ảnh chụp kèm CCCD đặt cạnh chữ ký'},
  invoice:{l:'Hóa đơn / bảng kê',h:'Hóa đơn của người bán, bảng kê có chữ ký'},
  photo:{l:'Ảnh hàng hóa, phiếu cân',h:'Ảnh lô hàng, ảnh cân, ảnh xe'},
  bol:{l:'Vận đơn',h:'Vận đơn (B/L), phiếu gửi hàng của nhà xe'},
  vat:{l:'Hóa đơn giá trị gia tăng',h:'Hóa đơn GTGT (hóa đơn điện tử) xuất cho khách'},
  commercial:{l:'Hóa đơn thương mại',h:'Commercial invoice, packing list'},
  customs:{l:'Tờ khai hải quan',h:'Tờ khai xuất khẩu, thông báo thông quan'},
  phyto:{l:'Giấy kiểm dịch thực vật',h:'Phytosanitary certificate do Chi cục KDTV cấp'},
  co:{l:'Giấy chứng nhận xuất xứ (C/O)',h:'C/O mẫu E, form B…'},
  lab:{l:'Phiếu kiểm nghiệm',h:'Dư lượng thuốc BVTV, kim loại nặng, vàng O'},
  cert:{l:'Chứng nhận chất lượng, hợp quy',h:'CO/CQ của lô hàng, giấy chứng nhận hợp quy, phiếu kiểm nghiệm chất lượng'},
  count:{l:'Biên bản kiểm kê',h:'Có chữ ký thủ kho, kế toán'},
  value:{l:'Biên bản xác định giá trị',h:'Số lượng, giá trị hàng hỏng, nguyên nhân; kèm ảnh'},
  decision:{l:'Quyết định hủy',h:'Người đại diện ký, có đóng dấu'},
  record:{l:'Biên bản hủy',h:'Lập khi hủy xong, có chữ ký người chứng kiến'},
  other:{l:'Khác',h:'Giấy tờ khác liên quan'},
};
// Ngành phân bón, thuốc BVTV, vật tư nông nghiệp: tên nhóm và hồ sơ bắt buộc khác ngành nông sản tươi.
const INP=()=>!!(window.BIZ&&BIZ.isTrade()); // ngành mua bán có hóa đơn: vật tư nông nghiệp, FMCG
const FM=()=>!!(window.BIZ&&BIZ.isFmcg());
const CI={
  contract:{l:'Hợp đồng / đơn đặt hàng',h:'Hợp đồng đại lý, đơn đặt hàng, xác nhận đơn của nhà cung cấp hoặc khách hàng'},
  delivery:{l:'Phiếu giao hàng / biên bản giao nhận',h:'Phiếu giao hàng có chữ ký người giao, người nhận; biên bản kiểm đếm'},
  invoice:{l:'Hóa đơn GTGT đầu vào',h:'Hóa đơn điện tử của nhà cung cấp (bản PDF hoặc bản thể hiện)'},
  vat:{l:'Hóa đơn GTGT bán ra',h:'Hóa đơn điện tử xuất cho khách hàng'},
  photo:{l:'Ảnh hàng hóa, nhãn mác',h:'Ảnh lô hàng, nhãn có số đăng ký, ngày sản xuất, hạn dùng'},
  bol:{l:'Phiếu gửi hàng, vận chuyển',h:'Phiếu gửi hàng của nhà xe, đơn vị vận chuyển'},
};
// FMCG: như trên, chỉ khác gợi ý ở vài nhóm.
const CF={
  contract:{h:'Hợp đồng phân phối, đơn đặt hàng, xác nhận đơn của nhà cung cấp hoặc khách hàng'},
  photo:{h:'Ảnh lô hàng, nhãn có ngày sản xuất, hạn dùng'},
  cert:{l:'Chứng nhận chất lượng, công bố sản phẩm',h:'CO/CQ của lô hàng, hồ sơ công bố, phiếu kiểm nghiệm'},
};
const CC=k=>INP()?Object.assign({},C[k],CI[k],FM()?CF[k]:null):C[k];
// Nhóm tệp theo loại chứng từ; nhóm cuối luôn là "Khác".
const KIND_CATS={
  receipts:['contract','cash','delivery','invoice','photo','other'],
  outbounds:['contract','bol','delivery','vat','commercial','customs','other'],
  costs:['invoice','cash','contract','other'],
  returns:['delivery','invoice','photo','other'],
  disposals:['count','value','decision','record','photo','other'],
};
// Phiếu xuất khẩu có thêm nhóm giấy tờ xuất khẩu.
const EXPORT_CATS=['phyto','co','lab'];
const isExp=d=>{ const X=window.OPS_EXPORT; return !!(X&&d&&X.isExport(d)); };
const KIND_CATS_IN={
  receipts:['contract','invoice','delivery','cert','cash','photo','other'],
  outbounds:['contract','delivery','vat','bol','other'],
};
// Phiếu có phần hiện trường: thêm nhóm ảnh hàng giao, biên nhận tiền thu tại chỗ.
const withField=(L,d)=>{ if(d&&(d.fieldBy||d.delivery||d.collect)) L.splice(L.length-1,0,...['cash','photo'].filter(c=>!L.includes(c)&&(c==='photo'||d.collect))); return L; };
function catKeys(k,d){ if(INP()&&KIND_CATS_IN[k]) return k==='outbounds'?withField(KIND_CATS_IN[k].slice(),d):KIND_CATS_IN[k].slice(); const L=(KIND_CATS[k]||['invoice','photo','other']).slice(); if(k==='outbounds'&&isExp(d)) L.splice(L.length-1,0,...EXPORT_CATS); return k==='outbounds'?withField(L,d):L; }
const catsOf=(k,d)=>catKeys(k,d).map(x=>Object.assign({k:x},CC(x)));
/* Hồ sơ bắt buộc
 * Phiếu nhập: hợp đồng mua bán, biên bản giao nhận, hóa đơn / bảng kê; chứng từ thanh toán tiền mặt khi có trả tiền mặt
 *   (hoặc người bán cá nhân dùng bảng kê 02 mà chưa có phiếu chi chuyển khoản).
 * Phiếu xuất bán: hợp đồng mua bán, vận đơn, biên bản giao nhận, hóa đơn GTGT; xuất khẩu thêm hóa đơn thương mại, tờ khai hải quan, giấy KDTV. */
function needCash(d){
  const ps=(Array.isArray(S.payments)?S.payments:[]).filter(p=>p.type==='PAY'&&p.status!=='CANCELLED'&&(p.docIds||[]).includes(d.id));
  if(ps.length) return ps.some(p=>p.method==='Tiền mặt');
  const D=window.DEBT; return !!(D&&D.isBk&&D.isBk(d));
}
function reqCats(k,d){
  if(!d||d.status==='CANCELLED') return [];
  // Phiếu hủy lập trước khi có quy trình này thì không nhắc. Chỉ nhắc, không chặn ghi sổ.
  if(k==='disposals') return d.createdAt&&d.createdAt<'2026-12-28'?[]:['count','value','decision','record'];
  if(INP()){ // Vật tư nông nghiệp: nhập có hóa đơn GTGT + phiếu giao hàng; bán có phiếu giao hàng + hóa đơn GTGT.
    if(k==='receipts'){ const r=['invoice','delivery']; if(needCash(d)) r.push('cash'); return r; }
    if(k==='outbounds') return d.outType==='Sales'?['delivery','vat']:[];
    return []; }
  if(k==='receipts'){ const r=['contract','delivery','invoice']; if(needCash(d)) r.splice(1,0,'cash'); return r; }
  if(k==='outbounds'){ if(d.outType!=='Sales') return []; const r=['contract','bol','delivery','vat']; if(isExp(d)) r.push('commercial','customs','phyto'); return r; }
  return [];
}
const CATK=Object.keys(C);
const catOf=f=>CATK.includes(f.category)?f.category:'other';
const key=(k,id)=>k+'|'+id;
const kb=n=>n>=1048576?(n/1048576).toFixed(2).replace('.',',')+' MB':Math.max(1,Math.round(n/1024))+' KB';
// Tệp chờ của chứng từ chưa lưu: PEND[kind] = [{id, cat, file}]
const PEND={};

async function load(k,id,force){
  const K=key(k,id); if(ATT[K]&&!force) return ATT[K];
  const r=await fetch('/api/files?kind='+encodeURIComponent(k)+'&doc='+encodeURIComponent(id),{credentials:'same-origin'});
  const j=await r.json().catch(()=>({})); if(!r.ok) throw new Error(j.message||'Không tải được tệp đính kèm');
  ATT[K]=j.files||[]; return ATT[K];
}
function shrink(file){
  return new Promise((res,rej)=>{
    const img=new Image(), url=URL.createObjectURL(file);
    img.onload=()=>{ URL.revokeObjectURL(url);
      let w=img.naturalWidth, h=img.naturalHeight; const m=1800; if(Math.max(w,h)>m){ const s=m/Math.max(w,h); w=Math.round(w*s); h=Math.round(h*s); }
      const c=document.createElement('canvas'); c.width=w; c.height=h; const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,w,h); g.drawImage(img,0,0,w,h);
      let q=0.85; const step=()=>c.toBlob(b=>{ if(!b) return rej(new Error('Không nén được ảnh'));
        if(b.size<=MAXB||q<0.4){ if(b.size>MAXB) return rej(new Error('Ảnh vẫn lớn hơn 1 MB sau khi nén')); res(new File([b],file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'})); }
        else { q-=0.12; step(); } },'image/jpeg',q); step(); };
    img.onerror=()=>{ URL.revokeObjectURL(url); rej(new Error('Không đọc được ảnh '+file.name+'. Hãy dùng JPG hoặc PNG.')); };
    img.src=url; });
}
// Kiểm tra, nén ảnh; trả về File sẵn sàng tải lên hoặc null.
async function prep(f){
  if(f.type==='application/pdf'){ if(f.size>MAXB){ toast(f.name+': PDF lớn hơn 1 MB, hãy nén hoặc chụp lại.',true); return null; } return f; }
  if(/^image\//.test(f.type)){ return (f.size>MAXB||!/^image\/(jpeg|png|webp|gif)$/.test(f.type))?await shrink(f):f; }
  toast(f.name+': chỉ nhận ảnh hoặc PDF.',true); return null;
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function post(k,id,cat,f,tries){
  const fd=new FormData(); fd.append('kind',k); fd.append('doc',id); fd.append('category',cat); fd.append('file',f,f.name);
  for(let i=0;;i++){
    const r=await fetch('/api/files',{method:'POST',body:fd,credentials:'same-origin'}); const j=await r.json().catch(()=>({}));
    if(r.ok) return j;
    // Chứng từ vừa lưu có thể chưa kịp đồng bộ lên máy chủ: chờ rồi thử lại.
    if(r.status===404&&i<(tries||0)){ await sleep(1500); continue; }
    throw new Error(j.message||'Tải lên thất bại');
  }
}
const countCat=(files,cat)=>(files||[]).filter(f=>catOf(f)===cat).length;
const catIn=(k,f,d)=>{ const c=catOf(f); return catKeys(k,d).includes(c)?c:'other'; };

// Số tệp theo nhóm của mọi chứng từ (để cảnh báo thiếu hồ sơ ở danh sách và Bảng tổng quan).
let SUM=null, SUMBUSY=false;
function loadSum(){
  if(SUMBUSY) return; SUMBUSY=true;
  fetch('/api/files?summary=1',{credentials:'same-origin'}).then(r=>r.ok?r.json():null).then(j=>{ if(!j) return; const m={};
    (j.summary||[]).forEach(([k,id,c,n])=>{ const K=key(k,id); (m[K]=m[K]||{})[c]=(m[K][c]||0)+n; }); SUM=m; render(); }).catch(()=>{}).finally(()=>{ SUMBUSY=false; });
}
function syncSum(k,id){ if(!SUM) return; const L=ATT[key(k,id)]; if(!L) return; const m={}; L.forEach(f=>{ const c=catOf(f); m[c]=(m[c]||0)+1; }); SUM[key(k,id)]=m; }
// Nhóm bắt buộc còn thiếu; null khi chưa biết (chưa tải số liệu tệp).
function missing(k,d,isNew){
  const req=reqCats(k,d); if(!req.length) return [];
  let have;
  if(isNew){ have={}; (PEND[k]||[]).forEach(p=>{ have[p.cat]=1; }); }
  else { const L=ATT[key(k,d.id)]; if(L){ have={}; L.forEach(f=>{ have[catOf(f)]=1; }); } else if(SUM) have=SUM[key(k,d.id)]||{}; else return null; }
  return req.filter(c=>!have[c]);
}
window.DOC_FILES={list:(k,id)=>load(k,id,true),has:(k,id)=>{ if(!SUM){ loadSum(); return null; } return SUM[key(k,id)]||{}; },prep:f=>prep(f),post:(k,id,c,f,t)=>post(k,id,c,f,t).then(j=>{ delete ATT[key(k,id)]; return j; }),pending:k=>(PEND[k]||[]).length,reqCats,missing,label:c=>(CC(c)||{}).l||c,loadSum,ready:()=>!!SUM};

async function upload(k,id,cat,files){
  const K=key(k,id); const room=PER_CAT-(ATT[K]||[]).filter(f=>catIn(k,f,ED&&ED.doc)===cat).length;
  if(room<=0){ toast('Nhóm này đã đủ '+PER_CAT+' tệp.',true); return; }
  const list=[...files]; if(list.length>room) toast('Chỉ thêm được '+room+' tệp nữa vào nhóm này (tối đa '+PER_CAT+').',true);
  BUSY[K+cat]=true; render();
  try{
    for(const f0 of list.slice(0,room)){ const f=await prep(f0); if(f) await post(k,id,cat,f,0); }
    await load(k,id,true); syncSum(k,id); toast('Đã đính kèm tệp');
  }catch(e){ toast(e.message||String(e),true); }
  finally{ BUSY[K+cat]=false; render(); }
}
async function stage(k,cat,files){
  const P=PEND[k]=PEND[k]||[]; const room=PER_CAT-P.filter(p=>p.cat===cat).length;
  if(room<=0){ toast('Nhóm này đã đủ '+PER_CAT+' tệp.',true); return; }
  const list=[...files]; if(list.length>room) toast('Chỉ thêm được '+room+' tệp nữa vào nhóm này (tối đa '+PER_CAT+').',true);
  BUSY['new|'+k+cat]=true; render();
  try{ for(const f0 of list.slice(0,room)){ const f=await prep(f0); if(f) P.push({id:Math.random().toString(36).slice(2),cat,file:f,url:/^image\//.test(f.type)?URL.createObjectURL(f):''}); } }
  catch(e){ toast(e.message||String(e),true); }
  finally{ BUSY['new|'+k+cat]=false; render(); }
}
// Sau khi chứng từ mới được lưu: tải các tệp chờ lên đúng chứng từ.
async function flushPending(k,id){
  const P=PEND[k]; if(!P||!P.length) return; delete PEND[k];
  const K=key(k,id); BUSY['F'+K]=true;
  try{ if(typeof flushSave==='function') await flushSave(true); }catch(e){}
  let ok=0;
  for(const p of P){ try{ await post(k,id,p.cat,p.file,6); ok++; if(p.url) URL.revokeObjectURL(p.url); }catch(e){ toast(p.file.name+': '+(e.message||e),true); } }
  BUSY['F'+K]=false;
  try{ await load(k,id,true); syncSum(k,id); }catch(e){}
  if(ok) toast('Đã tải lên '+ok+' tệp đính kèm');
  render();
}
async function del(k,id,fid){
  try{ const r=await fetch('/api/files/'+fid,{method:'DELETE',credentials:'same-origin'}); const j=await r.json().catch(()=>({}));
    if(!r.ok) throw new Error(j.message||'Không xóa được'); await load(k,id,true); syncSum(k,id); toast('Đã xóa tệp'); }
  catch(e){ toast(e.message||String(e),true); }
  render();
}

// Bấm vào tệp thì xem ngay trên trang (viewer.js). at: các thuộc tính data- để biết mở tệp nào.
const thumb=(at,f)=>'<button type="button" class="att-th'+(/^image\//.test(f.mime)?'':' pdf')+'" '+at+' aria-label="Xem '+esc(f.name)+'">'+(/^image\//.test(f.mime)?FV.img(f):'PDF')+'</button>';
const noteOf=(k,f,d)=>[CC(catIn(k,f,d)).l,kb(f.size),f.created_by].filter(Boolean).join(' · ');
// Xếp theo đúng thứ tự nhóm đang hiện để nút trước / sau đi lần lượt
const inOrder=(k,d,L,cat)=>catsOf(k,d).flatMap(c=>L.filter(f=>cat(f)===c.k));
// Phiếu từ hiện trường: ghi rõ phần nào người ở hiện trường phải chụp, phần nào văn phòng bổ sung.
function whoBrings(k,d){ const s=SF_FIELD.splitMiss(k,d), n=L=>L.map(c=>esc(CC(c).l)).join(', '); return (s.field.length?'Hiện trường ('+esc(d.fieldBy)+'): '+n(s.field)+'. ':'')+(s.office.length?'Văn phòng: '+n(s.office)+'. ':''); }
function panel(k,d,isNew){
  const ro=!(can(CREATE_PERM[k])||can('post')||can('approve')), posted=!isNew&&(d.status==='POSTED'||d.status==='CANCELLED');
  const canDel=!ro&&(!posted||can('settings'));
  const K=isNew?'new|'+k:key(k,d.id), files=isNew?null:ATT[K], pend=isNew?(PEND[k]||[]):[];
  const loading=!isNew&&!files;
  const total=isNew?pend.length:(files||[]).length;
  const req=reqCats(k,d), miss=loading?null:missing(k,d,isNew);
  const cards=catsOf(k,d).map(c=>{
    let items='', n=0;
    if(isNew){ const L=pend.filter(p=>p.cat===c.k); n=L.length;
      items=L.map(p=>'<div class="att-it">'+'<button type="button" class="att-th'+(p.url?'':' pdf')+'" data-act="attPeek" data-a="'+k+'" data-b="'+esc(p.id)+'" aria-label="Xem '+esc(p.file.name)+'">'+(p.url?'<img src="'+p.url+'" alt="'+esc(p.file.name)+'">':'PDF')+'</button><div class="att-meta"><span class="att-nm" title="'+esc(p.file.name)+'">'+esc(p.file.name)+'</span><small>'+kb(p.file.size)+' · chờ lưu</small></div><button class="att-x" data-act="attUnstage" data-a="'+k+'" data-b="'+esc(p.id)+'" title="Bỏ tệp" aria-label="Bỏ tệp '+esc(p.file.name)+'">'+ico('x')+'</button></div>').join('');
    } else if(files){ const L=files.filter(f=>catIn(k,f,d)===c.k); n=L.length;
      items=L.map(f=>{ const at='data-act="attView" data-a="'+k+'" data-b="'+esc(d.id)+'" data-c="'+esc(f.id)+'"'; return '<div class="att-it">'+thumb(at,f)+'<div class="att-meta"><button type="button" class="att-ln" '+at+' title="'+esc(f.name)+'">'+esc(f.name)+'</button><small>'+kb(f.size)+(f.created_by?' · '+esc(f.created_by):'')+'</small></div>'
        +(canDel?'<button class="att-x" data-act="attDel" data-a="'+k+'" data-b="'+esc(d.id)+'" data-c="'+esc(f.id)+'" title="Xóa tệp" aria-label="Xóa tệp '+esc(f.name)+'">'+ico('x')+'</button>':'')+'</div>'; }).join('');
    }
    const busy=BUSY[K+c.k]||BUSY['F'+K];
    const add=!ro&&!loading&&n<PER_CAT?'<label class="btn sm att-add'+(busy?' dis':'')+'">'+ico('upload')+(busy?'Đang xử lý…':'Thêm tệp')+'<input type="file" accept="image/*,application/pdf" multiple hidden data-att-k="'+k+'" data-att-id="'+esc(isNew?'':d.id)+'" data-att-cat="'+c.k+'"'+(isNew?' data-att-new="1"':'')+(busy?' disabled':'')+'></label>':'';
    const isReq=req.includes(c.k);
    return '<div class="att-cat'+(n?' has':'')+(isReq?' req':'')+(isReq&&!n&&!loading?' miss':'')+'" data-att-drop="'+c.k+'"><div class="att-ch"><div><b>'+esc(c.l)+(isReq?' <em class="att-rq">bắt buộc</em>':'')+'</b><small>'+esc(c.h)+'</small></div><span class="att-n">'+n+'/'+PER_CAT+'</span></div>'
      +(items?'<div class="att-list">'+items+'</div>':'<div class="att-empty">'+(loading?'Đang tải…':ro?'Chưa có tệp':'Kéo thả ảnh / PDF vào đây')+'</div>')+(add?'<div class="att-cf">'+add+'</div>':'')+'</div>';
  }).join('');
  const sub=isNew?(total?total+' tệp chờ, sẽ tự tải lên khi lưu chứng từ':'Chọn tệp ngay, tệp tự tải lên khi lưu chứng từ'):(loading?'':total+' tệp');
  return '<div class="panel att-panel" data-att="'+K+'"><div class="ph"><h2>Tệp đính kèm</h2><span class="hint">'+sub+' · ảnh hoặc PDF, mỗi tệp tối đa 1 MB (ảnh lớn tự nén), mỗi nhóm tối đa '+PER_CAT+' tệp</span></div><div class="pb">'
    +(miss&&miss.length?'<div class="alert warn att-warn" style="margin:0 0 12px">'+ico('flag')+' <span>Còn thiếu hồ sơ bắt buộc: <b>'+miss.map(c=>esc(CC(c).l)).join(', ')+'</b>. '+(!isNew&&d.fieldBy&&window.SF_FIELD?whoBrings(k,d):'')+(isNew?'Chọn tệp ngay, tệp tự tải lên khi lưu.':'Bổ sung để đủ chứng từ đối chiếu thuế, giao nhận.')+'</span></div>'
      :(req.length&&miss&&!miss.length?'<div class="alert info att-warn" style="margin:0 0 12px">'+ico('check')+' <span>Đủ hồ sơ bắt buộc.</span></div>':''))
    +'<div class="att-grid">'+cards+'</div></div></div>';
}

const _vDoc=vDoc;
vDoc=function(kind,k2){
  const html=_vDoc(kind,k2);
  if(!ED||!ED.doc) return html;
  if(ED.isNew) return html+panel(kind,ED.doc,true);
  if(!ED.doc.id) return html;
  const K=key(kind,ED.doc.id);
  if(!ATT[K]&&!BUSY['L'+K]){ BUSY['L'+K]=true; load(kind,ED.doc.id).then(()=>render()).catch(e=>{ ATT[K]=[]; toast(e.message,true); render(); }).finally(()=>{ BUSY['L'+K]=false; }); }
  return html+panel(kind,ED.doc,false);
};
// Khi chứng từ mới được lưu lần đầu: tải tệp chờ lên.
const _ensureSaved=ensureSaved;
ensureSaved=function(){ const wasNew=!!(ED&&ED.isNew), k=ED&&ED.kind; const d=_ensureSaved.apply(this,arguments); if(d&&wasNew&&PEND[k]&&PEND[k].length) setTimeout(()=>flushPending(k,d.id),0); return d; };
// Rời khỏi chứng từ mới mà chưa lưu: bỏ tệp chờ.
window.addEventListener('hashchange',()=>{ for(const k of Object.keys(PEND)){ if(!location.hash.startsWith('#/doc/'+k+'/')) { (PEND[k]||[]).forEach(p=>p.url&&URL.revokeObjectURL(p.url)); delete PEND[k]; } } });

ACT.attDel=d=>{ openModal({title:'Xóa tệp đính kèm',html:'<p>Xóa tệp này khỏi chứng từ? Thao tác được ghi vào nhật ký.</p>',actions:[{label:'Quay lại',fn:closeModal},{label:'Xóa tệp',cls:'d',fn:()=>{ closeModal(); del(d.a,d.b,d.c); }}]}); };
ACT.attView=d=>{ const doc=(S.docs[d.a]||[]).find(x=>x.id===d.b)||(ED&&ED.doc), L=inOrder(d.a,doc,ATT[key(d.a,d.b)]||[],f=>catIn(d.a,f,doc)); FV.open(L.map(f=>({id:f.id,url:f.url,name:f.name,mime:f.mime,note:noteOf(d.a,f,doc)})),L.findIndex(f=>String(f.id)===d.c)); };
ACT.attPeek=d=>{ const L=inOrder(d.a,ED&&ED.doc,PEND[d.a]||[],p=>p.cat); FV.open(L.map(p=>({file:p.file,name:p.file.name,mime:p.file.type,note:CC(p.cat).l+' · chờ lưu'})),L.findIndex(p=>p.id===d.b)); };
ACT.attUnstage=d=>{ const P=PEND[d.a]||[]; const i=P.findIndex(p=>p.id===d.b); if(i>=0){ if(P[i].url) URL.revokeObjectURL(P[i].url); P.splice(i,1); } render(); };
const go=(inp,files)=>{ if(inp.dataset.attNew) stage(inp.dataset.attK,inp.dataset.attCat,files); else upload(inp.dataset.attK,inp.dataset.attId,inp.dataset.attCat,files); };
document.addEventListener('change',e=>{ const i=e.target; if(i&&i.dataset&&i.dataset.attK&&i.files&&i.files.length){ go(i,i.files); i.value=''; } });
document.addEventListener('drop',e=>{ const c=e.target.closest&&e.target.closest('.att-cat[data-att-drop]'); if(!c||!e.dataTransfer.files.length) return; e.preventDefault(); c.classList.remove('drag'); const inp=c.querySelector('input[data-att-k]'); if(inp) go(inp,e.dataTransfer.files); else toast('Nhóm này không nhận thêm tệp.',true); });
document.addEventListener('dragover',e=>{ const c=e.target.closest&&e.target.closest('.att-cat[data-att-drop]'); if(c){ e.preventDefault(); c.classList.add('drag'); } });
document.addEventListener('dragleave',e=>{ const c=e.target.closest&&e.target.closest('.att-cat[data-att-drop]'); if(c&&!c.contains(e.relatedTarget)) c.classList.remove('drag'); });
window.ATTACH_CATS={C,KIND_CATS,EXPORT_CATS};

/* Danh sách phiếu nhập / phiếu xuất: lọc và đánh dấu phiếu thiếu hồ sơ bắt buộc */
const _vList=vList;
vList=function(kind){
  if(kind!=='receipts'&&kind!=='outbounds') return _vList(kind);
  const f=UI.list[kind]=UI.list[kind]||{st:'',wh:'',q:'',from:'',to:''};
  if(ROUTE[2]==='miss'){ f.miss='1'; history.replaceState(null,'','#/list/'+kind); }
  if(!SUM) loadSum();
  let h; const all=S.docs[kind];
  if(f.miss&&SUM){ S.docs[kind]=all.filter(d=>d.status!=='CANCELLED'&&(missing(kind,d)||[]).length); try{ h=_vList(kind); } finally{ S.docs[kind]=all; } } else h=_vList(kind);
  const sel=uiSel('list.'+kind+'.miss','Hồ sơ đính kèm',opt([{v:'',l:'Tất cả'},{v:'1',l:'Thiếu hồ sơ bắt buộc'}],f.miss||''));
  const i=h.indexOf('</div><div class="tw">'); if(i>0) h=h.slice(0,i)+sel+h.slice(i);
  if(SUM) h=h.replace(/data-b="([^"]+)"><td><b>([^<]*)<\/b><\/td>/g,(m,id,no)=>{ const d=all.find(x=>x.id===id); const ms=d&&d.status!=='CANCELLED'?missing(kind,d)||[]:[];
    return ms.length?'data-b="'+esc(id)+'"><td><b>'+no+'</b> <span class="pill warn att-flag" title="'+esc('Thiếu: '+ms.map(c=>CC(c).l).join(', '))+'">thiếu '+ms.length+' hồ sơ</span></td>':m; });
  return h;
};

/* Cảnh báo Bảng tổng quan: phiếu đã ghi sổ trong kỳ còn thiếu hồ sơ bắt buộc */
window.EXTRA_ALERTS=(window.EXTRA_ALERTS||[]).concat([function(from,to,add){
  if(!SUM){ loadSum(); return; }
  [['receipts','phiếu nhập'],['outbounds','phiếu xuất bán']].forEach(([k,nm])=>{
    const L=(S.docs[k]||[]).filter(d=>d.status==='POSTED'&&d.date>=from&&d.date<=to).map(d=>({d,m:missing(k,d)||[]})).filter(x=>x.m.length);
    if(!L.length) return;
    const top=Object.entries(L.flatMap(x=>x.m).reduce((m,c)=>(m[c]=(m[c]||0)+1,m),{})).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([c,n])=>CC(c).l+' ('+n+')').join('; ');
    add(L.length>=5?'warn':'info','acc',L.length+' '+nm+' thiếu hồ sơ đính kèm','Thiếu: '+top+'. Ví dụ: '+L.slice(0,4).map(x=>x.d.no).join(', ')+(L.length>4?'…':'')+'.','list/'+k+'/miss');
  });
}]);
})();
