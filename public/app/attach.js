/* Tệp đính kèm chứng từ theo nhóm: hợp đồng mua bán, chứng từ thanh toán tiền mặt, biên bản giao nhận, hóa đơn / bảng kê, ảnh hàng hóa / phiếu cân, khác.
 * Ảnh hoặc PDF, mỗi tệp tối đa 1 MB (ảnh lớn tự nén), tối đa 3 tệp mỗi nhóm.
 * Chứng từ mới chưa lưu vẫn chọn tệp được: tệp chờ trong trình duyệt và tự tải lên ngay khi chứng từ được lưu (Lưu nháp, Gửi duyệt hoặc Ghi sổ). */
(function(){
const PER_CAT=3, MAXB=1024*1024, ATT={}, BUSY={};
const C={
  contract:{l:'Hợp đồng mua bán',h:'Hợp đồng, phụ lục, đơn đặt hàng'},
  cash:{l:'Chứng từ thanh toán tiền mặt',h:'Phiếu chi có chữ ký người nhận, giấy biên nhận'},
  delivery:{l:'Biên bản giao nhận',h:'Biên bản giao nhận hàng, phiếu cân xác nhận'},
  invoice:{l:'Hóa đơn / bảng kê',h:'Hóa đơn của người bán, bảng kê có chữ ký'},
  photo:{l:'Ảnh hàng hóa, phiếu cân',h:'Ảnh lô hàng, ảnh cân, ảnh xe'},
  bol:{l:'Vận đơn',h:'Vận đơn (B/L), phiếu gửi hàng của nhà xe'},
  vat:{l:'Hóa đơn giá trị gia tăng',h:'Hóa đơn GTGT (hóa đơn điện tử) xuất cho khách'},
  commercial:{l:'Hóa đơn thương mại',h:'Commercial invoice, packing list'},
  customs:{l:'Tờ khai hải quan',h:'Tờ khai xuất khẩu, thông báo thông quan'},
  other:{l:'Khác',h:'Giấy tờ khác liên quan'},
};
// Nhóm tệp theo loại chứng từ; nhóm cuối luôn là "Khác".
const KIND_CATS={
  receipts:['contract','cash','delivery','invoice','photo','other'],
  outbounds:['contract','bol','delivery','vat','commercial','customs','other'],
  costs:['invoice','cash','contract','other'],
  returns:['delivery','invoice','photo','other'],
  disposals:['delivery','photo','other'],
};
const catsOf=k=>(KIND_CATS[k]||['invoice','photo','other']).map(x=>Object.assign({k:x},C[x]));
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
const catIn=(k,f)=>{ const c=catOf(f); return (KIND_CATS[k]||['invoice','photo','other']).includes(c)?c:'other'; };

async function upload(k,id,cat,files){
  const K=key(k,id); const room=PER_CAT-(ATT[K]||[]).filter(f=>catIn(k,f)===cat).length;
  if(room<=0){ toast('Nhóm này đã đủ '+PER_CAT+' tệp.',true); return; }
  const list=[...files]; if(list.length>room) toast('Chỉ thêm được '+room+' tệp nữa vào nhóm này (tối đa '+PER_CAT+').',true);
  BUSY[K+cat]=true; render();
  try{
    for(const f0 of list.slice(0,room)){ const f=await prep(f0); if(f) await post(k,id,cat,f,0); }
    await load(k,id,true); toast('Đã đính kèm tệp');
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
  try{ await load(k,id,true); }catch(e){}
  if(ok) toast('Đã tải lên '+ok+' tệp đính kèm');
  render();
}
async function del(k,id,fid){
  try{ const r=await fetch('/api/files/'+fid,{method:'DELETE',credentials:'same-origin'}); const j=await r.json().catch(()=>({}));
    if(!r.ok) throw new Error(j.message||'Không xóa được'); await load(k,id,true); toast('Đã xóa tệp'); }
  catch(e){ toast(e.message||String(e),true); }
  render();
}

const thumb=(u,isImg,name)=>isImg?'<a href="'+u+'" target="_blank" rel="noopener" class="att-th"><img src="'+u+'" alt="'+esc(name)+'" loading="lazy"></a>':'<a href="'+u+'" target="_blank" rel="noopener" class="att-th pdf">PDF</a>';
function panel(k,d,isNew){
  const ro=!(can(CREATE_PERM[k])||can('post')||can('approve')), posted=!isNew&&(d.status==='POSTED'||d.status==='CANCELLED');
  const canDel=!ro&&(!posted||can('settings'));
  const K=isNew?'new|'+k:key(k,d.id), files=isNew?null:ATT[K], pend=isNew?(PEND[k]||[]):[];
  const loading=!isNew&&!files;
  const total=isNew?pend.length:(files||[]).length;
  const cards=catsOf(k).map(c=>{
    let items='', n=0;
    if(isNew){ const L=pend.filter(p=>p.cat===c.k); n=L.length;
      items=L.map(p=>'<div class="att-it">'+(p.url?'<span class="att-th"><img src="'+p.url+'" alt="'+esc(p.file.name)+'"></span>':'<span class="att-th pdf">PDF</span>')+'<div class="att-meta"><span class="att-nm" title="'+esc(p.file.name)+'">'+esc(p.file.name)+'</span><small>'+kb(p.file.size)+' · chờ lưu</small></div><button class="att-x" data-act="attUnstage" data-a="'+k+'" data-b="'+p.id+'" title="Bỏ tệp" aria-label="Bỏ tệp '+esc(p.file.name)+'">'+ico('x')+'</button></div>').join('');
    } else if(files){ const L=files.filter(f=>catIn(k,f)===c.k); n=L.length;
      items=L.map(f=>{ const u='/api/files/'+f.id; return '<div class="att-it">'+thumb(u,/^image\//.test(f.mime),f.name)+'<div class="att-meta"><a href="'+u+'" target="_blank" rel="noopener" title="'+esc(f.name)+'">'+esc(f.name)+'</a><small>'+kb(f.size)+(f.created_by?' · '+esc(f.created_by):'')+'</small></div>'
        +(canDel?'<button class="att-x" data-act="attDel" data-a="'+k+'" data-b="'+esc(d.id)+'" data-c="'+f.id+'" title="Xóa tệp" aria-label="Xóa tệp '+esc(f.name)+'">'+ico('x')+'</button>':'')+'</div>'; }).join('');
    }
    const busy=BUSY[K+c.k]||BUSY['F'+K];
    const add=!ro&&!loading&&n<PER_CAT?'<label class="btn sm att-add'+(busy?' dis':'')+'">'+ico('upload')+(busy?'Đang xử lý…':'Thêm tệp')+'<input type="file" accept="image/*,application/pdf" multiple hidden data-att-k="'+k+'" data-att-id="'+esc(isNew?'':d.id)+'" data-att-cat="'+c.k+'"'+(isNew?' data-att-new="1"':'')+(busy?' disabled':'')+'></label>':'';
    return '<div class="att-cat'+(n?' has':'')+'" data-att-drop="'+c.k+'"><div class="att-ch"><div><b>'+esc(c.l)+'</b><small>'+esc(c.h)+'</small></div><span class="att-n">'+n+'/'+PER_CAT+'</span></div>'
      +(items?'<div class="att-list">'+items+'</div>':'<div class="att-empty">'+(loading?'Đang tải…':ro?'Chưa có tệp':'Kéo thả ảnh / PDF vào đây')+'</div>')+(add?'<div class="att-cf">'+add+'</div>':'')+'</div>';
  }).join('');
  const sub=isNew?(total?total+' tệp chờ, sẽ tự tải lên khi lưu chứng từ':'Chọn tệp ngay, tệp tự tải lên khi lưu chứng từ'):(loading?'':total+' tệp');
  return '<div class="panel att-panel" data-att="'+K+'"><div class="ph"><h2>Tệp đính kèm</h2><span class="hint">'+sub+' · ảnh hoặc PDF, mỗi tệp tối đa 1 MB (ảnh lớn tự nén), mỗi nhóm tối đa '+PER_CAT+' tệp</span></div><div class="pb"><div class="att-grid">'+cards+'</div></div></div>';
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
ACT.attUnstage=d=>{ const P=PEND[d.a]||[]; const i=P.findIndex(p=>p.id===d.b); if(i>=0){ if(P[i].url) URL.revokeObjectURL(P[i].url); P.splice(i,1); } render(); };
const go=(inp,files)=>{ if(inp.dataset.attNew) stage(inp.dataset.attK,inp.dataset.attCat,files); else upload(inp.dataset.attK,inp.dataset.attId,inp.dataset.attCat,files); };
document.addEventListener('change',e=>{ const i=e.target; if(i&&i.dataset&&i.dataset.attK&&i.files&&i.files.length){ go(i,i.files); i.value=''; } });
document.addEventListener('drop',e=>{ const c=e.target.closest&&e.target.closest('.att-cat[data-att-drop]'); if(!c||!e.dataTransfer.files.length) return; e.preventDefault(); c.classList.remove('drag'); const inp=c.querySelector('input[data-att-k]'); if(inp) go(inp,e.dataTransfer.files); else toast('Nhóm này không nhận thêm tệp.',true); });
document.addEventListener('dragover',e=>{ const c=e.target.closest&&e.target.closest('.att-cat[data-att-drop]'); if(c){ e.preventDefault(); c.classList.add('drag'); } });
document.addEventListener('dragleave',e=>{ const c=e.target.closest&&e.target.closest('.att-cat[data-att-drop]'); if(c&&!c.contains(e.relatedTarget)) c.classList.remove('drag'); });
window.ATTACH_CATS={C,KIND_CATS};
})();
