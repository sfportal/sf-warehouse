/* Kết xuất chứng từ ra PDF: Phiếu nhập kho, Phiếu xuất kho, Vận đơn, Biên bản giao nhận hàng.
 * Mẫu không bắt buộc theo quy định: góc trái tên doanh nghiệp / HTX, góc phải số phiếu, ngày lập, kho và địa chỉ kho,
 * đầy đủ thông tin lấy từ hệ thống. Biên bản giao nhận và phiếu nhập có ô đặt CCCD cạnh chữ ký để chụp ảnh lưu hồ sơ.
 * Thư viện PDF (public/app/doc-pdf.js) chỉ nạp khi bấm nút. */
(function(){
const r0=n=>Math.round(+n||0);
const docById=(k,id)=>(k==='counts'?S.counts||[]:S.docs[k]||[]).find(d=>d.id===id);
const ver=()=>(document.querySelector('meta[name="app-version"]')||{content:''}).content;
let LIB=null;
const INFO_KEY=()=>'sf.printinfo.'+((typeof TENANT!=='undefined'&&TENANT&&TENANT.code)||'');
function coInfo(){
  let v={}, bk={}; try{ v=JSON.parse(localStorage.getItem(INFO_KEY())||'{}'); bk=JSON.parse(localStorage.getItem('sf.bk02info.'+((typeof TENANT!=='undefined'&&TENANT&&TENANT.code)||''))||'{}'); }catch(e){}
  const s=S.settings.printInfo||{}, b2=S.settings.bk02Info||{};
  const pick=k=>v[k]||s[k]||bk[k]||b2[k]||'';
  return {name:pick('name')||S.settings.company||(typeof TENANT!=='undefined'&&TENANT?TENANT.name:''),tax:pick('tax'),address:pick('address'),phone:pick('phone'),director:pick('director'),accountant:v.accountant||s.accountant||'',keeper:v.keeper||s.keeper||''};
}
const whOf=id=>S.warehouses.find(x=>x.id===id)||{};
const unitOf=p=>(p&&p.unit)||'';
const kgOf=(p,q)=>{ if(!p) return 0; if(/^kg$/i.test(p.unit||'')) return +q||0; if(/^t(ấn)?$/i.test(p.unit||'')) return (+q||0)*1000; return (+p.weightKg||0)*(+q||0); };
const nf=(n,d)=>(+n||0).toLocaleString('vi-VN',{maximumFractionDigits:d==null?3:d});
const lotsOf=(o,lineNo)=>allAllocs(S).filter(a=>a.outboundId===o.id&&(lineNo==null||a.lineNo===lineNo));

/* ---------- Dựng nội dung từng mẫu ---------- */
function baseRight(d,extra){ const w=whOf(d.warehouseId); return [['Số',d.no||'(chưa đánh số)'],['Ngày lập',fd(d.date)],['Kho',w.name?(w.code?w.code+' – ':'')+w.name:''],['Địa chỉ kho',w.location||'']].concat(extra||[]); }
function partyRows(x,kind){ x=x||{}; return [[kind,x.name?(x.code?x.code+' – ':'')+x.name:''],['Mã số thuế',x.tax],['Số CCCD',x.idNo],['Điện thoại',x.phone],['Địa chỉ',x.address,1]]; }

function specReceipt(d,co){
  const s=sup(d.supplierId)||{}, dl=d.delivery||{}, D=window.DEBT||{};
  const bk=D.isBk?D.isBk(d):d.purchaseDoc==='bk02';
  const rows=(d.lines||[]).map((l,i)=>{ const p=prod(l.productId)||{}; const amt=r0((+l.qty||0)*(+l.price||0));
    return [String(i+1),p.code||'',p.name||'',unitOf(p),l.lot||'',l.location||'',[l.mfgDate?fd(l.mfgDate):'',l.expDate?fd(l.expDate):''].filter(Boolean).join(' – '),nf(l.qty),nf(l.price,0),nf(amt,0)]; });
  const tq=(d.lines||[]).reduce((t,l)=>t+(+l.qty||0),0), tv=(d.lines||[]).reduce((t,l)=>t+r0((+l.qty||0)*(+l.price||0)),0);
  return {docTitle:'Phiếu nhập kho '+(d.no||''),title:'PHIẾU NHẬP KHO',subtitle:STATUS[d.status]?'Trạng thái: '+STATUS[d.status][0]:'',company:co,right:baseRight(d),
    sections:[{rows:partyRows(s,'Nhà cung cấp').concat([
      ['Người giao hàng',d.deliverer||dl.driver||''],['Chứng từ mua',bk?'Bảng kê 02 (người bán không có hóa đơn)'+(d.bkNo?' số '+d.bkNo:''):'Hóa đơn'+(d.invoiceNo?' số '+d.invoiceNo:'')],
      ['Phương tiện',[dl.mode,dl.carrier,dl.vehicle].filter(Boolean).join(' · ')],['Hạn thanh toán',d.dueDate?fd(d.dueDate):''],
      ['Nhận hàng lúc',(dl.doneAt||'').replace('T',' ')],['Người lập',d.createdBy||''],['Ghi chú',d.note||'',1]])}],
    table:{cols:[{h:'STT',w:24,a:'center'},{h:'Mã hàng',w:54},{h:'Tên hàng hóa',w:104},{h:'ĐVT',w:28,a:'center'},{h:'LOT',w:58},{h:'Vị trí',w:38},{h:'NSX – HSD',w:50,a:'center'},{h:'Số lượng',w:50,a:'right'},{h:'Đơn giá',w:50,a:'right'},{h:'Thành tiền',w:76,a:'right'}],
      rows,total:['','','Tổng cộng','','','','',nf(tq),'',nf(tv,0)]},
    words:moneyWordsLocal(tv),
    after:['Kèm theo: hợp đồng mua bán / đơn đặt hàng, biên bản giao nhận, '+(bk?'bảng kê 02':'hóa đơn')+(dl.fee?'; cước vận chuyển '+nf(dl.fee,0)+' đ':'')+'.'],
    date:d.date,signs:[{t:'Người lập phiếu',name:d.createdBy||''},{t:'Người giao hàng',name:d.deliverer||dl.driver||'',idNo:bk?(s.idNo||''):'',idBox:true},{t:'Thủ kho',name:co.keeper||whOf(d.warehouseId).manager||''},{t:'Kế toán trưởng',name:co.accountant},{t:'Giám đốc',sub:'(Ký, họ tên, đóng dấu)',name:co.director}]};
}
function specOutbound(d,co){
  const c=cus(d.customerId)||{}, dl=d.delivery||{}, posted=d.status==='POSTED';
  const rows=(d.lines||[]).map((l,i)=>{ const p=prod(l.productId)||{}; const al=posted?lotsOf(d,i+1):[]; const amt=r0((+l.qty||0)*(+l.price||0));
    return [String(i+1),p.code||'',p.name||'',unitOf(p),al.length?al.map(a=>a.lot+' ('+nf(a.qty)+')').join(', '):(posted?'':'Theo FIFO khi ghi sổ'),nf(l.qty),l.price!=null&&l.price!==''?nf(l.price,0):'',l.price!=null&&l.price!==''?nf(amt,0):'']; });
  const tq=(d.lines||[]).reduce((t,l)=>t+(+l.qty||0),0), tv=(d.lines||[]).reduce((t,l)=>t+r0((+l.qty||0)*(+l.price||0)),0);
  const ex=d.exportInfo||{};
  return {docTitle:'Phiếu xuất kho '+(d.no||''),title:'PHIẾU XUẤT KHO',subtitle:STATUS[d.status]?'Trạng thái: '+STATUS[d.status][0]:'',company:co,right:baseRight(d),
    sections:[{rows:(d.outType==='Sales'?partyRows(c,'Khách hàng'):[]).concat([
      ['Lý do xuất',outLabel(d)],['Số hợp đồng / đơn hàng',d.refNo||ex.contractNo||''],['Container',d.containerNo||''],['Số seal',d.sealNo||''],
      ['Người nhận hàng',d.receiver||dl.driver||''],['Phương tiện',[dl.mode,dl.carrier,dl.vehicle].filter(Boolean).join(' · ')],
      ['Hạn thanh toán',d.dueDate?fd(d.dueDate):''],['Người lập',d.createdBy||''],['Ghi chú',d.note||'',1]])}],
    table:{cols:[{h:'STT',w:24,a:'center'},{h:'Mã hàng',w:56},{h:'Tên hàng hóa',w:110},{h:'ĐVT',w:28,a:'center'},{h:'LOT xuất (số lượng)',w:100},{h:'Số lượng',w:54,a:'right'},{h:'Đơn giá',w:50,a:'right'},{h:'Thành tiền',w:78,a:'right'}],
      rows,total:['','','Tổng cộng','','',nf(tq),'',tv?nf(tv,0):'']},
    words:tv?moneyWordsLocal(tv):'',
    after:posted?['LOT và giá vốn do hệ thống phân bổ theo FIFO (nhập trước xuất trước) khi ghi sổ.']:['Phiếu chưa ghi sổ: LOT sẽ được phân bổ theo FIFO khi ghi sổ.'],
    date:d.date,signs:[{t:'Người lập phiếu',name:d.createdBy||''},{t:'Người nhận hàng',name:d.receiver||dl.driver||'',idNo:'',idBox:true},{t:'Thủ kho',name:co.keeper||whOf(d.warehouseId).manager||''},{t:'Kế toán trưởng',name:co.accountant},{t:'Giám đốc',sub:'(Ký, họ tên, đóng dấu)',name:co.director}]};
}
function specWaybill(d,co){
  const c=cus(d.customerId)||{}, dl=d.delivery||{}, w=whOf(d.warehouseId), ex=d.exportInfo||{};
  let tk=0;
  const rows=(d.lines||[]).map((l,i)=>{ const p=prod(l.productId)||{}; const kg=kgOf(p,l.qty); tk+=kg; return [String(i+1),(p.code?p.code+' – ':'')+(p.name||''),unitOf(p),nf(l.qty),kg?nf(kg):'',l.note||'']; });
  const tq=(d.lines||[]).reduce((t,l)=>t+(+l.qty||0),0);
  return {docTitle:'Vận đơn '+(d.no||''),title:'VẬN ĐƠN',subtitle:'Phiếu gửi hàng kèm phiếu xuất kho '+(d.no||''),company:co,right:baseRight(d,[['Số vận đơn / booking',ex.bolNo||'']]),
    sections:[
      {h:'Người gửi hàng',rows:[['Đơn vị',co.name],['Điện thoại',co.phone],['Nơi gửi',dl.from||[w.name,w.location].filter(Boolean).join(', '),1]]},
      {h:'Người nhận hàng',rows:[['Đơn vị',c.name||''],['Điện thoại',c.phone||''],['Người liên hệ',c.contact||''],['Mã số thuế',c.tax||''],['Nơi nhận',dl.to||c.address||'',1]]},
      {h:'Vận chuyển',rows:[['Hình thức',dl.mode||''],['Đơn vị vận chuyển',dl.carrier||''],['Biển số xe',dl.vehicle||''],['Container / seal',[d.containerNo,d.sealNo].filter(Boolean).join(' / ')],
        ['Tài xế',dl.driver||''],['SĐT tài xế',dl.phone||''],['Dự kiến giao',(dl.planAt||'').replace('T',' ')],['Thực tế giao',(dl.doneAt||'').replace('T',' ')],
        ['Cước vận chuyển',dl.fee?nf(dl.fee,0)+' đ':''],['Incoterms',ex.incoterms||''],['Cửa khẩu / cảng',ex.borderGate||''],['Số tờ khai hải quan',ex.customsNo||''],['Ghi chú',dl.note||'',1]]}],
    table:{cols:[{h:'STT',w:24,a:'center'},{h:'Tên hàng hóa',w:190},{h:'ĐVT',w:36,a:'center'},{h:'Số lượng',w:64,a:'right'},{h:'Trọng lượng (kg)',w:70,a:'right'},{h:'Ghi chú',w:100}],
      rows,total:['','Tổng cộng','',nf(tq),tk?nf(tk):'','']},
    after:['Người nhận kiểm tra số lượng, tình trạng hàng hóa, niêm phong (seal) trước khi ký nhận. Hàng hư hỏng, thiếu hụt ghi rõ vào biên bản giao nhận.'],
    date:d.date,signs:[{t:'Người gửi hàng',sub:'(Ký, họ tên, đóng dấu)',name:co.director},{t:'Đơn vị vận chuyển / Tài xế',name:dl.driver||'',idNo:'',idBox:true},{t:'Người nhận hàng',name:'',idNo:'',idBox:true}]};
}
function specHandover(k,d,co){
  const isIn=k==='receipts', dl=d.delivery||{}, w=whOf(d.warehouseId);
  const party=isIn?(sup(d.supplierId)||{}):(cus(d.customerId)||{});
  const A=isIn?{name:party.name||'',rep:d.deliverer||dl.driver||'',id:party.idNo||'',addr:party.address||'',phone:party.phone||''}:{name:co.name,rep:'',id:'',addr:[w.name,w.location].filter(Boolean).join(', '),phone:co.phone};
  const Bp=isIn?{name:co.name,rep:'',id:'',addr:[w.name,w.location].filter(Boolean).join(', '),phone:co.phone}:{name:party.name||'',rep:d.receiver||'',id:'',addr:party.address||'',phone:party.phone||''};
  const dots='……………………………………';
  const rows=(d.lines||[]).map((l,i)=>{ const p=prod(l.productId)||{}; return [String(i+1),(p.name||''),unitOf(p),nf(l.qty),'',l.note||'']; });
  const tq=(d.lines||[]).reduce((t,l)=>t+(+l.qty||0),0);
  return {docTitle:'Biên bản giao nhận hàng '+(d.no||''),title:'BIÊN BẢN GIAO NHẬN HÀNG HÓA',subtitle:'Kèm '+(isIn?'phiếu nhập kho ':'phiếu xuất kho ')+(d.no||''),company:co,right:baseRight(d),
    paras:['Hôm nay, '+(d.date?'ngày '+d.date.slice(8,10)+' tháng '+d.date.slice(5,7)+' năm '+d.date.slice(0,4):'ngày …… tháng …… năm ……')+', tại '+((isIn?Bp.addr:(dl.to||Bp.addr))||dots)+', chúng tôi gồm:'],
    sections:[
      {h:'BÊN GIAO HÀNG (Bên A)',rows:[['Đơn vị / cá nhân',A.name||dots],['Điện thoại',A.phone||dots],['Người đại diện giao',A.rep||dots],['Số CCCD',A.id||dots],['Địa chỉ',A.addr||dots,1]]},
      {h:'BÊN NHẬN HÀNG (Bên B)',rows:[['Đơn vị / cá nhân',Bp.name||dots],['Điện thoại',Bp.phone||dots],['Người đại diện nhận',Bp.rep||dots],['Số CCCD',Bp.id||dots],['Địa chỉ',Bp.addr||dots,1]]},
      {rows:[['Căn cứ',[isIn?'Phiếu nhập kho '+(d.no||''):'Phiếu xuất kho '+(d.no||''),d.refNo?'hợp đồng / đơn hàng '+d.refNo:'hợp đồng mua bán / đơn đặt hàng số '+dots].join('; '),1],['Phương tiện',[dl.vehicle,d.containerNo?'container '+d.containerNo:'',d.sealNo?'seal '+d.sealNo:''].filter(Boolean).join(' · ')]]}],
    table:{cols:[{h:'STT',w:24,a:'center'},{h:'Tên hàng hóa',w:170},{h:'ĐVT',w:36,a:'center'},{h:'Số lượng',w:64,a:'right'},{h:'Tình trạng hàng hóa',w:110},{h:'Ghi chú',w:80}],rows,total:['','Tổng cộng','',nf(tq),'','']},
    after:['Hai bên đã cùng kiểm đếm, cân và xác nhận số lượng, chất lượng hàng hóa như trên. Bên B đã nhận đủ hàng, không có khiếu nại khác ngoài phần ghi chú.','Biên bản lập thành 02 bản, mỗi bên giữ 01 bản có giá trị như nhau. Người ký đặt thẻ CCCD vào ô bên cạnh chữ ký và chụp ảnh biên bản lưu vào nhóm "Biên bản giao nhận" của chứng từ.'],
    date:d.date,signs:[{t:'ĐẠI DIỆN BÊN GIAO (A)',name:A.rep,idNo:A.id,idBox:true},{t:'ĐẠI DIỆN BÊN NHẬN (B)',name:Bp.rep,idNo:Bp.id,idBox:true}]};
}
/* Kiểm kê và hủy hàng. Tên, chữ ký để trống khi chưa có thông tin; bản in chỉ là mẫu, đơn vị kiểm tra trước khi ký. */
const dayText=s=>s?'ngày '+s.slice(8,10)+' tháng '+s.slice(5,7)+' năm '+s.slice(0,4):'ngày …… tháng …… năm ……';
const dots2='……………………………………';
function specCount(d,co){
  const C=(window.COUNTS||{}).CAUSE||{}, num=v=>v===''||v==null?'':nf(v), df=l=>l.counted===''||l.counted==null?null:Math.round((+l.counted-+l.book)*1000)/1000;
  const rows=d.lines.map((l,i)=>{ const p=prod(l.productId)||{}, x=df(l); return [String(i+1),p.name||'',l.lot||'',unitOf(p),nf(l.book),num(l.counted),x===null?'':nf(x),x?nf(r0(x*(+l.cost||0)),0):'',[x?(C[l.cause]||[''])[0]:'',l.note||''].filter(Boolean).join('. ')]; });
  const val=d.lines.reduce((t,l)=>t+(df(l)||0)*(+l.cost||0),0);
  return {docTitle:'Biên bản kiểm kê '+d.no,title:'BIÊN BẢN KIỂM KÊ HÀNG HÓA',subtitle:'Chốt số '+dayText(d.date),company:co,right:baseRight(d),
    paras:['Hôm nay, '+dayText('')+', tại '+([whOf(d.warehouseId).name,whOf(d.warehouseId).location].filter(Boolean).join(', ')||dots2)+', ban kiểm kê đã đếm thực tế từng LOT và đối chiếu với sổ kho đến hết '+dayText(d.date)+' như sau:'],
    table:{cols:[{h:'STT',w:22,a:'center'},{h:'Tên hàng hóa',w:92},{h:'LOT',w:60},{h:'ĐVT',w:28,a:'center'},{h:'Sổ sách',w:46,a:'right'},{h:'Thực tế',w:46,a:'right'},{h:'Chênh lệch',w:46,a:'right'},{h:'Giá trị lệch (đ)',w:60,a:'right'},{h:'Nguyên nhân',w:96}],rows,total:['','Tổng cộng','','','','','',nf(r0(val),0),'']},
    after:['Giá trị lệch tính theo giá vốn FIFO trên sổ kho. Chênh lệch chưa rõ nguyên nhân được theo dõi riêng để tiếp tục xử lý.'],date:'',
    signs:[{t:'Người đếm kho',name:d.createdBy||''},{t:'Thủ kho',name:co.keeper||whOf(d.warehouseId).manager||''},{t:'Kế toán trưởng',name:co.accountant},{t:'Giám đốc',sub:'(Ký, họ tên, đóng dấu)',name:co.director}]};
}
function specDispose(form,d,co){
  const led=allLedger(S), posted=d.status==='POSTED', cost=l=>{ if(posted){ const x=led.filter(z=>z.docId===d.id&&z.productId===l.productId&&z.lot===l.lot); const q=x.reduce((t,z)=>t+z.qdis,0); if(q>0) return x.reduce((t,z)=>t+z.qdis*z.unitCost,0)/q; }
    const y=allLayers(S).filter(z=>z.productId===l.productId&&z.warehouseId===d.warehouseId&&z.lot===l.lot&&z.remaining>0), q=y.reduce((t,z)=>t+z.remaining,0); return q>0?y.reduce((t,z)=>t+z.remaining*z.unitCost,0)/q:0; };
  let tv=0; const rows=d.lines.map((l,i)=>{ const p=prod(l.productId)||{}, u=cost(l), v=r0(u*(+l.qty||0)); tv+=v; return [String(i+1),p.name||'',l.lot||'',unitOf(p),nf(l.qty),nf(r0(u),0),nf(v,0),l.note||d.reason||'']; });
  const T={value:['BIÊN BẢN XÁC ĐỊNH GIÁ TRỊ HÀNG HÓA HƯ HỎNG','Biên bản xác định giá trị'],decision:['QUYẾT ĐỊNH','Quyết định hủy'],record:['BIÊN BẢN HỦY HÀNG HÓA','Biên bản hủy']}[form], kk=(S.counts||[]).find(c=>c.id===d.countId), base='phiếu hủy '+(d.no||'')+(kk?' và biên bản kiểm kê '+kk.no+' '+dayText(kk.date):'');
  const paras=form==='value'?['Hôm nay, '+dayText('')+', tại '+([whOf(d.warehouseId).name,whOf(d.warehouseId).location].filter(Boolean).join(', ')||dots2)+', chúng tôi kiểm tra và xác định giá trị hàng hóa hư hỏng, không còn sử dụng được theo '+base+':','Nguyên nhân hư hỏng: '+(d.reason||dots2)+'.']
    :form==='decision'?['Căn cứ '+base+';','Căn cứ biên bản xác định giá trị hàng hóa hư hỏng;','Điều 1. Đồng ý hủy số hàng hóa dưới đây, tổng giá trị '+nf(tv,0)+' đồng, lý do: '+(d.reason||dots2)+'.','Điều 2. Bộ phận kho, kế toán tổ chức hủy, lập biên bản có người chứng kiến và ghi sổ theo quy định. Phần thiệt hại không được bồi thường: '+dots2+'.']
    :['Hôm nay, '+dayText('')+', tại '+dots2+', chúng tôi đã tiến hành hủy hàng hóa theo quyết định hủy số '+dots2+', căn cứ '+base+':','Hình thức hủy: '+dots2+'.'];
  return {docTitle:T[1]+' '+(d.no||''),title:T[0],subtitle:form==='decision'?'Về việc hủy hàng hóa hư hỏng':'',company:co,right:baseRight(d),paras,
    table:{cols:[{h:'STT',w:22,a:'center'},{h:'Tên hàng hóa',w:110},{h:'LOT',w:64},{h:'ĐVT',w:30,a:'center'},{h:'Số lượng',w:52,a:'right'},{h:'Đơn giá vốn',w:58,a:'right'},{h:'Giá trị',w:72,a:'right'},{h:'Tình trạng, nguyên nhân',w:100}],rows,total:['','Tổng cộng','','','','',nf(tv,0),'']},
    words:moneyWordsLocal(tv),after:form==='value'?['Kèm ảnh chụp hàng hỏng. Giá trị tính theo giá vốn FIFO trên sổ kho.']:form==='record'?['Hàng hóa đã được hủy toàn bộ, không còn giá trị thu hồi. Người chứng kiến xác nhận số lượng nêu trên.']:[],date:'',
    signs:form==='decision'?[{t:'Nơi nhận: kho, kế toán, lưu hồ sơ',sub:'',name:''},{t:'Người đại diện theo pháp luật',sub:'(Ký, họ tên, đóng dấu)',name:co.director}]:[{t:'Thủ kho',name:co.keeper||whOf(d.warehouseId).manager||''},{t:'Kế toán trưởng',name:co.accountant},{t:form==='record'?'Người chứng kiến':'Người kiểm tra',name:''},{t:'Giám đốc',sub:'(Ký, họ tên, đóng dấu)',name:co.director}]};
}
function moneyWordsLocal(v){ return LIB&&LIB.moneyWords?LIB.moneyWords(v):''; }

const FORMS={
  receipts:[['receipt','Phiếu nhập kho'],['handover','Biên bản giao nhận']],
  outbounds:[['outbound','Phiếu xuất kho'],['waybill','Vận đơn'],['handover','Biên bản giao nhận']],
  disposals:[['value','Biên bản xác định giá trị'],['decision','Quyết định hủy'],['record','Biên bản hủy']],
};
const FNAME={receipt:'Phieu-nhap-kho',outbound:'Phieu-xuat-kho',waybill:'Van-don',handover:'Bien-ban-giao-nhan',count:'Bien-ban-kiem-ke',value:'Bien-ban-xac-dinh-gia-tri',decision:'Quyet-dinh-huy',record:'Bien-ban-huy'};
const FLABEL={receipt:'Phiếu nhập kho',outbound:'Phiếu xuất kho',waybill:'Vận đơn',handover:'Biên bản giao nhận',count:'Biên bản kiểm kê',value:'Biên bản xác định giá trị',decision:'Quyết định hủy',record:'Biên bản hủy'};

// Mẫu của các phần khác (phiếu sản xuất, phiếu truy xuất) khai ở window.PDF_EXTRA: {tên mẫu: {name, label, find(id), spec(d,co,H)}}
const XF=f=>(window.PDF_EXTRA||{})[f], labelOf=f=>FLABEL[f]||(XF(f)||{}).label||'', nameOf=f=>FNAME[f]||(XF(f)||{}).name||'Chung-tu';
let PJOB=null;
function dialog(k,id,form,mode){
  PJOB={k,id,form,mode}; const v=coInfo();
  const f=(key,l,w,ph)=>'<div class="f'+(w?' '+w:'')+'"><label>'+l+'</label><input id="pi_'+key+'" value="'+esc(v[key]||'')+'"'+(ph?' placeholder="'+esc(ph)+'"':'')+'></div>';
  openModal({title:(mode==='sign'?'Gửi sang Ký số: ':'Tải PDF: ')+labelOf(form),html:'<p class="hint" style="margin:0 0 10px">Thông tin in ở góc trái trên và phần chữ ký. Hệ thống nhớ cho lần sau trên máy này.</p><div class="fg">'
    +f('name','Tên doanh nghiệp / HTX','w2')+f('tax','Mã số thuế')+f('phone','Điện thoại')+f('address','Địa chỉ','w3')+f('director','Giám đốc / người đại diện')+f('accountant','Kế toán trưởng')+f('keeper','Thủ kho','','Để trống: lấy người quản lý kho')+'</div>',
    actions:[{label:'Hủy',fn:closeModal},{label:mode==='sign'?'Tạo PDF và mở trình ký':'Tải PDF',cls:'p',fn:go}]});
}
async function go(){
  const j=PJOB; if(!j) return; const g=k=>{ const e=document.getElementById('pi_'+k); return e?e.value.trim():''; };
  const co={name:g('name'),tax:g('tax'),address:g('address'),phone:g('phone'),director:g('director'),accountant:g('accountant'),keeper:g('keeper')};
  try{ localStorage.setItem(INFO_KEY(),JSON.stringify(co)); }catch(e){}
  const d=(XF(j.form)?XF(j.form).find(j.id):docById(j.k,j.id))||(ED&&ED.doc&&ED.doc.id===j.id?ED.doc:null); if(!d){ toast('Không tìm thấy chứng từ',true); return; }
  const btns=[...document.querySelectorAll('.modal button')]; btns.forEach(b=>b.disabled=true); toast('Đang tạo PDF…');
  try{
    LIB=LIB||await import('/app/doc-pdf.js?v='+ver());
    const spec=XF(j.form)?XF(j.form).spec(d,co,{nf,right:baseRight}):j.form==='receipt'?specReceipt(d,co):j.form==='outbound'?specOutbound(d,co):j.form==='waybill'?specWaybill(d,co):j.form==='count'?specCount(d,co):FORMS.disposals.some(x=>x[0]===j.form)?specDispose(j.form,d,co):specHandover(j.k,d,co);
    const bytes=await LIB.makeDocPdf(spec);
    const fname=nameOf(j.form)+'_'+String(d.no||'moi').replace(/[^\w.-]+/g,'-')+'_'+(d.date||'')+'.pdf';
    const blob=new Blob([bytes],{type:'application/pdf'});
    if(j.mode==='sign'){
      const form=new FormData(); form.append('file',new File([blob],fname,{type:'application/pdf'})); form.append('title',labelOf(j.form)+' '+(d.no||'')+' ngày '+fd(d.date)); form.append('category',labelOf(j.form)); form.append('note','Kết xuất từ '+(d.no||''));
      const r=await fetch('/api/kyso/docs',{method:'POST',body:form,credentials:'same-origin'}); const res=await r.json().catch(()=>({}));
      if(!r.ok) throw new Error(res.message||res.error||('Lỗi '+r.status));
      aud('Gửi '+labelOf(j.form)+' sang Ký số',d.no||'','',fname,''); closeModal(); save(); location.hash='#/kyso/edit/'+res.id; toast('Đã lưu vào Hồ sơ ký số.');
    } else {
      const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=fname; document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); },1500);
      aud('Tải PDF '+labelOf(j.form),d.no||'','',fname,''); closeModal(); save(); toast('Đã tải '+fname);
    }
  }catch(e){ console.error(e); if(window.SF_LOG) SF_LOG(e,'docpdf'); toast('Không tạo được PDF: '+e.message,true); btns.forEach(b=>b.disabled=false); }
}
window.DOC_PDF={specCount,specDispose,specReceipt,specOutbound,specWaybill,specHandover,coInfo,dialog};

function panel(k,d){
  const L=FORMS[k]; if(!L) return '';
  return '<div class="panel pr-panel"><div class="ph"><h2>In chứng từ</h2><span class="hint" style="margin-left:8px">Kết xuất PDF đầy đủ thông tin từ hệ thống để in, ký hoặc gửi sang Ký số.</span></div><div class="pb"><div class="pr-grid">'
    +L.map(([f,l])=>'<div class="pr-it"><b>'+ico('log')+esc(l)+'</b><div class="pr-acts"><button class="btn sm" data-act="docPdf" data-a="'+k+'" data-b="'+esc(d.id)+'" data-c="'+f+'|dl">'+ico('dl')+'Tải PDF</button><button class="btn sm" data-act="docPdf" data-a="'+k+'" data-b="'+esc(d.id)+'" data-c="'+f+'|sign">'+ico('shield')+'Gửi sang Ký số</button></div></div>').join('')
    +'</div>'+(k==='receipts'||k==='outbounds'?'<p class="hint" style="margin:10px 0 0">Hợp đồng mua bán, đơn đặt hàng và biên bản giao nhận phải soạn, ký đủ trước khi giao dịch rồi đính kèm vào khung Tệp đính kèm. Biên bản giao nhận: người giao (nông dân, nhân viên của lái) ký tên, đặt CCCD cạnh chữ ký và chụp ảnh lưu lại.</p>':'')+'</div></div>';
}
const _vDoc=vDoc;
vDoc=function(kind,key){
  const h=_vDoc(kind,key);
  if(!ED||ED.isNew||!ED.doc||!ED.doc.id||!FORMS[kind]) return h;
  const i=h.indexOf('<div class="panel att-panel"'); const p=panel(kind,ED.doc);
  return i>0?h.slice(0,i)+p+h.slice(i):h+p;
};
ACT.docPdf=d=>{ const [f,m]=String(d.c).split('|'); if(ED&&ED.doc&&ED.doc.id===d.b&&typeof ensureSaved==='function'&&ED.dirty){ try{ ensureSaved(); }catch(e){} } dialog(d.a,d.b,f,m); };
})();
