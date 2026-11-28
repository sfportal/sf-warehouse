'use strict';
/* Dữ liệu mẫu: lấy nguyên từ bản web để kiểm thử và demo. */
const E=require('./engine'); const D=require('./domain');
const {createDoc,changeStatus,computeAlloc,costTarget,costReceiptIds,emptyState,nextId,allLedger,allLayers,allAllocs,checkIntegrity,KIND_INFO,COST_TYPES,pk}=E;
const {ensureRoles,ensureProducts,ensureLocations,uid,cmpL}=D;
let S; const LANG='vi';
const layersOf=(p,w)=>{ const r=S.derived[pk(p,w)]; return r?r.layers:[]; };
const convOf=id=>{ const p=S&&S.products.find(x=>x.id===id); return p&&p.altUnit&&+p.altFactor>0?{unit:p.altUnit,f:+p.altFactor,base:p.unit}:null; };
const r6=x=>Math.round(x*1e6)/1e6;
const outboundAllocGroups=oid=>{ const g=new Map(); allAllocs(S).filter(a=>a.outboundId===oid).forEach(a=>{ const k=a.productId+'|'+a.lot; const x=g.get(k)||{productId:a.productId,lot:a.lot,sold:0,ret:0,receiptDate:a.receiptDate,layerId:a.layerId,cost:a.unitCost}; x.sold+=a.qty; x.ret+=a.returnedQty; g.set(k,x); }); return g; };
const me=()=>(S.users.find(u=>u.id===S.currentUser)||S.users[0]||{name:'Hệ thống',role:'Quản trị viên'});
const aud=(action,doc,oldV,newV,reason)=>E.pushAudit(S,{user:me().name,role:me().role,action,doc:doc||'',oldValue:oldV==null?'':String(oldV),newValue:newV==null?'':String(newV),reason:reason||'',session:'seed'});
function prng(seed){ let a=seed>>>0; return ()=>{ a=(a+0x6D2B79F5)|0; let t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; }; }
const availQty=(p,w)=>layersOf(p,w).reduce((s,L)=>s+L.remaining,0);
const mapAdj=(l,d)=>D.mapAdj(S,l,d);
const dayStr=(s,n)=>{ const d=new Date(s+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); };
function seed(S0){
  const sv=S; S=S0;
  S.categories=['Lương thực','Đường & Gia vị','Dầu ăn','Nguyên liệu bánh'];
  S.users=[
    {id:'U1',name:'Nguyễn Minh Anh',title:'Giám đốc vận hành',role:'Quản trị viên',status:'Active'},{id:'U2',name:'Trần Quốc Huy',title:'Phụ trách kho Tân Bình',role:'Thủ kho',status:'Active'},
    {id:'U3',name:'Lê Thu Hà',title:'Kế toán kho',role:'Kế toán',status:'Active'},{id:'U4',name:'Phạm Đức Long',title:'Nhân viên thu mua',role:'Thu mua',status:'Active'},
    {id:'U5',name:'Võ Khánh Linh',title:'Nhân viên kinh doanh',role:'Kinh doanh',status:'Active'},{id:'U6',name:'Đặng Văn Tâm',title:'Quản lý kho',role:'Quản lý',status:'Active'},
    {id:'U7',name:'Bùi Thanh Mai',title:'Kiểm toán nội bộ',role:'Kiểm toán',status:'Active'},{id:'U8',name:'Khách xem',title:'Khách',role:'Chỉ xem',status:'Active'}];
  S.currentUser='U1';
  const P=(id,code,name,cat,unit,spec,conv,vat,min)=>({id,code,name,category:cat,unit,spec,weightKg:conv,vat,minStock:min,trackLot:true,trackFifo:true,status:'Active',createdBy:'Hệ thống',createdAt:new Date().toISOString(),kind:'',alias:'',defSupplier:''});
  S.products=[P('P1','SP001','Gạo thơm ST25','Lương thực','Kg','Bao 50kg',1,'5%',150),P('P2','SP002','Đường kính trắng RE','Đường & Gia vị','Kg','Bao 50kg',1,'5%',100),
    P('P3','SP003','Dầu ăn Tường An 5L','Dầu ăn','Can','Can 5L',4.6,'10%',30),P('P4','SP004','Bột mì số 13','Nguyên liệu bánh','Bao','50kg/bao',50,'5%',40)];
  S.warehouses=[{id:'W1',code:'KHO-HCM',name:'Kho Tân Bình – TP.HCM',location:'Tân Bình, TP.HCM',manager:'Trần Quốc Huy',status:'Active'},{id:'W2',code:'KHO-HN',name:'Kho Long Biên – Hà Nội',location:'Long Biên, Hà Nội',manager:'Đặng Văn Tâm',status:'Active'}];
  S.suppliers=[{id:'S1',code:'NCC001',name:'Cty Lương thực Cửu Long',tax:'1800123456',address:'Cần Thơ',phone:'0292 3811 222',email:'sales@cuulong.vn',contact:'Chị Hạnh',status:'Active'},
    {id:'S2',code:'NCC002',name:'Cty Đường Biên Hòa',tax:'3600234567',address:'Đồng Nai',phone:'0251 3822 333',email:'bh@duong.vn',contact:'Anh Phúc',status:'Active'},
    {id:'S3',code:'NCC003',name:'Tường An Distribution',tax:'0300345678',address:'TP.HCM',phone:'028 3833 444',email:'ta@tuongan.vn',contact:'Chị Vy',status:'Active'}];
  S.customers=[{id:'C1',code:'KH001',name:'Siêu thị Co.op Plus',tax:'0300111222',address:'Q.1, TP.HCM',phone:'028 3900 111',email:'mua@coop.vn',contact:'Anh Thịnh',status:'Active'},
    {id:'C2',code:'KH002',name:'Nhà hàng Hương Việt',tax:'0100222333',address:'Ba Đình, Hà Nội',phone:'024 3900 222',email:'ncc@huongviet.vn',contact:'Chị Lan',status:'Active'},
    {id:'C3',code:'KH003',name:'Đại lý Bình Minh',tax:'0300333444',address:'Thủ Đức',phone:'0903 111 222',email:'dl@binhminh.vn',contact:'Anh Bình',status:'Active'}];
  const ctx={user:'Hệ thống',confirmed:true};
  const mk=(kind,data)=>{ const d=createDoc(S,kind,data,'Hệ thống'); const r=changeStatus(S,kind,d,'POSTED',ctx); if(!r.ok) console.warn('seed',kind,r.messages); return d; };
  mk('openings',{date:'2026-10-01',warehouseId:'W1',note:'Tồn đầu kỳ 01/10/2026',lines:[
    {productId:'P2',lot:'A001',location:'Khu B-01',originalDate:'2026-08-01',qty:100,price:10000,allocCost:0,unit:'Kg'},{productId:'P2',lot:'A002',originalDate:'2026-08-15',qty:200,price:10500,allocCost:0,unit:'Kg'}]});
  mk('receipts',{date:'2026-10-01',warehouseId:'W1',supplierId:'S1',invoiceNo:'HD-0001',invoiceDate:'2026-10-01',deliverer:'Anh Sơn',lines:[{productId:'P1',lot:'A',location:'Kệ A1-T1',qty:100,price:10000}]});
  mk('receipts',{date:'2026-10-03',warehouseId:'W1',supplierId:'S1',invoiceNo:'HD-0002',invoiceDate:'2026-10-03',lines:[{productId:'P1',lot:'B',location:'Kệ A1-T2',qty:200,price:10500}]});
  const r3=mk('receipts',{date:'2026-10-05',warehouseId:'W1',supplierId:'S1',invoiceNo:'HD-0003',invoiceDate:'2026-10-05',lines:[{productId:'P1',lot:'C',location:'Kệ A2-T1',qty:150,price:11000}]});
  const r4=mk('receipts',{date:'2026-10-02',warehouseId:'W1',supplierId:'S3',invoiceNo:'HD-0104',invoiceDate:'2026-10-02',lines:[{productId:'P3',lot:'TA-0925',location:'Kệ B2-T1',qty:100,price:95000},{productId:'P4',lot:'BM-1001',location:'Kệ B2-T1',qty:80,price:420000}]});
  const cl={type:'freight',desc:'Cước xe tải Bình Dương → Tân Bình',amount:6000000,method:'weight',params:{},capitalize:true,sign:1}; cl.alloc=computeAlloc(S,r4,cl);
  mk('costs',{date:'2026-10-03',receiptId:r4.id,invoiceNo:'CP-VT-01',lines:[cl]});
  const x1=mk('outbounds',{date:'2026-10-07',warehouseId:'W1',customerId:'C1',outType:'Sales',refNo:'HDB-1007',lines:[{productId:'P1',qty:180}]});
  mk('outbounds',{date:'2026-10-09',warehouseId:'W1',customerId:'C3',outType:'Sales',refNo:'HDB-1009',lines:[{productId:'P1',qty:150}]});
  mk('returns',{date:'2026-10-10',warehouseId:'W1',outboundId:x1.id,outboundNo:x1.no,reason:'Khách trả hàng bao bì lỗi',lines:[{productId:'P1',lot:'B',qty:50}]});
  mk('disposals',{date:'2026-10-08',warehouseId:'W1',reason:'Hàng ẩm mốc, không đạt chất lượng',approver:'Đặng Văn Tâm',lines:[{productId:'P2',lot:'A001',qty:5}]});
  mk('receipts',{date:'2026-10-04',warehouseId:'W2',supplierId:'S1',invoiceNo:'HD-0201',invoiceDate:'2026-10-04',lines:[{productId:'P1',lot:'HN-A',location:'Kệ H1-T1',qty:300,price:10800}]});
  mk('outbounds',{date:'2026-10-08',warehouseId:'W2',customerId:'C2',outType:'Sales',lines:[{productId:'P1',qty:120}]});
  S.recalcLogs=[]; S.audit=[]; aud('Khởi tạo','—','','Dữ liệu mẫu','Nạp dữ liệu mẫu theo đặc tả FIFO');
  ensureRoles(S0); ensureProducts(S0); ensureLocations(S0); S0.settings.requireLocation=true; [['W1','Kệ A3-T1','Khu A'],['W1','Kệ B2-T1','Khu B'],['W2','Kệ H2-T1','Khu H']].forEach(a=>S0.locations.push({id:'LOC'+(S0.locations.length+1)+'-'+uid(),code:a[1],name:a[1],warehouseId:a[0],zone:a[2],status:'Active',createdBy:'Hệ thống'}));
  S=sv||S0;
}
function seedBig(S0){
  const sv=S; S=S0; const rnd=prng(20261012), R=(a,b)=>a+Math.floor(rnd()*(b-a+1)), pick=a=>a[Math.floor(rnd()*a.length)], chance=p=>rnd()<p;
  const ctx={user:'Hệ thống',confirmed:true}, st={ok:0,fail:0,late:0,docs:0}; const now=new Date().toISOString();
  ['Thực phẩm khô','Đồ uống','Hóa chất','Bao bì','Nông sản'].forEach(c=>{ if(!S.categories.includes(c)) S.categories.push(c); });
  ['Lon','Gói','Hộp','Lít','Bó','Pallet'].forEach(u=>{ if(!S.units.includes(u)) S.units.push(u); });
  const mkW=(id,code,name,loc,mg)=>({id,code,name,location:loc,manager:mg,status:'Active'});
  S.warehouses.push(mkW('W3','KHO-DN','Kho Hòa Khánh – Đà Nẵng','Liên Chiểu, Đà Nẵng','Lê Hữu Phước'),mkW('W4','KHO-CT','Kho Cái Răng – Cần Thơ','Cái Răng, Cần Thơ','Ngô Thanh Sơn'));
  const mkP=(id,code,name,cat,unit,spec,vat,min,alt,f,wv,wu)=>({id,code,name,category:cat,unit,spec,vat,minStock:min,altUnit:alt||'',altFactor:f||'',weightVal:wv===undefined?'':wv,weightUnit:wu||'Kg',weightKg:wv?r6(wv*({Kg:1,g:0.001,'Tấn':1000}[wu||'Kg'])):'',trackLot:true,trackFifo:true,status:'Active',createdBy:'Hệ thống',createdAt:now,kind:'',alias:'',defSupplier:''});
  const NP=[mkP('P5','SP005','Nước ngọt Cola 330ml','Đồ uống','Lon','Lon 330ml','10%',480,'Thùng',24,0.35),mkP('P6','SP006','Mì gói Hảo Hảo','Thực phẩm khô','Gói','Gói 75g','8%',500,'Thùng',30,0.075),
    mkP('P7','SP007','Sữa đặc Ông Thọ','Thực phẩm khô','Hộp','Hộp 380g','8%',240,'Thùng',48,0.4),mkP('P8','SP008','Muối tinh i-ốt','Đường & Gia vị','Kg','Gói 1kg','KCT',200,'Bao',25),
    mkP('P9','SP009','Phân bón NPK 16-16-8','Hóa chất','Kg','Bao 50kg','KKKNT',500,'Bao',50),mkP('P10','SP010','Nước mắm 584 Nhĩ','Đồ uống','Chai','Chai 500ml','8%',240,'Thùng',12,0.55),
    mkP('P11','SP011','Dầu nhớt động cơ 1L','Hóa chất','Lít','Chai 1L','10%',120,'Thùng',12,0.9),mkP('P12','SP012','Thùng carton 40x30x30','Bao bì','Cái','Bó 50 cái','10%',300,'Bó',50,0.4),
    mkP('P13','SP013','Cà phê rang xay','Nông sản','Kg','Bao 20kg','5%',100,'Bao',20),mkP('P14','SP014','Đường phèn','Đường & Gia vị','Kg','Bao 30kg','5%',150,'Bao',30),
    mkP('P15','SP015','Hạt điều rang muối','Nông sản','Kg','Thùng 10kg','5%',80,'Thùng',10),mkP('P16','SP016','Trà xanh túi lọc','Đồ uống','Hộp','Hộp 25 túi','8%',200,'Thùng',40,0.06)];
  NP.forEach(p=>S.products.push(p));
  const base={P1:10500,P2:10500,P3:95000,P4:420000,P5:9000,P6:3800,P7:21000,P8:8500,P9:14000,P10:32000,P11:52000,P12:6500,P13:185000,P14:30000,P15:220000,P16:28000};
  const mkS=(id,code,name,tax,addr,ph,ct)=>({id,code,name,tax,address:addr,phone:ph,email:code.toLowerCase()+'@mail.vn',contact:ct,status:'Active'});
  [mkS('S4','NCC004','Cty TNHH Nước giải khát Sài Gòn','0301234001','Bình Tân, TP.HCM','028 3750 1111','Chị Thảo'),mkS('S5','NCC005','Cty CP Thực phẩm Miền Nam','0301234002','Thủ Đức, TP.HCM','028 3750 2222','Anh Khoa'),
   mkS('S6','NCC006','Cty Hóa chất Nông nghiệp Việt','0301234003','Biên Hòa, Đồng Nai','0251 3750 333','Anh Tuấn'),mkS('S7','NCC007','Cty Bao bì Tân Tiến','0301234004','Bình Dương','0274 3750 444','Chị Hoa'),
   mkS('S8','NCC008','HTX Cà phê Buôn Ma Thuột','6001234005','Đắk Lắk','0262 3750 555','Anh Nam')].forEach(x=>S.suppliers.push(x));
  const mkC=(id,code,name,tax,addr,ph,ct)=>({id,code,name,tax,address:addr,phone:ph,email:code.toLowerCase()+'@mail.vn',contact:ct,status:'Active'});
  [mkC('C4','KH004','Chuỗi cửa hàng Mini Plus','0309990001','Q.7, TP.HCM','028 3900 4444','Chị Quyên'),mkC('C5','KH005','Nhà phân phối Hoàng Gia','0309990002','Đà Nẵng','0236 3900 555','Anh Hoàng'),
   mkC('C6','KH006','Quán cà phê The Roast','0309990003','Q.3, TP.HCM','0903 456 789','Chị My'),mkC('C7','KH007','Đại lý Phú Cường','0309990004','Cần Thơ','0292 3900 777','Anh Cường'),
   mkC('C8','KH008','Siêu thị BigMart','0309990005','Hà Nội','024 3900 888','Chị Dung'),mkC('C9','KH009','Công ty Xuất khẩu Á Châu','0309990006','Hải Phòng','0225 3900 999','Anh Việt')].forEach(x=>S.customers.push(x));
  const WH=['W1','W2','W3','W4'], PIDS=S.products.map(p=>p.id), wp={};
  WH.forEach(w=>{ const a=PIDS.filter(id=>!(['W1','W2'].includes(w)&&['P1','P2','P3','P4'].includes(id))); wp[w]=[]; const n=w==='W1'?10:R(6,8); while(wp[w].length<n&&a.length) wp[w].push(a.splice(Math.floor(rnd()*a.length),1)[0]); });
  const post=(kind,data)=>{ const d=createDoc(S,kind,data,'Hệ thống'); st.docs++; const r=changeStatus(S,kind,d,'POSTED',ctx); if(r.ok) st.ok++; else { st.fail++; st.why=(st.why||[]).concat((r.messages||[]).slice(0,1).map(m=>kind+': '+m.slice(0,110))); S.docs[kind]=S.docs[kind].filter(x=>x.id!==d.id); st.docs--; const c=S.meta.counters; if(c[kind]&&d.no===KIND_INFO[kind].prefix+String(c[kind]).padStart(3,'0')) c[kind]--; } return {d,r}; };
  const qtyFor=(pid,max)=>{ const c=convOf(pid); if(c&&chance(.45)){ const k=Math.max(1,Math.min(Math.floor(max/c.f),R(1,8))); return k*c.f; } return Math.max(1,Math.min(max,R(5,Math.max(5,Math.round(max*.4))))); };
  // 1. Tồn đầu kỳ cho 4 kho
  WH.forEach(w=>{ const lines=[]; wp[w].slice(0,6).forEach(pid=>{ for(let k=0;k<2;k++){ const c=convOf(pid), q=(c?c.f:1)*R(c?4:60,c?20:500);
    lines.push({productId:pid,lot:'OB'+pid.slice(1)+String.fromCharCode(65+k),originalDate:dayStr('2026-06-01',R(0,80)),qty:q,price:Math.round(base[pid]*(0.88+rnd()*.15)),allocCost:chance(.3)?R(1,5)*100000:0,srcDoc:'KK-2026-Q2'}); } }); post('openings',{date:'2026-09-01',warehouseId:w,note:'Tồn đầu kỳ '+w,lines}); });
  // 2. Vòng lặp theo ngày
  const D0='2026-09-02', DAYS=41, late=[], lateOut=[], retDue=[]; let lotN=0;
  const mkCost=(rc)=>{ const ls=rc.lines, n=R(1,2), lines=[]; for(let i=0;i<n;i++){ const type=pick(['freight','freight','loading','port','customs','insurance','direct','discount','vat','penalty']), T=COST_TYPES[type];
      const method=pick(['qty','weight','value','percent','manual','lot','invoice']), amount=R(2,60)*100000, cl={type,desc:'Chi phí '+T.label.toLowerCase(),amount,method,params:{},capitalize:T.cap,sign:T.sign};
      if(method==='percent'){ let left=100; ls.forEach((l,j)=>{ const v=j===ls.length-1?left:Math.max(0,Math.min(left,R(10,Math.floor(100/ls.length)+25))); cl.params[l.lineNo]=v; left-=v; }); }
      if(method==='manual'){ let left=amount; ls.forEach((l,j)=>{ const v=j===ls.length-1?left:Math.min(left,Math.round(amount/ls.length*(.6+rnd()*.8))); cl.params[l.lineNo]=v; left-=v; }); }
      if(method==='lot'){ ls.forEach((l,j)=>{ cl.params[l.lineNo]=j===0||chance(.4); }); }
      cl.alloc=T.cap?computeAlloc(S,rc,cl):{}; lines.push(cl); } return lines; };
  for(let i=0;i<DAYS;i++){ const date=dayStr(D0,i);
    for(let k=R(0,2);k>0;k--){ const w=pick(WH), ids=wp[w].slice().sort(()=>rnd()-.5).slice(0,R(1,4)); lotN++;
      const lines=ids.map((pid,j)=>{ const c=convOf(pid), q=(c&&chance(.5)?c.f*R(2,25):R(40,600)); return {productId:pid,lot:'L'+date.slice(5).replace('-','')+'-'+pid.slice(1)+'-'+(lotN%10)+j,location:'Kệ '+String.fromCharCode(65+R(0,5))+R(1,4)+'-T'+R(1,3),qty:q,price:Math.round(base[pid]*(0.9+rnd()*.2)),mfgDate:dayStr(date,-R(5,60)),expDate:dayStr(date,R(120,540))}; });
      const data={date,warehouseId:w,supplierId:pick(S.suppliers).id,invoiceNo:'HD-'+date.slice(5).replace('-','')+'-'+lotN,invoiceDate:date,deliverer:pick(['Anh Sơn','Anh Dũng','Chị Lan','Anh Tài']),lines};
      if(chance(.1)&&i>3){ late.push(data); continue; }
      const {d,r}=post('receipts',data); if(r.ok&&chance(.4)){ post('costs',{date:dayStr(date,R(0,2)),receiptId:d.id,invoiceNo:'CP-'+d.no,lines:mkCost(d)}); } }
    retDue.filter(x=>x.day===i).forEach(x=>{ const g=[...outboundAllocGroups(x.id).values()].filter(y=>y.sold-y.ret>0); if(!g.length) return; const y=pick(g), o=S.docs.outbounds.find(z=>z.id===x.id); const q=Math.max(1,Math.floor((y.sold-y.ret)*(0.2+rnd()*.4)));
      post('returns',{date,warehouseId:o.warehouseId,outboundId:o.id,outboundNo:o.no,reason:pick(['Hàng lỗi bao bì','Khách đặt nhầm','Giao sai quy cách','Hàng cận date']),lines:[{productId:y.productId,lot:y.lot,qty:q}]}); });
    for(let k=R(1,3);k>0;k--){ const w=pick(WH), cand=wp[w].filter(pid=>availQty(pid,w)>12); if(!cand.length) continue; const ids=cand.sort(()=>rnd()-.5).slice(0,R(1,3));
      const lines=ids.map(pid=>({productId:pid,qty:qtyFor(pid,availQty(pid,w))})); const sales=chance(.88);
      const data={date,warehouseId:w,customerId:sales?pick(S.customers).id:'',outType:sales?'Sales':pick(['Internal','Other']),refNo:'HDB-'+date.slice(5).replace('-','')+'-'+k,lines};
      if(chance(.07)&&i>10){ lateOut.push(data); continue; }
      const {d,r}=post('outbounds',data); if(r.ok&&chance(.2)) retDue.push({id:d.id,day:Math.min(DAYS-1,i+R(1,4))}); }
    if(chance(.1)){ const w=pick(WH), cand=layersOf(pick(wp[w]),w).filter(L=>L.remaining>40); if(cand.length){ const L=pick(cand); post('disposals',{date,warehouseId:w,reason:pick(['Hàng hết hạn sử dụng','Hàng ẩm mốc','Hư hỏng khi vận chuyển','Kiểm kê hủy mẫu']),approver:'Đặng Văn Tâm',lines:[{productId:L.productId,lot:L.lot,qty:Math.max(1,Math.floor(L.remaining*(.03+rnd()*.08)))}]}); } }
    const adjDay={8:'inc',12:'dec',16:'relot',20:'redate',24:'qtyUp',28:'qtyDown',32:'price',36:'relot'}[i];
    if(adjDay){ let tries=0,L=null,w; while(!L&&tries++<30){ w=pick(WH); const c=layersOf(pick(wp[w]),w).filter(x=>x.remaining>30); if(c.length) L=pick(c); }
      if(L){ const base0={productId:L.productId,lot:L.lot}; let line; const q=Math.max(1,Math.floor(L.remaining*.1));
        if(adjDay==='inc') line=Object.assign({adj:'inc',lot:'ADJ-KK-'+i,qty:R(10,60),unitCost:Math.round(L.unitCost),receiptDate:date},{productId:L.productId});
        else if(adjDay==='dec') line=Object.assign({adj:'dec',qty:q},base0);
        else if(adjDay==='relot') line=Object.assign({adj:'relot',qty:q,newLot:L.lot+'-FIX'},base0);
        else if(adjDay==='redate') line=Object.assign({adj:'redate',qty:q,newDate:dayStr(L.receiptDate,-2)},base0);
        else if(adjDay==='qtyUp') line=Object.assign({adj:'qty',delta:R(2,9)},base0);
        else if(adjDay==='qtyDown') line=Object.assign({adj:'qty',delta:-Math.max(1,Math.floor(q/2))},base0);
        else line=Object.assign({adj:'price',newUnitCost:Math.round(L.unitCost*1.07)},base0);
        const d={date,warehouseId:w,reason:{inc:'Kiểm kê thừa',dec:'Kiểm kê thiếu',relot:'Nhập sai LOT',redate:'Nhập sai ngày nhập',qtyUp:'Đếm thiếu khi nhập',qtyDown:'Đếm dư khi nhập',price:'Điều chỉnh giá theo hóa đơn bổ sung'}[adjDay],lines:[line]};
        d.lines.forEach(l=>mapAdj(l,d)); post('adjustments',d); } } }
  // 3. Chứng từ đến muộn → buộc tính lại FIFO
  late.forEach(x=>{ x.note='Nhập bổ sung ngày quá khứ'; const r=post('receipts',x); if(r.r.ok) st.late++; });
  lateOut.forEach(x=>{ x.note='Xuất bổ sung ngày quá khứ'; const r=post('outbounds',x); if(r.r.ok) st.late++; });
  // 4. Chứng từ đang xử lý dở
  const mkDraft=(kind,data,to)=>{ const d=createDoc(S,kind,data,'Hệ thống'); st.docs++; if(to) changeStatus(S,kind,d,to,ctx); if(to==='APPROVED') changeStatus(S,kind,d,'APPROVED',ctx); return d; };
  const dd=dayStr(D0,DAYS);
  mkDraft('receipts',{date:dd,warehouseId:'W1',supplierId:'S4',invoiceNo:'HD-NHAP-01',lines:[{productId:'P5',lot:'DR-0101',location:'Kệ DR-01',qty:480,price:9100}]},null);
  mkDraft('outbounds',{date:dd,warehouseId:'W1',customerId:'C4',outType:'Sales',lines:[{productId:'P1',qty:60}]},null);
  mkDraft('disposals',{date:dd,warehouseId:'W1',reason:'Chờ kiểm tra',lines:[{productId:'P2',lot:'A002',qty:3}]},null);
  mkDraft('receipts',{date:dd,warehouseId:'W3',supplierId:'S5',invoiceNo:'HD-CHO-02',lines:[{productId:'P6',lot:'SUB-0202',location:'Kệ SB-01',qty:600,price:3700}]},'SUBMITTED');
  mkDraft('outbounds',{date:dd,warehouseId:'W2',customerId:'C5',outType:'Sales',lines:[{productId:'P1',qty:30}]},'SUBMITTED');
  mkDraft('receipts',{date:dd,warehouseId:'W4',supplierId:'S8',invoiceNo:'HD-DUYET-03',lines:[{productId:'P13',lot:'APR-0303',location:'Kệ AP-01',qty:200,price:182000}]},'APPROVED');
  S.recalcLogs.sort((a,b)=>a.ts<b.ts?1:-1); S.audit=[]; aud('Khởi tạo','—','','Bộ dữ liệu kiểm thử lớn','Nạp dữ liệu kiểm thử: '+st.ok+' chứng từ đã ghi sổ');
  ensureLocations(S); S.bigStats=st; const out=S; S=sv||S0; return out;
}
module.exports={seed,seedBig};
