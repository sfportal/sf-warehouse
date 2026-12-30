/* Tìm kiếm thông minh trên thanh trên (Ctrl/⌘+K hoặc phím /).
 * Tìm cùng lúc: chức năng, thao tác nhanh, chứng từ (số phiếu, hóa đơn, container, đối tác, LOT),
 * phiếu thu chi, nhà cung cấp, khách hàng, sản phẩm, LOT. Gõ không dấu vẫn ra (vd "pn12", "sau rieng ri6").
 * Bảng tìm kiếm nằm ngoài #app nên không mất chữ khi ứng dụng vẽ lại. */
(function(){
const fold=s=>String(s==null?'':s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
const fmtN=n=>Number(n||0).toLocaleString('vi-VN');
const REC_KEY='sf.search.recent';
const recent=()=>{ try{ return JSON.parse(localStorage.getItem(REC_KEY)||'[]'); }catch(e){ return []; } };
const pushRecent=it=>{ const r=recent().filter(x=>x.k!==it.k); r.unshift({k:it.k,t:it.t,s:it.s,g:it.g,ic:it.ic,run:it.run}); try{ localStorage.setItem(REC_KEY,JSON.stringify(r.slice(0,8))); }catch(e){} };

/* Từ đồng nghĩa: gõ theo thói quen vẫn ra đúng chức năng. */
const SYN={'phieu san xuat':'san xuat che bien me lenh san xuat nguyen lieu thanh pham gia thanh boc mui say dong goi','bao cao san xuat':'gia thanh thu hoi hao hut me','truy xuat nguon goc':'trace nguon goc lo vuon thu hoi san pham ma vung trong don hang','ho so phap ly':'giay to giay phep cong bo kiem nghiem attp gmp het han chung nhan','doi soat thang':'chot so khop so lieu ke toan cuoi thang','phieu nhap':'nhap kho mua hang pn','phieu xuat':'xuat kho ban hang px container','cong no':'no phai thu phai tra','phai tra':'no ncc tra tien','phai thu':'no khach thu tien',
  'phieu thu / chi':'thu chi thanh toan tien','giao dich ngan hang':'sepay bank chuyen khoan doi soat','theo doi giao nhan':'van chuyen xe tai xe giao hang','ho so xuat khau':'phap ly gacc msvt csdg checklist sau rieng',
  'bang ke 02':'khong hoa don nong dan thue','nhat ky thay doi':'log audit lich su','cau hinh':'thiet lap settings nganh hang','ton kho':'stock hang con','lai lo theo container':'loi nhuan bien container',
  'so nhap xuat ton':'bao cao nxt','phan quyen':'quyen vai tro role','nguoi dung':'user nhan vien',
  'kiem ke':'dem kho dem hang chenh lech lech so giai trinh bien ban kiem ke bien ban huy quyet dinh huy xac dinh gia tri hao hut mat hang',
  'viec can lam':'tu kiem tuan thu canh bao thue thieu giay to','tien mat':'5 trieu mot ngay chuyen khoan nguoi ban chi phi bi loai duoc tru','thue suat':'gtgt vat 8% 10% 5% giam thue doi thue 2027',
  'hoa don':'so hoa don gtgt vat chua lap hoa don xuat hoa don tre ngay lap','lich nop thue':'han nop to khai ke khai gtgt tncn tndn quyet toan quy thang','ho so bang ke 02':'cccd can cuoc giay to dat nha vuon nguoi ban thieu ho so',
  'hoan thue':'gtgt xuat khau container 300 trieu ho so hoan','nguong doanh thu':'tndn thue thu nhap doanh nghiep 1 ty 3 ty 10 ty 50 ty mien giam 30%','quy dinh moi':'nghi dinh thong tu luat van ban cap nhat'};

function features(){
  const out=[], tax=SCOPE.pay&&!!window.TAX_UI;
  // Đúng những trang mà menu trái đang hiện với vai trò và ngành này
  for(const g of NAV_SEEN) for(const [r,l,i] of g.i) out.push({k:'f:'+r,g:'Chức năng',t:l,s:g.h===l?'':g.h,ic:i||'chev',run:{go:r},hay:fold(l+' '+g.h+' '+(SYN[fold(l)]||''))});
  const A=[];
  if(can('create_receipt')) A.push(['doc/receipts/new','Tạo phiếu nhập kho','in','mua hang nhap moi']);
  if(can('create_outbound')) A.push(['doc/outbounds/new','Tạo phiếu xuất kho','out','ban hang xuat container moi']);
  if(can('create_cost')) A.push(['doc/costs/new','Tạo phiếu '+KIND_ROUTE.costs.toLowerCase(),'coin','chi phi moi']);
  if(can('create_disposal')) A.push(['doc/disposals/new','Tạo phiếu hủy hàng','trash','huy hao hut can moi']);
  if(can('debt')||can('post')){ A.push(['act:PAY','Tạo phiếu chi trả nhà cung cấp','coin','tra tien ncc thanh toan']); A.push(['act:RECEIPT','Tạo phiếu thu tiền khách hàng','coin','thu tien khach']); }
  if(window.COUNTS&&COUNTS.make()) A.push(['do:ctNew','Lập phiếu kiểm kê','check','tao phieu kiem ke dem kho dem hang chenh lech']);
  if(window.PROD&&PROD.on()&&PROD.make()) A.push(['do:pdNew','Tạo phiếu sản xuất','factory','lap lenh san xuat me moi']);
  for(const [r,l,i,h] of A) out.push({k:'a:'+r,g:'Thao tác nhanh',t:l,s:'',ic:i,run:r.startsWith('act:')?{pay:r.slice(4)}:r.startsWith('do:')?{act:r.slice(3)}:{go:r},hay:fold(l+' '+h+' tao them moi')});
  if(tax&&can('post')) for(const [r,l,i,h] of [['tax/hoadon','Ghi số hóa đơn cho phiếu xuất','log','nhap so hoa don gtgt'],['tax/thuesuat','Duyệt đổi thuế suất 8% sang 10%','refresh','gtgt vat 2027']]) out.push({k:'a:'+r,g:'Thao tác nhanh',t:l,s:'',ic:i,run:{go:r},hay:fold(l+' '+h)});
  if(tax) out.push({k:'f:tax/camnang',g:'Chức năng',t:'Cẩm nang',s:'Thuế',ic:'book',run:{go:'tax/camnang'},hay:'cam nang thue tinh huong hay gap thue & tuan thu huong dan'});
  out.push({k:'u:/guide',g:'Chức năng',t:'Hướng dẫn sử dụng',s:'Trợ giúp',ic:'book',run:{href:'/guide'},hay:'huong dan su dung tro giup help guide'});
  out.push({k:'u:/account',g:'Chức năng',t:'Tài khoản của tôi',s:'Đổi mật khẩu',ic:'user',run:{href:'/account'},hay:'tai khoan doi mat khau account'});
  return out;
}

const partyName=(kind,id)=>{ const L=kind==='supplier'?S.suppliers:S.customers; const p=(L||[]).find(x=>x.id===id); return p?p.name:''; };
function docs(){
  const out=[];
  for(const kind of Object.keys(KIND_ROUTE)){
    for(const d of (S.docs[kind]||[])){
      const party=d.supplierId?partyName('supplier',d.supplierId):d.customerId?partyName('customer',d.customerId):'';
      const lots=(d.lines||[]).map(l=>l.lot).filter(Boolean).join(' ');
      const total=(d.lines||[]).reduce((s,l)=>s+(+l.qty||0)*(+l.price||0),0);
      const sub=[KIND_ROUTE[kind],d.date,party,d.containerNo?'Cont '+d.containerNo:'',total?fmtN(Math.round(total))+' đ':''].filter(Boolean).join(' · ');
      out.push({k:'d:'+kind+':'+d.id,g:'Chứng từ',t:d.no||'(chưa số)',s:sub,st:d.status,ic:kind==='receipts'?'in':kind==='outbounds'?'out':'log',run:{doc:[kind,d.id]},
        code:fold(d.no),hay:fold([d.no,KIND_ROUTE[kind],party,d.containerNo,d.invoiceNo,d.bk02No,d.note,d.deliverer,lots,d.date,d.delivery&&d.delivery.vehicle,d.delivery&&d.delivery.driver].join(' ')),date:d.date||''});
    }
  }
  if(window.COUNTS&&COUNTS.sees()) for(const c of COUNTS.list()){
    const w=COUNTS.wName(c.warehouseId), bad=c.lines.filter(l=>COUNTS.diff(l)).length;
    out.push({k:'c:'+c.id,g:'Chứng từ',t:c.no,s:['Kiểm kê',c.date,w,bad?bad+' LOT lệch':''].filter(Boolean).join(' · '),st:COUNTS.state(c),ic:'check',run:{go:'count/'+c.id},
      code:fold(c.no),hay:fold([c.no,'kiem ke',w,c.lines.map(l=>l.lot).join(' '),c.date,c.createdBy].join(' ')),date:c.date||''});
  }
  if(window.PROD&&PROD.sees()) for(const p of PROD.list()) out.push({k:'x:'+p.id,g:'Chứng từ',t:p.no,s:['Phiếu sản xuất',p.date,(p.outs||[]).map(o=>(S.products.find(x=>x.id===o.productId)||{}).name).filter(Boolean).join(', ')].join(' · '),ic:'factory',run:{go:'prod/'+p.id},code:fold(p.no),hay:fold([p.no,'san xuat',p.note,p.date].join(' ')),date:p.date||''});
  for(const p of (Array.isArray(S.payments)?S.payments:[])){
    const nm=partyName(p.party,p.partyId);
    out.push({k:'p:'+p.id,g:'Chứng từ',t:p.no,s:(p.type==='PAY'?'Phiếu chi':'Phiếu thu')+' · '+p.date+' · '+nm+' · '+fmtN(p.amount)+' đ',ic:'coin',run:{go:'debt/'+(p.party==='supplier'?'sup':'cus')+'/'+p.partyId},
      code:fold(p.no),hay:fold([p.no,p.type==='PAY'?'phieu chi':'phieu thu',nm,p.note,p.account,p.amount].join(' ')),date:p.date||''});
  }
  return out;
}
function masters(){
  const out=[];
  const add=(L,g,ent,ic,extra)=>{ for(const x of (L||[])) out.push({k:'m:'+ent+':'+x.id,g,t:x.name,s:[x.code,x.phone,x.tax?'MST '+x.tax:'',x.msvt?'MSVT '+x.msvt:''].filter(Boolean).join(' · '),ic,run:extra(x),code:fold(x.code),hay:fold([x.code,x.name,x.phone,x.tax,x.contact,x.address,x.msvt,x.csdg,x.alias,x.barcode,x.altBarcode].join(' ')),st:x.status==='Inactive'?'Ngừng':''}); };
  add(S.suppliers,'Nhà cung cấp','suppliers','truck',x=>({go:'debt/sup/'+x.id}));
  add(S.customers,'Khách hàng','customers','users',x=>({go:'debt/cus/'+x.id}));
  add(S.products,'Sản phẩm','products','box',x=>({product:x.id}));
  add(S.warehouses,'Kho','warehouses','home',x=>({mf:['warehouses',x.id]}));
  return out;
}
function lots(){
  const seen=new Map();
  for(const d of (S.docs.receipts||[]).concat(S.docs.openings||[])) for(const l of (d.lines||[])) if(l.lot&&!seen.has(l.lot)){
    const p=(S.products||[]).find(x=>x.id===l.productId);
    seen.set(l.lot,{k:'l:'+l.lot,g:'LOT',t:'LOT '+l.lot,s:[p&&p.name,d.no,d.date].filter(Boolean).join(' · '),ic:'layers',run:{lot:l.lot},code:fold(l.lot),hay:fold(l.lot+' lot '+(p?p.name:'')+' '+d.no)});
  }
  return [...seen.values()];
}

function score(it,toks,q){
  let s=0;
  for(const t of toks){ const i=it.hay.indexOf(t); if(i<0) return -1; s+=i===0?6:(it.hay.charAt(i-1)===' '?4:1); }
  if(it.code){ if(it.code===q) s+=40; else if(it.code.startsWith(q)) s+=20; else if(it.code.replace(/[^a-z0-9]/g,'').includes(q.replace(/[^a-z0-9]/g,''))) s+=8; }
  if(fold(it.t).startsWith(q)) s+=10;
  if(it.g==='Chức năng'||it.g==='Thao tác nhanh') s+=3;
  if(it.st==='Ngừng') s-=4;
  return s;
}
const GROUP_ORDER=['Thao tác nhanh','Chức năng','Chứng từ','Khách hàng','Nhà cung cấp','Sản phẩm','LOT','Kho'];
const LIMIT={'Chức năng':6,'Thao tác nhanh':4,'Chứng từ':8,'Khách hàng':5,'Nhà cung cấp':5,'Sản phẩm':5,'LOT':4,'Kho':3};

/* Bộ lọc nhanh bằng tiền tố: "px:", "pn:", "kh:", "ncc:", "sp:", "lot:" */
const PREFIX={'kk':it=>it.k.startsWith('c:'),'pn':it=>it.k.startsWith('d:receipts'),'px':it=>it.k.startsWith('d:outbounds'),'ct':it=>it.g==='Chứng từ','kh':it=>it.g==='Khách hàng','ncc':it=>it.g==='Nhà cung cấp','sp':it=>it.g==='Sản phẩm','lot':it=>it.g==='LOT','cn':it=>it.g==='Chức năng'||it.g==='Thao tác nhanh'};

function search(qRaw){
  let q=fold(qRaw).trim(), only=null;
  const m=q.match(/^([a-z]+):\s*(.*)$/); if(m&&PREFIX[m[1]]){ only=PREFIX[m[1]]; q=m[2]; }
  const pool=features().concat(docs(),masters(),lots()).filter(it=>!only||only(it));
  if(!q){
    if(only) return pool.sort((a,b)=>(b.date||'').localeCompare(a.date||'')).slice(0,30);
    const r=recent(); const sug=features().filter(f=>f.g==='Thao tác nhanh').slice(0,4);
    const pend=docs().filter(d=>['DRAFT','SUBMITTED','APPROVED'].includes(d.st)).sort((a,b)=>(b.date||'').localeCompare(a.date||'')).slice(0,5).map(d=>Object.assign({},d,{g:'Chờ xử lý'}));
    return r.map(x=>Object.assign({},x,{g:'Mở gần đây'})).concat(sug,pend);
  }
  const toks=q.split(/\s+/).filter(Boolean);
  const hits=[]; for(const it of pool){ const s=score(it,toks,q); if(s>=0) hits.push([s,it]); }
  hits.sort((a,b)=>b[0]-a[0]||(b[1].date||'').localeCompare(a[1].date||''));
  const byG={}; for(const [,it] of hits){ (byG[it.g]=byG[it.g]||[]); if(byG[it.g].length<(only?30:(LIMIT[it.g]||5))) byG[it.g].push(it); }
  const best=hits.length?hits[0][1].g:null;
  const order=GROUP_ORDER.slice().sort((a,b)=>(a===best?-1:b===best?1:0));
  return order.flatMap(g=>byG[g]||[]);
}

/* ---------- Giao diện ---------- */
let box=null, items=[], sel=0;
const STL={DRAFT:'Nháp',SUBMITTED:'Chờ duyệt',APPROVED:'Đã duyệt',POSTED:'Đã ghi sổ',CANCELLED:'Đã hủy',DONE:'Hoàn tất'};
function hl(text,q){
  const t=String(text||''); const toks=fold(q).replace(/^[a-z]+:\s*/,'').split(/\s+/).filter(x=>x.length>0); if(!toks.length) return esc(t);
  const f=fold(t); const mark=new Array(t.length).fill(false);
  for(const k of toks){ let i=f.indexOf(k); while(i>=0){ for(let j=i;j<i+k.length&&j<t.length;j++) mark[j]=true; i=f.indexOf(k,i+k.length); } }
  let o='',on=false; for(let i=0;i<t.length;i++){ if(mark[i]&&!on){ o+='<mark>'; on=true; } if(!mark[i]&&on){ o+='</mark>'; on=false; } o+=esc(t[i]); } return o+(on?'</mark>':'');
}
function draw(){
  const q=box.querySelector('input').value; items=search(q); if(sel>=items.length) sel=Math.max(0,items.length-1);
  let g=null, h='';
  items.forEach((it,i)=>{
    if(it.g!==g){ g=it.g; h+='<div class="sx-g" role="presentation">'+esc(g)+'</div>'; }
    h+='<div class="sx-i'+(i===sel?' on':'')+'" role="option" id="sx-'+i+'" aria-selected="'+(i===sel)+'" data-i="'+i+'">'+ico(it.ic||'chev')+'<div class="sx-t"><b>'+hl(it.t,q)+'</b>'+(it.s?'<small>'+hl(it.s,q)+'</small>':'')+'</div>'+(it.st&&STL[it.st]?'<span class="pill'+(it.st==='POSTED'||it.st==='DONE'?' ok':it.st==='CANCELLED'?' mute':' warn')+'">'+STL[it.st]+'</span>':'')+'<kbd>↵</kbd></div>';
  });
  if(!items.length) h='<div class="sx-empty"><b>Không tìm thấy “'+esc(q)+'”.</b><span>Thử số phiếu, số container, biển số xe, tên khách, mã LOT hoặc tên chức năng. Gõ không dấu cũng được.</span></div>';
  const L=box.querySelector('.sx-list'); L.innerHTML=h;
  box.querySelector('input').setAttribute('aria-activedescendant',items.length?'sx-'+sel:'');
  const on=L.querySelector('.sx-i.on'); if(on) on.scrollIntoView({block:'nearest'});
}
function run(it){
  if(!it) return; pushRecent(it); close();
  const r=it.run||{};
  UI.drawer=[]; UI.modal=null;
  if(r.go) go(r.go);
  else if(r.href) location.href=r.href;
  else if(r.doc) ACT.goDoc({a:r.doc[0],b:r.doc[1]});
  else if(r.act==='ctNew'&&ACT.ctNew) ACT.ctNew({});
  else if(r.pay&&ACT.payNew) ACT.payNew({a:r.pay});
  else if(r.product){ UI.drawer=[{t:'product',p:r.product,w:''}]; render(); }
  else if(r.mf) ACT.mfEdit({a:r.mf[0],b:r.mf[1]});
  else if(r.lot){ UI.layers.lot=r.lot; UI.layers.st=''; if(parseRoute()[0]==='layers') render(); else go('layers'); }
}
function open(prefill){
  if(!box){
    box=document.createElement('div'); box.className='sx-wrap'; box.hidden=true;
    box.innerHTML='<div class="sx-ov" data-sx="close"></div><div class="sx" role="dialog" aria-modal="true" aria-label="Tìm kiếm nhanh"><div class="sx-in">'+ico('search')+'<input type="search" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="sx-list" placeholder="Tìm chức năng, số phiếu, container, khách hàng, LOT…"><kbd>Esc</kbd></div>'
      +'<div class="sx-list" id="sx-list" role="listbox"></div><div class="sx-foot"><span><kbd>↑</kbd><kbd>↓</kbd> chọn</span><span><kbd>↵</kbd> mở</span><span>Lọc nhanh: <code>pn:</code> phiếu nhập · <code>px:</code> phiếu xuất · <code>kk:</code> kiểm kê · <code>kh:</code> khách · <code>ncc:</code> · <code>sp:</code> · <code>lot:</code></span></div></div>';
    document.body.appendChild(box);
    const inp=box.querySelector('input');
    inp.addEventListener('input',()=>{ sel=0; draw(); });
    inp.addEventListener('keydown',e=>{
      if(e.key==='ArrowDown'){ e.preventDefault(); sel=Math.min(items.length-1,sel+1); draw(); }
      else if(e.key==='ArrowUp'){ e.preventDefault(); sel=Math.max(0,sel-1); draw(); }
      else if(e.key==='Enter'){ e.preventDefault(); run(items[sel]); }
      else if(e.key==='Escape'){ e.preventDefault(); close(); }
    });
    box.addEventListener('click',e=>{ if(e.target.closest('[data-sx="close"]')) return close(); const r=e.target.closest('.sx-i'); if(r) run(items[+r.dataset.i]); });
    box.addEventListener('mousemove',e=>{ const r=e.target.closest('.sx-i'); if(r&&+r.dataset.i!==sel){ sel=+r.dataset.i; box.querySelectorAll('.sx-i').forEach(x=>{ const on=+x.dataset.i===sel; x.classList.toggle('on',on); x.setAttribute('aria-selected',on); }); } });
  }
  box.hidden=false; document.body.classList.add('sx-open');
  const inp=box.querySelector('input'); inp.value=prefill||''; sel=0; draw(); setTimeout(()=>inp.focus(),0);
}
function close(){ if(box){ box.hidden=true; document.body.classList.remove('sx-open'); } }
window.SMART_SEARCH={open,close,search};

IC.search='M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3';
const isMac=/Mac|iPhone|iPad/.test(navigator.platform||'');
TOPBAR.search=()=>'<button class="sx-btn" type="button" data-act="smartSearch" aria-label="Tìm kiếm nhanh" title="Tìm kiếm nhanh ('+(isMac?'⌘':'Ctrl')+'+K)">'+ico('search')+'<span class="sx-ph">Tìm chức năng, phiếu, khách hàng…</span><span class="sx-ph sm">Tìm kiếm</span><kbd>'+(isMac?'⌘':'Ctrl')+' K</kbd></button>';
ACT.smartSearch=()=>open('');
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&(e.key==='k'||e.key==='K')){ e.preventDefault(); if(box&&!box.hidden) close(); else open(''); return; }
  if(e.key==='/'&&!e.ctrlKey&&!e.metaKey){ const t=e.target; if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return; e.preventDefault(); open(''); }
});
})();
