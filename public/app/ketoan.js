/* Cổng kế toán, phần của doanh nghiệp: mục Kế toán ở menu trái (đối soát tháng, bộ chứng từ, số liệu thuế, hồ sơ công ty, yêu cầu, gói và phí), tệp chỉ xem.
 * Máy chủ chỉ gửi `kt` khi Superadmin đã bật cho doanh nghiệp này (window.SF_KT). Không có thì tệp này không làm gì.
 * Kết quả soát là khuyến nghị: không khóa nút ghi sổ, xuất hàng hay chi tiền. Bỏ tính năng: xem docs/CONG-KE-TOAN.md. */
(function(){
const KINDS={receipts:'Phiếu nhập',costs:'Chi phí mua vào',outbounds:'Phiếu xuất'}, API='/api/kt/';
const M={no:{},toi:null,ds:{},soat:null,yc:null,tin:{},phi:null,goi:null,ban:null,err:{},busy:{}}, F={}; // F: nội dung đang gõ, vẽ lại màn hình không mất
const on=()=>window.SF_KT||null, link=()=>on()&&on().lk&&M.toi&&M.toi.link, writes=()=>!VIA_SUPER&&['settings','approve','post','debt'].some(can);
async function call(name,body){
  const form=body instanceof FormData, r=await fetch(API+name,{method:body?'POST':'GET',credentials:'same-origin',headers:{...(body&&!form&&{'Content-Type':'application/json'}),'X-SF-Tenant':encodeURIComponent(TENANT.code)},body:form?body:body&&JSON.stringify(body)}), j=await r.json().catch(()=>({}));
  if(!r.ok) throw Object.assign(new Error(j.message||'Không gửi được, thử lại sau ('+r.status+').'),{goBo:j.message==='Không có API này.'}); return j;
}
/* Tải một phần rồi vẽ lại. Không gọi trùng khi đang tải. */
function get(k,url,put){ if(M.busy[k]) return M.busy[k]; return M.busy[k]=call(url).then(j=>{ put(j); delete M.err[k]; },e=>{ M.err[k]=e.message; M.no[k]=e.goBo; }).finally(()=>{ delete M.busy[k]; if(ROUTE[0]==='ketoan'||ROUTE[0]==='doc'||k==='toi') render(); }); }
const L={ toi:()=>get('toi','toi',j=>{ M.toi=j; menu(); }), soat:()=>get('soat','soat',j=>{ M.soat=j; }), yc:()=>get('yc','yeu-cau',j=>{ M.yc=j; }), tin:id=>get('tin'+id,'yeu-cau/'+encodeURIComponent(id),j=>{ M.tin[id]=j; }), phi:()=>get('phi','phi',j=>{ M.phi=j; }), goi:()=>get('goi','goi',j=>{ M.goi=j; }), ban:()=>get('ban','ban-giao',j=>{ M.ban=j; }), ds:()=>get('ds','doi-soat?ky='+thKy(),j=>{ M.ds[j.ky]=j; }) };
const thKy=()=>/^20\d\d-\d\d$/.test(F.dsky||'')?F.dsky:(((M.toi||{}).dem||{}).ky||todayISO().slice(0,7)); // mười ngày đầu tháng máy chủ mở sẵn tháng trước
const LOAD=new Map(Object.entries(L));
const need=(k,has)=>{ if(!has&&!M.err[k]&&!M.busy[k]) (k.startsWith('tin')?L.tin(k.slice(3)):LOAD.get(k)()); return has?'':M.err[k]?'<div class="alert bad"><div>'+esc(M.err[k])+' '+lk('ktTai',k,'','Thử lại')+'</div></div>':'<div class="empty">Đang tải…</div>'; };
/* Gửi một việc: khóa nút trong lúc chờ, lỗi thì giữ nguyên nội dung đã nhập. */
async function send(b,fn,ok){ if(b&&b.disabled) return; if(b){ b.disabled=true; b.setAttribute('aria-busy','true'); } try{ const j=await fn(); if(ok) toast(typeof ok==='function'?ok(j):ok); return j; }catch(e){ toast(e.message,true); return null; }finally{ if(b){ b.disabled=false; b.removeAttribute('aria-busy'); } } }
const reload=(...k)=>Promise.all([...k,'toi'].map(x=>LOAD.get(x)()));

/* ---- Bật, tắt theo thiết lập của máy chủ ---- */
/* Dòng Kế toán riêng ở menu trái, ngay dưới Thuế. Trang con nào máy chủ không có (dem thiếu khóa) thì không hiện. */
for(const r of ['bo','thue','cty','yc','goi']) ALIAS['ketoan/'+r]='ketoan/'+r;
function menu(){
  const l=link(), d=(M.toi||{}).dem||{}, i=NAV.findIndex(x=>x.h==='Kế toán'), at=NAV.findIndex(x=>x.i.some(y=>y[0]==='tax')); if(!l){ if(i>=0) NAV.splice(i,1); return; }
  const g=i>=0?NAV[i]:{h:'Kế toán',ic:'check',s:'Tiền và thuế',n:6}; if(i<0) NAV.splice(at<0?NAV.length:at+1,0,g);
  g.i=[...('ds' in d?[['ketoan','Đối soát tháng','check'],['ketoan/bo','Bộ chứng từ','book'],['ketoan/thue','Số liệu thuế','shield'],['ketoan/cty','Hồ sơ công ty','home']]:[['ketoan','Kế toán soát','check']]),...('yc' in d?[['ketoan/yc','Yêu cầu hỗ trợ','bell']]:[]),['ketoan/goi','Gói và phí','coin']];
  NAV_CNT['ds' in d?'ketoan/bo':'ketoan']=d.viec||0; NAV_CNT['ds' in d?'ketoan':'ketoan/bo']=0; NAV_CNT['ketoan/yc']=d.yc||0;
}
const _acct=accountMenuHtml; accountMenuHtml=function(u){ const h=_acct(u); return on()&&SCOPE.pay?h.replace('<a role="menuitem" href="/versions">','<a role="menuitem" href="/#/ketoan/goi">Gói và phí</a>$&'):h; };
let was='';
const _render=render; render=function(){ const c=on(), s=JSON.stringify(c); if(s!==was){ was=s; M.toi=null; menu(); lock(c&&c.xem); if(c&&c.lk&&SCOPE.pay&&!OFF_AT) L.toi(); } return _render.apply(this,arguments); };
const _view=view; view=function(r){ if(r[0]!=='ketoan') return _view(r); if(!on()) return empty('Chưa bật mục này','Doanh nghiệp của bạn chưa dùng dịch vụ kế toán liên kết.'); return r[1]==='goi'?vGoi():r[1]==='yc'?vYc(r[2]):r[1]==='thue'?vThue():r[1]==='cty'?vCty():r[1]==='bo'||!('ds' in ((M.toi||{}).dem||{}))?vSoat(r[2]):vDs(); };

/* ---- Tệp chỉ xem: bỏ nút tải, đóng dấu người xem. Máy chủ là nơi chặn thật. ---- */
const _fetch=window.fetch; let locked=false;
window.fetch=function(u,o){ return locked&&typeof u==='string'&&/^\/api\/(files\/|kyso\/docs\/[^/]+\/file)/.test(u)?_fetch.call(this,u,{...o,headers:{...(o||{}).headers,'X-SF-Xem':'1'}}):_fetch.apply(this,arguments); };
const GOC='Tệp gốc chỉ xem trong phần mềm. Chủ doanh nghiệp xin bàn giao ở mục Gói và phí.', _zip=window.DOC_ZIP, _save=FV.save;
window.DOC_ZIP=function(){ return locked?toast(GOC,true):_zip.apply(this,arguments); }; FV.save=f=>locked?Promise.reject(new Error(GOC)):_save(f);
function lock(yes){ locked=!!yes; document.documentElement.classList.toggle('kt-xem',locked); let s=document.getElementById('kt-dau'); if(!locked){ if(s) s.remove(); return; }
  if(!s){ s=document.createElement('style'); s.id='kt-dau'; document.head.appendChild(s); }
  s.textContent='.fv::after{content:'+JSON.stringify([(TENANT||{}).name,(ACCOUNT||{}).email,new Date().toLocaleDateString('vi-VN'),'chỉ xem trong phần mềm'].filter(Boolean).join(' · '))+'}'; }

/* ---- Dùng chung ---- */
const T=s=>Date.parse(String(s).replace(' ','T')+'Z'), when=s=>new Date(T(s)).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',weekday:'short',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
const due=s=>{ if(!s) return ''; const late=T(s)<Date.now(); return '<span class="pill '+(late?'bad':T(s)-Date.now()<864e5?'warn':'mute')+'">'+(late?'Quá hạn ':'Hạn ')+esc(when(s))+'</span>'; };
const REDO={sua:'Soát lại vì phiếu đã sửa',sau:'Soát lại sau ghi sổ',tra_loi:'Bạn đã trả lời'};
const stPill=r=>r.gone?'<span class="pill mute">Phiếu đã hủy</span>':r.status==='da_soat'?'<span class="pill ok">Đã soát</span>':r.status==='doanh_nghiep'?'<span class="pill warn">Chờ bạn</span>':'<span class="pill">Chờ kế toán</span>';
const go1=(kind,id,no)=>'<a class="lnk" href="#/doc/'+kind+'/'+encodeURIComponent(id)+'">'+esc(no)+'</a>';
const ta=(k,l,o)=>'<div class="f"><label for="kt-'+k+'">'+l+'</label><textarea id="kt-'+k+'" data-kt="'+k+'" data-fd="kt-'+k+'" rows="3" maxlength="'+((o||{}).max||4000)+'">'+esc(F[k]||'')+'</textarea></div>';
const soonHtml=()=>{ const s=on().soon; return s&&s.doi.length?'<div class="alert info"><div>Từ ngày '+fd(s.from)+': '+esc(s.doi.join('; '))+'. Có điều chưa rõ, hãy liên hệ Salefronts trước ngày này.</div></div>':''; };
/* Ai bên kế toán lo doanh nghiệp này, trả lời trong bao lâu. */
const ai=()=>{ const n=(M.toi.dem||{}).nguoi, l=link(); return '<p class="kt-ai">'+(n?'Người phụ trách bên '+esc(l.firm)+': <b>'+esc(n)+'</b>. ':'')+'Trả lời yêu cầu trong '+l.sla_h+' giờ làm việc, việc gấp '+l.urgent_h+' giờ.</p>'; };
const btn=(act,a,l,c,b)=>'<button type="button" class="btn '+(c||'')+'" data-act="'+act+'" data-a="'+esc(a)+'" data-b="'+esc(b||'')+'">'+l+'</button>';

/* ---- Kế toán soát ---- */
const noLink=()=>M.toi?empty('Chưa có liên kết','Vai trò của bạn không dùng mục này, hoặc doanh nghiệp chưa liên kết với đơn vị kế toán. Salefronts là bên tạo liên kết.'):need('toi',M.toi);
const LOAI=[['','Tất cả'],['mua','Mua vào'],['chi','Chi phí'],['ban','Bán trong nước'],['xk','Xuất khẩu']], loai=r=>r.doc_kind==='receipts'?'mua':r.doc_kind==='costs'?'chi':r.is_export?'xk':'ban';
function vSoat(nhom){
  if(!link()) return noLink(); const lo=LOAI.some(x=>x[0]===nhom)?nhom:'';
  const h=head('Bộ chứng từ gửi soát',esc(link().firm)+' xem lại từng bộ chứng từ và nhắc chỗ cần sửa. Kết quả là khuyến nghị, bạn vẫn ghi sổ và xuất hàng như thường.')+ai()+soonHtml(), w=need('soat',M.soat); if(w) return h+w;
  const R=new Map(M.soat.items.map(r=>[r.id,r])), viec=M.soat.notes.filter(n=>n.status==='mo'&&R.has(n.review_id)).map(n=>({n,r:R.get(n.review_id)})).sort((a,b)=>(a.n.level==='nen')-(b.n.level==='nen')||String(a.n.due_at||'z').localeCompare(b.n.due_at||'z')), phai=viec.filter(x=>x.n.level==='phai');
  const cho=chuaGui(), all=M.soat.items.filter(r=>!lo||loai(r)===lo), tab=F.tab||'doanh_nghiep', cnt=s=>all.filter(r=>r.status===s).length, tabs=[['doanh_nghiep','Chờ bạn'],['ke_toan','Chờ kế toán'],['da_soat','Đã soát']], items=all.filter(r=>r.status===tab), more=F.more||30;
  return h+(M.soat.stop?'<div class="alert warn"><div>'+esc(M.soat.stop)+'</div></div>':'')
    +'<div class="panel"><div class="ph"><h2>'+(phai.length?phai.length+' việc cần bạn sửa':'Không có việc nào cần bạn sửa')+'</h2></div><div class="pb kt-l">'+(viec.map(({n,r})=>task(n,r)).join('')||'<p class="hint">Khi kế toán nhắc, thông báo hiện ở chuông và trên điện thoại.</p>')+'</div></div>'
    +(cho.length&&!M.soat.stop&&writes()?'<div class="panel"><div class="ph"><h2>'+cho.length+' phiếu đã ghi sổ chưa gửi soát</h2><span class="sp"></span>'+btn('ktGuiHet','','Gửi '+(cho.length>200?200:cho.length)+' phiếu','p')+'</div><div class="pb hint">'+esc(cho.slice(0,6).map(x=>x.d.no).join(', '))+(cho.length>6?' và '+(cho.length-6)+' phiếu khác':'')+'. Tính từ ngày '+fd(link().from)+'.</div></div>':'')
    +'<div class="kt-loc mt" role="group" aria-label="Lọc theo loại">'+LOAI.map(([k,l])=>'<a href="#/ketoan/bo'+(k?'/'+k:'')+'"'+(k===lo?' class="on" aria-current="true"':'')+'>'+l+'</a>').join('')+'</div>'
    +'<div class="tabs" role="tablist">'+tabs.map(([k,l])=>'<button role="tab" aria-selected="'+(k===tab)+'" class="'+(k===tab?'on':'')+'" data-act="ktTab" data-a="'+k+'">'+l+' '+cnt(k)+'</button>').join('')+'</div>'
    +(items.length?'<div class="tw panel"><table class="t"><thead><tr><th>Phiếu</th><th>Ngày</th><th>Đối tác</th><th class="n">Tổng tiền</th><th>'+(tab==='da_soat'?'Đã soát lúc':'Hạn')+'</th><th>Trạng thái</th></tr></thead><tbody>'
      +items.slice(0,more).map(r=>'<tr><td>'+go1(r.doc_kind,r.doc_id,r.doc_no)+'</td><td>'+fd(r.doc_date)+'</td><td>'+esc(r.party)+'</td><td class="n">'+fm(r.amount)+'</td><td>'+(tab==='da_soat'?esc(when(r.approved_at)):due(r.due_at))+(REDO[r.redo]?'<div class="hint">'+REDO[r.redo]+'</div>':'')+'</td><td>'+stPill(r)+'</td></tr>').join('')+'</tbody></table></div>'+(items.length>more?'<p>'+btn('ktThem','','Xem thêm '+(items.length-more)+' phiếu')+'</p>':''):empty('Không có bộ nào ở mục này',''));
}
const hoi=(k,id,c)=>'yc' in M.toi.dem?btn('ktHoi',k,'Hỏi kế toán',c,id):'';
function task(n,r){
  return '<div class="kt-v">'+'<div class="kt-r">'+(n.level==='nen'?'<span class="pill mute">Nên sửa</span>':due(n.due_at))+go1(r.doc_kind,r.doc_id,r.doc_no)+'<span class="hint">'+esc(r.party)+', '+fm(r.amount)+' đ</span></div><p>'+esc(n.body)+'</p>'
    +(writes()?'<div class="kt-r"><label class="btn p kt-up">'+ico('upload')+'Bổ sung giấy<input type="file" accept="image/*,application/pdf" multiple data-ktup="'+n.id+'"></label>'+btn('ktTra',n.id,F.open===n.id?'Đóng':'Trả lời')+hoi(r.doc_kind,r.doc_id,'ghost')+'</div>'
      +(F.open===n.id?ta('tl'+n.id,'Đã xử lý thế nào, hoặc vì sao không sửa được',{max:1000})+btn('ktTraGui',n.id,'Gửi trả lời','p'):''):'')+'</div>';
}
const reviewOf=(kind,id)=>M.soat&&M.soat.items.find(r=>r.doc_kind===kind&&r.doc_id===id);
const sendable=(kind,d)=>!!KINDS[kind]&&!d.prodId&&d.status!=='CANCELLED'&&(kind!=='outbounds'||d.outType==='Sales')&&d.date>=link().from;
function chuaGui(){ if(!M.soat) return []; const has=new Set(M.soat.items.map(r=>r.doc_kind+r.doc_id)); return Object.keys(KINDS).flatMap(k=>S.docs[k].filter(d=>d.status==='POSTED'&&sendable(k,d)&&!has.has(k+d.id)).map(d=>({kind:k,d}))).sort((a,b)=>a.d.date<b.d.date?-1:1); }

/* Dải trên đầu phiếu: đang ở đâu, gửi soát, giờ xe chạy. */
const _vDoc=vDoc; vDoc=function(kind,k2){
  const h=_vDoc(kind,k2), d=typeof ED!=='undefined'&&ED&&ED.doc; if(!link()||!d||ED.isNew||!d.id||!KINDS[kind]) return h;
  if(!M.soat){ if(!M.err.soat&&!M.busy.soat) L.soat(); return h; }
  const r=reviewOf(kind,d.id), pre=d.status!=='POSTED'; if(!r&&(!sendable(kind,d)||!writes()||M.soat.stop)) return h;
  const notes=r?M.soat.notes.filter(n=>n.review_id===r.id&&n.status==='mo'):[];
  return '<div class="panel kt-strip"><div class="pb"><div class="kt-r"><b>Kế toán soát</b>'+(r?stPill(r)+(r.status!=='da_soat'?due(r.due_at):'<span class="hint">'+esc(when(r.approved_at))+'</span>')+(REDO[r.redo]?'<span class="hint">'+REDO[r.redo]+'</span>':'')+(r.status==='ke_toan'&&r.flow==='truoc'&&writes()?btn('ktXe',kind,'Đổi giờ xe chạy','sm',d.id):'')+(r.status==='ke_toan'&&!r.first_at&&writes()?btn('ktRut',r.id,'Rút lại','sm'):'')+hoi(kind,d.id,'sm')
    :'<span class="hint">'+(pre?'Gửi soát trước giờ xe chạy để kịp sửa giấy.':'Phiếu này chưa gửi soát.')+'</span>'+btn(pre&&kind==='outbounds'?'ktXe':'ktGui',kind,'Gửi soát','sm p',d.id))+'</div>'+notes.map(n=>task(n,r)).join('')+'</div></div>'+h;
};
async function gui(docs,depart){ const j=await call('gui',{docs,depart}); await reload('soat'); return (j.sent?'Đã gửi '+j.sent+' phiếu cho kế toán':'Phiếu đã gửi từ trước')+(j.skip.length?'. Không gửi: '+j.skip.join('; '):''); }
document.addEventListener('change',e=>{ const i=e.target.closest&&e.target.closest('[data-ktup]'); if(!i||!i.files.length) return;
  const n=M.soat.notes.find(x=>x.id===+i.dataset.ktup), r=M.soat.items.find(x=>x.id===n.review_id), fs=[...i.files], lb=i.closest('label'); lb.classList.add('dis'); i.disabled=true; toast('Đang tải '+fs.length+' tệp…');
  (async()=>{ const cat=n.cat&&n.cat!=='null'?n.cat:'other', names=[]; for(const f0 of fs){ const f=await DOC_FILES.prep(f0); if(!f) continue; await DOC_FILES.post(r.doc_kind,r.doc_id,cat,f); names.push(f.name); } if(!names.length) return;
    const j=await call('xu-ly',{id:n.id,reply:'Đã bổ sung '+names.length+' tệp: '+names.join(', ').slice(0,800)}); toast(j.back?'Đã bổ sung. Bộ này về lượt kế toán.':'Đã bổ sung.'); })()
    .catch(x=>toast(x.message,true)).finally(()=>reload('soat')); });

/* ---- Đối soát tháng: cùng một bảng số với màn hình của đơn vị kế toán ---- */
const kqPill=x=>x.st==='khong'?'<span class="pill mute">Không phát sinh</span>':!x.kq?'<span class="pill mute">Chưa đối chiếu</span>':x.kq.doi?'<span class="pill warn">Số liệu đã đổi, chờ đối chiếu lại</span>':x.kq.status==='khop'?'<span class="pill ok">Kế toán xác nhận khớp</span>':'<span class="pill bad">Còn lệch</span>';
const kqLine=x=>x.kq?(x.kq.note?'<p class="kt-lech">'+esc(x.kq.note)+'</p>':'')+'<p class="hint">'+esc(x.kq.by)+', '+esc(when(x.kq.at))+'</p>':'';
const lechHtml=L=>L.length?'<ul class="kt-ds">'+L.map(x=>'<li><b>'+x.n+' bộ</b> '+esc(x.t)+': '+x.docs.slice(0,5).map(d=>go1(d.kind,d.doc,d.no)).join(', ')+(x.n>5?' và '+(x.n-5)+' bộ khác':'')+'</li>').join('')+'</ul>':'';
const dem=x=>[[x.chua,'chưa gửi'],[x.ke_toan,'chờ kế toán'],[x.doanh_nghiep,'chờ bạn sửa'],[x.da_soat,'đã soát']].filter(y=>y[0]).map(y=>y[0]+' '+y[1]).join(', ');
const kyPick=()=>'<label class="kt-ky"><span>Tháng</span><input type="month" data-ktky value="'+esc(thKy())+'" min="'+esc(link().from.slice(0,7))+'" max="'+todayISO().slice(0,7)+'"></label>';
const dsOf=k=>M.ds[thKy()].muc.find(x=>x.k===k);
const kGhi=()=>'<p class="hint mt">Số tính trên các bộ đã gửi soát. '+esc(link().firm)+' xem cùng bảng này. Phiếu chưa gửi thì kế toán chỉ biết số lượng, không thấy nội dung.</p>';
function vDs(){
  if(!link()) return noLink(); const h=head('Đối soát tháng',esc(link().firm)+' và bạn cùng xem một bảng số. Kế toán xác nhận từng mục.',kyPick())+ai()+soonHtml(), B=M.ds[thKy()], w=need('ds',B); if(w) return h+w;
  const d=M.toi.dem, chua=B.muc.reduce((s,x)=>s+(x.chua||0),0), viec=[[d.viec,'việc kế toán nhắc cần bạn sửa','ketoan/bo','Xử lý'],[chua,'phiếu trong tháng chưa gửi soát','ketoan/bo','Xem và gửi'],[d.yc,'yêu cầu chờ bạn trả lời','ketoan/yc','Trả lời']].filter(x=>x[0]), xong=B.muc.filter(x=>x.st==='khop'||x.st==='khong').length;
  const card=x=>{ const trang=x.k==='thue'?'ketoan/thue':x.k==='cty'?'ketoan/cty':'ketoan/bo/'+x.k, chia=x.k==='cty'?x.giay.filter(g=>g.chia).length:0;
    return '<section class="panel kt-c"><div class="ph"><h2>'+esc(x.l)+'</h2><span class="sp"></span>'+kqPill(x)+'</div><div class="pb"><p class="kt-so">'+(x.k==='thue'?'Đầu ra '+fm(x.raVat)+' đ, đầu vào '+fm(x.vao)+' đ':x.k==='cty'?chia+' giấy tờ đang chia cho kế toán':x.n?x.n+' bộ, '+fm(x.amount)+' đ':'Chưa có bộ nào')+'</p>'+(dem(x)?'<p class="hint">'+dem(x)+'</p>':'')+(x.k==='thue'&&x.lech.length?'<p class="hint">'+x.lech.length+' loại lệch cần xem</p>':'')+(x.k==='thue'?'':lechHtml(x.lech.slice(0,3)))+kqLine(x)+'<a class="btn" href="#/'+trang+'">'+(x.k==='thue'?'Xem số liệu thuế':x.k==='cty'?'Xem và chia giấy tờ':'Xem các bộ')+'</a></div></section>'; };
  return h+'<div class="panel"><div class="ph"><h2>'+(viec.length?'Việc đang chờ bạn':'Không có việc nào chờ bạn')+'</h2><span class="sp"></span><span class="hint">'+xong+' trên '+B.muc.length+' mục đã khớp</span></div>'+(viec.length?'<div class="pb kt-l">'+viec.map(([n,t,to,b])=>'<div class="kt-r"><span class="kt-vn"><b>'+n+'</b> '+t+'</span><a class="btn p" href="#/'+to+'">'+b+'</a></div>').join('')+'</div>':'')+'</div><div class="kt-g mt">'+B.muc.map(card).join('')+'</div>'+kGhi();
}
const TS={KKKNT:'Không kê khai, tính nộp','?':'Chưa rõ thuế suất'};
function vThue(){
  if(!link()) return noLink(); const h=head('Số liệu thuế','Cùng số với màn hình của '+esc(link().firm)+', tính từ các bộ đã gửi soát.',kyPick()), w=need('ds',M.ds[thKy()]); if(w) return h+w; const x=dsOf('thue');
  return h+'<div class="kt-g"><section class="panel"><div class="ph"><h2>Thuế giá trị gia tăng tháng '+thang(thKy())+'</h2><span class="sp"></span>'+kqPill(x)+'</div><div class="pb">'+kqLine(x)+(x.ra.length?'<div class="tw"><table class="t"><thead><tr><th>Bán ra theo thuế suất</th><th class="n">Tiền hàng</th><th class="n">Thuế dự tính</th></tr></thead><tbody>'+x.ra.map(r=>'<tr><td>'+esc(TS[r.ts]||r.ts)+'</td><td class="n">'+fm(r.base)+'</td><td class="n">'+fm(r.vat)+'</td></tr>').join('')+'</tbody></table></div>':'<p>Chưa có phiếu bán nào đã gửi soát trong tháng.</p>')
    +'<dl class="kv mt"><dt>Thuế đầu ra dự tính</dt><dd>'+fm(x.raVat)+' đ</dd><dt>Thuế đầu vào ghi ở Chi phí</dt><dd>'+fm(x.vao)+' đ</dd><dt>Phiếu bán đã có số hóa đơn</dt><dd>'+x.hd+' trên '+(dsOf('ban').n+dsOf('xk').n)+'</dd></dl><p class="hint">Số để hai bên đối chiếu, chưa trừ hàng trả lại, không thay tờ khai.</p></div></section>'
    +'<section class="panel"><div class="ph"><h2>'+(x.lech.length?'Chỗ cần xem lại':'Máy không thấy chỗ nào lệch')+'</h2></div><div class="pb">'+lechHtml(x.lech)+'<div class="kt-r mt"><a class="btn" href="#/tax/hoadon">Hóa đơn bán ra</a><a class="btn" href="#/tax/tienmat">Tiền mặt</a><a class="btn" href="#/tax/lich">Lịch nộp thuế</a>'+('yc' in M.toi.dem?'<a class="btn" href="#/ketoan/yc/moi">Hỏi kế toán</a>':'')+'</div></div></section></div>'+kGhi();
}
function vCty(){
  if(!link()) return noLink(); const h=head('Hồ sơ công ty','Thông tin và giấy tờ dùng chung cho mọi kỳ. Bạn chọn giấy nào thì '+esc(link().firm)+' mới xem được giấy đó.',kyPick()), w=need('ds',M.ds[thKy()]); if(w) return h+w; const x=dsOf('cty'), W=writes()&&link().status==='Active';
  return h+'<div class="kt-g"><section class="panel"><div class="ph"><h2>Thông tin kế toán đang thấy</h2><span class="sp"></span>'+kqPill(x)+'</div><div class="pb">'+kqLine(x)+'<dl class="kv">'+x.info.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+(v?esc(v):'<span class="pill warn">Chưa có</span>')+'</dd>').join('')+'</dl>'+(can('settings')?'<p><a class="btn" href="#/admin/settings">Sửa ở Cấu hình</a></p>':'')+'</div></section>'
    +'<section class="panel"><div class="ph"><h2>Giấy tờ công ty</h2><span class="sp"></span><a class="btn sm" href="#/hoso">Thêm ở Hồ sơ pháp lý</a></div><div class="pb kt-l">'+(x.giay.map(g=>'<div class="kt-v"><div class="kt-r"><span class="kt-vn"><b>'+esc(g.t)+'</b><span class="hint"> '+esc([g.no&&'số '+g.no,g.expires&&'hạn '+fd(g.expires),g.tep.length?g.tep.length+' tệp':'chưa có tệp'].filter(Boolean).join(', '))+'</span></span>'+(W?btn('ktChia',g.id,g.chia?'Thôi chia':'Cho kế toán xem',g.chia?'':'p',g.chia?'':'1'):'')+'<span class="pill '+(g.chia?'ok':'mute')+'">'+(g.chia?'Kế toán xem được':'Chưa chia')+'</span></div></div>').join('')||'<p>Chưa có giấy tờ nào. Thêm đăng ký doanh nghiệp, giấy phép ở mục Hồ sơ pháp lý, rồi quay lại đây để chia.</p>')+'</div></section></div>';
}
document.addEventListener('change',e=>{ if(e.target.matches&&e.target.matches('[data-ktky]')&&e.target.value){ F.dsky=e.target.value; delete M.err.ds; Promise.resolve(M.busy.ds).then(()=>L.ds()); render(); } });

/* ---- Yêu cầu hỗ trợ ---- */
const ycPill=t=>t.status==='xong'?'<span class="pill ok">Đã xong</span>':t.status==='doanh_nghiep'?'<span class="pill warn">Chờ bạn</span>':'<span class="pill">Chờ kế toán</span>';
const key=()=>[...crypto.getRandomValues(new Uint8Array(12))].map(x=>x.toString(16).padStart(2,'0')).join('');
function vYc(id){
  if(!link()) return M.toi?empty('Chưa có liên kết','Tính năng này dùng được khi doanh nghiệp có liên kết với đơn vị kế toán.'):need('toi',M.toi);
  if(id==='moi') return vMoi(); if(id) return vTin(id);
  const h=head('Yêu cầu hỗ trợ','Hỏi '+esc(link().firm)+' những việc ngoài các lỗi đã được nhắc trong từng bộ.',link().status==='Active'&&writes()?btn('ktMoi','','Tạo yêu cầu','p'):'')+ai(), w=need('yc',M.yc); if(w) return h+w;
  return h+(link().status!=='Active'?'<div class="alert warn"><div>Liên kết đang tạm dừng. Bạn vẫn đọc được các yêu cầu cũ.</div></div>':'')+(M.yc.items.length?'<div class="kt-l">'+M.yc.items.map(t=>'<a class="kt-yc panel" href="#/ketoan/yc/'+t.id+'"><span class="kt-r">'+ycPill(t)+(t.urgent&&t.status!=='xong'?'<span class="pill bad">Gấp</span>':'')+'<span class="hint">'+esc(t.topic)+(t.doc_no?', '+esc(t.doc_no):'')+'</span></span><b>'+esc(t.title)+'</b><span class="hint">'+(t.status==='ke_toan'?'Kế toán trả lời trước '+esc(when(t.due_at)):t.status==='doanh_nghiep'?'Tự đóng '+esc(when(t.close_at))+' nếu không phản hồi':'Xong '+esc(when(t.closed_at)))+'</span></a>').join('')+'</div>':empty('Chưa có yêu cầu nào','Ví dụ: cần chuẩn bị giấy gì cho kỳ khai thuế, bên bán chưa chịu điều chỉnh hóa đơn.'));
}
function vMoi(){
  if(!M.yc) return need('yc',M.yc); F.key=F.key||key();
  const docs=Object.keys(KINDS).flatMap(k=>S.docs[k].filter(d=>d.status!=='CANCELLED').map(d=>({k,d}))).sort((a,b)=>a.d.date<b.d.date?1:-1).slice(0,200), sel=(k,l,o)=>'<div class="f"><label for="kt-'+k+'">'+l+'</label><select id="kt-'+k+'" data-kt="'+k+'">'+o+'</select></div>';
  return head('Yêu cầu mới','Gửi '+esc(link().firm))+'<div class="panel"><div class="pb kt-form"><div class="f"><label for="kt-title" class="req">Cần hỏi gì</label><input id="kt-title" data-kt="title" data-fd="kt-title" maxlength="120" value="'+esc(F.title||'')+'" placeholder="Một câu ngắn"></div>'
    +'<div class="kt-2">'+sel('topic','Loại',opt(M.yc.topics,F.topic||M.yc.topics[0]))+sel('urgent','Mức gấp',opt([{v:'',l:'Thường, trả lời trong '+M.yc.sla_h+' giờ làm việc'},{v:'1',l:'Gấp, trả lời trong '+M.yc.urgent_h+' giờ làm việc'}],F.urgent||''))+'</div>'
    +sel('doc','Phiếu liên quan (không bắt buộc)',opt(docs.map(x=>({v:x.k+'|'+x.d.id,l:x.d.no+', '+fd(x.d.date)})),F.doc||'','Không gắn phiếu nào'))+ta('body','Nội dung (không bắt buộc)')+tep()+'<div class="kt-r">'+btn('ktTao','','Gửi yêu cầu','p')+'<a class="btn" href="#/ketoan/yc">Bỏ</a></div></div></div>';
}
const tep=()=>'<div class="kt-r"><label class="btn kt-up">'+ico('upload')+(F.file?'Đổi tệp':'Đính kèm ảnh, giấy')+'<input type="file" accept="image/*,application/pdf" data-ktfile></label>'+(F.file?'<span class="hint">'+esc(F.file.name)+'</span>':'')+'</div>';
function vTin(id){
  const x=M.tin[id], w=need('tin'+id,x), back='<p><a class="lnk" href="#/ketoan/yc">Tất cả yêu cầu</a></p>'; if(w) return back+w; const t=x.yc, live=link().status==='Active'&&writes();
  const file=m=>m.file_name?'<p><button type="button" class="lnk" data-act="ktTep" data-a="'+m.id+'" data-b="'+t.id+'">'+esc(m.file_name)+'</button></p>':'';
  return back+head(esc(t.title),esc(t.topic)+(t.doc_no?' · '+go1(t.doc_kind,t.doc_id,t.doc_no):''),ycPill(t))+(t.shared_at?'<div class="alert info"><div>Salefronts đang được nhờ xem yêu cầu này. Cả hai bên đều thấy dòng này.</div></div>':'')
    +'<div class="panel"><div class="pb kt-l">'+(x.tin.map(m=>'<div class="kt-m'+(m.side==='dn'?' me':'')+'"><span class="hint">'+esc(m.side==='dn'?m.author:m.author+', '+link().firm)+', '+esc(when(m.created_at))+'</span>'+(m.body?'<p>'+esc(m.body)+'</p>':'')+file(m)+'</div>').join('')||'<p class="hint">Chưa có tin nhắn.</p>')+'</div></div>'
    +(!live?'':t.status==='xong'?'<p class="hint">Đã xong '+esc(when(t.closed_at))+'. Mở lại được trong 7 ngày.</p>'+btn('ktLai',t.id,'Mở lại'):'<div class="panel mt"><div class="pb kt-form">'+ta('rep','Trả lời kế toán')+tep()+'<div class="kt-r">'+btn('ktNhan',t.id,'Gửi','p')+btn('ktDong',t.id,'Đã xong')+(t.shared_at?'':btn('ktSf',t.id,'Nhờ Salefronts xem','ghost'))+'</div></div></div>');
}
const sent=()=>{ for(const k of ['title','topic','urgent','doc','body','rep','file','key']) delete F[k]; };
document.addEventListener('change',async e=>{ if(e.target.matches&&e.target.matches('[data-ktfile]')&&e.target.files[0]){ F.file=await DOC_FILES.prep(e.target.files[0]); render(); } });
document.addEventListener('input',e=>{ const k=e.target.dataset&&e.target.dataset.kt; if(k) F[k]=e.target.value; });

/* ---- Gói và phí ---- */
const thang=ky=>ky.slice(5)+'/'+ky.slice(0,4);
function vGoi(){
  const c=on(); let h=head('Gói và phí','Những gì đang áp dụng cho doanh nghiệp của bạn.')+soonHtml(); if(!SCOPE.pay) return empty('Vai trò của bạn không xem được gói và phí','');
  const w=need('goi',M.goi); if(!M.no.goi) h+='<div class="panel"><div class="ph"><h2>Phần mềm</h2></div><div class="pb">'+(w||(M.goi.mode!=='thu'?'<p>Đang miễn phí.</p>':goiHtml(M.goi)))+'</div></div>';
  if(link()&&!M.no.phi){ const w2=need('phi',M.phi), p=M.phi, L=p?p.fees.filter(f=>f.mode===p.mode):[]; h+='<div class="panel mt"><div class="ph"><h2>Phí soát chứng từ</h2></div><div class="pb">'+(w2||(p.mode==='mien'?'<p>Đang miễn phí.</p>':'<p>'+(p.mode==='tinh'?'<b>Tính thử tháng '+thang(p.ky)+': '+fm(p.sum)+' đ.</b> Chưa phải trả khoản nào.':'<b>Tạm tính tháng '+thang(p.ky)+': '+fm(p.sum)+' đ</b>, trả cho '+esc(p.firm)+'.')+'</p><p class="hint">Mỗi bộ tính một lần khi kế toán bấm Đã soát lần đầu. Hỏi đáp, soát lại không tính thêm.</p><dl class="kv"><dt>Bộ trong nước</dt><dd>'+(p.price_dom==null?'Chưa đặt giá':fm(p.price_dom)+' đ')+'</dd><dt>Bộ xuất khẩu</dt><dd>'+(p.price_exp==null?'Chưa đặt giá':fm(p.price_exp)+' đ')+'</dd><dt>Trần mỗi tháng</dt><dd>'+(p.cap==null?'Không đặt trần':fm(p.cap)+' đ')+'</dd></dl>'
      +(L.length?'<details class="mt"><summary>'+L.length+' bộ đã tính trong tháng</summary><div class="tw"><table class="t"><thead><tr><th>Phiếu</th><th>Loại</th><th class="n">Phí</th></tr></thead><tbody>'+L.map(f=>'<tr><td>'+esc(f.doc_no)+'</td><td>'+(f.is_export?'Xuất khẩu':'Trong nước')+'</td><td class="n">'+(f.void?'Đã bỏ':fm(f.price))+'</td></tr>').join('')+'</tbody></table></div></details>':'')))+'</div></div>'; }
  if(c.tep==='xem'){ const ky=F.ky||todayISO().slice(0,7); h+='<div class="panel mt"><div class="ph"><h2>Xuất bảng cơ bản</h2></div><div class="pb"><p class="hint">Một tháng, năm cột: ngày, số phiếu, loại phiếu, đối tác, tổng tiền.</p><div class="kt-r"><div class="f"><label for="kt-ky">Tháng</label><input id="kt-ky" type="month" data-kt="ky" value="'+esc(ky)+'" max="'+todayISO().slice(0,7)+'"></div>'+btn('ktXuat','xlsx','Tải Excel','p')+btn('ktXuat','csv','Tải CSV')+'</div></div></div>'+banHtml(); }
  return h;
}
const goiHtml=g=>'<p><b>Tạm tính tháng '+thang(g.ky)+': '+fm(g.total)+' đ</b></p><dl class="kv"><dt>Phí tháng</dt><dd>'+fm(g.base)+' đ</dd><dt>Chứng từ đầu ra</dt><dd>'+fq(g.use.docs)+' / '+fq(g.plan.docs)+(g.over_docs?', thêm '+fm(g.docs_amount)+' đ':'')+'</dd><dt>Mặt hàng</dt><dd>'+fq(g.use.sku)+' / '+fq(g.plan.sku)+(g.over_sku?', thêm '+fm(g.sku_amount)+' đ':'')+'</dd></dl>'
  +(g.bangKe.length?'<div class="tw mt"><table class="t"><thead><tr><th>Tháng</th><th class="n">Phải trả</th><th>Nội dung chuyển khoản</th><th>Hạn trả</th><th>Trạng thái</th></tr></thead><tbody>'+g.bangKe.map(s=>'<tr><td>'+thang(s.period)+'</td><td class="n">'+fm(s.amount)+'</td><td>'+esc(s.code)+'</td><td>'+fd(s.due_on)+'</td><td>'+(s.paid>=s.amount?'<span class="pill ok">Đã trả</span>':'<span class="pill warn">Còn '+fm(s.amount-s.paid)+' đ</span>')+'</td></tr>').join('')+'</tbody></table></div>':'');
function banHtml(){
  const w=need('ban',M.ban), b=M.ban, owner=ACCOUNT&&can('*'), wait=b&&b.items.find(x=>x.status==='cho');
  return '<div class="panel mt"><div class="ph"><h2>Xin bàn giao hồ sơ gốc</h2></div><div class="pb">'+(w||(b.mo?'<div class="alert ok"><div>Đang mở tải tệp và xuất dữ liệu đến '+esc(new Date(b.mo).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}))+'.</div></div>':'')
    +(wait?'<p>Đề nghị gửi '+esc(when(wait.asked_at))+' đang chờ Salefronts duyệt.</p>':b.mo?'':owner&&!VIA_SUPER?'<p class="hint">Salefronts duyệt thì mở tải trong 72 giờ rồi tự khóa. Đề nghị do cơ quan nhà nước yêu cầu không bị từ chối.</p><div class="kt-form"><div class="f"><label for="kt-reason">Lý do</label><select id="kt-reason" data-kt="reason">'+opt(b.ly_do,F.reason||b.ly_do[0])+'</select></div>'+ta('bnote','Ghi chú (không bắt buộc)',{max:500})+btn('ktBan','','Gửi đề nghị','p')+'</div>':'<p class="hint">Chỉ chủ doanh nghiệp gửi được đề nghị này.</p>')
    +b.items.filter(x=>x.status==='tu_choi').slice(0,1).map(x=>'<p class="hint">Đề nghị '+esc(when(x.asked_at))+' chưa được duyệt: '+esc(x.answer)+'</p>').join(''))+'</div></div>';
}

/* ---- Thao tác ---- */
Object.assign(ACT,{
  ktTai:d=>{ delete M.err[d.a]; render(); }, ktTab:d=>{ F.tab=d.a; F.more=0; render(); }, ktThem:()=>{ F.more=(F.more||30)+100; render(); },
  ktTra:d=>{ F.open=F.open===+d.a?0:+d.a; render(); const t=document.getElementById('kt-tl'+d.a); if(t) t.focus(); },
  ktTraGui:(d,t)=>send(t,async()=>{ const j=await call('xu-ly',{id:+d.a,reply:F['tl'+d.a]}); delete F['tl'+d.a]; F.open=0; await reload('soat'); return j; },j=>j.back?'Đã gửi. Bộ này về lượt kế toán.':'Đã gửi trả lời'),
  ktGuiHet:(d,t)=>send(t,()=>gui(chuaGui().slice(0,200).map(x=>({kind:x.kind,id:x.d.id}))),m=>m), ktGui:(d,t)=>send(t,()=>gui([{kind:d.a,id:d.b}]),m=>m),
  ktRut:(d,t)=>send(t,async()=>{ await call('rut',{id:+d.a}); await reload('soat'); },'Đã rút lại'),
  ktXe:d=>{ const r=reviewOf(d.a,d.b); openModal({title:r?'Đổi giờ xe chạy':'Gửi soát trước giờ xe chạy',html:'<div class="f"><label for="kt-xe">Giờ xe chạy dự kiến</label><input id="kt-xe" type="datetime-local"></div><p class="hint">Kế toán soát trước giờ này. Để trống thì soát trong 4 giờ làm việc. Xe vẫn chạy được dù chưa soát xong.</p>',
    actions:[{label:'Bỏ',fn:closeModal},{label:r?'Lưu':'Gửi soát',cls:'p',fn:()=>{ const v=document.getElementById('kt-xe').value, at=v?new Date(v).toISOString():null; send(document.querySelector('.modal .mf .p'),async()=>{ let m='Đã đổi giờ xe chạy'; if(r){ await call('gio-xe',{id:r.id,depart:at}); await reload('soat'); } else m=await gui([{kind:d.a,id:d.b}],at); closeModal(); return m; },m=>m); }}]}); },
  ktChia:(d,t)=>send(t,async()=>{ await call('chia-giay',{id:d.a,on:d.b==='1'}); await L.ds(); },d.b==='1'?'Kế toán xem được giấy này':'Kế toán không còn xem được giấy này'),
  ktMoi:()=>{ sent(); go('ketoan/yc/moi'); }, ktHoi:d=>{ sent(); F.doc=d.a+'|'+d.b; F.topic='Chứng từ của một bộ'; go('ketoan/yc/moi'); },
  ktTao:(d,t)=>{ if(!(F.title||'').trim()){ toast('Nhập điều cần hỏi.',true); document.getElementById('kt-title').focus(); return; }
    send(t,async()=>{ const f=new FormData(), [k,id]=(F.doc||'').split('|'); f.append('title',F.title); f.append('topic',F.topic||M.yc.topics[0]); f.append('urgent',F.urgent||''); f.append('body',F.body||''); f.append('key',F.key); if(id){ f.append('doc_kind',k); f.append('doc_id',id); } if(F.file) f.append('file',F.file,F.file.name); const j=await call('yeu-cau',f); sent(); await reload('yc'); go('ketoan/yc/'+j.id); },'Đã gửi yêu cầu'); },
  ktNhan:(d,t)=>{ if(!(F.rep||'').trim()&&!F.file){ toast('Nhập nội dung trả lời hoặc đính kèm tệp.',true); return; } F.key=F.key||key(); send(t,async()=>{ const f=new FormData(); f.append('body',F.rep||''); f.append('key',F.key); if(F.file) f.append('file',F.file,F.file.name); await call('tra-loi/'+d.a,f); sent(); await Promise.all([L.tin(d.a),reload('yc')]); },'Đã gửi'); },
  ktDong:(d,t)=>send(t,async()=>{ await call('dong/'+d.a,{}); await Promise.all([L.tin(d.a),reload('yc')]); },'Đã đóng yêu cầu'), ktLai:(d,t)=>send(t,async()=>{ await call('mo-lai/'+d.a,{}); await Promise.all([L.tin(d.a),reload('yc')]); },'Đã mở lại'),
  ktSf:(d,t)=>send(t,async()=>{ await call('nho-salefronts/'+d.a,{}); await L.tin(d.a); },'Salefronts xem được yêu cầu này từ bây giờ'),
  ktTep:async d=>{ try{ const m=M.tin[d.b].tin.find(x=>x.id===+d.a), r=await _fetch(API+'tep-yeu-cau/'+d.a+'?yc='+d.b,{credentials:'same-origin',headers:{'X-SF-Xem':'1'}}); if(!r.ok) throw new Error('Không mở được tệp.'); FV.open([{file:await r.blob(),name:m.file_name,mime:m.file_mime}],0); }catch(e){ toast(e.message,true); } },
  ktXuat:(d,t)=>send(t,async()=>{ const j=await call('xuat?ky='+encodeURIComponent(F.ky||todayISO().slice(0,7))); if(!j.rows.length) throw new Error('Tháng này chưa có phiếu đã ghi sổ.'); XUAT_BANG('bang-co-ban-'+j.ky,j.head.map((h,i)=>[h,null,i===0?'d':i===4?'n':'']),j.rows,d.a); },'Đã xuất bảng'),
  ktBan:(d,t)=>send(t,async()=>{ await call('ban-giao',{reason:F.reason||M.ban.ly_do[0],note:F.bnote||''}); await L.ban(); },'Đã gửi đề nghị'),
});
/* Mở lại trang thì lấy bản mới: kế toán có thể vừa trả lời. */
window.addEventListener('hashchange',()=>{ if(!on()||!location.hash.startsWith('#/ketoan')) return; const p=parseRoute(); F.open=0; if(!link()) return; if(p[1]==='yc'){ L.yc(); if(p[2]&&p[2]!=='moi') L.tin(p[2]); } else if(p[1]==='goi') L.phi(); else if(p[1]==='bo'||!('ds' in M.toi.dem)) L.soat(); else L.ds(); L.toi(); });
document.addEventListener('visibilitychange',()=>{ if(!document.hidden&&link()&&!UI.modal) reload(...(ROUTE[0]==='ketoan'&&ROUTE[1]!=='goi'?[ROUTE[1]==='yc'?'yc':ROUTE[1]==='bo'||!('ds' in M.toi.dem)?'soat':'ds']:[])); });
const css=document.createElement('style'); css.textContent='.kt-l{display:grid;gap:12px}.kt-r{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.kt-v{display:grid;gap:8px;padding:14px 0;border-top:1px solid var(--line-2);font-size:16px}.kt-l>.kt-v:first-child{border:0;padding-top:0}.kt-v p,.kt-m p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}.kt-r .btn,.kt-form .btn{min-height:44px}.kt-up{position:relative;cursor:pointer}.kt-up input{position:absolute;inset:0;width:100%;opacity:0;cursor:pointer;font-size:0}.kt-up:focus-within{outline:2px solid var(--focus);outline-offset:2px}.kt-up.dis{opacity:.5;pointer-events:none}'
  +'.kt-yc{display:grid;gap:6px;padding:14px 16px;color:inherit;text-decoration:none;font-size:16px;overflow-wrap:anywhere}.kt-yc:hover{border-color:var(--blue)}.kt-form{display:grid;gap:14px;max-width:720px}.kt-2{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}.kt-m{display:grid;gap:4px;padding:10px 14px;border-radius:12px;background:var(--surface-2);max-width:640px;font-size:16px}.kt-m.me{background:var(--info-bg);justify-self:end}.kt-strip{margin-bottom:14px}.kt-strip .kt-v{margin-top:12px}'
  +'.kt-g{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));align-items:start}.kt-g .panel{margin:0}.kt-g p{margin:0 0 8px;overflow-wrap:anywhere}.kt-g .ph{flex-wrap:wrap}.kt-so{font-size:18px;font-weight:600}.kt-ds{margin:0 0 10px;padding-left:18px;display:grid;gap:6px;font-size:16px}.kt-lech{color:var(--bad);white-space:pre-wrap}.kt-vn{flex:1 1 220px;font-size:16px}.kt-g .btn{min-height:44px}.kt-ky{display:flex;align-items:center;gap:8px;font-size:15px}.kt-ky input{min-height:44px;font-size:16px}'
  +'.kt-loc{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}.kt-loc a{display:inline-flex;align-items:center;min-height:44px;padding:0 14px;border:1px solid var(--line);border-radius:999px;color:var(--muted);text-decoration:none;font-size:15px;background:var(--surface)}.kt-loc a.on{border-color:var(--blue);background:var(--blue-50);color:var(--blue-700);font-weight:600}'
  +'.kt-xem [data-fvk=dl],.kt-xem [data-act=arSave],.kt-xem a[href*="dl=1"]{display:none!important}.fv::after{position:absolute;left:0;right:0;bottom:0;padding:6px 12px;background:rgba(8,18,36,.78);color:#fff;font-size:13px;text-align:center;pointer-events:none;overflow-wrap:anywhere}.fv:not(.kt-xem .fv)::after{display:none}';
document.head.appendChild(css);
})();
