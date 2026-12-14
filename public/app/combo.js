/* Ô chọn có tìm nhanh trên form chứng từ: gõ để lọc (không dấu vẫn khớp, mũi tên lên/xuống, Enter để chọn),
 * và "+ Tạo … mới" ngay trong ô chọn cho Nhà cung cấp, Khách hàng, Kho, Sản phẩm, Vị trí kho: tạo xong tự chọn luôn.
 * Ô select gốc vẫn giữ (ẩn) để mọi xử lý cũ chạy như trước. */
(function(){
const fold=s=>String(s==null?'':s).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
const ENT=p=>{ if(/^h\.supplierId$/.test(p)) return 'suppliers'; if(/^h\.customerId$/.test(p)) return 'customers'; if(/^h\.(warehouseId|toWarehouseId|fromWarehouseId)$/.test(p)) return 'warehouses';
  if(/^l\.\d+\.productId$/.test(p)) return 'products'; if(/^l\.\d+\.location$/.test(p)) return 'locations'; return ''; };
const VAL_KEY={locations:'code'}; // vị trí kho chọn theo mã, còn lại theo id
const MIN_OPTS=6; // ô không phải danh mục: chỉ thêm tìm nhanh khi đủ nhiều lựa chọn

// Gợi ý mã tiếp theo theo mã đang dùng nhiều nhất: NVMT020 → NVMT021
function nextCode(ent){
  const list=(MASTER[ent]&&MASTER[ent].list())||[], cnt={};
  list.forEach(x=>{ const m=String(x.code||'').match(/^(.*?)(\d+)$/); if(m){ const k=m[1]+'|'+m[2].length; cnt[k]=cnt[k]||{p:m[1],w:m[2].length,max:0,n:0}; cnt[k].n++; cnt[k].max=Math.max(cnt[k].max,+m[2]); } });
  const best=Object.values(cnt).sort((a,b)=>b.n-a.n)[0];
  const used=new Set(list.map(x=>String(x.code||'').toLowerCase()));
  let c, i=best?best.max+1:list.length+1; const pre=best?best.p:({products:'SP',warehouses:'KHO',suppliers:'NCC',customers:'KH',locations:'VT'}[ent]||'MA'), w=best?best.w:3;
  do{ c=pre+String(i).padStart(w,'0'); i++; }while(used.has(c.toLowerCase()));
  return c;
}

/* ---------- Danh sách thả xuống ---------- */
let pop=null;
function close(){ if(!pop) return; pop.el.remove(); document.removeEventListener('mousedown',outside,true); window.removeEventListener('resize',place); const pg=document.getElementById('page'); if(pg) pg.removeEventListener('scroll',place); const b=pop.btn; pop=null; if(b&&b.isConnected) b.setAttribute('aria-expanded','false'); }
function outside(e){ if(pop&&!pop.el.contains(e.target)&&e.target!==pop.btn&&!pop.btn.contains(e.target)) close(); }
function place(){ if(!pop) return; if(!pop.btn.isConnected){ close(); return; }
  const r=pop.btn.getBoundingClientRect(), el=pop.el, vw=innerWidth, vh=innerHeight, w=Math.min(Math.max(r.width,320),vw-16);
  el.style.width=w+'px'; el.style.left=Math.max(8,Math.min(r.left,vw-w-8))+'px';
  const below=vh-r.bottom-8, above=r.top-8, up=below<260&&above>below; const mh=Math.max(160,Math.min(380,up?above:below));
  el.style.maxHeight=mh+'px'; el.style.top=(up?Math.max(8,r.top-mh-4):r.bottom+4)+'px'; }
function open(sel,btn){
  close();
  const path=sel.dataset.e, ent=ENT(path), canNew=ent&&typeof can==='function'&&can('master')&&MASTER[ent];
  const opts=[...sel.options].map((o,i)=>({i,v:o.value,l:o.textContent,hay:fold(o.textContent),blank:o.value===''}));
  const el=document.createElement('div'); el.className='cbx-pop'; el.setAttribute('role','dialog');
  el.innerHTML='<div class="cbx-s"><input type="text" placeholder="Gõ để tìm'+(ent?' mã hoặc tên':'')+'…" autocomplete="off" aria-label="Tìm trong danh sách"></div><ul class="cbx-l" role="listbox"></ul>'
    +(canNew?'<button type="button" class="cbx-new">'+ico('plus')+'<span></span></button>':'');
  document.body.appendChild(el);
  pop={el,btn,sel,ent,opts,act:0,list:[]};
  const inp=el.querySelector('input'), ul=el.querySelector('ul'), nb=el.querySelector('.cbx-new');
  const draw=()=>{
    const t=fold(inp.value).split(/\s+/).filter(Boolean);
    pop.list=opts.filter(o=>!t.length?true:(!o.blank&&t.every(x=>o.hay.includes(x))));
    if(pop.act>=pop.list.length) pop.act=Math.max(0,pop.list.length-1);
    ul.innerHTML=pop.list.map((o,k)=>'<li role="option" data-k="'+k+'" class="'+(k===pop.act?'on ':'')+(o.v===sel.value?'sel ':'')+(o.blank?'blank':'')+'" aria-selected="'+(o.v===sel.value)+'">'+esc(o.l)+'</li>').join('')
      ||'<li class="none">Không tìm thấy'+(inp.value?' "'+esc(inp.value)+'"':'')+(canNew?'. Bấm nút bên dưới để tạo mới.':'')+'</li>';
    if(nb) nb.querySelector('span').textContent='Tạo '+MASTER[ent].t.toLowerCase()+' mới'+(inp.value.trim()?': "'+inp.value.trim()+'"':'');
    const a=ul.querySelector('li.on'); if(a) a.scrollIntoView({block:'nearest'});
  };
  inp.addEventListener('input',()=>{ pop.act=inp.value?0:Math.max(0,opts.findIndex(o=>o.v===sel.value)); draw(); });
  inp.addEventListener('keydown',e=>{
    if(e.key==='ArrowDown'){ e.preventDefault(); pop.act=Math.min(pop.list.length-1,pop.act+1); draw(); }
    else if(e.key==='ArrowUp'){ e.preventDefault(); pop.act=Math.max(0,pop.act-1); draw(); }
    else if(e.key==='Enter'){ e.preventDefault(); const o=pop.list[pop.act]; if(o) pick(o.v); else if(nb) nb.click(); }
    else if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); const b=btn; close(); b.focus(); }
    else if(e.key==='Tab'){ close(); } });
  ul.addEventListener('mousedown',e=>{ const li=e.target.closest('li[data-k]'); if(!li) return; e.preventDefault(); pick(pop.list[+li.dataset.k].v); });
  if(nb) nb.addEventListener('click',()=>{ const q=inp.value.trim(); close(); quickNew(path,ent,q); });
  pop.act=Math.max(0,opts.findIndex(o=>o.v===sel.value));
  draw(); place(); btn.setAttribute('aria-expanded','true');
  document.addEventListener('mousedown',outside,true); window.addEventListener('resize',place); const pg=document.getElementById('page'); if(pg) pg.addEventListener('scroll',place,{passive:true});
  setTimeout(()=>inp.focus(),0);
}
function pick(v){ if(!pop) return; const {sel,btn}=pop; close(); sel.value=v; sel.dispatchEvent(new Event('change',{bubbles:true})); // chọn lại đúng giá trị cũ vẫn báo (để hướng dẫn thao tác đi tiếp)
  // sau khi vẽ lại, đưa con trỏ về đúng ô vừa chọn
  setTimeout(()=>{ const n=document.querySelector('.cbx[data-for="'+CSS.escape(sel.dataset.e)+'"]')||btn; if(n&&n.isConnected) n.focus(); },0); }

/* ---------- Nhóm sản phẩm: thêm nhóm mới ngay trong form sản phẩm ---------- */
{
  const _form=mfFormHtml;
  mfFormHtml=function(){ let h=_form.apply(this,arguments); const m=UI.mf;
    if(!m||m.ent!=='products'||!can('master')) return h;
    const none=!(S.categories||[]).length;
    const box='<input data-mf="newCat" type="text" value="'+esc(m.data.newCat||'')+'" placeholder="'+(none?'Chưa có nhóm nào: gõ tên nhóm mới, VD: Sầu riêng':'Hoặc gõ tên nhóm mới')+'" style="margin-top:6px" aria-label="Tên nhóm sản phẩm mới">'
      +'<span class="hint">Nhóm mới được lưu cùng sản phẩm. Quản lý danh sách nhóm ở Quản trị → Cấu hình.</span>';
    return h.replace(/(<select data-mf="category"[^>]*>[\s\S]*?<\/select>)/,'$1'+box); };
  const _save=mfSave;
  mfSave=function(){ const m=UI.mf;
    if(m&&m.ent==='products'){ const n=String(m.data.newCat||'').trim(); delete m.data.newCat;
      if(n){ const ex=(S.categories||[]).find(c=>c.toLowerCase()===n.toLowerCase()); if(!ex){ S.categories.push(n); aud('Thêm nhóm sản phẩm',n,'',''); } m.data.category=ex||n; } }
    return _save.apply(this,arguments); };
}

/* ---------- Tạo nhanh danh mục ---------- */
let pending=null;
function quickNew(path,ent,q){
  const M=MASTER[ent]; const looksCode=q&&!/\s/.test(q)&&/\d/.test(q)&&q.length<=20;
  pending={path,ent,n:M.list().length};
  mfModal(ent);
  const d=UI.mf.data; d.code=looksCode?q:nextCode(ent); if(q&&!looksCode) d.name=q;
  if(ent==='locations'&&ED&&ED.doc&&ED.doc.warehouseId) d.warehouseId=ED.doc.warehouseId;
  if(ent==='products'&&ED&&ED.doc&&ED.doc.supplierId&&'defSupplier' in d) d.defSupplier=ED.doc.supplierId;
  render();
  setTimeout(()=>{ const f=document.querySelector('.modal [data-mf="name"]')||document.querySelector('.modal input'); if(f){ f.focus(); if(f.select) f.select(); } },0);
}
const _mfSave=mfSave;
mfSave=function(){
  const p=pending; const r=_mfSave.apply(this,arguments);
  if(p&&!UI.mf){ // lưu thành công
    pending=null; const list=MASTER[p.ent].list();
    if(list.length>p.n&&ED&&ED.doc){ const o=list[list.length-1], v=o[VAL_KEY[p.ent]||'id'];
      onE({dataset:{e:p.path},value:v,type:'select-one',tagName:'SELECT'},true);
      toast('Đã tạo và chọn '+MASTER[p.ent].t.toLowerCase()+' '+(o.code||'')+(o.name?' – '+o.name:'')); }
  }
  return r;
};
// Đóng hộp tạo mà không lưu thì bỏ chờ
const _close=closeModal; closeModal=function(){ pending=null; return _close.apply(this,arguments); };

/* ---------- Gắn vào các ô chọn ---------- */
function label(sel){ const o=sel.options[sel.selectedIndex]; return o?o.textContent:''; }
function enhance(){
  if(ROUTE[0]!=='doc') return;
  document.querySelectorAll('#page select[data-e]').forEach(sel=>{
    if(sel.dataset.cbx||sel.disabled) return;
    const ent=ENT(sel.dataset.e); if(!ent&&sel.options.length<MIN_OPTS) return;
    sel.dataset.cbx='1';
    const b=document.createElement('button'); b.type='button'; b.className='cbx'+(sel.value===''?' ph':''); b.dataset.for=sel.dataset.e;
    b.setAttribute('aria-haspopup','listbox'); b.setAttribute('aria-expanded','false');
    if(sel.style.minWidth) b.style.minWidth=sel.style.minWidth;
    const lab=sel.closest('.f')&&sel.closest('.f').querySelector('label'); if(lab) b.setAttribute('aria-label',lab.textContent.replace('*','').trim());
    b.innerHTML='<span class="cbx-v">'+esc(label(sel))+'</span>'+ico('chev').replace('<svg','<svg class="cbx-c"');
    b.addEventListener('click',()=>{ if(pop&&pop.btn===b){ close(); return; } open(sel,b); });
    b.addEventListener('keydown',e=>{ if(e.key==='ArrowDown'||e.key==='Enter'||e.key===' '||(e.key.length===1&&!e.ctrlKey&&!e.metaKey)){ e.preventDefault(); open(sel,b); if(e.key.length===1&&e.key!==' '){ const i=pop.el.querySelector('input'); i.value=e.key; i.dispatchEvent(new Event('input')); } } });
    sel.classList.add('cbx-native'); sel.tabIndex=-1; sel.setAttribute('aria-hidden','true');
    sel.insertAdjacentElement('afterend',b);
    sel.addEventListener('change',()=>{ b.querySelector('.cbx-v').textContent=label(sel); b.classList.toggle('ph',sel.value===''); });
  });
}
const _after=afterRender;
afterRender=function(){ const r=_after.apply(this,arguments); try{ if(pop&&!pop.btn.isConnected) close(); enhance(); }catch(e){ console.error(e); } return r; };
window.SF_COMBO={enhance,nextCode};
})();
