/* Quy định thuế, kế toán dùng trong phần mềm: mốc thời hạn, nội dung theo ngành và các phép tự kiểm trên chứng từ.
 * Thuần dữ liệu và phép tính, không đụng DOM, có kiểm thử ở test/tax.test.js. Trang hiển thị: tax.js.
 * Đổi quy định thì sửa ở đây, nhớ đổi UPDATED và ghi rõ văn bản ở "law". */
(function(){
const UPDATED='2026-12-28', STALE='2027-07-01'; // quá STALE mà chưa cập nhật thì trang tự nhắc nội dung có thể đã cũ
const CASH_LIMIT=5000000, VAT_END='2026-12-31';
const ALL=['fresh','input','fmcg'];

/* ---- Thời hạn năm 2027 ---- */
const iso=d=>d.toISOString().slice(0,10);
// Rơi vào thứ Bảy, Chủ nhật thì lùi sang thứ Hai. Ngày lễ không tính ở đây, ghi chú riêng ở từng mốc.
const workday=s=>{ const d=new Date(s+'T00:00:00Z'), w=d.getUTCDay(); if(w===6) d.setUTCDate(d.getUTCDate()+2); if(w===0) d.setUTCDate(d.getUTCDate()+1); return iso(d); };
function deadlines(period){ // period: 'm' khai theo tháng, 'q' khai theo quý
  const out=[], p2=n=>String(n).padStart(2,'0');
  if(period==='m') for(let m=1;m<=12;m++) out.push({d:workday('2027-'+p2(m)+'-20'),t:'Tờ khai và tiền thuế GTGT, TNCN tháng '+(m===1?'12/2026':(m-1)+'/2027')});
  else out.push({d:'2027-02-01',t:'Tờ khai và tiền thuế GTGT, TNCN quý 4/2026',n:'31/01 là Chủ nhật'},{d:'2027-04-30',t:'Tờ khai và tiền thuế GTGT, TNCN quý 1/2027',n:'Trùng nghỉ lễ 30/4, 01/5: nên nộp trước 29/4'},
    {d:'2027-08-02',t:'Tờ khai và tiền thuế GTGT, TNCN quý 2/2027',n:'31/7 là thứ Bảy'},{d:'2027-11-01',t:'Tờ khai và tiền thuế GTGT, TNCN quý 3/2027',n:'31/10 là Chủ nhật'});
  out.push({d:'2027-01-01',t:'Thuế GTGT 8% trở lại 10%',n:'Đổi thuế suất trên phần mềm hóa đơn và danh mục Sản phẩm'},
    {d:'2027-03-31',t:'Quyết toán thuế TNDN, TNCN và báo cáo tài chính năm 2026',n:'Đơn vị có năm tài chính trùng năm dương lịch'});
  return out.sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);
}

/* ---- Quy định mới ---- for: ngành xem được; htx: chỉ hợp tác xã */
const NEWS=[
  {id:'vat10',t:'Thuế GTGT 8% trở lại 10%',when:'Từ 01/01/2027',for:ALL,law:'Nghị quyết 204/2025/QH15, Nghị định 174/2025/NĐ-CP',
    say:'Mức giảm 2% hết hiệu lực sau ngày 31/12/2026. Hàng đang chịu 5% hoặc không chịu thuế thì không đổi.',
    do:['Hàng giao đến hết 31/12/2026: lập hóa đơn 8% ngay trong ngày giao.','Hàng giao từ 01/01/2027: 10%, kể cả hợp đồng ký năm 2026.','Báo khách và sửa bảng giá đang ghi "đã gồm VAT 8%".'],go:'tax/camnang',gl:'Xem cách xử lý từng tình huống'},
  {id:'cash5',t:'Mua từ 5 triệu đồng một ngày phải chuyển khoản',when:'Áp dụng từ kỳ tính thuế 2026',for:ALL,law:'Nghị định 320/2025/NĐ-CP, sửa đổi bởi Nghị định 441/2026/NĐ-CP',
    say:'Tính tổng tiền mua của từng người bán trong một ngày, không tính theo từng phiếu chi. Chia nhỏ thành nhiều phiếu tiền mặt vẫn có thể bị loại chi phí.',
    do:['Xin số tài khoản đứng tên người bán ngay lần mua đầu.','Chuyển vào tài khoản người khác thì cần ủy quyền ghi trong hợp đồng.','Người bán cá nhân có nơi ở hiện tại thuộc địa bàn khó khăn, đặc biệt khó khăn được trả tiền mặt khi mua theo Bảng kê 02. Đánh dấu ở hồ sơ nhà cung cấp và giữ giấy tờ về nơi ở.'],go:'debt/payments',gl:'Mở Phiếu thu / chi'},
  {id:'bk02',t:'Bảng kê 02 chỉ dùng cho đúng người bán',when:'Đang áp dụng',for:['fresh'],law:'Nghị định 320/2025/NĐ-CP, Thông tư 20/2026/TT-BTC',
    say:'Dùng khi mua trực tiếp của người trồng hoặc người bán không phải lập hóa đơn. Dùng bảng kê để hợp thức hàng của thương lái, doanh nghiệp có thể bị loại toàn bộ chi phí.',
    do:['Đủ họ tên, CCCD, địa chỉ của từng người bán.','Giữ phiếu cân, biên bản giao nhận, chứng từ chuyển khoản.','Sản lượng mua phải hợp lý so với diện tích vườn. Nên giữ bản sao giấy tờ đất.'],go:'debt/bk02',gl:'Mở Bảng kê 02'},
  {id:'nongsan',t:'Bán nông sản chưa chế biến: xem người mua là ai',when:'Từ 01/01/2026',for:['fresh'],law:'Luật 149/2025/QH15 sửa đổi Luật Thuế GTGT',
    say:'Bán cho doanh nghiệp, hợp tác xã để kinh doanh tiếp thì không phải kê khai, tính nộp thuế GTGT và vẫn được khấu trừ đầu vào. Bán cho hộ kinh doanh, người tiêu dùng thì áp dụng 5%.',
    do:['Khai đúng loại khách hàng trong danh mục.','Ghi thuế suất trên hóa đơn theo từng khách, không theo mặt hàng.'],go:'m/customers',gl:'Mở Khách hàng'},
  {id:'hoan',t:'Hoàn thuế GTGT hàng xuất khẩu',when:'Đang áp dụng',for:['fresh'],law:'Luật Thuế GTGT 48/2024/QH15 và các luật sửa đổi, Thông tư 89/2026/TT-BTC',
    say:'Đầu vào chưa khấu trừ từ 300 triệu đồng trở lên thì được đề nghị hoàn, tối đa 10% doanh thu xuất khẩu của kỳ hoàn.',
    do:['Mỗi container đủ hợp đồng, tờ khai hải quan, chứng từ thanh toán qua ngân hàng.','Lập hóa đơn xuất khẩu chậm nhất ngày làm việc tiếp theo sau khi thông quan.'],go:'ops/export',gl:'Mở Hồ sơ xuất khẩu'},
  {id:'phanbon',t:'Phân bón, thuốc BVTV giữ mức 5%',when:'Đang áp dụng',for:['input'],law:'Luật Thuế GTGT 48/2024/QH15',
    say:'Hai nhóm này không thuộc diện 8% nên không đổi khi sang 2027. Vật tư, dụng cụ khác đang 8% thì về 10%.',
    do:['Rà cột VAT ở danh mục Sản phẩm: phân bón, thuốc BVTV ghi 5%.'],go:'m/products',gl:'Mở Sản phẩm'},
  {id:'tndn',t:'Thuế TNDN 15%, 17% cho đơn vị nhỏ và vừa',when:'Kỳ tính thuế 2026, 2027',for:ALL,law:'Luật Thuế TNDN 67/2025/QH15, Nghị quyết 43/2026, Nghị định 398/2026/NĐ-CP',
    say:'Doanh thu năm trước đến 3 tỷ: 15%. Trên 3 đến 50 tỷ: 17%. Trên 50 tỷ: 20%. Tổng doanh thu năm không quá 10 tỷ thì được giảm thêm 30% số thuế của năm 2026 và 2027, gồm cả hợp tác xã.',
    do:['Tổng doanh thu gồm cả doanh thu tài chính, thu nhập khác và đơn vị phụ thuộc.','Tổng tạm nộp 4 quý phải đạt ít nhất 80% số quyết toán.'],go:'dashboard',gl:'Xem doanh thu ở Bảng tổng quan'},
  {id:'phathd',t:'Phạt lập hóa đơn sai thời điểm, không lập hóa đơn',when:'Đang áp dụng',for:ALL,law:'Nghị định 310/2025/NĐ-CP',
    say:'Sai thời điểm: từ 0,5 đến 1,5 triệu đồng cho 1 hóa đơn, tối đa 50 đến 70 triệu khi từ 100 hóa đơn. Không lập: từ 1 đến 2 triệu, tối đa 60 đến 80 triệu khi từ 50 hóa đơn.',
    do:['Giao hàng ngày nào lập hóa đơn ngày đó.','Ghi số hóa đơn vào phiếu xuất để biết phiếu nào còn thiếu.'],go:'list/outbounds',gl:'Mở Phiếu xuất'},
  {id:'ngot',t:'Nước giải khát có đường chịu thuế tiêu thụ đặc biệt',when:'Từ 01/01/2027',for:['fmcg'],law:'Luật Thuế tiêu thụ đặc biệt 66/2025/QH15',
    say:'Đồ uống có hơn 5g đường trên 100ml chịu 8% từ 2027. Nhà sản xuất, nhập khẩu nộp thuế, nhưng giá mua vào của đại lý có thể tăng.',
    do:['Hỏi nhà cung cấp bảng giá áp dụng từ tháng 01/2027.','Tính lại giá bán cho hàng nhập sau ngày 01/01/2027.'],go:'m/products',gl:'Mở Sản phẩm'},
  {id:'txng',t:'Truy xuất nguồn gốc hàng rủi ro cao',when:'Từ 01/01/2027',for:ALL,law:'Nghị định 372/2026/NĐ-CP',
    say:'Bắt buộc với hàng nằm trong danh mục rủi ro cao do các bộ quản lý ngành ban hành. Phần mềm chưa có danh mục này, cần kiểm tra theo từng mặt hàng.',
    do:['Ghi đủ LOT, ngày nhập, nhà cung cấp trên phiếu nhập.','Hỏi cơ quan quản lý ngành xem mặt hàng có thuộc danh mục không.'],go:'layers',gl:'Mở LOT / FIFO Layer'},
  {id:'luong',t:'Lương tối thiểu vùng mới',when:'Năm 2027',for:ALL,law:'Nghị định 399/2026/NĐ-CP',
    say:'Mỗi tháng: vùng I 5,70 triệu; vùng II 5,08 triệu; vùng III 4,45 triệu; vùng IV 4,04 triệu đồng.',
    do:['Rà hợp đồng lao động và mức đóng bảo hiểm.']},
  {id:'dlcn',t:'Phạt vi phạm dữ liệu cá nhân',when:'Từ 19/8/2026',for:ALL,law:'Nghị định 330/2026/NĐ-CP',
    say:'CCCD, địa chỉ, số tài khoản của người bán là dữ liệu cá nhân. Nhiều hành vi bị phạt từ 20 đến 70 triệu đồng.',
    do:['Chỉ cấp quyền xem công nợ, xuất dữ liệu cho người cần dùng.','Không gửi ảnh CCCD của người bán qua nhóm chat.'],go:'admin/roles',gl:'Mở Phân quyền'},
  {id:'dvkt',t:'Thuê dịch vụ kế toán vẫn tự chịu trách nhiệm',when:'Từ 01/3/2027',for:ALL,law:'Luật 62/2026/QH16',
    say:'Đơn vị thuê ngoài làm kế toán vẫn chịu trách nhiệm về số liệu đã cung cấp.',
    do:['Chốt chứng từ kho, công nợ hằng tháng rồi mới gửi bên dịch vụ.'],go:'r/nxt',gl:'Mở Sổ nhập xuất tồn'},
];

/* ---- Cẩm nang: bảng tra và danh sách việc ---- */
const GUIDES=[
  {id:'doi-thue',t:'Chuyển từ 8% sang 10%: từng tình huống',for:ALL,cols:['Tình huống','Thuế suất','Cần làm'],rows:[
    ['Giao hàng đến hết 31/12/2026, lập hóa đơn cùng ngày','8%','Ghi số hóa đơn vào phiếu xuất'],
    ['Giao năm 2026, sang 2027 mới lập hóa đơn','8%','Bị phạt lập sai thời điểm. Lập sớm nhất có thể và trao đổi với cơ quan thuế'],
    ['Ký hợp đồng 2026, giao từ 01/01/2027','10%','Báo khách, làm phụ lục nếu giá đã gồm thuế'],
    ['Khách trả lại năm 2027 hàng đã bán 8%','8%','Điều chỉnh theo hóa đơn gốc. Đây là ý kiến của đơn vị tư vấn, chưa thấy hướng dẫn riêng của cơ quan thuế'],
    ['Phân bón, thuốc BVTV, nông sản chịu 5%','5%','Không đổi']]},
  {id:'chung-tu-mua',t:'Mua hàng: lấy hóa đơn hay lập Bảng kê 02?',for:['fresh'],cols:['Người bán','Chứng từ','Lưu ý'],rows:[
    ['Nhà vườn, thành viên HTX bán hàng tự trồng','Bảng kê 02','CCCD, địa chỉ, phiếu cân, giấy tờ đất'],
    ['Hộ kinh doanh dưới ngưỡng chịu thuế GTGT','Bảng kê 02','Hỏi hộ xem có thuộc diện phải lập hóa đơn không'],
    ['Hộ kinh doanh phải dùng hóa đơn điện tử','Hóa đơn của hộ','Không thay bằng bảng kê'],
    ['Thương lái mua gom rồi bán lại','Hóa đơn','Lập bảng kê đứng tên nhà vườn cho hàng của lái là rủi ro bị loại chi phí'],
    ['Doanh nghiệp, hợp tác xã','Hóa đơn','Kiểm tra mã số thuế còn hoạt động']]},
  {id:'kiem-ke',t:'Kiểm kê cuối năm và hủy hàng',for:ALL,list:[
    ['Ghi sổ hết phiếu nhập, xuất của năm trước khi đếm kho','list/receipts'],
    ['Đếm thực tế theo từng LOT, lập biên bản kiểm kê có chữ ký thủ kho và kế toán','stock'],
    ['Chênh lệch chưa rõ nguyên nhân: để chờ xử lý, không tự cân số','list/adjustments'],
    ['Hàng hỏng, hết hạn: biên bản xác định giá trị, quyết định hủy, biên bản hủy, ảnh chụp','list/disposals'],
    ['Thiếu giấy tờ thì hàng hao hụt có thể bị coi là đã bán mà không lập hóa đơn','']]},
  {id:'mua-hoa-don',t:'Giữ được chi phí và thuế đầu vào khi mua hàng',for:['input','fmcg'],list:[
    ['Có hóa đơn GTGT, tên hàng và số lượng khớp phiếu nhập','list/receipts'],
    ['Mua từ 5 triệu đồng một ngày của một người bán: chuyển khoản, không trả tiền mặt','debt/payments'],
    ['Hàng khuyến mại, chiết khấu của nhà cung cấp: có chương trình hoặc phụ lục kèm theo','list/receipts'],
    ['Giữ phiếu giao hàng và chứng từ thanh toán cùng hóa đơn','archive']]},
  {id:'ho-so-xk',t:'Hồ sơ hoàn thuế cho mỗi container',for:['fresh'],list:[
    ['Hợp đồng xuất khẩu và hóa đơn thương mại','ops/export'],['Tờ khai hải quan đã thông quan','ops/export'],
    ['Hóa đơn điện tử xuất khẩu 0%, lập chậm nhất ngày làm việc tiếp theo sau thông quan','ops/export'],
    ['Khách thanh toán qua ngân hàng, đúng tên bên mua trong hợp đồng','debt/receivable'],
    ['Hóa đơn, bảng kê và chứng từ chuyển khoản của hàng mua vào trong container','debt/container'],
    ['Giấy đề nghị hoàn 01/GTGT và bảng kê 01-8/GTGT','']]},
];
const forBiz=(list,type)=>list.filter(x=>x.for.includes(type));

/* ---- Tự kiểm trên chứng từ ----
 * H: {rcAmt, obAmt, isBk(d), isPerson(ncc)}, lấy từ debt.js để cùng một cách hiểu với các trang công nợ. */
const posted=(S,k,from,to)=>((S.docs&&S.docs[k])||[]).filter(d=>d.status==='POSTED'&&d.date>=from&&d.date<=to);

/* Tiền mặt trả cho người bán có tổng mua trong ngày từ 5 triệu. Phiếu chi có gắn chứng từ thì xét ngày mua của chứng từ đó,
 * không gắn thì xét tổng tiền mặt đã trả cho người đó trong ngày. */
function cashRisk(S,H,from,to){
  const day={}, by={}, sup=id=>(S.suppliers||[]).find(s=>s.id===id), rc=new Map();
  ((S.docs&&S.docs.receipts)||[]).forEach(d=>{ rc.set(d.id,d); if(d.status==='POSTED'){ const k=d.supplierId+'|'+d.date; day[k]=(day[k]||0)+H.rcAmt(d); } });
  const cash=(S.payments||[]).filter(p=>p.type==='PAY'&&p.status!=='CANCELLED'&&p.method==='Tiền mặt'&&+p.amount>0);
  const linked=p=>(p.docIds||[]).map(i=>rc.get(i)).filter(d=>d&&d.status==='POSTED');
  cash.forEach(p=>{ if(!linked(p).length){ const k=p.partyId+'|'+p.date; by[k]=(by[k]||0)+(+p.amount); } });
  const risk=[], exempt=[];
  cash.filter(p=>p.date>=from&&p.date<=to).forEach(p=>{
    const ds=linked(p), big=ds.filter(d=>day[d.supplierId+'|'+d.date]>=CASH_LIMIT);
    if(ds.length?!big.length:by[p.partyId+'|'+p.date]<CASH_LIMIT) return;
    const s=sup(p.partyId), free=!!(s&&s.hardArea&&H.isPerson(s)&&(ds.length?big.every(d=>H.isBk(d)):true)); // miễn chỉ cho hàng mua theo Bảng kê 02
    (free?exempt:risk).push(p);
  });
  return {risk,exempt};
}
const chem=p=>p.ptype==='Phân bón'||p.ptype==='Thuốc bảo vệ thực vật';
const active=S=>(S.products||[]).filter(p=>p.status==='Active');
const vat8=S=>active(S).filter(p=>p.vat==='8%'&&!chem(p));
const vatChem=S=>active(S).filter(p=>chem(p)&&p.vat&&p.vat!=='5%');
const noInvoice=(S,from,to)=>posted(S,'outbounds',from,to).filter(d=>d.outType==='Sales'&&!String(d.vatNo||'').trim());
const noApprover=(S,from,to)=>posted(S,'disposals',from,to).filter(d=>!String(d.approver||'').trim());
const revenue=(S,H,year)=>posted(S,'outbounds',year+'-01-01',year+'-12-31').filter(d=>d.outType==='Sales').reduce((s,d)=>s+H.obAmt(d),0);
/* Doanh thu còn cách một ngưỡng thuế không quá 20% (hoặc vừa chạm): [ngưỡng, nội dung] */
const MARKS=[[1e10,'Vượt 10 tỷ thì không còn được giảm 30% thuế TNDN của năm.'],[5e10,'Vượt 50 tỷ thì năm sau khai thuế GTGT theo tháng và thuế suất TNDN là 20%.']];
const nearMark=v=>MARKS.find(([m])=>v>=m*0.8&&v<=m)||null;
const upcoming=(period,today,n)=>{ const t=new Date(today+'T00:00:00Z'); t.setUTCDate(t.getUTCDate()+n); const end=iso(t); return deadlines(period).filter(x=>x.d>=today&&x.d<=end); };

window.TAX={UPDATED,STALE,CASH_LIMIT,VAT_END,NEWS,GUIDES,forBiz,workday,deadlines,upcoming,cashRisk,vat8,vatChem,noInvoice,noApprover,revenue,nearMark};
})();
