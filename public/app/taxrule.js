/* Quy định thuế, kế toán dùng trong phần mềm: mốc thời hạn, nội dung theo ngành và các phép tự kiểm trên chứng từ.
 * Thuần dữ liệu và phép tính, không đụng DOM, có kiểm thử ở test/tax.test.js. Trang hiển thị: tax.js.
 * Đổi quy định thì sửa ở đây, nhớ đổi UPDATED và ghi rõ văn bản ở "law". */
(function(){
const UPDATED='2026-12-30', STALE='2027-07-01'; // quá STALE mà chưa cập nhật thì trang tự nhắc nội dung có thể đã cũ
const CASH_LIMIT=5000000, VAT_END='2026-12-31';
const ALL=['fresh','input','fmcg'];

/* ---- Lịch nộp ---- */
const iso=d=>d.toISOString().slice(0,10), p2=n=>String(n).padStart(2,'0');
const addD=(s,n)=>{ const d=new Date(s+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return iso(d); };
/* Ngày lễ ảnh hưởng tới các hạn nộp. 03/5/2027 nghỉ bù cho 01/5 (thứ Bảy). Sang năm khác phải thêm ngày nghỉ của năm đó. */
const OFF=['2027-01-01','2027-04-30','2027-05-03','2027-09-02','2027-09-03','2027-11-24'];
const isOff=s=>OFF.includes(s)||[0,6].includes(new Date(s+'T00:00:00Z').getUTCDay());
/* Hạn trùng ngày nghỉ thì tính sang ngày làm việc liền sau (khoản 7 Điều 3 Nghị định 252/2026/NĐ-CP) */
const workday=s=>{ while(isOff(s)) s=addD(s,1); return s; };
const nextWork=s=>workday(addD(s,1));
const lastDay=(y,m)=>iso(new Date(Date.UTC(y,m,0)));
function deadlines(period,y){ // period: 'm' khai theo tháng, 'q' khai theo quý
  y=+y||2027; const out=[], add=(raw,t,n)=>{ const d=workday(raw); out.push({d,raw,t,n:[d!==raw?'Hạn gốc '+raw.slice(8)+'/'+raw.slice(5,7)+' trùng ngày nghỉ':'',n].filter(Boolean).join('. ')}); };
  if(period==='m') for(let m=1;m<=12;m++) add(y+'-'+p2(m)+'-20','Tờ khai và tiền thuế GTGT, TNCN tháng '+(m===1?'12/'+(y-1):(m-1)+'/'+y));
  [[1,4,y-1],[4,1,y],[7,2,y],[10,3,y]].forEach(([m,q,qy])=>add(lastDay(y,m),(period==='m'?'Tạm nộp thuế TNDN quý ':'Tờ khai và tiền thuế GTGT, TNCN, tạm nộp TNDN quý ')+q+'/'+qy,
    m===1?'Tổng tạm nộp 4 quý năm '+(y-1)+' phải đạt ít nhất 80% số quyết toán':m===4?'Nên nộp trước kỳ nghỉ lễ':''));
  add(lastDay(y,3),'Quyết toán thuế TNDN, TNCN và báo cáo tài chính năm '+(y-1),'Đơn vị có năm tài chính trùng năm dương lịch');
  if(period==='m') add(lastDay(y,1),'Hạn đăng ký chuyển sang khai thuế GTGT theo quý','Chỉ khi doanh thu năm '+(y-1)+' không quá 50 tỷ');
  if(y===2027) out.push({d:'2027-01-01',raw:'2027-01-01',t:'Thuế GTGT 8% trở lại 10%',n:'Đổi thuế suất trên phần mềm hóa đơn và danh mục Sản phẩm'});
  return out.sort((a,b)=>a.d<b.d?-1:a.d>b.d?1:0);
}

/* ---- Quy định mới ---- for: ngành xem được; htx: chỉ hợp tác xã */
const NEWS=[
  {id:'vat10',url:'https://xaydungchinhsach.chinhphu.vn/tu-1-1-2027-ket-thuc-chinh-sach-giam-2-thue-gia-tri-gia-tang-119261228121252129.htm',t:'Thuế GTGT 8% trở lại 10%',when:'Từ 01/01/2027',for:ALL,law:'Nghị quyết 204/2025/QH15, công văn 20931/BTC-CST ngày 22/12/2026',
    say:'Mức giảm 2% hết hiệu lực sau ngày 31/12/2026. Hàng đang chịu 5% hoặc không chịu thuế thì không đổi.',
    do:['Hàng giao đến hết 31/12/2026: lập hóa đơn 8% ngay trong ngày giao.','Hàng giao từ 01/01/2027: 10%, kể cả hợp đồng ký năm 2026.','Báo khách và sửa bảng giá đang ghi "đã gồm VAT 8%".'],go:'tax/camnang',gl:'Xem cách xử lý từng tình huống'},
  {id:'cash5',url:'https://xaydungchinhsach.chinhphu.vn/nghi-dinh-so-441-2026-nd-cp-sua-doi-bo-sung-ve-thue-thu-nhap-doanh-nghiep-119261217103910713.htm',t:'Mua từ 5 triệu đồng một ngày phải chuyển khoản',when:'Áp dụng từ kỳ tính thuế 2026',for:ALL,law:'Nghị định 320/2025/NĐ-CP, sửa đổi bởi Nghị định 441/2026/NĐ-CP',
    say:'Tính tổng tiền mua của từng người bán trong một ngày, không tính theo từng phiếu chi. Chia nhỏ thành nhiều phiếu tiền mặt vẫn có thể bị loại chi phí.',
    do:['Xin số tài khoản đứng tên người bán ngay lần mua đầu.','Chuyển vào tài khoản người khác thì cần ủy quyền ghi trong hợp đồng.','Người bán cá nhân có nơi ở hiện tại thuộc địa bàn khó khăn, đặc biệt khó khăn được trả tiền mặt khi mua theo Bảng kê 02. Đánh dấu ở hồ sơ nhà cung cấp và giữ giấy tờ về nơi ở.'],go:'tax/tienmat',gl:'Mở Tiền mặt theo người bán'},
  {id:'bk02',url:'https://vanban.chinhphu.vn/?pageid=27160&docid=217191',t:'Bảng kê 02 chỉ dùng cho đúng người bán',when:'Đang áp dụng',for:['fresh'],law:'Nghị định 320/2025/NĐ-CP, Thông tư 20/2026/TT-BTC',
    say:'Dùng khi mua trực tiếp của người trồng hoặc người bán không phải lập hóa đơn. Dùng bảng kê để hợp thức hàng của thương lái, doanh nghiệp có thể bị loại toàn bộ chi phí.',
    do:['Đủ họ tên, CCCD, địa chỉ của từng người bán.','Giữ phiếu cân, biên bản giao nhận, chứng từ chuyển khoản.','Sản lượng mua phải hợp lý so với diện tích vườn. Nên giữ bản sao giấy tờ đất.','Người mua gom có doanh thu trên 1 tỷ đồng một năm phải tự lập hóa đơn, không dùng bảng kê.'],go:'tax/bangke',gl:'Mở Hồ sơ người bán'},
  {id:'nongsan',url:'https://xaydungchinhsach.chinhphu.vn/nhung-diem-moi-cua-luat-thue-gia-tri-gia-tang-sua-doi-2025-119260110094146844.htm',t:'Bán nông sản chưa chế biến: xem người mua là ai',when:'Từ 01/01/2026',for:['fresh'],law:'Luật 149/2025/QH15 sửa đổi Luật Thuế GTGT',
    say:'Bán cho doanh nghiệp, hợp tác xã để kinh doanh tiếp thì không phải kê khai, tính nộp thuế GTGT và vẫn được khấu trừ đầu vào. Bán cho hộ kinh doanh, người tiêu dùng thì áp dụng 5%.',
    do:['Khai đúng loại khách hàng trong danh mục.','Ghi thuế suất trên hóa đơn theo từng khách, không theo mặt hàng.'],go:'m/customers',gl:'Mở Khách hàng'},
  {id:'hoan',url:'https://xaydungchinhsach.chinhphu.vn/noi-dung-moi-tai-thong-tu-89-2026-tt-btc-giam-thu-tuc-rut-ngan-thoi-gian-tao-thuan-loi-cho-nguoi-nop-thue-119260812152419765.htm',t:'Hoàn thuế GTGT hàng xuất khẩu',when:'Đang áp dụng',for:['fresh'],law:'Luật Thuế GTGT 48/2024/QH15 và các luật sửa đổi, Thông tư 89/2026/TT-BTC',
    say:'Đầu vào chưa khấu trừ từ 300 triệu đồng trở lên thì được đề nghị hoàn, tối đa 10% doanh thu xuất khẩu của kỳ hoàn.',
    do:['Mỗi container đủ hợp đồng, tờ khai hải quan, chứng từ thanh toán qua ngân hàng.','Lập hóa đơn xuất khẩu chậm nhất ngày làm việc tiếp theo sau khi thông quan.'],go:'tax/hoanthue',gl:'Mở Hồ sơ hoàn thuế'},
  {id:'phanbon',url:'https://xaydungchinhsach.chinhphu.vn/6-diem-moi-noi-bat-cua-luat-thue-gia-tri-gia-tang-sua-doi-119241226090905298.htm',t:'Phân bón, thuốc BVTV giữ mức 5%',when:'Đang áp dụng',for:['input'],law:'Luật Thuế GTGT 48/2024/QH15',
    say:'Hai nhóm này không thuộc diện 8% nên không đổi khi sang 2027. Vật tư, dụng cụ khác đang 8% thì về 10%.',
    do:['Rà cột VAT ở danh mục Sản phẩm: phân bón, thuốc BVTV ghi 5%.'],go:'m/products',gl:'Mở Sản phẩm'},
  {id:'tndn',url:'https://xaydungchinhsach.chinhphu.vn/toan-van-nghi-dinh-398-2026-nd-cp-ve-giam-thue-thu-nhap-ca-nhan-thue-thu-nhap-doanh-nghiep-doi-voi-ca-nhan-va-doanh-nghiep-119261031044659307.htm',t:'Thuế TNDN 15%, 17% cho đơn vị nhỏ và vừa',when:'Kỳ tính thuế 2026, 2027',for:ALL,law:'Luật Thuế TNDN 67/2025/QH15, Nghị định 141/2026/NĐ-CP, Nghị quyết 43/2026/QH16, Nghị định 398/2026/NĐ-CP',
    say:'Tổng doanh thu năm không quá 1 tỷ: miễn thuế. Doanh thu năm trước đến 3 tỷ: 15%. Trên 3 đến 50 tỷ: 17%. Trên 50 tỷ: 20%. Tổng doanh thu năm không quá 10 tỷ thì được giảm thêm 30% số thuế của năm 2026 và 2027, gồm cả hợp tác xã.',
    do:['Tổng doanh thu gồm cả doanh thu tài chính, thu nhập khác và đơn vị phụ thuộc.','Công ty con, công ty liên kết có thể không được áp dụng mức 15%, 17%.','Tổng tạm nộp 4 quý phải đạt ít nhất 80% số quyết toán.'],go:'tax/doanhthu',gl:'Xem Ngưỡng doanh thu'},
  {id:'luat33',url:'https://xaydungchinhsach.chinhphu.vn/gioi-thieu-luat-so-33-2026-qh16-sua-doi-bo-sung-mot-so-dieu-cua-luat-thue-thu-nhap-doanh-nghiep-luat-thue-su-dung-dat-phi-nong-nghiep-luat-thue-thu-nhap-ca-nhan-119261220102718305.htm',t:'Doanh thu đến 10 tỷ được chọn cách nộp thuế TNDN',when:'Từ kỳ tính thuế 2027',for:ALL,law:'Luật 33/2026/QH16',
    say:'Doanh nghiệp có tổng doanh thu năm không quá 10 tỷ đồng được chọn nộp thuế theo tỷ lệ trên doanh thu hoặc theo cách thông thường. Mức cũ là 3 tỷ. Doanh nghiệp nhỏ và vừa được miễn thuế TNDN 3 năm kể từ khi được cấp đăng ký doanh nghiệp lần đầu.',
    do:['Tính thử cả hai cách trên số liệu năm 2026 rồi mới chọn. Chính phủ sẽ quy định thời gian phải giữ ổn định cách tính.','Hợp tác xã hỏi cơ quan thuế quản lý xem có thuộc diện áp dụng không.'],go:'tax/doanhthu',gl:'Xem Ngưỡng doanh thu'},
  {id:'phathd',url:'https://xaydungchinhsach.chinhphu.vn/chi-tiet-cac-muc-phat-vi-pham-quy-dinh-ve-lap-hoa-don-119260904110823841.htm',t:'Phạt lập hóa đơn sai thời điểm, không lập hóa đơn',when:'Đang áp dụng',for:ALL,law:'Nghị định 310/2025/NĐ-CP',
    say:'Sai thời điểm: từ 0,5 đến 1,5 triệu đồng cho 1 hóa đơn, tối đa 50 đến 70 triệu khi từ 100 hóa đơn. Không lập: từ 1 đến 2 triệu, tối đa 60 đến 80 triệu khi từ 50 hóa đơn.',
    do:['Giao hàng ngày nào lập hóa đơn ngày đó.','Ghi số hóa đơn vào phiếu xuất để biết phiếu nào còn thiếu.'],go:'tax/hoadon',gl:'Mở Phiếu chưa có số hóa đơn'},
  {id:'ngot',url:'https://xaydungchinhsach.chinhphu.vn/bieu-thue-tieu-thu-dac-biet-theo-luat-so-66-2025-qh155-ap-dung-tu-01-01-2026-119250719071456329.htm',t:'Nước giải khát có đường chịu thuế tiêu thụ đặc biệt',when:'Từ 01/01/2027',for:['fmcg'],law:'Luật Thuế tiêu thụ đặc biệt 66/2025/QH15',
    say:'Đồ uống có hơn 5g đường trên 100ml chịu 8% từ 2027. Nhà sản xuất, nhập khẩu nộp thuế, nhưng giá mua vào của đại lý có thể tăng.',
    do:['Hỏi nhà cung cấp bảng giá áp dụng từ tháng 01/2027.','Tính lại giá bán cho hàng nhập sau ngày 01/01/2027.'],go:'m/products',gl:'Mở Sản phẩm'},
  {id:'txng',url:'https://vanban.chinhphu.vn/?pageid=27160&docid=219673',t:'Truy xuất nguồn gốc hàng rủi ro cao',when:'Từ 01/01/2027',for:ALL,law:'Nghị định 372/2026/NĐ-CP',
    say:'Bắt buộc với hàng nằm trong danh mục rủi ro cao do các bộ quản lý ngành ban hành. Phần mềm chưa có danh mục này, cần kiểm tra theo từng mặt hàng.',
    do:['Ghi đủ LOT, ngày nhập, nhà cung cấp trên phiếu nhập.','Hỏi cơ quan quản lý ngành xem mặt hàng có thuộc danh mục không.'],go:'trace',gl:'Mở Truy xuất nguồn gốc'},
  {id:'luong',url:'https://xaydungchinhsach.chinhphu.vn/nghi-dinh-so-399-2026-nd-cp-quy-dinh-muc-luong-toi-thieu-tu-01-01-2027-11926110315241276.htm',t:'Lương tối thiểu vùng mới',when:'Năm 2027',for:ALL,law:'Nghị định 399/2026/NĐ-CP',
    say:'Mỗi tháng: vùng I 5,70 triệu; vùng II 5,08 triệu; vùng III 4,45 triệu; vùng IV 4,04 triệu đồng.',
    do:['Rà hợp đồng lao động và mức đóng bảo hiểm.']},
  {id:'dlcn',url:'https://vanban.chinhphu.vn/?pageid=27160&docid=219266',t:'Phạt vi phạm dữ liệu cá nhân',when:'Từ 19/8/2026',for:ALL,law:'Nghị định 330/2026/NĐ-CP',
    say:'CCCD, địa chỉ, số tài khoản của người bán là dữ liệu cá nhân. Nhiều hành vi bị phạt từ 20 đến 70 triệu đồng.',
    do:['Chỉ cấp quyền xem công nợ, xuất dữ liệu cho người cần dùng.','Không gửi ảnh CCCD của người bán qua nhóm chat.'],go:'admin/roles',gl:'Mở Phân quyền'},
  {id:'dvkt',url:'https://xaydungchinhsach.chinhphu.vn/cong-bo-lenh-cua-chu-tich-nuoc-ve-10-luat-linh-vuc-kinh-te-tai-chinh-dau-tu-119261212055150687.htm',t:'Dịch vụ kế toán: hỏi giấy chứng nhận của bên làm',when:'Từ 01/3/2027',for:ALL,law:'Luật 62/2026/QH16',
    say:'Bỏ điều kiện kinh doanh dịch vụ kế toán, thay bằng tiêu chuẩn của người làm. Người ký báo cáo tài chính phải có giấy chứng nhận năng lực kinh doanh dịch vụ kế toán.',
    do:['Đơn vị thuê ngoài: hỏi bên dịch vụ về giấy chứng nhận và ngày hết hạn hợp đồng.','Chốt chứng từ kho, công nợ hằng tháng rồi mới gửi bên dịch vụ.'],go:'r/nxt',gl:'Mở Sổ nhập xuất tồn'},
];

/* ---- Cẩm nang: bảng tra và danh sách việc ---- */
const GUIDES=[
  {id:'doi-thue',t:'Chuyển từ 8% sang 10%: từng tình huống',for:ALL,cols:['Tình huống','Thuế suất','Cần làm'],rows:[
    ['Giao hàng đến hết 31/12/2026, lập hóa đơn cùng ngày','8%','Ghi số hóa đơn vào phiếu xuất'],
    ['Giao năm 2026, sang 2027 mới lập hóa đơn','8%','Bị phạt lập sai thời điểm. Lập sớm nhất có thể và trao đổi với cơ quan thuế'],
    ['Ký hợp đồng 2026, giao từ 01/01/2027','10%','Báo khách, làm phụ lục nếu giá đã gồm thuế'],
    ['Khách trả lại năm 2027 hàng đã bán 8%','Hỏi cơ quan thuế','Chưa thấy hướng dẫn riêng trên trang của cơ quan nhà nước. Hỏi cơ quan thuế quản lý trước khi lập hóa đơn điều chỉnh'],
    ['Phân bón, thuốc BVTV, nông sản chịu 5%','5%','Không đổi']]},
  {id:'chung-tu-mua',t:'Mua hàng: lấy hóa đơn hay lập Bảng kê 02?',for:['fresh'],cols:['Người bán','Chứng từ','Lưu ý'],rows:[
    ['Nhà vườn, thành viên HTX bán hàng tự trồng','Bảng kê 02','CCCD, địa chỉ, phiếu cân, giấy tờ đất'],
    ['Hộ kinh doanh dưới ngưỡng chịu thuế GTGT','Bảng kê 02','Hỏi hộ xem có thuộc diện phải lập hóa đơn không'],
    ['Hộ kinh doanh phải dùng hóa đơn điện tử','Hóa đơn của hộ','Không thay bằng bảng kê'],
    ['Thương lái mua gom rồi bán lại','Hóa đơn','Lập bảng kê đứng tên nhà vườn cho hàng của lái là rủi ro bị loại chi phí'],
    ['Doanh nghiệp, hợp tác xã','Hóa đơn','Kiểm tra mã số thuế còn hoạt động']]},
  {id:'kiem-ke',t:'Kiểm kê cuối năm và hủy hàng',for:ALL,list:[
    ['Ghi sổ hết phiếu nhập, xuất của năm trước khi đếm kho','list/receipts'],
    ['Đếm thực tế theo từng LOT, lập biên bản kiểm kê có chữ ký thủ kho và kế toán','count'],
    ['Chênh lệch chưa rõ nguyên nhân: để chờ xử lý, không tự cân số','count'],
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
const byDate=(a,b)=>a.date<b.date?-1:a.date>b.date?1:(a.seq||0)-(b.seq||0);
const group=(L,f)=>{ const m=new Map(); L.forEach(x=>{ const k=f(x); if(!m.has(k)) m.set(k,[]); m.get(k).push(x); }); return m; };

/* 1. Tiền mặt theo người bán, theo ngày mua.
 * Tiền trả được chia vào phiếu nhập giống hệt trang công nợ: phiếu được chỉ định trước, phần còn lại theo thứ tự ngày.
 * Tiền mặt chưa ứng với phiếu nào (ứng trước) thì xét theo ngày chi. st: rui, mien, duoi, ck (chuyển khoản), chua (chưa trả). */
function cashRows(S,H,from,to){
  const out=[], rcs=group(((S.docs&&S.docs.receipts)||[]).filter(d=>d.status==='POSTED'),d=>d.supplierId), pays=group((S.payments||[]).filter(p=>p.type==='PAY'&&p.status!=='CANCELLED'&&+p.amount>0),p=>p.partyId);
  new Set([...rcs.keys(),...pays.keys()]).forEach(sid=>{
    const docs=(rcs.get(sid)||[]).slice().sort(byDate).map(d=>({d,rem:H.rcAmt(d),amt:H.rcAmt(d),cash:0,bank:0,ps:[]})), adv={};
    (pays.get(sid)||[]).slice().sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0).forEach(p=>{ let left=+p.amount; const cash=p.method==='Tiền mặt';
      const put=x=>{ if(!x||left<=0||x.rem<=0) return; const t=Math.min(left,x.rem); x.rem-=t; left-=t; if(cash){ x.cash+=t; x.ps.push(p); } else x.bank+=t; };
      (p.docIds||[]).forEach(id=>put(docs.find(x=>x.d.id===id))); docs.forEach(put);
      if(cash&&left>0.5){ const a=adv[p.date]=adv[p.date]||{cash:0,ps:[]}; a.cash+=left; a.ps.push(p); } });
    const s=(S.suppliers||[]).find(x=>x.id===sid)||{id:sid,name:''}, hard=!!(s.hardArea&&H.isPerson(s));
    group(docs,x=>x.d.date).forEach((L,date)=>{ if(date<from||date>to) return; const buy=L.reduce((t,x)=>t+x.amt,0), cash=L.reduce((t,x)=>t+x.cash,0), bank=L.reduce((t,x)=>t+x.bank,0);
      const st=cash<=0?(bank>0?'ck':'chua'):buy<CASH_LIMIT?'duoi':hard&&L.filter(x=>x.cash>0).every(x=>H.isBk(x.d))?'mien':'rui';
      out.push({s,date,buy,cash,bank,st,docs:L.map(x=>x.d),ps:[...new Set(L.flatMap(x=>x.ps))]}); });
    Object.keys(adv).forEach(date=>{ if(date<from||date>to) return; out.push({s,date,buy:0,cash:adv[date].cash,bank:0,st:adv[date].cash<CASH_LIMIT?'duoi':'rui',adv:true,docs:[],ps:adv[date].ps}); });
  });
  return out.sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:b.cash-a.cash);
}
const sumOf=(L,k)=>L.reduce((t,x)=>t+(+x[k]||0),0);

/* 2. Thuế suất */
const chem=p=>p.ptype==='Phân bón'||p.ptype==='Thuốc bảo vệ thực vật';
const active=S=>(S.products||[]).filter(p=>p.status==='Active');
const vat8=S=>active(S).filter(p=>p.vat==='8%'&&!chem(p));
const vatChem=S=>active(S).filter(p=>chem(p)&&p.vat&&p.vat!=='5%');
/* Thuế suất của mặt hàng tại ngày giao: mức 8% chỉ có tới hết 31/12/2026, danh mục đổi sớm hay muộn cũng không làm sai. */
const vatAt=(p,date)=>{ const v=String((p||{}).vat||''); if(!p||chem(p)) return v; if(v==='8%'&&date>VAT_END) return '10%'; if(v==='10%'&&date<=VAT_END&&p.vatFrom&&p.vatFrom>date) return '8%'; return v; };
const LEGAL=/^(c[oô]ng\s*ty|cty|htx|h[ợo]p\s*t[áa]c\s*x[ãa]|li[êe]n\s*hi[ệe]p|dntn|doanh\s*nghi[ệe]p|chi\s*nh[áa]nh|t[ổo]ng\s*c[ôo]ng\s*ty|si[êe]u\s*th[ịi])(?=\s|$)/i;
const isOrg=c=>!!c&&(/^\d{10}(-\d{3})?$/.test(String(c.tax||'').trim())||LEGAL.test(String(c.name||'').trim()));
/* Thuế suất dự kiến trên hóa đơn của một phiếu xuất. X: {fresh, isExport(o)} */
function rateOf(S,X,o){
  if(X.isExport(o)) return ['0%'];
  const c=(S.customers||[]).find(x=>x.id===o.customerId);
  return [...new Set(o.lines.map(l=>{ const p=(S.products||[]).find(x=>x.id===l.productId); const v=vatAt(p,o.date); return X.fresh&&(v==='5%'||v==='KKKNT'||!v)?(isOrg(c)?'KKKNT':'5%'):v||'?'; }))];
}

/* 3. Số hóa đơn của phiếu xuất bán */
const vatNoOf=d=>String(d.vatNo||(d.exportInfo||{}).vatNo||(d.taxInfo||{}).vatNo||'').trim();
const vatDateOf=d=>(d.taxInfo||{}).vatDate||(d.exportInfo||{}).vatDate||'';
const noInvoice=(S,from,to)=>posted(S,'outbounds',from,to).filter(d=>d.outType==='Sales'&&!vatNoOf(d));
/* Hạn lập: bán trong nước là ngày giao; xuất khẩu là ngày làm việc liền sau ngày thông quan (chưa ghi ngày thông quan thì chưa tính được hạn). */
const invoiceDue=(X,o)=>X.isExport(o)?((o.exportInfo||{}).customsDate?nextWork(o.exportInfo.customsDate):''):o.date;
const lateDays=(X,o,today)=>{ const due=invoiceDue(X,o); if(!due) return null; const at=vatNoOf(o)?vatDateOf(o)||due:today; return Math.max(0,Math.round((new Date(at)-new Date(due))/864e5)); };

/* 5. Hồ sơ người bán theo Bảng kê 02. files(id): số tệp theo nhóm của phiếu nhập, null khi chưa tải. */
const BK_ITEMS=[['idNo','CCCD'],['address','Địa chỉ'],['land','Giấy tờ đất'],['weigh','Phiếu cân'],['pay','Thanh toán']];
const okId=v=>/^\d{12}$/.test(String(v||'').replace(/\s/g,''));
function bkRows(S,H,from,to,files){
  const cash=cashRows(S,H,from,to), y=to.slice(0,4), out=[];
  group(posted(S,'receipts',from,to).filter(H.isBk),d=>d.supplierId).forEach((docs,sid)=>{
    const s=(S.suppliers||[]).find(x=>x.id===sid)||{id:sid,name:''}, mine=cash.filter(r=>r.s.id===sid&&!r.adv), amt=docs.reduce((t,d)=>t+H.rcAmt(d),0);
    const got=docs.map(d=>files(d.id)), weigh=got.some(x=>x===null)?'wait':got.every(x=>x.photo||x.delivery)?'ok':'miss';
    const grower=s.kind==='Nhà vườn'||s.kind==='Thành viên HTX';
    const it={idNo:okId(s.idNo)?'ok':s.idNo?'sai':'miss',address:String(s.address||'').trim()?'ok':'miss',land:grower?(String(s.landDoc||'').trim()?'ok':'miss'):'na',weigh,
      pay:mine.some(r=>r.st==='rui')?'rui':mine.some(r=>r.bank+r.cash<r.buy-0.5)?'chua':'ok'};
    const use=Object.values(it).filter(v=>v!=='na'), year=posted(S,'receipts',y+'-01-01',y+'-12-31').filter(d=>d.supplierId===sid).reduce((t,d)=>t+H.rcAmt(d),0);
    out.push({s,docs,amt,it,ok:use.filter(v=>v==='ok').length,all:use.length,full:use.every(v=>v==='ok'),grower,year,over:!grower&&year>1e9});
  });
  return out.sort((a,b)=>(a.full-b.full)||(a.ok/a.all-b.ok/b.all)||b.amt-a.amt);
}

/* 6. Hoàn thuế: được đề nghị khi số còn lại sau bù trừ từ 300 triệu, tối đa 10% doanh thu xuất khẩu của kỳ */
const REFUND_MIN=3e8;
function refund(vatIn,dom,rev){ const left=Math.max(0,vatIn-Math.max(0,+dom||0)), cap=Math.floor(rev*0.1), ok=left>=REFUND_MIN; const pay=ok?Math.min(left,cap):0; return {left,cap,ok,pay,carry:left-pay,lack:ok?0:REFUND_MIN-left}; }
/* Thuế đầu vào phần mềm tự tính được cho một phiếu xuất: khoản "VAT được khấu trừ" ở Chi phí thu mua, chia theo số lượng lấy từ từng phiếu nhập. */
function vatInOf(S,allocs,o,idsOf){
  const qty={}, vat={};
  ((S.docs&&S.docs.receipts)||[]).forEach(r=>{ qty[r.id]=r.lines.reduce((t,l)=>t+(+l.qty||0),0); });
  ((S.docs&&S.docs.costs)||[]).filter(c=>c.status==='POSTED').forEach(c=>{ const v=c.lines.filter(l=>l.type==='vat').reduce((t,l)=>t+(+l.amount||0),0); if(!v) return; const ids=idsOf(c), all=ids.reduce((t,i)=>t+(qty[i]||0),0); if(all) ids.forEach(i=>{ vat[i]=(vat[i]||0)+v*(qty[i]||0)/all; }); });
  // Thuế trên một đơn vị của lớp hàng. Hàng tự sản xuất: gộp thuế của nguyên liệu đã đưa vào mẻ rồi chia cho thành phẩm theo giá trị.
  const lay=new Map(), made={}, D=S.derived||{}; Object.keys(D).forEach(k=>(D[k].layers||[]).forEach(L=>{ lay.set(k+'|'+L.id,L); if(L.prodId) (made[L.prodId]=made[L.prodId]||[]).push(L); }));
  const memo={}, layOf=a=>lay.get(a.productId+'|'+a.warehouseId+'|'+a.layerId);
  const ofProd=p=>{ if(memo[p]!==undefined) return memo[p]; memo[p]=0; return memo[p]=allocs.filter(a=>a.prodId===p).reduce((t,a)=>t+unit(a.srcId,layOf(a))*(a.qty-(+a.returnedQty||0)),0); };
  const unit=(src,L)=>{ if(vat[src]) return vat[src]/qty[src]; if(!L) return 0; if(L.fromLayer){ const F=lay.get(L.productId+'|'+L.warehouseId+'|'+L.fromLayer); return F&&F!==L?unit(F.docId,F):0; } if(!L.prodId) return 0;
    const M=made[L.prodId], val=M.reduce((t,x)=>t+x.origQty*x.unitCost,0), n=M.reduce((t,x)=>t+x.origQty,0); return val>0?ofProd(L.prodId)*L.unitCost/val:n?ofProd(L.prodId)/n:0; };
  return Math.round(allocs.filter(a=>a.outboundId===o.id).reduce((t,a)=>t+unit(a.srcId,layOf(a))*a.qty,0));
}
const quarterOf=d=>d.slice(0,4)+'-Q'+Math.ceil(+d.slice(5,7)/3);
const quarterRange=q=>{ const y=+q.slice(0,4), n=+q.slice(6); return [y+'-'+p2(n*3-2)+'-01',lastDay(y,n*3)]; };

/* 7. Phiếu hủy */
const noApprover=(S,from,to)=>posted(S,'disposals',from,to).filter(d=>!String(d.approver||'').trim());

/* 8. Doanh thu theo phiếu xuất bán, trừ hàng trả lại theo giá bán của phiếu gốc (ghi vào ngày hoàn) */
function returnAmt(S,r){ const o=((S.docs&&S.docs.outbounds)||[]).find(x=>x.id===r.outboundId); if(!o||o.outType!=='Sales') return 0;
  return Math.round(r.lines.reduce((t,l)=>{ const L=o.lines.filter(x=>x.productId===l.productId), q=L.reduce((a,x)=>a+(+x.qty||0),0), v=L.reduce((a,x)=>a+(+x.qty||0)*(+x.price||0),0); return t+(q?(+l.qty||0)*v/q:0); },0)); }
function months(S,H,year){ const m=Array(12).fill(0), f=year+'-01-01', t=year+'-12-31';
  posted(S,'outbounds',f,t).filter(d=>d.outType==='Sales').forEach(d=>{ m[+d.date.slice(5,7)-1]+=H.obAmt(d); }); posted(S,'returns',f,t).forEach(d=>{ m[+d.date.slice(5,7)-1]-=returnAmt(S,d); }); return m; }
const revenue=(S,H,year)=>months(S,H,year).reduce((a,b)=>a+b,0);
const MARKS=[[1e9,'Không quá 1 tỷ thì được miễn thuế thu nhập doanh nghiệp.'],[3e9,'Vượt 3 tỷ thì thuế suất TNDN năm sau là 17%, không còn 15%.'],[1e10,'Vượt 10 tỷ thì không còn được giảm 30% thuế TNDN của năm.'],[5e10,'Vượt 50 tỷ thì năm sau khai thuế GTGT theo tháng và thuế suất TNDN là 20%.']];
/* Ngưỡng kế tiếp chưa vượt; gần là đã đạt từ 80% */
const nextMark=v=>MARKS.find(([m])=>v<=m)||null;
const nearMark=v=>{ const m=nextMark(v); return m&&v>=m[0]*0.8?m:null; };
const citRate=prev=>prev<=3e9?'15%':prev<=5e10?'17%':'20%';
const upcoming=(period,today,n)=>{ const end=addD(today,n), y=+today.slice(0,4); return deadlines(period,y).concat(deadlines(period,y+1)).filter(x=>x.d>=today&&x.d<=end); };

window.TAX={UPDATED,STALE,CASH_LIMIT,VAT_END,REFUND_MIN,MARKS,BK_ITEMS,NEWS,GUIDES,forBiz,workday,nextWork,deadlines,upcoming,cashRows,sumOf,vat8,vatChem,vatAt,isOrg,rateOf,vatNoOf,vatDateOf,noInvoice,invoiceDue,lateDays,okId,bkRows,refund,vatInOf,quarterOf,quarterRange,noApprover,returnAmt,months,revenue,nextMark,nearMark,citRate};
})();
