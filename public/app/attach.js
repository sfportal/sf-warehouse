/* Tệp đính kèm chứng từ: ảnh hoặc PDF, tối đa 3 tệp, mỗi tệp tối đa 1 MB. Ảnh lớn được tự nén trước khi tải lên. */
(function(){
const MAX=3, MAXB=1024*1024, ATT={}, BUSY={};
const key=(k,id)=>k+'|'+id;
const kb=n=>n>=1048576?(n/1048576).toFixed(2).replace('.',',')+' MB':Math.max(1,Math.round(n/1024))+' KB';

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
async function upload(k,id,files){
  const K=key(k,id); const cur=ATT[K]||[]; let room=MAX-cur.length;
  if(room<=0){ toast('Mỗi chứng từ tối đa '+MAX+' tệp.',true); return; }
  const list=[...files]; if(list.length>room) toast('Chỉ thêm được '+room+' tệp nữa (tối đa '+MAX+').',true);
  BUSY[K]=true; render();
  try{
    for(const f0 of list.slice(0,room)){
      let f=f0;
      if(f.type==='application/pdf'){ if(f.size>MAXB){ toast(f.name+': PDF lớn hơn 1 MB, hãy nén hoặc chụp lại.',true); continue; } }
      else if(/^image\//.test(f.type)){ if(f.size>MAXB||!/^image\/(jpeg|png|webp|gif)$/.test(f.type)) f=await shrink(f); }
      else { toast(f.name+': chỉ nhận ảnh hoặc PDF.',true); continue; }
      const fd=new FormData(); fd.append('kind',k); fd.append('doc',id); fd.append('file',f,f.name);
      const r=await fetch('/api/files',{method:'POST',body:fd,credentials:'same-origin'}); const j=await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(j.message||'Tải lên thất bại');
    }
    await load(k,id,true); toast('Đã đính kèm tệp');
  }catch(e){ toast(e.message||String(e),true); }
  finally{ BUSY[K]=false; render(); }
}
async function del(k,id,fid){
  try{ const r=await fetch('/api/files/'+fid,{method:'DELETE',credentials:'same-origin'}); const j=await r.json().catch(()=>({}));
    if(!r.ok) throw new Error(j.message||'Không xóa được'); await load(k,id,true); toast('Đã xóa tệp'); }
  catch(e){ toast(e.message||String(e),true); }
  render();
}
function panel(k,d){
  const K=key(k,d.id), files=ATT[K], ro=!(can(CREATE_PERM[k])||can('post')||can('approve')), posted=d.status==='POSTED'||d.status==='CANCELLED';
  const canDel=!ro&&(!posted||can('settings'));
  const items=files?files.map(f=>{ const isImg=/^image\//.test(f.mime), u='/api/files/'+f.id;
    return '<div class="att-it">'+(isImg?'<a href="'+u+'" target="_blank" rel="noopener" class="att-th"><img src="'+u+'" alt="'+esc(f.name)+'" loading="lazy"></a>':'<a href="'+u+'" target="_blank" rel="noopener" class="att-th pdf">PDF</a>')
      +'<div class="att-meta"><a href="'+u+'" target="_blank" rel="noopener" title="'+esc(f.name)+'">'+esc(f.name)+'</a><small>'+kb(f.size)+(f.created_by?' · '+esc(f.created_by):'')+'</small></div>'
      +(canDel?'<button class="att-x" data-act="attDel" data-a="'+k+'" data-b="'+esc(d.id)+'" data-c="'+f.id+'" title="Xóa tệp" aria-label="Xóa tệp '+esc(f.name)+'">'+ico('x')+'</button>':'')+'</div>'; }).join(''):'<p class="hint">Đang tải…</p>';
  const n=files?files.length:0;
  const add=!ro&&n<MAX?'<label class="btn sm att-add'+(BUSY[K]?' dis':'')+'">'+ico('upload')+(BUSY[K]?'Đang tải lên…':'Thêm ảnh / PDF')+'<input type="file" accept="image/*,application/pdf" multiple hidden data-att-k="'+k+'" data-att-id="'+esc(d.id)+'"'+(BUSY[K]?' disabled':'')+'></label>':'';
  return '<div class="panel att-panel" data-att="'+K+'"><div class="ph"><h2>Tệp đính kèm</h2><span class="hint">'+n+'/'+MAX+' tệp · ảnh hoặc PDF, mỗi tệp tối đa 1 MB (ảnh lớn tự nén)</span><span class="sp"></span>'+add+'</div><div class="pb"><div class="att-list">'+(items||'')+(files&&!n?'<p class="hint">Chưa có tệp. Đính kèm ảnh hóa đơn, bảng kê có chữ ký, phiếu cân, ảnh hàng hóa…</p>':'')+'</div></div></div>';
}

const _vDoc=vDoc;
vDoc=function(kind,k2){
  const html=_vDoc(kind,k2);
  if(!ED||ED.isNew||!ED.doc||!ED.doc.id) return html+(ED&&ED.isNew?'<div class="panel att-panel"><div class="ph"><h2>Tệp đính kèm</h2></div><div class="pb"><p class="hint">Bấm “Lưu nháp” trước, sau đó đính kèm ảnh hoặc PDF (tối đa 3 tệp, mỗi tệp 1 MB).</p></div></div>':'');
  const K=key(kind,ED.doc.id);
  if(!ATT[K]&&!BUSY['L'+K]){ BUSY['L'+K]=true; load(kind,ED.doc.id).then(()=>render()).catch(e=>{ ATT[K]=[]; toast(e.message,true); render(); }).finally(()=>{ BUSY['L'+K]=false; }); }
  return html+panel(kind,ED.doc);
};
ACT.attDel=d=>{ openModal({title:'Xóa tệp đính kèm',html:'<p>Xóa tệp này khỏi chứng từ? Thao tác được ghi vào nhật ký.</p>',actions:[{label:'Quay lại',fn:closeModal},{label:'Xóa tệp',cls:'d',fn:()=>{ closeModal(); del(d.a,d.b,d.c); }}]}); };
document.addEventListener('change',e=>{ const i=e.target; if(i&&i.dataset&&i.dataset.attK&&i.files&&i.files.length){ upload(i.dataset.attK,i.dataset.attId,i.files); i.value=''; } });
document.addEventListener('drop',e=>{ const p=e.target.closest&&e.target.closest('.att-panel[data-att]'); if(!p||!e.dataTransfer.files.length) return; e.preventDefault(); const inp=p.querySelector('input[data-att-k]'); if(inp) upload(inp.dataset.attK,inp.dataset.attId,e.dataTransfer.files); });
document.addEventListener('dragover',e=>{ if(e.target.closest&&e.target.closest('.att-panel[data-att]')) e.preventDefault(); });
})();
