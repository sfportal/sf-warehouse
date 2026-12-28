/* Kho lưu trữ: mọi tệp đã tải lên hệ thống (tệp đính kèm của chứng từ và hồ sơ Ký số) ở một nơi, tra cứu nhanh.
 * Tìm theo tên tệp, số phiếu, đối tác, nhóm tệp, người tải, số hóa đơn, container, mã kiểm tra ký số; gõ không dấu vẫn khớp. */
(function(){
const fold=s=>String(s==null?'':s).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
const kb=n=>n>=1048576?(n/1048576).toFixed(1).replace('.',',')+' MB':Math.max(1,Math.round((+n||0)/1024))+' KB';
const A={files:null,kyso:null,busy:false,err:'',limit:100,at:0};
const F=()=>(UI.arch=UI.arch||{q:'',src:'',kind:'',cat:'',from:'',to:'',who:''});
const catL=c=>(window.DOC_FILES&&c?DOC_FILES.label(c):((window.ATTACH_CATS&&window.ATTACH_CATS.C[c])||{}).l)||c||'Khác';
const docOf=(k,id)=>(S.docs[k]||[]).find(d=>d.id===id);
const partnerOf=(k,d)=>{ if(!d) return ''; if(d.supplierId) return (sup(d.supplierId)||{}).name||''; if(d.customerId) return (cus(d.customerId)||{}).name||'';
  if(k==='returns'&&d.outboundId){ const o=docOf('outbounds',d.outboundId); return o&&o.customerId?(cus(o.customerId)||{}).name||'':''; } return ''; };
const dt=s=>String(s||'').replace(' ','T').slice(0,10);

function load(force){
  if(A.busy||(!force&&A.files&&Date.now()-A.at<60000)) return; A.busy=true; A.err='';
  Promise.all([
    fetch('/api/files?all=1',{credentials:'same-origin'}).then(r=>r.ok?r.json():Promise.reject(new Error('Không tải được tệp đính kèm ('+r.status+')'))),
    fetch('/api/kyso/docs',{credentials:'same-origin'}).then(r=>r.ok?r.json():{docs:[]}).catch(()=>({docs:[]})),
  ]).then(([a,b])=>{ A.files=a.files||[]; A.kyso=b.docs||[]; A.at=Date.now(); })
    .catch(e=>{ A.err=e.message||String(e); A.files=A.files||[]; A.kyso=A.kyso||[]; })
    .finally(()=>{ A.busy=false; if(ROUTE[0]==='archive') render(); });
}
// Gom về một dạng dòng chung
function rows(){
  const out=[];
  (A.files||[]).forEach(f=>{ const d=docOf(f.doc_kind,f.doc_id);
    out.push({src:'file',id:f.id,name:f.name,mime:f.mime,size:f.size,cat:f.category,catL:catL(f.category),kind:f.doc_kind,kindL:KIND_ROUTE[f.doc_kind]||f.doc_kind,docId:f.doc_id,docNo:d?d.no:'(chứng từ đã xóa)',docDate:d?d.date:'',partner:partnerOf(f.doc_kind,d),
      who:f.created_by||'',at:dt(f.created_at),extra:d?[d.invoiceNo,d.containerNo,d.sealNo,d.refNo,d.bkNo].filter(Boolean).join(' '):'',status:d?d.status:''}); });
  (A.kyso||[]).forEach(k=>{
    out.push({src:'kyso',id:k.id,name:k.original_name||k.title,title:k.title,mime:'application/pdf',size:0,cat:'kyso',catL:'Ký số · '+(k.category||'Hồ sơ'),kind:'kyso',kindL:'Hồ sơ ký số',docNo:k.title,docDate:'',partner:'',
      who:k.owner_name||'',at:dt(k.created_at),url:'/api/kyso/docs/'+k.id+'/file'+(k.status==='signed'?'?v=signed':''),extra:[k.verify_code,k.signer_cn,k.signed_by_name].filter(Boolean).join(' '),status:k.status==='signed'?'Đã ký':'Chưa ký',kysoId:k.id}); });
  out.forEach(r=>{ r.hay=fold([r.name,r.title,r.docNo,r.partner,r.catL,r.kindL,r.who,r.extra,r.status].join(' ')); });
  return out.sort((a,b)=>a.at<b.at?1:a.at>b.at?-1:0);
}
function filtered(all){
  const f=F(), terms=fold(f.q).split(/\s+/).filter(Boolean);
  return all.filter(r=>(!f.src||r.src===f.src)&&(!f.kind||r.kind===f.kind)&&(!f.cat||r.cat===f.cat)&&(!f.who||r.who===f.who)
    &&(!f.from||(r.docDate||r.at)>=f.from)&&(!f.to||(r.docDate||r.at)<=f.to)&&terms.every(t=>r.hay.includes(t)));
}
const hl=(s,q)=>{ s=esc(s||''); const t=fold(q).split(/\s+/).filter(x=>x.length>1); if(!t.length) return s; return s; };
function tableHtml(list){
  const f=F(), shown=list.slice(0,A.limit);
  return '<div class="tw"><table class="t ar-t"><thead><tr><th>Ngày tải</th><th>Tệp</th><th>Nhóm</th><th>Chứng từ</th><th>Đối tác</th><th>Người tải</th><th></th></tr></thead><tbody>'
    +(shown.map(r=>{ const img=/^image\//.test(r.mime||'');
      const docLink=r.src==='kyso'?'<a class="ar-cl" href="#/kyso/edit/'+esc(r.kysoId)+'" title="'+esc(r.docNo)+'">'+esc(r.docNo)+'</a>':(r.docDate?docLk(r.kind,r.docId,r.docNo):esc(r.docNo));
      const sub=r.src==='kyso'?esc(r.status):esc(r.kindL)+(r.docDate?' · '+fd(r.docDate):'');
      return '<tr><td class="ar-nw">'+fd(r.at)+'</td>'
        +'<td class="ar-nm"><button type="button" class="ar-op" data-act="arView" data-a="'+r.src+'" data-b="'+esc(r.id)+'" title="'+esc(r.name)+'"><span class="ar-ic'+(img?' img':'')+'">'+(img?'IMG':'PDF')+'</span><span class="ar-fn">'+hl(r.name,f.q)+'</span></button>'+(r.size?'<div class="hint">'+kb(r.size)+'</div>':'')+'</td>'
        +'<td class="ar-gp"><span class="pill'+(r.src==='kyso'?' ok':'')+'" title="'+esc(r.catL)+'">'+esc(r.catL)+'</span></td>'
        +'<td class="ar-doc">'+docLink+'<div class="hint">'+sub+'</div></td>'
        +'<td class="ar-pt" title="'+esc(r.partner)+'"><span>'+esc(r.partner||'')+'</span></td><td class="ar-pt ar-who" title="'+esc(r.who)+'"><span>'+esc(r.who)+'</span></td>'
        +'<td class="ar-acts"><button type="button" class="btn sm" data-act="arView" data-a="'+r.src+'" data-b="'+esc(r.id)+'">Xem</button><button type="button" class="btn sm ghost" data-act="arSave" data-a="'+r.src+'" data-b="'+esc(r.id)+'">Tải</button></td></tr>'; }).join('')
      ||'<tr><td colspan="7">'+empty(A.files?'Không có tệp khớp điều kiện tra cứu':'Đang tải…','Thử từ khóa khác: số phiếu, tên đối tác, số container, tên tệp.')+'</td></tr>')
    +'</tbody></table></div>'+(list.length>A.limit?'<div style="padding:12px;text-align:center"><button class="btn" data-act="arMore">Xem thêm '+Math.min(100,list.length-A.limit)+' / còn '+(list.length-A.limit)+' tệp</button></div>':'');
}
function vArchive(){
  load(false);
  const f=F(), all=rows(), list=filtered(all);
  const files=all.filter(r=>r.src==='file'), ks=all.filter(r=>r.src==='kyso');
  const size=files.reduce((s,r)=>s+(+r.size||0),0), docs=new Set(files.map(r=>r.kind+'|'+r.docId)).size;
  const cats=[...new Set(all.map(r=>r.cat))].map(c=>({v:c,l:c==='kyso'?'Hồ sơ ký số':catL(c)}));
  const whos=[...new Set(all.map(r=>r.who).filter(Boolean))].sort();
  const kinds=[...new Set(all.map(r=>r.kind))].map(k=>({v:k,l:k==='kyso'?'Hồ sơ ký số':KIND_ROUTE[k]||k}));
  return head('Kho lưu trữ','Toàn bộ tệp đã tải lên: tệp đính kèm của phiếu nhập, phiếu xuất, chi phí, hoàn, hủy và hồ sơ Ký số. Tìm theo tên tệp, số phiếu, đối tác, số hóa đơn, container, người tải; gõ không dấu vẫn khớp.',
      expBtn('archive','','docExport','Xuất dữ liệu')+'<button class="btn" data-act="arReload">'+ico('refresh')+'Tải lại</button>')
    +'<div class="db-kpis"><div class="db-kpi"><div class="t"><i>'+ico('book')+'</i><span>Tệp đính kèm</span></div><div class="vr"><b>'+files.length+'</b></div><div class="s">'+kb(size)+'</div></div>'
    +'<div class="db-kpi"><div class="t"><i>'+ico('log')+'</i><span>Chứng từ có tệp</span></div><div class="vr"><b>'+docs+'</b></div><div class="s">phiếu nhập, xuất, chi phí…</div></div>'
    +'<div class="db-kpi"><div class="t"><i>'+ico('shield')+'</i><span>Hồ sơ ký số</span></div><div class="vr"><b>'+ks.length+'</b></div><div class="s">'+ks.filter(r=>r.status==='Đã ký').length+' đã ký</div></div>'
    +'<a class="db-kpi" href="#/list/receipts/miss"><div class="t"><i>'+ico('flag')+'</i><span>Thiếu hồ sơ</span></div><div class="vr"><b>→</b></div><div class="s">phiếu còn thiếu tệp bắt buộc</div></a></div>'
    +(A.err?'<div class="alert bad">'+esc(A.err)+'</div>':'')
    +'<div class="panel"><div class="filters ar-f">'
    +'<div class="f s ar-q"><label>Tra cứu</label><input id="arQ" type="search" value="'+esc(f.q)+'" placeholder="Số phiếu, đối tác, tên tệp, container, số hóa đơn…" autocomplete="off"></div>'
    +uiSel('arch.src','Nguồn',opt([{v:'',l:'Tất cả'},{v:'file',l:'Tệp đính kèm chứng từ'},{v:'kyso',l:'Hồ sơ ký số'}],f.src||''))
    +uiSel('arch.kind','Loại chứng từ',opt([{v:'',l:'Tất cả'}].concat(kinds),f.kind||''))
    +uiSel('arch.cat','Nhóm tệp',opt([{v:'',l:'Tất cả'}].concat(cats),f.cat||''))
    +uiSel('arch.who','Người tải',opt([{v:'',l:'Tất cả'}].concat(whos.map(w=>({v:w,l:w}))),f.who||''))
    +uiIn('arch.from','Từ ngày',f.from,'date')+uiIn('arch.to','Đến ngày',f.to,'date')
    +'</div><div class="ar-sum" id="arSum">'+sumText(list,all)+'</div><div id="arRows">'+tableHtml(list)+'</div></div>';
}
const sumText=(list,all)=>(A.busy&&!A.files?'Đang tải…':'Tìm thấy <b>'+list.length+'</b> / '+all.length+' tệp'+(list.length&&F().q?' khớp “'+esc(F().q)+'”':''));
window.ARCHIVE={shown:()=>filtered(rows())};
let tmr=null;
document.addEventListener('input',e=>{ if(e.target&&e.target.id==='arQ'){ F().q=e.target.value; A.limit=100; clearTimeout(tmr); tmr=setTimeout(()=>{ const all=rows(), list=filtered(all);
  const R=document.getElementById('arRows'), Sm=document.getElementById('arSum'); if(R) R.innerHTML=tableHtml(list); if(Sm) Sm.innerHTML=sumText(list,all); },120); } });
// Tệp đính kèm chỉ đưa số tệp, khung xem tự xin link mã hóa; hồ sơ Ký số mở bằng địa chỉ riêng (cũng cần đăng nhập)
const fileOf=r=>({...(r.src==='file'?{id:r.id}:{url:r.url}),name:r.name,mime:r.mime,note:[r.docNo,r.catL].filter(Boolean).join(' · ')});
const isRow=d=>r=>r.src===d.a&&String(r.id)===d.b;
Object.assign(ACT,{ arSave:d=>{ const r=rows().find(isRow(d)); if(r) FV.save(fileOf(r)).catch(e=>toast(e.message,true)); }, arMore:()=>{ A.limit+=100; render(); }, arView:d=>{ const L=filtered(rows()).slice(0,A.limit); FV.open(L.map(fileOf),L.findIndex(isRow(d))); }, arReload:()=>{ load(true); toast('Đang tải lại kho lưu trữ…'); } });
// Tệp mới tải lên / xóa thì làm mới khi mở lại trang
document.addEventListener('change',e=>{ if(e.target&&e.target.dataset&&e.target.dataset.attK) A.at=0; });

const _view=view; view=function(r){ return r[0]==='archive'?vArchive():_view(r); };
const _titleOf=titleOf; titleOf=function(){ return ROUTE[0]==='archive'?'Kho lưu trữ':_titleOf(); };
const g0=NAV.find(x=>x.h==='Tổng quan'); if(g0&&!g0.i.some(x=>x[0]==='archive')) g0.i.splice(1,0,['archive','Kho lưu trữ','book']);
})();
