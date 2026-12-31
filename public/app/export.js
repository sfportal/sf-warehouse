/* Xuất chứng từ ra Excel, CSV và tải tệp trong Kho lưu trữ thành một tệp nén.
 * Chỉ hiện khi Superadmin bật quyền xuất dữ liệu cho doanh nghiệp (CAN_EXPORT). Danh sách xuất ra đúng bằng danh sách đang lọc trên màn hình,
 * nên mỗi người chỉ xuất được phần dữ liệu vai trò của mình đang thấy. */
(function(){
/* ---- Cột: [tên, cách lấy, kiểu]. Kiểu: d ngày, n số, để trống là chữ ---- */
const P=(k,id)=>(k==='s'?sup(id):cus(id))||{};
const sumL=(d,f)=>(d.lines||[]).reduce((s,l)=>s+f(l),0);
const amt=l=>l.price===undefined||l.price===''?null:Math.round((+l.qty||0)*(+l.price||0));
const docNo=(L,id)=>(L.find(x=>x.id===id)||{}).no||'';
const total=d=>d._cut?null:Math.round(sumL(d,l=>(+l.qty||0)*(+l.price||0)));
const HEAD=[['Số phiếu',d=>d.no],['Ngày',d=>d.date,'d'],['Trạng thái',d=>(STATUS[d.status]||[''])[0]]];
const KHO=['Kho',d=>d.warehouseId?wName(d.warehouseId):''], SL=['Số lượng',d=>sumQty(d),'n'], NOTE=['Ghi chú',d=>d.note], WHY=['Lý do',d=>d.reason];
const TAIL=[['Người tạo',d=>d.createdBy],['Người ghi sổ',d=>d.postedBy],['Ngày ghi sổ',d=>String(d.postedAt||'').slice(0,10),'d']];
const DOC=new Map([
  ['receipts',[KHO,['Mã nhà cung cấp',d=>P('s',d.supplierId).code],['Nhà cung cấp',d=>P('s',d.supplierId).name],['Số hóa đơn',d=>d.invoiceNo],['Ngày hóa đơn',d=>d.invoiceDate,'d'],['Số bảng kê',d=>d.bkNo],['Số đơn đặt hàng',d=>d.poNo],['Người giao',d=>d.deliverer],['Hạn thanh toán',d=>d.dueDate,'d'],SL,['Giá trị hàng',total,'n'],NOTE]],
  ['outbounds',[KHO,['Mã khách hàng',d=>P('c',d.customerId).code],['Khách hàng',d=>P('c',d.customerId).name],['Loại',d=>outLabel(d)],['Số chứng từ bán',d=>d.refNo],['Số hóa đơn GTGT',d=>d.vatNo],['Số container',d=>d.containerNo],['Số seal',d=>d.sealNo],['Hạn thanh toán',d=>d.dueDate,'d'],SL,['Tiền hàng bán',saleOf,'n'],['Giá vốn FIFO',cogsOf,'n'],NOTE]],
  ['costs',[['Phiếu nhập',d=>costReceiptIds(d).map(id=>docNo(S.docs.receipts,id)).filter(Boolean).join(', ')],['Phiếu xuất bán',d=>docNo(S.docs.outbounds,d.outboundRef)],['Số hóa đơn',d=>d.invoiceNo],['Tổng chi phí',d=>sumL(d,l=>+l.amount||0),'n'],['Vốn hóa vào HTK',d=>sumL(d,l=>l.capitalize?l.sign*l.amount:0),'n'],NOTE]],
  ['returns',[['Phiếu xuất gốc',d=>d.outboundNo],KHO,SL,WHY,NOTE]],
  ['disposals',[KHO,SL,WHY,['Người phê duyệt',d=>d.approver],NOTE]],
  ['adjustments',[KHO,['Nội dung',d=>[...new Set(d.lines.map(adjL))].join(', ')],WHY,NOTE]],
  ['openings',[KHO,SL,['Giá trị',d=>d._cut?null:docValue('openings',d),'n'],NOTE]],
]);
const adjL=l=>(ADJ[l.adj]||{}).l||l.type||'';
const PR=[['Mã SP',(d,l)=>(prod(l.productId)||{}).code],['Tên sản phẩm',(d,l)=>(prod(l.productId)||{}).name],['ĐVT',(d,l)=>(prod(l.productId)||{}).unit||l.unit]];
const LOT=['LOT',(d,l)=>l.lot], VT=['Vị trí',(d,l)=>l.location], Q=['Số lượng',(d,l)=>+l.qty||0,'n'], NSX=['Ngày sản xuất',(d,l)=>l.mfgDate,'d'], HSD=['Hạn sử dụng',(d,l)=>l.expDate,'d'];
const GIA=['Đơn giá',(d,l)=>l.price===undefined||l.price===''?null:+l.price,'n'], TT=['Thành tiền',(d,l)=>amt(l),'n'];
const allocOf=(d,i)=>d.status!=='POSTED'?[]:allAllocs(S).filter(a=>a.outboundId===d.id&&a.lineNo===i+1);
const LINE=new Map([
  ['receipts',[KHO,['Nhà cung cấp',d=>P('s',d.supplierId).name],...PR,LOT,VT,NSX,HSD,Q,GIA,TT]],
  ['outbounds',[KHO,['Khách hàng',d=>P('c',d.customerId).name],...PR,['LOT',(d,l,i)=>[...new Set(allocOf(d,i).map(a=>a.lot))].join(', ')],Q,GIA,TT,['Giá vốn FIFO',(d,l,i)=>d.status!=='POSTED'||d._cut?null:Math.round(allocOf(d,i).reduce((s,a)=>s+a.totalCost-a.returnedQty*a.unitCost,0)),'n']]],
  ['costs',[['Loại chi phí',(d,l)=>(COST_TYPES[l.type]||{}).label||l.type],['Diễn giải',(d,l)=>l.desc],['Số tiền',(d,l)=>+l.amount||0,'n'],['Vốn hóa',(d,l)=>l.capitalize?'Có':'Không']]],
  ['returns',[KHO,['Phiếu xuất gốc',d=>d.outboundNo],...PR,LOT,Q]],
  ['disposals',[KHO,...PR,LOT,Q]],
  ['adjustments',[KHO,['Nội dung',(d,l)=>adjL(l)],...PR,LOT,['Số lượng',(d,l)=>l.qty===undefined||l.qty===''?null:+l.qty,'n'],['Chênh lệch',(d,l)=>l.delta===undefined||l.delta===''?null:+l.delta,'n'],['LOT mới',(d,l)=>l.newLot],['Ngày mới',(d,l)=>l.newDate,'d'],['Đơn giá vốn mới',(d,l)=>l.newUnitCost===undefined||l.newUnitCost===''?null:+l.newUnitCost,'n']]],
  ['openings',[KHO,...PR,LOT,VT,['Ngày nhập gốc',(d,l)=>l.originalDate,'d'],NSX,HSD,Q,GIA,TT]],
]);
const PAY=[['Số phiếu',p=>p.no],['Ngày',p=>p.date,'d'],['Loại',p=>p.type==='PAY'?'Phiếu chi':'Phiếu thu'],['Trạng thái',p=>p.status==='CANCELLED'?'Đã hủy':'Đã ghi'],['Mã đối tượng',p=>P(p.party==='supplier'?'s':'c',p.partyId).code],['Đối tượng',p=>P(p.party==='supplier'?'s':'c',p.partyId).name],['Hình thức',p=>p.method],
  ['Số tiền',p=>+p.amount||0,'n'],['Chứng từ được thanh toán',p=>(p.docIds||[]).map(id=>docNo(p.party==='supplier'?S.docs.receipts:S.docs.outbounds,id)).filter(Boolean).join(', ')],['Nội dung',p=>p.note],['Người tạo',p=>p.createdBy]];
const ARC=[['Ngày tải lên',r=>r.at,'d'],['Tên tệp',r=>r.name],['Nhóm tệp',r=>r.catL],['Loại chứng từ',r=>r.kindL],['Số chứng từ',r=>r.docNo],['Ngày chứng từ',r=>r.docDate,'d'],['Trạng thái',r=>r.src==='kyso'?r.status:(STATUS[r.status]||[''])[0]],['Đối tác',r=>r.partner],['Người tải lên',r=>r.who],['Dung lượng (KB)',r=>r.size?Math.round(r.size/1024*10)/10:null,'n']];

/* ---- Bảng dữ liệu → tệp ---- */
const table=(cols,rows)=>({cols,rows:rows.map(a=>cols.map(c=>c[1](...a)))});
const lineCols=k=>HEAD.concat(LINE.get(k));
const lineRows=(k,docs)=>table(lineCols(k),docs.flatMap(d=>(d.lines||[]).map((l,i)=>[d,l,i])));
const docRows=(k,docs)=>table(HEAD.concat(DOC.get(k),TAIL),docs.map(d=>[d]));
const isDay=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'');
// Chữ bắt đầu bằng dấu của công thức thì Excel sẽ chạy khi mở CSV: thêm dấu nháy đơn để chỉ là chữ.
const safe=v=>typeof v==='string'&&(/^[=@\t\r]/.test(v)||/^[+-]/.test(v)&&!/^[+-][\d\s.,]*$/.test(v))?"'"+v:v;
const csvText=t=>'\ufeff'+[t.cols.map(c=>trText(c[0]))].concat(t.rows.map(r=>r.map(safe))).map(r=>r.map(csvCell).join(',')).join('\n');
function sheet(t){
  const ws=XLSX.utils.aoa_to_sheet([t.cols.map(c=>trText(c[0]))].concat(t.rows.map(r=>r.map((v,i)=>{ const k=t.cols[i][2];
    if(v===null||v===undefined||v==='') return null;
    if(k==='d') return isDay(v)?{t:'n',v:Date.parse(v+'T00:00:00Z')/864e5+25569,z:'dd/mm/yyyy'}:String(v);
    return k==='n'?{t:'n',v,z:Number.isInteger(v)?'#,##0':'#,##0.###'}:String(v); }))));
  ws['!cols']=t.cols.map((c,i)=>({wch:Math.min(42,Math.max(String(c[0]).length+2,c[2]==='d'?12:0,...t.rows.slice(0,200).map(r=>String(r[i]==null?'':r[i]).length+2)))}));
  if(t.rows.length) ws['!autofilter']={ref:ws['!ref']};
  return ws;
}
function xlsx(name,sheets){
  if(typeof XLSX==='undefined'){ toast('Chưa tải được thư viện Excel. Hãy tải lại trang hoặc chọn CSV.',true); return; }
  const wb=XLSX.utils.book_new(); sheets.forEach(([n,t])=>XLSX.utils.book_append_sheet(wb,sheet(t),trText(n)));
  saveFile(name+'.xlsx',XLSX.write(wb,{type:'array',bookType:'xlsx'}));
}

/* ---- Nguồn đang xuất ---- */
const D=()=>todayISO();
const slug=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().replace(/[^a-z0-9]+/g,'-');
function source(a){
  if(a==='payments'){ const L=PAY_SHOWN(); return {label:'Phiếu thu / chi',n:L.length,unit:'phiếu',file:'phieu-thu-chi-'+D(),list:()=>table(PAY,L.map(p=>[p]))}; }
  if(a==='archive'){ const L=ARCHIVE.shown(); return {label:'Kho lưu trữ',n:L.length,unit:'tệp',file:'kho-luu-tru-'+D(),list:()=>table(ARC,L.map(r=>[r])),files:L}; }
  if(!DOC.has(a)) return null;
  vList(a); const L=LIST_SHOWN; // dựng lại danh sách theo bộ lọc đang chọn, gồm cả lọc thiếu hồ sơ
  return {label:KIND_INFO[a].label,n:L.length,unit:'phiếu',file:slug(KIND_INFO[a].label)+'-'+D(),list:()=>docRows(a,L),lines:()=>lineRows(a,L)};
}
const card=(m,t,s)=>'<button type="button" class="optcard" data-act="docExportGo" data-a="'+m+'"><b>'+t+'</b><span>'+s+'</span></button>';
let SRC=null;
function ask(a){
  if(noExport()) return; SRC=source(a); if(!SRC) return;
  if(!SRC.n){ toast('Không có dữ liệu khớp bộ lọc để xuất.',true); return; }
  const f=SRC.files;
  openModal({title:'Xuất '+SRC.label.toLowerCase(),fn:()=>'<p>Đang chọn <b>'+fq(SRC.n)+'</b> '+SRC.unit+' theo bộ lọc trên màn hình.</p><div class="optcards">'
    +card('xlsx','Excel (.xlsx)',SRC.lines?'Hai trang tính: danh sách phiếu và chi tiết từng dòng hàng.':'Một trang tính, có sẵn bộ lọc.')
    +card('csv',SRC.lines?'CSV danh sách phiếu':'CSV','Mỗi phiếu một dòng.'.replace('phiếu',SRC.unit))
    +(SRC.lines?card('csvl','CSV chi tiết','Mỗi dòng hàng một dòng, để đưa vào phần mềm khác.'):'')
    +(f?card('zip','Tất cả tệp gốc (.zip)','Ảnh, PDF chia thư mục theo chứng từ, kèm danh mục tệp.'):'')
    +'</div><div id="expMsg" role="status" class="hint" style="margin-top:10px"></div>',actions:[{label:'Đóng',fn:()=>{ RUN=0; closeModal(); }}]});
}
function run(m){
  if(noExport()||!SRC) return;
  if(m==='zip') return zipAll(SRC);
  const x=SRC;
  if(m==='xlsx') xlsx(x.file,[['Danh sách',x.list()]].concat(x.lines?[['Chi tiết',x.lines()]]:[]));
  else saveFile(x.file+(m==='csvl'?'-chi-tiet':'')+'.csv',csvText(m==='csvl'?x.lines():x.list()));
  closeModal();
}

/* ---- Tệp nén: chỉ xếp tệp, không nén lại vì ảnh và PDF đã nén sẵn ---- */
const CRC=(()=>{ const t=new Uint32Array(256); for(let n=0;n<256;n++){ let c=n; for(let k=0;k<8;k++) c=c&1?0xEDB88320^(c>>>1):c>>>1; t[n]=c>>>0; } return t; })();
const crc=u=>{ let c=0xFFFFFFFF; for(let i=0;i<u.length;i++) c=CRC[(c^u[i])&255]^(c>>>8); return (c^0xFFFFFFFF)>>>0; };
function zipOf(items){ // items: [{path, data: Uint8Array}] → các mảnh của tệp .zip
  const now=new Date(), time=now.getHours()<<11|now.getMinutes()<<5|now.getSeconds()>>1, date=(now.getFullYear()-1980)<<9|(now.getMonth()+1)<<5|now.getDate();
  const parts=[], dir=[]; let off=0;
  for(const it of items){
    const nm=new TextEncoder().encode(it.path), c=crc(it.data), n=it.data.length;
    const put=(v,p)=>{ [[20,2],[0x0800,2],[0,2],[time,2],[date,2],[c,4],[n,4],[n,4],[nm.length,2],[0,2]].forEach(([x,s])=>{ if(s===2) v.setUint16(p,x,true); else v.setUint32(p,x,true); p+=s; }); };
    const h=new DataView(new ArrayBuffer(30)); h.setUint32(0,0x04034b50,true); put(h,4);
    const e=new DataView(new ArrayBuffer(46)); e.setUint32(0,0x02014b50,true); e.setUint16(4,20,true); put(e,6); e.setUint32(42,off,true);
    parts.push(h.buffer,nm,it.data); dir.push(e.buffer,nm); off+=30+nm.length+n;
  }
  const size=dir.reduce((s,x)=>s+x.byteLength,0), z=new DataView(new ArrayBuffer(22));
  z.setUint32(0,0x06054b50,true); z.setUint16(8,items.length,true); z.setUint16(10,items.length,true); z.setUint32(12,size,true); z.setUint32(16,off,true);
  return parts.concat(dir,z.buffer);
}
const MAX_FILES=500, MAX_MB=300;
const clean=s=>String(s||'').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').replace(/^\.+|[. ]+$/g,'').trim().slice(0,90)||'khong-ten';
let RUN=0;
async function zipAll(x){
  if(RUN) return;
  const L=x.files, mb=L.reduce((s,r)=>s+(+r.size||0),0)/1048576, say=t=>{ const e=document.getElementById('expMsg'); if(e) e.textContent=t; };
  if(L.length>MAX_FILES||mb>MAX_MB){ say('Mỗi lần tải tối đa '+MAX_FILES+' tệp hoặc '+MAX_MB+' MB. Hãy lọc theo khoảng ngày hoặc loại chứng từ rồi tải từng phần.'); return; }
  const id=RUN=Date.now(), out=new Array(L.length), bad=[]; let done=0, next=0; say('Đang tải 0 / '+L.length+' tệp…');
  const one=async()=>{ while(next<L.length&&RUN===id){ const i=next++, r=L[i];
    try{ const res=await fetch(r.url||await FV.link(r.id),{credentials:'same-origin'}); if(!res.ok) throw new Error('mã '+res.status); out[i]=new Uint8Array(await res.arrayBuffer()); }
    catch(e){ bad.push(r); }
    if(RUN===id) say('Đang tải '+(++done)+' / '+L.length+' tệp…'); } };
  await Promise.all([one(),one(),one(),one()]);
  if(RUN!==id) return; // người dùng đã đóng khung
  RUN=0;
  const used=new Set(), items=[];
  L.forEach((r,i)=>{ if(!out[i]) return; const dir=clean(r.kindL)+'/'+clean(r.docNo)+'/', nm=clean(r.name), dot=nm.lastIndexOf('.'); let p=dir+nm, k=2;
    while(used.has(p.toLowerCase())) p=dir+(dot>0?nm.slice(0,dot)+' ('+k+')'+nm.slice(dot):nm+' ('+k+')'),k++;
    used.add(p.toLowerCase()); items.push({path:p,data:out[i]}); });
  if(!items.length){ say('Không tải được tệp nào. Hãy tải lại trang rồi thử lại.'); return; }
  const enc=s=>new TextEncoder().encode(s);
  items.unshift({path:'danh-muc-tep.csv',data:enc(csvText(x.list()))});
  if(bad.length) items.push({path:'tep-khong-tai-duoc.csv',data:enc(csvText(table(ARC,bad.map(r=>[r]))))});
  await saveFile(x.file+'.zip',new Blob(zipOf(items)));
  if(bad.length) say('Đã tải '+(L.length-bad.length)+' / '+L.length+' tệp. Các tệp không tải được ghi trong tep-khong-tai-duoc.csv.'); else closeModal();
}
window.XUAT_BANG=(name,cols,rows,kind)=>kind==='csv'?saveFile(name+'.csv',csvText({cols,rows})):xlsx(name,[['Bảng cơ bản',{cols,rows}]]);
window.DOC_ZIP=x=>zipAll(Object.assign({list:()=>table(ARC,x.files.map(r=>[r]))},x));
Object.assign(ACT,{docExport:d=>ask(d.a),docExportGo:d=>run(d.a)});
})();
