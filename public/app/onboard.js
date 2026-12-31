/* Hỗ trợ người dùng mới:
 * 1) Trang "Thiết lập ban đầu" (#/setup): các mục bắt buộc và tùy chọn, tự đánh dấu mục đã xong theo dữ liệu thật, nút "Làm ngay".
 * 2) Hướng dẫn thao tác trên giao diện (chỉ màn hình laptop, rộng từ 1024px): làm nổi bật từng phần, người dùng bấm đúng chỗ để đi tiếp,
 *    luôn có nút "Bỏ qua". Mở từ nút "?" trên thanh trên hoặc trang Thiết lập ban đầu. */
(function(){
const LS=(k,v)=>{ try{ if(v===undefined) return localStorage.getItem(k); if(v===null) localStorage.removeItem(k); else localStorage.setItem(k,v); }catch(e){ return null; } };
const who=()=>((typeof TENANT!=='undefined'&&TENANT&&TENANT.code)||'')+'.'+((typeof ACCOUNT!=='undefined'&&ACCOUNT&&ACCOUNT.email)||me().name||'');
const st=()=>(S.settings.setup=S.settings.setup&&typeof S.settings.setup==='object'?S.settings.setup:{});
const pi=()=>S.settings.printInfo||{};
const INP=()=>!!(window.BIZ&&BIZ.isTrade()); // ngành mua bán có hóa đơn: vật tư nông nghiệp, FMCG
const FM=()=>!!(window.BIZ&&BIZ.isFmcg());
const hasDur=()=>!INP()&&Array.isArray(S.settings.industries)&&S.settings.industries.includes('durian-cn');
const act=a=>(a||[]).filter(x=>x.status!=='Inactive');

/* ===================== THIẾT LẬP BAN ĐẦU ===================== */
// [khóa, bắt buộc, tiêu đề, mô tả, kiểm tra xong, nút: [nhãn, đích], chỉ hiện khi]
function items(){
  const s=st(), skip=s.skip||{};
  const L=[
    ['company',1,'Thông tin doanh nghiệp / HTX','Tên, mã số thuế, địa chỉ, điện thoại. In ở góc trái các phiếu nhập, phiếu xuất, vận đơn, biên bản giao nhận'+(INP()?'':', Bảng kê 02')+'.',
      ()=>!!(String(pi().name||S.settings.company||'').trim()&&String(pi().tax||'').trim()&&String(pi().address||'').trim()),['Điền ngay bên dưới','#setup-company']],
    ['industry',1,'Ngành kinh doanh','Trái cây tươi, nông sản; phân bón, thuốc BVTV, vật tư nông nghiệp; hoặc hàng tiêu dùng nhanh (FMCG). Menu, chứng từ, cảnh báo, bảng tổng quan theo ngành.',()=>!!S.settings.bizType||(Array.isArray(S.settings.industries)&&S.settings.industries.length>0),['Chọn ngay bên dưới','#setup-biz']],
    ['org',0,'Loại hình đơn vị','Doanh nghiệp, hoặc hợp tác xã sản xuất, thu mua, cả hai. Hợp tác xã có thêm báo cáo giao dịch với thành viên.',()=>S.settings.orgType!==undefined,['Chọn ngay bên dưới','#setup-biz']],
    ['approval',1,'Quy trình duyệt chứng từ','Có bước phê duyệt (Nháp → Gửi duyệt → Duyệt → Ghi sổ) hay ghi sổ thẳng từ bản nháp.',()=>!!s.approval,['Chọn ngay bên dưới','#setup-approval']],
    ['warehouses',1,'Kho hàng và địa chỉ kho','Mỗi kho chạy FIFO riêng. Địa chỉ kho in ở góc phải chứng từ.',()=>act(S.warehouses).length>0&&act(S.warehouses).every(w=>String(w.location||'').trim()),['Mở danh mục Kho','#/m/warehouses']],
    ['products',1,'Sản phẩm','Mã, tên, đơn vị tính, nhóm. Có thể tải lên hàng loạt từ Excel.',()=>act(S.products).length>0,['Mở danh mục Sản phẩm','#/m/products']],
    ['suppliers',1,'Nhà cung cấp',FM()?'Nhà sản xuất, nhà phân phối, nhà nhập khẩu; mã số thuế để đối chiếu hóa đơn GTGT đầu vào.':BIZ.isHtx()&&!INP()?'Thành viên HTX và người bán bên ngoài; CCCD, địa chỉ để lập Bảng kê 02'+(BIZ.htxGrows()?'; diện tích, sản lượng đăng ký.':'.'):INP()?'Công ty sản xuất, nhà nhập khẩu, nhà phân phối; mã số thuế để đối chiếu hóa đơn GTGT đầu vào.':'Loại (nhà vườn, lái cá nhân, doanh nghiệp, HTX…) để tự chọn Bảng kê 02 hay hóa đơn; CCCD với người bán cá nhân.',()=>act(S.suppliers).length>0,['Mở danh mục Nhà cung cấp','#/m/suppliers']],
    ['customers',1,'Khách hàng',FM()?'Cửa hàng tạp hóa, siêu thị, đại lý, nhà hàng; hạn thanh toán để theo dõi công nợ.':INP()?'Đại lý cấp 2, cửa hàng, nông dân, HTX, trang trại; hạn mức và hạn thanh toán để theo dõi công nợ.':'Loại Xuất khẩu hoặc Nội địa; khách xuất khẩu bật khung thông tin xuất khẩu trên phiếu xuất.',()=>act(S.customers).length>0,['Mở danh mục Khách hàng','#/m/customers']],
    ['accounts',0,'Tài khoản nhân sự và phân quyền','Tạo tài khoản cho thu mua, thủ kho, kế toán… và gán vai trò.',()=>S.users.filter(u=>!u.virtual).length>1,['Mở Nhân sự & tài khoản','/admin/accounts']],
    ['locations',0,'Vị trí trong kho','Kệ, khu, phòng lạnh để biết lô hàng đang cất ở đâu.',()=>(S.locations||[]).length>0,['Mở Vị trí kho','#/m/locations']],
    ['openings',0,'Tồn đầu kỳ','Nhập tồn thực tế theo LOT khi bắt đầu dùng hệ thống giữa chừng.',()=>(S.docs.openings||[]).length>0,['Mở Tồn đầu kỳ','#/list/openings']],
    ['license',0,'Giấy chứng nhận đủ điều kiện buôn bán','Số và hạn giấy chứng nhận buôn bán thuốc BVTV để được nhắc trước khi hết hạn.',()=>!!String(S.settings.licPest||'').trim(),['Mở Cấu hình','#/admin/settings'],()=>INP()&&!FM()&&S.products.some(p=>p.ptype==='Thuốc bảo vệ thực vật')],
    ['csdg',0,'Mã cơ sở đóng gói (CSĐG) và mã vùng trồng (MSVT)','Khai CSĐG ở Cấu hình, MSVT ở từng nhà cung cấp để phiếu xuất khẩu tự điền.',()=>!!String(S.settings.csdgCode||'').trim()&&S.suppliers.some(x=>String(x.msvt||'').trim()),['Mở Cấu hình','#/admin/settings'],hasDur],
    ['dossiers',0,'Hồ sơ pháp lý','Khai giấy phép của doanh nghiệp, sản phẩm, nhà cung cấp để được nhắc trước khi hết hạn. Trả lời năm câu hỏi để ẩn giấy không liên quan.',()=>(S.dossiers||[]).length>0,['Mở Hồ sơ pháp lý','#/hoso']],
    ['print',0,'Người ký trên chứng từ','Giám đốc, kế toán trưởng in ở phần chữ ký.',()=>!!(String(pi().director||'').trim()&&String(pi().accountant||'').trim()),['Điền ngay bên dưới','#setup-company']],
    ['bank',0,'Kết nối ngân hàng (SePay)','Đối chiếu giao dịch chuyển khoản với phiếu thu, phiếu chi.',()=>!!skip.bank,['Mở Ngân hàng','#/debt/bank']],
    ['kyso',0,'Chữ ký số','Tạo chữ ký số của doanh nghiệp để ký Bảng kê 02, phiếu, biên bản.',()=>!!skip.kyso,['Mở Ký số','#/kyso']],
    ['api',0,'API và MCP','Kết nối phần mềm kế toán, trợ lý AI. Chỉ cần khi có nhu cầu.',()=>!!skip.api,['Mở API & MCP','/admin/api']],
  ];
  return L.filter(x=>!x[6]||x[6]()).map(([k,req,t,d,ok,btn])=>({k,req:!!req,t,d,done:!!ok()||(!req&&!!skip[k]),btn}));
}
const reqLeft=()=>items().filter(x=>x.req&&!x.done);

function vSetup(){
  const L=items(), req=L.filter(x=>x.req), optL=L.filter(x=>!x.req), rd=req.filter(x=>x.done).length, od=optL.filter(x=>x.done).length;
  const ro=!can('settings'), p=pi(), s=st();
  const row=x=>'<div class="su-it'+(x.done?' ok':'')+'"><span class="su-ck">'+(x.done?ico('check'):'')+'</span><div class="su-tx"><b>'+esc(x.t)+(x.req?' <em class="su-req">bắt buộc</em>':' <em class="su-opt">tùy chọn</em>')+'</b><small>'+esc(x.d)+'</small></div><div class="su-act">'
    +(x.btn[1].startsWith('#setup-')?'<a class="btn sm" href="javascript:void(0)" data-act="suJump" data-a="'+x.btn[1].slice(1)+'">'+esc(x.btn[0])+'</a>':'<a class="btn sm'+(x.done?'':' p')+'" href="'+x.btn[1]+'">'+esc(x.done?'Xem lại':x.btn[0])+'</a>')
    +(!x.req&&!x.done&&!ro?'<button class="btn sm ghost" data-act="suSkip" data-a="'+x.k+'" title="Đánh dấu đã xong hoặc không cần">Bỏ qua</button>':'')+(!x.req&&x.done&&(s.skip||{})[x.k]&&!ro?'<button class="btn sm ghost" data-act="suUnskip" data-a="'+x.k+'">Hoàn tác</button>':'')+'</div></div>';
  const inp=(k,l,w,ph)=>'<div class="f'+(w?' '+w:'')+'"><label>'+l+'</label><input data-su="'+k+'" value="'+esc(p[k]||(k==='name'?S.settings.company||'':''))+'"'+(ph?' placeholder="'+esc(ph)+'"':'')+(ro?' disabled':'')+'></div>';
  return head('Thiết lập ban đầu','Làm lần lượt các mục bắt buộc để bắt đầu nhập, xuất kho. Mục tùy chọn chỉnh sau cũng được. Hệ thống tự đánh dấu mục đã xong theo dữ liệu thật.',
      '<button class="btn" data-act="tourPick">'+ico('flag')+'Hướng dẫn thao tác trên giao diện</button>')
    +'<div class="db-kpis"><div class="db-kpi'+(rd<req.length?' warn':'')+'"><div class="t"><i>'+ico('flag')+'</i><span>Mục bắt buộc</span></div><div class="vr"><b>'+rd+'/'+req.length+'</b></div><div class="s">'+(rd<req.length?'còn '+(req.length-rd)+' mục cần làm':'đã đủ, bắt đầu dùng được')+'</div></div>'
    +'<div class="db-kpi"><div class="t"><i>'+ico('gear')+'</i><span>Mục tùy chọn</span></div><div class="vr"><b>'+od+'/'+optL.length+'</b></div><div class="s">làm sau khi cần</div></div>'
    +'<div class="db-kpi"><div class="t"><i>'+ico('chart')+'</i><span>Tiến độ</span></div><div class="vr"><b>'+Math.round((rd+od)/L.length*100)+'%</b></div><div class="s"><span class="cl-pct" style="display:inline-block;width:120px"><span style="width:'+Math.round((rd+od)/L.length*100)+'%"></span></span></div></div></div>'
    +(ro?'<div class="alert info">Tài khoản của bạn chỉ xem được trang này. Nhờ chủ doanh nghiệp hoặc quản trị viên thực hiện các mục thiết lập.</div>':'')
    +'<div class="panel"><div class="ph"><h2>1. Mục bắt buộc</h2><span class="hint" style="margin-left:8px">Cần làm trước khi lập chứng từ</span></div><div class="pb su-list">'+req.map(row).join('')+'</div></div>'
    +'<div class="panel mt" id="setup-biz"><div class="ph"><h2>Ngành kinh doanh</h2><span class="hint" style="margin-left:8px">Chọn đúng ngành ngay từ đầu, chọn xong không đổi được</span></div><div class="pb">'+(window.BIZ?BIZ.picker(ro):'')+'</div></div>'
    +'<div class="g2 mt">'
    +'<div class="panel" id="setup-company"><div class="ph"><h2>Thông tin doanh nghiệp trên chứng từ</h2></div><div class="pb"><div class="fg">'+inp('name','Tên doanh nghiệp / HTX','w2')+inp('tax','Mã số thuế')+inp('phone','Điện thoại')+inp('address','Địa chỉ','w3')+inp('director','Giám đốc / người đại diện')+inp('accountant','Kế toán trưởng')+'</div>'
      +(ro?'':'<div style="margin-top:10px"><button class="btn p" data-act="suCompany">'+ico('check')+'Lưu thông tin</button></div>')+'</div></div>'
    +'<div class="panel" id="setup-approval"><div class="ph"><h2>Quy trình duyệt chứng từ</h2></div><div class="pb"><div class="fg" style="grid-template-columns:1fr"><div class="f"><label>Chứng từ trước khi ghi sổ</label><select data-su-appr="1"'+(ro?' disabled':'')+'>'
      +opt([{v:'1',l:'Có phê duyệt: Nháp → Gửi duyệt → Duyệt → Ghi sổ'},{v:'0',l:'Không phê duyệt: ghi sổ thẳng từ bản nháp'}],S.settings.requireApproval?'1':'0')+'</select><span class="hint">Doanh nghiệp nhỏ, một người vừa lập vừa ghi sổ nên chọn Không. Có thể đổi sau ở Cấu hình.</span></div></div>'
      +(ro?'':'<div style="margin-top:10px"><button class="btn p" data-act="suApproval">'+ico('check')+(s.approval?'Lưu lại':'Xác nhận')+'</button></div>')+'</div></div></div>'
    +'<div class="panel mt"><div class="ph"><h2>2. Mục tùy chọn</h2><span class="hint" style="margin-left:8px">Chỉnh sau cũng được; bấm Bỏ qua nếu không cần</span></div><div class="pb su-list">'+optL.map(row).join('')+'</div></div>'
    +'<div class="panel mt"><div class="ph"><h2>Bước tiếp theo</h2></div><div class="pb su-next">'
    +'<a class="btn" href="#/doc/receipts/new">'+ico('in')+'Lập phiếu nhập đầu tiên</a><button class="btn" data-act="tourStart" data-a="receipt">'+ico('flag')+'Hướng dẫn lập phiếu nhập từng bước</button><button class="btn" data-act="tourStart" data-a="outbound">'+ico('flag')+'Hướng dẫn lập phiếu xuất từng bước</button><a class="btn" href="/guide" target="_blank" rel="noopener">'+ico('book')+'Trang hướng dẫn đầy đủ</a></div></div>';
}

Object.assign(ACT,{
  suJump:d=>{ const e=document.getElementById(d.a); if(e){ e.scrollIntoView({behavior:'smooth',block:'start'}); e.classList.add('su-flash'); setTimeout(()=>e.classList.remove('su-flash'),1600); } },
  suSkip:d=>{ const s=st(); s.skip=Object.assign({},s.skip,{[d.a]:1}); aud('Thiết lập ban đầu: bỏ qua mục','—','',d.a,''); save(); render(); },
  suUnskip:d=>{ const s=st(); const k=Object.assign({},s.skip); delete k[d.a]; s.skip=k; save(); render(); },
  suCompany:()=>{ if(!can('settings')) return; const v=Object.assign({},pi()); document.querySelectorAll('[data-su]').forEach(i=>{ v[i.dataset.su]=i.value.trim(); });
    if(!v.name){ toast('Nhập tên doanh nghiệp.',true); return; }
    S.settings.printInfo=v; if(v.name) S.settings.company=v.name;
    aud('Cập nhật thông tin doanh nghiệp trên chứng từ','—','',[v.name,v.tax,v.address].filter(Boolean).join(' · '),''); toast('Đã lưu thông tin doanh nghiệp'); save(); render(); },
  suApproval:()=>{ if(!can('settings')) return; const e=document.querySelector('[data-su-appr]'); const on=e&&e.value==='1'; const old=!!S.settings.requireApproval;
    S.settings.requireApproval=on; st().approval=1; aud('Chọn quy trình duyệt chứng từ','—',old?'Có phê duyệt':'Không phê duyệt',on?'Có phê duyệt':'Không phê duyệt',''); toast('Đã lưu quy trình duyệt'); save(); render(); },
  suHide:()=>{ LS('sf.setupbar.'+who(),'1'); render(); },
});

const _view=view;
view=function(r){ if(r[0]==='setup') return vSetup(); return _view(r); };
const _titleOf=titleOf;
titleOf=function(){ return ROUTE[0]==='setup'?'Thiết lập ban đầu':_titleOf(); };
const g0=NAV.find(x=>x.h==='Tổng quan'); if(g0&&!g0.i.some(x=>x[0]==='setup')) g0.i.push(['setup','Thiết lập ban đầu','flag']);

// Thanh nhắc trên Bảng tổng quan khi còn mục bắt buộc
const _vDashboard=vDashboard;
vDashboard=function(){
  const h=_vDashboard(); if(!can('settings')||LS('sf.setupbar.'+who())) return h;
  const left=reqLeft(); if(!left.length) return h;
  return '<div class="su-bar">'+ico('flag')+'<div><b>Còn '+left.length+' mục thiết lập bắt buộc</b><span>'+esc(left.map(x=>x.t).join(', '))+'</span></div><span class="sp"></span><a class="btn sm p" href="#/setup">Thiết lập ngay</a><button class="btn sm ghost" data-act="suHide" title="Ẩn nhắc trên máy này">Ẩn</button></div>'+h;
};

/* ===================== HƯỚNG DẪN THAO TÁC TRÊN GIAO DIỆN ===================== */
const DESK=()=>window.innerWidth>=1024&&window.matchMedia('(pointer:fine)').matches;
const Q=s=>typeof s==='function'?s():document.querySelector(s);
const byLabel=(txt,root)=>{ const fs=[...(root||document).querySelectorAll('#page .f')]; const f=fs.find(f=>{ const l=f.querySelector('label'); return l&&l.textContent.trim().toLowerCase().startsWith(txt.toLowerCase()); }); return f||null; };
const lineCell=(i)=>{ const t=document.querySelector('#page table tbody tr'); return t?t.querySelectorAll('td')[i]||t:null; };
const routeIs=p=>location.hash.startsWith('#/'+p);

// Bước: {go?: hash cần mở, el, t, d, wait?: 'click'|'change' (người dùng thao tác đúng chỗ để đi tiếp), until?: () => true khi xong}
const TOURS={
  main:{t:'Làm quen giao diện',steps:[
    {go:'dashboard',el:'.side .nav, .side nav, #side',t:'Menu chức năng',d:'Chức năng xếp theo trình tự công việc: hàng hóa, tiền và thuế, hồ sơ; Cài đặt ở đáy. Bấm một mục rồi chọn trang trên hàng thẻ ở đầu màn hình. Số đỏ là chứng từ chưa ghi sổ hoặc việc thuế cần làm.',pos:'right'},
    {el:'.burger',t:'Thu gọn menu',d:'Bấm để thu menu còn cột biểu tượng, màn hình rộng hơn cho bảng số liệu. Đưa chuột vào biểu tượng để chọn trang.'},
    {el:'.find',t:'Tìm kiếm thông minh',d:'Tìm chức năng, số phiếu, khách hàng, nhà cung cấp, LOT, container. Phím tắt Ctrl+K. Gõ không dấu vẫn khớp. Biểu tượng mã vạch để quét tìm hàng.'},
    {el:'details.qk > summary',t:'Tạo mới chứng từ',d:'Lập nhanh phiếu nhập, chi phí, phiếu xuất, phiếu hủy, phiếu kiểm kê, phiếu thu, phiếu chi chỉ với một lần bấm.'},
    {el:'.help-btn',t:'Hướng dẫn và thiết lập ban đầu',d:'Mở lại hướng dẫn thao tác này, danh sách thiết lập ban đầu (doanh nghiệp, kho, sản phẩm, đối tác) hoặc trang hướng dẫn đầy đủ.'},
    {el:'.db-alerts',t:'Cảnh báo & phân tích',d:'Hệ thống tự cảnh báo: phiếu thiếu hồ sơ đính kèm, công nợ quá hạn, hàng tồn lâu, thiếu thông tin xuất khẩu… Bấm vào cảnh báo để mở danh sách cần xử lý.'},
    {el:'details.acct > summary',t:'Tài khoản',d:'Đổi mật khẩu, quản lý nhân sự, API & MCP, lịch sử dữ liệu, ngôn ngữ, giao diện sáng/tối, đăng xuất.'},
  ]},
  receipt:{t:'Lập phiếu nhập từng bước',steps:[
    {go:'dashboard',el:'details.qk > summary',t:'Bấm "Tạo mới"',d:'Bấm vào nút "Tạo mới" để mở danh sách chứng từ.',wait:'click'},
    {el:'.qk-menu a[href="#/doc/receipts/new"]',t:'Chọn "Phiếu nhập"',d:'Bấm "Phiếu nhập (mua hàng)".',wait:'click',until:()=>routeIs('doc/receipts/new'),prep:()=>{ const q=document.querySelector('details.qk'); if(q&&!q.open) q.open=true; }},
    {el:()=>byLabel('Kho'),t:'Chọn kho nhập',d:'Chọn kho nhận hàng. Mỗi kho tính FIFO riêng.',wait:'change'},
    {el:()=>byLabel('Nhà cung cấp'),t:'Chọn nhà cung cấp',d:'Chọn nhà vườn, lái hoặc doanh nghiệp bán hàng. Người bán cá nhân thì "Chứng từ mua" tự chọn Bảng kê 02.',wait:'change'},
    {el:()=>byLabel('Chứng từ mua'),t:'Chứng từ mua',d:'Bảng kê 02 cho người bán không có hóa đơn, hoặc hóa đơn của người bán. Ghi số hóa đơn nếu có.'},
    {el:()=>lineCell(0),t:'Chọn sản phẩm',d:'Chọn sản phẩm cho dòng hàng. Bấm "Thêm dòng" để thêm loại hàng khác.',wait:'change'},
    {el:()=>document.querySelector('#page table tbody tr'),t:'Số lượng, đơn giá, LOT',d:'Nhập số lượng (kg), đơn giá. LOT để trống thì hệ thống tự sinh; chọn vị trí kệ nếu có.'},
    {el:'.att-panel',t:'Tệp đính kèm',d:'Chụp hợp đồng, biên bản giao nhận (có CCCD đặt cạnh chữ ký), hóa đơn / bảng kê. Chọn tệp ngay, tệp tự tải lên khi lưu. Nhóm bắt buộc còn thiếu được tô màu.'},
    {el:'[data-act="docDo"][data-a="save"]',t:'Lưu nháp',d:'Bấm "Lưu nháp" để lưu. Sau đó Gửi duyệt hoặc Ghi sổ tùy quy trình. Phiếu đã lưu có khung "In chứng từ" để in phiếu nhập kho, biên bản giao nhận.',wait:'click'},
  ]},
  outbound:{t:'Lập phiếu xuất từng bước',steps:[
    {go:'dashboard',el:'details.qk > summary',t:'Bấm "Tạo mới"',d:'Bấm vào nút "Tạo mới".',wait:'click'},
    {el:'.qk-menu a[href="#/doc/outbounds/new"]',t:'Chọn "Phiếu xuất"',d:'Bấm "Phiếu xuất (bán, xuất container)".',wait:'click',until:()=>routeIs('doc/outbounds/new'),prep:()=>{ const q=document.querySelector('details.qk'); if(q&&!q.open) q.open=true; }},
    {el:()=>byLabel('Kho'),t:'Chọn kho xuất',d:'Chọn kho xuất hàng.',wait:'change'},
    {el:()=>byLabel('Khách hàng'),t:'Chọn khách hàng',d:'Khách loại Xuất khẩu (hoặc có số container) sẽ có thêm khung "Thông tin xuất khẩu" sau khi lưu.',wait:'change'},
    {el:()=>byLabel('Số container')||byLabel('Container'),t:'Container, seal, hạn thanh toán',d:'Ghi số container, seal khi xuất container; hạn thanh toán để theo dõi công nợ phải thu.'},
    {el:()=>lineCell(0),t:'Chọn sản phẩm và số lượng',d:'Chỉ cần chọn sản phẩm, số lượng, đơn giá bán. LOT do hệ thống lấy theo FIFO khi ghi sổ.',wait:'change'},
    {el:'[data-act="docDo"][data-a="preview"]',t:'Xem trước phân bổ FIFO',d:'Xem trước sẽ lấy LOT nào và giá vốn dự kiến.'},
    {el:'[data-act="docDo"][data-a="save"]',t:'Lưu nháp',d:'Bấm "Lưu nháp". Phiếu đã lưu có khung In chứng từ (phiếu xuất kho, vận đơn, biên bản giao nhận) và khung Tệp đính kèm.',wait:'click'},
  ]},
};

// Kiểm kê và thuế: chỉ hiện với người có quyền (khóa can). exact: phải mở đúng trang này, không tính trang con.
const panelOf=h=>[...document.querySelectorAll('#page .panel')].find(p=>{ const x=p.querySelector('h2'); return x&&x.textContent.trim().startsWith(h); }), fOf=q=>{ const e=document.querySelector(q); return e&&(e.closest('.f')||e); };
Object.assign(TOURS,{
  count:{t:'Kiểm kê từng bước',can:()=>!!window.COUNTS&&COUNTS.make(),steps:[
    {go:'count',exact:1,el:'#page [data-act="ctNew"]',t:'Bấm "Lập phiếu kiểm kê"',d:'Ghi sổ hết phiếu trong ngày trước khi đếm, để số trên máy đúng với kho.',wait:'click'},
    {el:'#ctWh',t:'Chọn kho',d:'Mỗi phiếu đếm một kho. Ngày chốt số là ngày lấy số tồn trên sổ để so.'},
    {el:'.modal .btn.p',t:'Bấm "Tạo phiếu"',d:'Phần mềm liệt kê từng LOT còn tồn đến hết ngày chốt.',wait:'click',until:()=>/^#\/count\/./.test(location.hash)},
    {el:'#page input[data-ct$=".counted"]',t:'Nhập số đếm được',d:'Đếm từng LOT rồi nhập số. LOT nào đã đếm và khớp thì bấm "Điền số khớp cho LOT chưa đếm".'},
    {el:'#page table tbody tr',t:'Giải trình chênh lệch',d:'LOT lệch phải chọn nguyên nhân: hao hụt, hỏng, mất, ghi sổ nhầm. Chưa rõ thì chọn "Chưa rõ, chờ xử lý".'},
    {el:'[data-act="ctGo"][data-b="SUBMITTED"]',t:'Gửi duyệt',d:'Quản lý duyệt xong, bấm "Lập phiếu xử lý" để tạo phiếu hủy, phiếu điều chỉnh. Tồn chỉ đổi khi hai phiếu đó được ghi sổ.'},
    {el:()=>[...document.querySelectorAll('#page .panel')].find(p=>{ const h=p.querySelector('h2'); return h&&h.textContent==='Giấy tờ'; }),t:'In giấy tờ',d:'In biên bản kiểm kê tại đây. Có hàng hỏng thì có thêm biên bản xác định giá trị, quyết định hủy, biên bản hủy.'},
  ]},
  recipe:{t:'Lập công thức sản xuất',can:()=>!!window.PROD&&PROD.on()&&!!window.RECIPE&&RECIPE.may(),steps:[
    {go:'prod/recipe',exact:1,el:'#page [data-act="rcNew"]',t:'Bấm "Tạo công thức"',d:'Công thức ghi một mẻ chuẩn: cần gì, ra bao nhiêu, hao hụt bao nhiêu là bình thường.',wait:'click',until:()=>location.hash==='#/prod/recipe/new'},
    {el:()=>panelOf('Thông tin công thức'),t:'Tên và mức lệch cho phép',d:'Dùng quá định mức trong khoảng này vẫn coi là bình thường. Chưa biết thì để 5%.'},
    {el:()=>panelOf('Thành phẩm của một mẻ chuẩn'),t:'Mẻ chuẩn ra bao nhiêu',d:'Ví dụ 30 thùng. Mẻ thật to hay nhỏ hơn thì phần mềm nhân theo tỉ lệ.'},
    {el:()=>panelOf('Nguyên liệu, phụ gia, bao bì'),t:'Ghi từng nguyên liệu',d:'Cân trước và sau sơ chế rồi ghi hai số, phần mềm tính ra hao hụt. 100 kg trái còn 64 kg ruột là 36%.'},
    {el:'#rcKpi',t:'Xem cân bằng khối lượng',d:'Báo lệch nhiều là ghi thiếu nước hoặc sai hao hụt.'},
    {el:'#page [data-act="rcSave"]',t:'Lưu công thức',d:'Lưu xong thì chọn được khi tạo phiếu sản xuất. Sửa số về sau là một bản mới, mẻ cũ không đổi.'},
  ]},
  prod:{t:'Làm một mẻ sản xuất',can:()=>!!window.PROD&&PROD.on()&&PROD.make(),steps:[
    {go:'prod',exact:1,el:'#page [data-act="pdNew"]',t:'Bấm "Tạo phiếu sản xuất"',d:'Mỗi mẻ một phiếu. Mẻ kéo dài nhiều ngày vẫn dùng một phiếu.',wait:'click',until:()=>!!document.querySelector('.modal [data-pd="date"]')},
    {el:()=>fOf('.modal [data-pd="rc"]')||fOf('.modal [data-pd="date"]'),t:'Chọn công thức, ngày, kho',d:'Có công thức thì phần mềm tính sẵn lượng cần cấp. Chưa có thì chọn ngày, kho rồi tự ghi thành phẩm.'},
    {el:'.modal .pd-l',t:'Muốn làm bao nhiêu',d:'Chọn thành phẩm và số lượng. Mặt hàng nào kho không đủ thì bảng bên dưới báo thiếu.'},
    {el:'.modal .btn.p',t:'Bấm "Tạo phiếu"',d:'Điền đủ các ô có dấu sao rồi bấm. Phiếu này là phiếu thật, tạo để thử thì hủy phiếu sau khi xem xong.',wait:'click',until:()=>/^#\/prod\/SX/.test(location.hash)},
    {el:'#page [data-act="pdIn"]',t:'Đưa nguyên liệu vào',d:'Chọn đúng lô đã dùng, ghi số theo cân thật. Số điền sẵn chỉ là định mức.'},
    {el:'#page [data-act="pdOut"]',t:'Nhập thành phẩm',d:'Chọn kho nhận và số lượng ra. Hàng bán được ngay theo giá tạm.'},
    {el:'#page [data-act="pdDone"]',t:'Chi phí, hoàn tất',d:'Kế toán ghi nhân công, điện, bao bì ở nút Chi phí, rồi bấm Hoàn tất để chốt giá thành thật.'},
  ]},
  tax:{t:'Kiểm tra thuế trong tháng',can:()=>!!window.TAX_UI&&SCOPE.pay,steps:[
    {go:'tax',exact:1,el:'#page .panel',t:'Việc cần làm',d:'Phần mềm tự soát chứng từ của đơn vị. Bấm "Mở" ở từng dòng để tới chỗ cần xử lý.'},
    {go:'tax/tin',el:'#page .panel',t:'Tin thuế mới',d:'Tin từ ba trang của Chính phủ, cập nhật thứ Ba, thứ Năm, thứ Bảy, đã lọc theo ngành và loại hình của đơn vị. Luôn mở văn bản gốc trước khi áp dụng.'},
    {go:'tax/tienmat',el:'#page table',t:'Tiền mặt',d:'Cộng mọi lần mua của một người bán trong ngày. Từ 5 triệu đồng mà có trả tiền mặt thì chi phí có thể bị loại.'},
    {go:'tax/thuesuat',el:'#page .panel',t:'Thuế suất',d:'Kế toán duyệt đổi 8% sang 10%. Phần mềm tự áp dụng từ 01/01/2027, chứng từ đã lập giữ nguyên.'},
    {go:'tax/hoadon',el:'#page .panel',t:'Hóa đơn',d:'Phiếu xuất chưa có số hóa đơn và số ngày trễ. Nhập số, ngày lập rồi bấm "Lưu số hóa đơn".'},
    {go:'tax/lich',el:'#page .tx-cal',t:'Lịch nộp thuế',d:'Chọn khai theo quý hoặc theo tháng. Hạn trùng ngày nghỉ đã dời sang ngày làm việc kế tiếp.'},
    {go:'tax/doanhthu',el:'#page .panel',t:'Ngưỡng doanh thu',d:'Doanh thu cả năm so với các mốc 1, 3, 10, 50 tỷ. Nhập thêm doanh thu ngoài phần mềm để tính cho đủ.'},
  ]},
});

// Ngành phân bón, thuốc BVTV: chỉnh lời hướng dẫn (không có Bảng kê 02, container, xuất khẩu).
const TOUR_BASE={receipt:TOURS.receipt.steps,outbound:TOURS.outbound.steps};
const TOUR_IN={
  receipt:TOUR_BASE.receipt.map(x=>x.t==='Chọn nhà cung cấp'?Object.assign({},x,{d:'Chọn công ty sản xuất, nhà nhập khẩu hoặc nhà phân phối bán hàng.'})
    :x.t==='Chứng từ mua'?Object.assign({},x,{el:()=>byLabel('Số hóa đơn GTGT'),t:'Hóa đơn GTGT',d:'Ghi số và ngày hóa đơn GTGT của nhà cung cấp. Vật tư nông nghiệp luôn mua có hóa đơn.'})
    :x.t==='Số lượng, đơn giá, LOT'?Object.assign({},x,{t:'Số lượng, đơn giá, hạn dùng',d:'Nhập số lượng, đơn giá, ngày sản xuất và hạn dùng in trên bao bì (khai hạn dùng theo tháng ở sản phẩm thì hệ thống tự điền). LOT để trống thì tự sinh.'})
    :x.t==='Tệp đính kèm'?Object.assign({},x,{d:'Chụp hóa đơn GTGT, phiếu giao hàng; CO/CQ, giấy chứng nhận hợp quy của lô hàng nếu có. Nhóm bắt buộc còn thiếu được tô màu.'}):x),
  outbound:TOUR_BASE.outbound.map(x=>x.t==='Chọn "Phiếu xuất"'?Object.assign({},x,{d:'Bấm "Phiếu xuất".'})
    :x.t==='Chọn khách hàng'?Object.assign({},x,{d:'Chọn đại lý, cửa hàng, nông dân hoặc HTX mua hàng.'})
    :x.t==='Container, seal, hạn thanh toán'?Object.assign({},x,{el:()=>byLabel('Số hóa đơn GTGT'),t:'Hóa đơn GTGT, hạn thanh toán',d:'Ghi số hóa đơn GTGT xuất cho khách và hạn thanh toán để theo dõi công nợ phải thu.'})
    :x.t==='Lưu nháp'?Object.assign({},x,{d:'Bấm "Lưu nháp". Phiếu đã lưu có khung In chứng từ (phiếu xuất kho, biên bản giao nhận) và khung Tệp đính kèm.'}):x),
};
// FMCG: như ngành vật tư, chỉ khác lời ở vài bước.
const TOUR_FM={
  receipt:TOUR_IN.receipt.map(x=>x.t==='Chọn nhà cung cấp'?Object.assign({},x,{d:'Chọn nhà sản xuất, nhà phân phối hoặc nhà nhập khẩu bán hàng.'})
    :x.t==='Hóa đơn GTGT'?Object.assign({},x,{d:'Ghi số và ngày hóa đơn GTGT của nhà cung cấp.'})
    :x.t==='Tệp đính kèm'?Object.assign({},x,{d:'Chụp hóa đơn GTGT, phiếu giao hàng; ảnh nhãn có hạn dùng nếu cần. Nhóm bắt buộc còn thiếu được tô màu.'}):x),
  outbound:TOUR_IN.outbound.map(x=>x.t==='Chọn khách hàng'?Object.assign({},x,{d:'Chọn cửa hàng, siêu thị, đại lý hoặc nhà hàng mua hàng.'}):x),
};
function tourSync(){ const L=FM()?TOUR_FM:INP()?TOUR_IN:TOUR_BASE; TOURS.receipt.steps=L.receipt; TOURS.outbound.steps=L.outbound; }
let T=null; // {id, i, timer}
function tourStart(id){
  if(!DESK()){ toast('Hướng dẫn thao tác chỉ dùng trên laptop / máy tính (màn hình rộng từ 1024px).',true); return; }
  if(!TOURS[id]) return; tourSync(); tourEnd(true);
  T={id,i:0}; ACT.tourLater(); build(); step(0);
}
function tourEnd(silent,done){
  if(!T) return; const id=T.id; clearInterval(T.timer); document.removeEventListener('click',onClick,true); document.removeEventListener('change',onChange,true);
  ['tour-ov','tour-ring','tour-card'].forEach(c=>{ const e=document.getElementById(c); if(e) e.remove(); });
  T=null; if(!silent) toast(done?'Đã xong hướng dẫn "'+TOURS[id].t+'".':'Đã bỏ qua hướng dẫn. Mở lại từ nút "?" trên thanh trên.');
}
function build(){
  const ov=document.createElement('div'); ov.id='tour-ov'; ov.innerHTML='<i></i><i></i><i></i><i></i>'; document.body.appendChild(ov);
  const r=document.createElement('div'); r.id='tour-ring'; document.body.appendChild(r);
  const c=document.createElement('div'); c.id='tour-card'; c.setAttribute('role','dialog'); c.setAttribute('aria-live','polite'); document.body.appendChild(c);
  c.addEventListener('click',e=>{ const b=e.target.closest('[data-tour]'); if(!b) return; e.preventDefault(); e.stopPropagation(); const a=b.dataset.tour;
    if(a==='skip') tourEnd(); else if(a==='next') next(); else if(a==='prev') step(Math.max(0,T.i-1)); });
  document.addEventListener('click',onClick,true); document.addEventListener('change',onChange,true);
  document.addEventListener('keydown',onKey);
  T.timer=setInterval(place,250);
}
function onKey(e){ if(!T) { document.removeEventListener('keydown',onKey); return; } if(e.key==='Escape') tourEnd(); }
const cur=()=>T&&TOURS[T.id].steps[T.i];
function target(){ const s=cur(); if(!s) return null; const e=Q(s.el); return e&&e.getClientRects().length?e:null; }
function step(i){
  const L=TOURS[T.id].steps; if(i>=L.length){ tourEnd(false,true); return; }
  T.i=i; T.armed=false; const s=L[i];
  if(s.go&&(s.exact?location.hash!=='#/'+s.go:!routeIs(s.go))) location.hash='#/'+s.go;
  setTimeout(()=>{ if(!T) return; if(s.prep) s.prep(); const e=target(); if(e) e.scrollIntoView({block:'center',behavior:'smooth'}); place(true); setTimeout(()=>{ if(T) T.armed=true; },350); },s.go?450:120);
}
function next(){ if(!T) return; step(T.i+1); }
function onClick(e){
  const s=cur(); if(!s||!T.armed) return; if(e.target.closest('#tour-card')) return;
  const t=target(); if(s.wait==='click'&&t&&t.contains(e.target)){ T.armed=false;
    if(s.until){ const w=setInterval(()=>{ if(!T){ clearInterval(w); return; } if(s.until()){ clearInterval(w); next(); } },150); setTimeout(()=>clearInterval(w),8000); }
    else setTimeout(next,s.k==='save'?500:250); }
}
function onChange(e){ const s=cur(); if(!s||!T.armed||s.wait!=='change') return; const t=target(); if(t&&t.contains(e.target)){ T.armed=false; setTimeout(next,500); } }
function place(force){
  if(!T) return; const s=cur(); if(!s) return; const ov=document.getElementById('tour-ov'), ring=document.getElementById('tour-ring'), card=document.getElementById('tour-card'); if(!ov) return;
  if(s.prep&&!target()) s.prep();
  const e=target(), W=window.innerWidth, H=window.innerHeight, P=6;
  const R=e?e.getBoundingClientRect():{left:W/2-1,top:H/2-1,width:2,height:2,right:W/2+1,bottom:H/2+1};
  const x=Math.max(0,R.left-P), y=Math.max(0,R.top-P), w=Math.min(W,R.width+2*P), h=Math.min(H,R.height+2*P);
  const [a,b,c,d]=ov.children; // trên, dưới, trái, phải: để trống vùng mục tiêu cho người dùng bấm
  Object.assign(a.style,{left:0,top:0,width:W+'px',height:y+'px'}); Object.assign(b.style,{left:0,top:(y+h)+'px',width:W+'px',height:Math.max(0,H-y-h)+'px'});
  Object.assign(c.style,{left:0,top:y+'px',width:x+'px',height:h+'px'}); Object.assign(d.style,{left:(x+w)+'px',top:y+'px',width:Math.max(0,W-x-w)+'px',height:h+'px'});
  Object.assign(ring.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px',display:e?'block':'none'});
  const L=TOURS[T.id].steps, key=T.id+':'+T.i+':'+!!e;
  if(force||card.dataset.k!==key){ card.dataset.k=key;
    card.innerHTML='<div class="tc-h"><span>'+esc(TOURS[T.id].t)+' · Bước '+(T.i+1)+'/'+L.length+'</span><button data-tour="skip" class="tc-x" title="Bỏ qua hướng dẫn">Bỏ qua</button></div><b>'+esc(s.t)+'</b><p>'+esc(s.d)+'</p>'
      +(!e?'<p class="tc-warn">Chưa thấy phần này trên màn hình (có thể tài khoản không có quyền hoặc cần cuộn trang). Bấm Tiếp để đi tiếp.</p>':'')
      +(s.wait&&e?'<p class="tc-do">'+(s.wait==='click'?'Bấm vào vùng được tô sáng để đi tiếp.':'Chọn giá trị trong vùng được tô sáng để đi tiếp.')+'</p>':'')
      +'<div class="tc-f"><div class="tc-dots">'+L.map((_,j)=>'<i class="'+(j===T.i?'on':j<T.i?'ok':'')+'"></i>').join('')+'</div><span class="sp"></span>'+(T.i?'<button class="btn sm" data-tour="prev">Quay lại</button>':'')+'<button class="btn sm p" data-tour="next">'+(T.i===L.length-1?'Xong':s.wait&&e?'Tiếp (bỏ qua bước này)':'Tiếp')+'</button></div>'; }
  // Đặt thẻ hướng dẫn cạnh mục tiêu
  const cw=card.offsetWidth||340, ch=card.offsetHeight||160; let cx, cy;
  if(s.pos==='right'&&x+w+cw+16<W){ cx=x+w+14; cy=Math.min(Math.max(12,y),H-ch-12); }
  else if(y+h+ch+16<H){ cy=y+h+12; cx=Math.min(Math.max(12,x),W-cw-12); }
  else if(y-ch-16>0){ cy=y-ch-12; cx=Math.min(Math.max(12,x),W-cw-12); }
  else { cx=Math.min(W-cw-12,x+w+14); cy=Math.max(12,H-ch-12); if(cx<12) cx=12; }
  card.style.left=cx+'px'; card.style.top=cy+'px';
}

function pickTour(){
  if(!DESK()){ toast('Hướng dẫn thao tác chỉ dùng trên laptop / máy tính (màn hình rộng từ 1024px).',true); return; }
  openModal({title:'Hướng dẫn thao tác trên giao diện',html:'<p class="hint" style="margin:0 0 12px">Hệ thống tô sáng từng phần và chỉ chỗ cần bấm. Bấm "Bỏ qua" bất cứ lúc nào nếu đã tự thao tác được.</p><div class="tour-pick">'
    +Object.entries(TOURS).filter(([,t])=>!t.can||t.can()).map(([k,t])=>'<button class="tp-it" data-act="tourStart" data-a="'+k+'"><b>'+esc(t.t)+'</b><small>'+t.steps.length+' bước</small></button>').join('')+'</div>'
    +'<p class="hint" style="margin:12px 0 0">Hướng dẫn lập phiếu sẽ tạo phiếu nháp thật khi bạn bấm Lưu nháp ở bước cuối; có thể xóa nháp sau. Hướng dẫn sản xuất cũng tạo phiếu thật; mở phiếu, chọn Thêm việc › Hủy phiếu nếu chỉ làm thử.</p>',actions:[{label:'Đóng',fn:closeModal}]});
}
ACT.tourStart=d=>{ closeModal(); tourStart(d.a); };
ACT.tourPick=()=>pickTour();
ACT.tourLater=()=>{ LS('sf.tour.seen.'+who(),'1'); const e=document.getElementById('tour-offer'); if(e) e.remove(); };
window.SF_TOUR={start:tourStart,end:tourEnd,TOURS};

// Nút "?" trên thanh trên thành menu: hướng dẫn thao tác, thiết lập ban đầu, trang hướng dẫn
TOPBAR.help=()=>'<details class="hb"><summary class="help-btn" title="Hướng dẫn" aria-label="Hướng dẫn">?</summary><div class="qk-menu hb-menu" role="menu">'
    +'<button data-act="tourPick">'+ico('flag')+'Hướng dẫn thao tác trên giao diện</button><a href="#/setup">'+ico('check')+'Thiết lập ban đầu</a><a href="/guide" target="_blank" rel="noopener">'+ico('book')+'Trang hướng dẫn đầy đủ</a></div></details>';
document.addEventListener('click',e=>{ document.querySelectorAll('details.hb[open]').forEach(d=>{ if(!d.contains(e.target)||e.target.closest('.hb-menu a,.hb-menu button')) d.removeAttribute('open'); }); });

// Lần đầu đăng nhập trên laptop: mời xem hướng dẫn (không tự chạy, có nút Bỏ qua)
const _after=typeof afterRender==='function'?afterRender:null;
afterRender=function(){
  if(_after) _after.apply(this,arguments);
  if(T){ place(true); return; }
  if(!DESK()||LS('sf.tour.seen.'+who())||document.getElementById('tour-offer')||!S||!S.settings) return;
  const o=document.createElement('div'); o.id='tour-offer';
  o.innerHTML='<b>Lần đầu dùng Salefronts?</b><p>Xem hướng dẫn thao tác 1 phút: hệ thống chỉ từng chỗ cần bấm trên màn hình.</p><div><button class="btn sm p" data-act="tourStart" data-a="main">Bắt đầu</button><button class="btn sm" data-act="tourPick">Chọn hướng dẫn khác</button><button class="btn sm ghost" data-act="tourLater">Bỏ qua</button></div>';
  document.body.appendChild(o);
  o.addEventListener('click',e=>{ const b=e.target.closest('[data-act]'); if(!b) return; if(b.dataset.act!=='tourLater') LS('sf.tour.seen.'+who(),'1'); setTimeout(()=>o.remove(),0); });
};
})();
