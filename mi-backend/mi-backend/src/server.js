'use strict';
/* REST API cho Management Inventory. Chỉ cần Node >= 18; Supabase dùng thêm gói pg. */
require('./env').loadEnv();
const http=require('http'), fs=require('fs'), path=require('path');
const E=require('./engine'), D=require('./domain'), Store=require('./store'), A=require('./auth');
const {KIND_INFO}=E;

class HttpError extends Error{ constructor(status,msg,extra){ super(msg); this.status=status; this.extra=extra||{}; } }
const bad=(m,x)=>new HttpError(400,m,x), forbid=m=>new HttpError(403,m||'Không đủ quyền.'), notFound=m=>new HttpError(404,m||'Không tìm thấy.');
const STATUS_VI={DRAFT:'Nháp',SUBMITTED:'Chờ duyệt',APPROVED:'Đã duyệt',POSTED:'Đã ghi sổ',CANCELLED:'Đã hủy'};
const OUT_TYPES={Sales:'Bán hàng',Internal:'Xuất nội bộ',Other:'Xuất khác',Custom:'Tự tạo lý do'};
const slug=s=>String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/gi,'d').toLowerCase().replace(/[^a-z0-9]+/g,'');
const USERNAMES={U1:'admin',U2:'thukho',U3:'ketoan',U4:'thumua',U5:'kinhdoanh',U6:'quanly',U7:'kiemtoan',U8:'xem'};

function createApp(opts){
  opts=opts||{};
  const dir=path.resolve(opts.dir||process.env.MI_DATA_DIR||path.join(__dirname,'..','data'));
  const store=opts.store||new Store(dir);
  const state=opts.store?'preloaded':store.load({sample:opts.sample||process.env.MI_SAMPLE||'basic'});
  if(!store.S) throw new Error('Store chưa được nạp dữ liệu.');
  const secret=A.loadSecret(dir); const TTL=+(process.env.MI_TOKEN_TTL||28800);
  const bootstrap=bootstrapUsers();
  const S=()=>store.S;

  function bootstrapUsers(){
    const out=[]; const users=store.S.users;
    users.forEach(u=>{ if(!u.username) u.username=USERNAMES[u.id]||slug(u.name)||u.id.toLowerCase(); });
    if(users.length&&!users.some(u=>u.passHash)){
      const admin=users.find(u=>D.can(store.S,u,'settings'))||users[0];
      const pw=process.env.MI_ADMIN_PASSWORD||require('crypto').randomBytes(6).toString('base64url');
      admin.passHash=A.hashPassword(pw); out.push({username:admin.username,password:pw,generated:!process.env.MI_ADMIN_PASSWORD});
    }
    if(!users.length){ const pw=process.env.MI_ADMIN_PASSWORD||require('crypto').randomBytes(6).toString('base64url');
      users.push({id:'U1',name:'Quản trị viên',username:'admin',role:'Quản trị viên',status:'Active',passHash:A.hashPassword(pw)}); out.push({username:'admin',password:pw,generated:!process.env.MI_ADMIN_PASSWORD}); }
    store.touch(); return out;
  }

  /* ---------- tiện ích ---------- */
  const aud=(u,action,doc,o,n,reason)=>E.pushAudit(S(),{user:u.name,role:u.role,action,doc:doc||'',oldValue:o==null?'':String(o),newValue:n==null?'':String(n),reason:reason||'',session:'api'});
  const need=(u,perm)=>{ if(!D.can(S(),u,perm)) throw forbid('Tài khoản "'+u.name+'" không có quyền: '+(D.PERMS[perm]||perm)+'.'); };
  const kindOf=k=>{ if(!KIND_INFO[k]) throw notFound('Loại chứng từ không hợp lệ: '+k); return k; };
  const pub=u=>({id:u.id,username:u.username,name:u.name,title:u.title||'',role:u.role,status:u.status,hasPassword:!!u.passHash});
  const num=(v,d)=>{ const n=+v; return Number.isFinite(n)?n:d; };
  const page=(arr,q)=>{ const limit=Math.min(num(q.limit,500),5000), offset=Math.max(num(q.offset,0),0); return {total:arr.length,limit,offset,items:arr.slice(offset,offset+limit)}; };
  const prodOf=id=>S().products.find(p=>p.id===id)||{}, whOf=id=>S().warehouses.find(w=>w.id===id)||{};
  const docView=(kind,d)=>{ const v=JSON.parse(JSON.stringify(d)); v.kind=kind; v.statusLabel=STATUS_VI[d.status]; if(kind==='outbounds') v.outLabel=d.outType==='Custom'?(d.outReason||'Lý do tự tạo'):(OUT_TYPES[d.outType]||d.outType); return v; };
  const sumQty=d=>(d.lines||[]).reduce((s,l)=>s+(+l.qty||0),0);
  const brief=(kind,d)=>({id:d.id,no:d.no,kind,date:d.date,status:d.status,statusLabel:STATUS_VI[d.status],warehouseId:d.warehouseId||null,supplierId:d.supplierId||null,customerId:d.customerId||null,lines:(d.lines||[]).length,qty:kind==='costs'?null:sumQty(d),createdBy:d.createdBy,createdAt:d.createdAt});
  const allocView=a=>Object.assign({},a,{productName:prodOf(a.productId).name,srcLabel:({IN:'Phiếu nhập',OPEN:'Tồn đầu kỳ',ADJ_IN:'Điều chỉnh tăng',RELOT:'Chuyển LOT'}[a.srcKind]||'Nguồn')+' '+(a.srcNo||'')});

  /* ---------- quản lý trạng thái chứng từ ---------- */
  function authorizeTransition(u,kind,d,to){
    const st=d.status, cr=D.can(S(),u,D.CREATE_PERM[kind]), ap=D.can(S(),u,'approve'), po=D.can(S(),u,'post'), rv=D.can(S(),u,'reverse'), needAp=S().settings.requireApproval;
    const ok={'DRAFT>SUBMITTED':cr,'DRAFT>POSTED':!needAp&&po,'SUBMITTED>APPROVED':ap,'SUBMITTED>DRAFT':ap||cr,'APPROVED>POSTED':po,'APPROVED>DRAFT':ap||cr,'POSTED>CANCELLED':rv}[st+'>'+to];
    if(ok===undefined) throw bad('Không thể chuyển từ "'+STATUS_VI[st]+'" sang "'+STATUS_VI[to]+'".');
    if(!ok) throw forbid(st==='DRAFT'&&to==='POSTED'&&needAp?'Hệ thống đang bắt buộc phê duyệt trước khi ghi sổ.':'Bạn không có quyền thực hiện bước này.');
  }
  function runStatus(u,kind,d,to,body){
    const ctx={user:u.name,reason:body.reason||'',confirmed:!!body.confirmed};
    if(to==='CANCELLED'&&!String(ctx.reason).trim()) throw bad('Cần nhập lý do khi đảo chứng từ.');
    const steps=to==='APPROVEPOST'?(()=>{ if(!(D.can(S(),u,'approve')&&D.can(S(),u,'post'))) throw forbid('Cần cả quyền Phê duyệt và Ghi sổ.'); return d.status==='DRAFT'?['SUBMITTED','APPROVED','POSTED']:d.status==='SUBMITTED'?['APPROVED','POSTED']:d.status==='APPROVED'?['POSTED']:[]; })():[to];
    if(!steps.length) throw bad('Không thể duyệt và ghi sổ ở trạng thái "'+STATUS_VI[d.status]+'".');
    let last=null;
    for(const step of steps){
      if(to!=='APPROVEPOST') authorizeTransition(u,kind,d,step);
      else if(step==='SUBMITTED'&&!D.can(S(),u,D.CREATE_PERM[kind])&&!D.can(S(),u,'approve')) throw forbid();
      const old=d.status; const r=E.changeStatus(S(),kind,d,step,ctx);
      if(r.needConfirm) throw new HttpError(409,r.messages[0],{needConfirm:true,messages:r.messages});
      if(!r.ok) throw new HttpError(422,r.messages[0],{messages:r.messages});
      aud(u,{SUBMITTED:'Gửi duyệt',APPROVED:'Phê duyệt',DRAFT:'Trả về nháp',POSTED:'Ghi sổ',CANCELLED:'Đảo chứng từ'}[step],d.no,STATUS_VI[old],STATUS_VI[step],ctx.reason); last=r;
    }
    store.touch(); return last;
  }

  /* ---------- báo cáo ---------- */
  function stockRows(q){
    const rows=[]; const by=new Map();
    E.allLayers(S()).forEach(L=>{ const k=L.productId+'|'+L.warehouseId; if(!by.has(k)) by.set(k,[]); by.get(k).push(L); });
    by.forEach((ls,k)=>{ const p=prodOf(ls[0].productId), w=whOf(ls[0].warehouseId); const qty=ls.reduce((s,L)=>s+L.remaining,0), val=ls.reduce((s,L)=>s+L.remainingValue,0);
      rows.push({productId:p.id,productCode:p.code,productName:p.name,category:p.category,unit:p.unit,warehouseId:w.id,warehouseCode:w.code,qty,value:Math.round(val),avgCost:qty?Math.round(val/qty):0,openLots:ls.filter(L=>L.remaining>0).length,minStock:p.minStock||0,low:(+p.minStock||0)>0&&qty<=(+p.minStock||0)}); });
    const s=String(q.q||'').toLowerCase();
    return rows.filter(r=>(!q.wh||r.warehouseId===q.wh)&&(!q.cat||r.category===q.cat)&&(!s||(r.productCode+' '+r.productName).toLowerCase().includes(s))&&(q.zero==='1'||r.qty>0)).sort((a,b)=>a.productCode<b.productCode?-1:a.productCode>b.productCode?1:a.warehouseCode<b.warehouseCode?-1:1);
  }
  function layerRows(q){
    const s=String(q.q||'').toLowerCase(), lot=String(q.lot||'').toLowerCase(), loc=String(q.loc||'').toLowerCase();
    return E.allLayers(S()).filter(L=>(!q.wh||L.warehouseId===q.wh)&&(!q.pid||L.productId===q.pid)&&(!q.st||L.status===q.st)&&(!lot||String(L.lot).toLowerCase().includes(lot))&&(!loc||String(L.location||'').toLowerCase().includes(loc))&&(!s||(prodOf(L.productId).code+' '+prodOf(L.productId).name).toLowerCase().includes(s)))
      .sort((a,b)=>a.productId===b.productId&&a.warehouseId===b.warehouseId?D.cmpL(a,b):(a.productId+a.warehouseId)<(b.productId+b.warehouseId)?-1:1)
      .map(L=>Object.assign({},L,{productCode:prodOf(L.productId).code,productName:prodOf(L.productId).name,warehouseCode:whOf(L.warehouseId).code}));
  }
  function locationStock(q){
    const ls=E.allLayers(S()).filter(L=>L.remaining>0&&(!q.wh||L.warehouseId===q.wh)&&(!q.pid||L.productId===q.pid));
    const g=new Map(), key=(w,c)=>w+'|'+c;
    if(!q.pid) (S().locations||[]).forEach(l=>{ if(q.wh&&l.warehouseId!==q.wh) return; if(l.status!=='Active'&&!ls.some(L=>L.warehouseId===l.warehouseId&&L.location===l.code)) return; g.set(key(l.warehouseId,l.code),{warehouseId:l.warehouseId,warehouseCode:whOf(l.warehouseId).code,location:l.code,name:l.name,zone:l.zone||'',items:[]}); });
    ls.forEach(L=>{ const c=String(L.location||'').trim(), k=key(L.warehouseId,c); if(!g.has(k)) g.set(k,{warehouseId:L.warehouseId,warehouseCode:whOf(L.warehouseId).code,location:c,name:c||'Chưa gán vị trí',zone:'',items:[]});
      g.get(k).items.push({layerId:L.id,productId:L.productId,productCode:prodOf(L.productId).code,productName:prodOf(L.productId).name,unit:prodOf(L.productId).unit,lot:L.lot,receiptDate:L.receiptDate,source:L.docNo,remaining:L.remaining,value:Math.round(L.remainingValue)}); });
    const out=[...g.values()].map(x=>Object.assign(x,{empty:!x.items.length,skus:new Set(x.items.map(i=>i.productId)).size,lots:x.items.length,value:x.items.reduce((s,i)=>s+i.value,0)}));
    const s=String(q.q||'').toLowerCase(); const f=out.filter(x=>!s||(x.location+' '+x.name+' '+x.zone).toLowerCase().includes(s)||x.items.some(i=>(i.productCode+' '+i.productName+' '+i.lot).toLowerCase().includes(s)));
    return f.sort((a,b)=>a.warehouseId===b.warehouseId?(a.location===''?1:b.location===''?-1:a.location<b.location?-1:a.location>b.location?1:0):a.warehouseId<b.warehouseId?-1:1);
  }
  function ledgerRows(q){
    const s=String(q.q||'').toLowerCase(), lot=String(q.lot||'').toLowerCase();
    return E.allLedger(S()).filter(x=>(!q.from||x.date>=q.from)&&(!q.to||x.date<=q.to)&&(!q.wh||x.warehouseId===q.wh)&&(!q.pid||x.productId===q.pid)&&(!q.type||x.type===q.type)&&(!lot||String(x.lot).toLowerCase().includes(lot))&&(!s||(x.docNo+' '+prodOf(x.productId).code+' '+prodOf(x.productId).name).toLowerCase().includes(s)))
      .sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:(a.order||0)-(b.order||0));
  }
  function cogsRows(q){
    return E.allAllocs(S()).filter(a=>(!q.from||a.date>=q.from)&&(!q.to||a.date<=q.to)&&(!q.wh||a.warehouseId===q.wh)&&(!q.pid||a.productId===q.pid)).map(a=>{ const r=allocView(a); r.netCost=Math.round(a.totalCost-a.returnedQty*a.unitCost); return r; });
  }

  /* ---------- bảng định tuyến ---------- */
  const routes=[];
  const route=(method,pattern,opt,fn)=>{ const keys=[]; const re=new RegExp('^'+pattern.replace(/:([a-zA-Z]+)/g,(_,k)=>{ keys.push(k); return '([^/]+)'; })+'/?$'); routes.push({method,re,keys,public:!!opt.public,fn}); };

  route('GET','/api/health',{public:true},()=>({ok:true,time:new Date().toISOString(),pairs:Object.keys(S().derived).length}));
  route('POST','/api/login',{public:true},({body})=>{
    const u=S().users.find(x=>x.username===String(body.username||'').trim().toLowerCase()||x.id===body.username);
    if(!u||u.status!=='Active'||!A.verifyPassword(body.password,u.passHash)) throw new HttpError(401,'Sai tên đăng nhập hoặc mật khẩu.');
    aud(u,'Đăng nhập','','','api');
    return {token:A.sign(secret,{uid:u.id},TTL),expiresIn:TTL,user:pub(u),permissions:(D.roleOf(S(),u)||{perms:[]}).perms};
  });
  route('GET','/api/me',{},({user})=>({user:pub(user),permissions:(D.roleOf(S(),user)||{perms:[]}).perms}));
  route('GET','/api/meta',{},()=>({units:S().units,categories:S().categories,kinds:KIND_INFO,costTypes:E.COST_TYPES,allocMethods:E.ALLOC_METHODS,outTypes:OUT_TYPES,statuses:STATUS_VI,permissions:D.PERMS,settings:S().settings}));

  // Danh mục
  route('GET','/api/master/:ent',{},({params,query})=>{ const M=D.MASTER[params.ent]; if(!M) throw notFound(); const s=String(query.q||'').toLowerCase();
    return S()[M.list].filter(x=>(!query.status||x.status===query.status)&&(!query.wh||x.warehouseId===query.wh)&&(!s||JSON.stringify(x).toLowerCase().includes(s))); });
  route('POST','/api/master/:ent',{},({params,body,user})=>{ need(user,'master'); const M=D.MASTER[params.ent]; if(!M) throw notFound();
    const errs=D.validateMaster(S(),params.ent,body,null); if(errs.length) throw new HttpError(422,errs[0],{messages:errs});
    const o=D.saveMaster(S(),params.ent,body,null,user.name); aud(user,'Tạo '+M.label.toLowerCase(),o.code,'',o.name); store.touch(); return {status:201,body:o}; });
  route('PUT','/api/master/:ent/:id',{},({params,body,user})=>{ need(user,'master'); const M=D.MASTER[params.ent]; if(!M) throw notFound();
    const cur=S()[M.list].find(x=>x.id===params.id); if(!cur) throw notFound(); const merged=Object.assign({},cur,body);
    const errs=D.validateMaster(S(),params.ent,merged,params.id); if(errs.length) throw new HttpError(422,errs[0],{messages:errs});
    const before=JSON.stringify(cur).slice(0,120); const o=D.saveMaster(S(),params.ent,merged,params.id,user.name); aud(user,'Sửa '+M.label.toLowerCase(),o.code,before,'cập nhật'); store.touch(); return o; });
  route('DELETE','/api/master/:ent/:id',{},({params,user})=>{ need(user,'master'); const M=D.MASTER[params.ent]; if(!M) throw notFound();
    const r=D.deleteMaster(S(),params.ent,params.id); if(!r.ok) throw new HttpError(r.status,r.error); aud(user,'Xóa '+M.label.toLowerCase(),r.item.code,r.item.name,''); store.touch(); return {ok:true}; });

  // Chứng từ
  route('GET','/api/docs/:kind',{},({params,query})=>{ const kind=kindOf(params.kind), s=String(query.q||'').toLowerCase();
    const rows=S().docs[kind].filter(d=>(!query.status||d.status===query.status)&&(!query.wh||d.warehouseId===query.wh)&&(!query.from||d.date>=query.from)&&(!query.to||d.date<=query.to)&&(!s||(d.no+' '+JSON.stringify(d.lines||[])).toLowerCase().includes(s)))
      .sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:b.seq-a.seq).map(d=>brief(kind,d)); return page(rows,query); });
  route('POST','/api/docs/outbounds/preview',{},({body,user})=>{ need(user,'create_outbound'); const dr=JSON.parse(JSON.stringify(body)); dr.no=dr.no||'XK-MỚI'; D.normalizeDoc(S(),'outbounds',dr);
    const bad0=!S().warehouses.find(w=>w.id===dr.warehouseId)||!dr.lines.length||dr.lines.some(l=>!(+l.qty>0)||!S().products.find(p=>p.id===l.productId)); if(bad0) throw bad('Cần chọn kho, sản phẩm và số lượng > 0.');
    const r=E.simulatePost(S(),'outbounds',dr); const totalCost=r.allocs.reduce((s,a)=>s+a.totalCost,0);
    return {enough:!r.errors.length,errors:r.errors,totalCost,allocations:r.allocs.map(allocView)}; });
  route('GET','/api/docs/:kind/:id',{},({params})=>{ const kind=kindOf(params.kind); const d=S().docs[kind].find(x=>x.id===params.id||x.no===params.id); if(!d) throw notFound('Không tìm thấy chứng từ.');
    const v=docView(kind,d); if(kind==='outbounds') v.allocations=E.allAllocs(S()).filter(a=>a.outboundId===d.id).map(allocView); v.ledger=E.allLedger(S()).filter(x=>x.docId===d.id); return v; });
  route('POST','/api/docs/:kind',{},({params,body,user})=>{ const kind=kindOf(params.kind); need(user,D.CREATE_PERM[kind]);
    const data=JSON.parse(JSON.stringify(body)); delete data.status; delete data.id; delete data.history; D.normalizeDoc(S(),kind,data);
    if(!data.date) throw bad('Thiếu ngày chứng từ.'); const no=(data.no||'').trim(); if(no&&S().docs[kind].some(x=>x.no===no)) throw new HttpError(409,'Số chứng từ '+no+' đã tồn tại.');
    const nd=E.createDoc(S(),kind,data,user.name); aud(user,'Tạo chứng từ',nd.no,'',D.summ(kind,nd)); store.touch(); return {status:201,body:docView(kind,nd)}; });
  route('PUT','/api/docs/:kind/:id',{},({params,body,user})=>{ const kind=kindOf(params.kind); need(user,D.CREATE_PERM[kind]);
    const t=S().docs[kind].find(x=>x.id===params.id); if(!t) throw notFound(); if(t.status!=='DRAFT') throw new HttpError(409,'Chỉ sửa được chứng từ ở trạng thái Nháp.');
    const data=JSON.parse(JSON.stringify(body)); D.normalizeDoc(S(),kind,data); if(!data.date) throw bad('Thiếu ngày chứng từ.');
    const keep={id:t.id,no:t.no,seq:t.seq,status:t.status,createdBy:t.createdBy,createdAt:t.createdAt,history:t.history}; const old=D.summ(kind,t);
    Object.assign(t,data,keep); t.lines.forEach((l,i)=>l.lineNo=i+1); aud(user,'Sửa chứng từ',t.no,old,D.summ(kind,t)); store.touch(); return docView(kind,t); });
  route('DELETE','/api/docs/:kind/:id',{},({params,user})=>{ const kind=kindOf(params.kind); need(user,D.CREATE_PERM[kind]);
    const t=S().docs[kind].find(x=>x.id===params.id); if(!t) throw notFound(); if(t.status!=='DRAFT') throw new HttpError(409,'Chỉ xóa được chứng từ nháp.');
    S().docs[kind]=S().docs[kind].filter(x=>x.id!==t.id); aud(user,'Xóa nháp',t.no,D.summ(kind,t),''); store.touch(); return {ok:true}; });
  route('POST','/api/docs/:kind/:id/status',{},({params,body,user})=>{ const kind=kindOf(params.kind); const d=S().docs[kind].find(x=>x.id===params.id); if(!d) throw notFound();
    const to=String(body.to||'').toUpperCase(); if(!['SUBMITTED','APPROVED','DRAFT','POSTED','CANCELLED','APPROVEPOST'].includes(to)) throw bad('"to" phải là SUBMITTED, APPROVED, DRAFT, POSTED, CANCELLED hoặc APPROVEPOST.');
    const r=runStatus(user,kind,d,to,body); return {doc:docView(kind,d),recalculated:(r&&r.logs||[]).length,warnings:(r&&r.messages)||[]}; });

  // Báo cáo
  route('GET','/api/stock',{},({query})=>stockRows(query));
  route('GET','/api/layers',{},({query})=>page(layerRows(query),query));
  route('GET','/api/stock-by-location',{},({query})=>locationStock(query));
  route('GET','/api/ledger',{},({query})=>page(ledgerRows(query),query));
  route('GET','/api/reports/cogs',{},({query})=>{ const rows=cogsRows(query); return {totalCost:rows.reduce((s,r)=>s+r.netCost,0),items:page(rows,query)}; });
  route('GET','/api/integrity',{},()=>{ const c=E.checkIntegrity(S()); return {ok:c.every(x=>x.ok),checks:c}; });
  route('POST','/api/recalc',{},({body,user})=>{ need(user,'settings'); let pairs=E.allPairs(S()).filter(([p,w])=>(!body.productId||p===body.productId)&&(!body.warehouseId||w===body.warehouseId));
    const r=E.recalcPairs(S(),pairs,{user:user.name}); aud(user,'Tính lại FIFO','',pairs.length+' cặp','','api'); store.touch(); return {pairs:pairs.length,changes:r}; });
  route('GET','/api/dashboard',{},({query})=>{ const rows=stockRows({wh:query.wh}); const month=new Date().toISOString().slice(0,7);
    const pending={}; Object.keys(S().docs).forEach(k=>S().docs[k].forEach(d=>{ if(['DRAFT','SUBMITTED','APPROVED'].includes(d.status)) pending[d.status]=(pending[d.status]||0)+1; }));
    return {stockValue:rows.reduce((s,r)=>s+r.value,0),skus:rows.length,openLots:rows.reduce((s,r)=>s+r.openLots,0),lowStock:rows.filter(r=>r.low).length,pendingDocs:pending,
      cogsThisMonth:cogsRows({from:month+'-01',to:month+'-31',wh:query.wh}).reduce((s,r)=>s+r.netCost,0),unassignedLots:E.allLayers(S()).filter(L=>L.remaining>0&&!String(L.location||'').trim()).length}; });

  // Quản trị
  route('GET','/api/settings',{},()=>S().settings);
  route('PUT','/api/settings',{},({body,user})=>{ need(user,'settings'); const ok=['backdatePolicy','requireApproval','requireLocation','agingDays','company'];
    Object.keys(body).forEach(k=>{ if(!ok.includes(k)) throw bad('Không có cấu hình "'+k+'".'); const old=S().settings[k]; let v=body[k]; if(k==='agingDays') v=Math.max(1,+v||90); if(k==='backdatePolicy'&&!['warn','block'].includes(v)) throw bad('backdatePolicy phải là warn hoặc block.');
      if(['requireApproval','requireLocation'].includes(k)) v=!!v; S().settings[k]=v; aud(user,'Đổi cấu hình',k,old,v); }); store.touch(); return S().settings; });
  route('GET','/api/users',{},({user})=>{ need(user,'settings'); return S().users.map(pub); });
  route('POST','/api/users',{},({body,user})=>{ need(user,'settings'); const username=slug(body.username||''); if(!username||!body.name||!body.role) throw bad('Cần username, name, role.');
    if(!(S().roles||{})[body.role]) throw bad('Vai trò không tồn tại.'); if(S().users.some(u=>u.username===username)) throw new HttpError(409,'Tên đăng nhập đã tồn tại.');
    if(!body.password||String(body.password).length<8) throw bad('Mật khẩu tối thiểu 8 ký tự.');
    const u={id:E.nextId(S(),'U'),username,name:body.name,title:body.title||'',role:body.role,status:'Active',passHash:A.hashPassword(body.password)}; S().users.push(u); aud(user,'Tạo người dùng',username,'',body.role); store.touch(); return {status:201,body:pub(u)}; });
  route('PUT','/api/users/:id',{},({params,body,user})=>{ need(user,'settings'); const u=S().users.find(x=>x.id===params.id); if(!u) throw notFound();
    const next=Object.assign({},u,{name:body.name!==undefined?body.name:u.name,title:body.title!==undefined?body.title:u.title,role:body.role||u.role,status:body.status||u.status});
    if(!(S().roles||{})[next.role]) throw bad('Vai trò không tồn tại.'); const test=S().users.map(x=>x.id===u.id?next:x);
    if(!test.some(x=>x.status==='Active'&&D.can(S(),x,'settings'))) throw new HttpError(409,'Phải còn ít nhất một người dùng đang hoạt động có quyền Cấu hình.');
    Object.assign(u,next); aud(user,'Sửa người dùng',u.username,'',u.role+'/'+u.status); store.touch(); return pub(u); });
  route('POST','/api/users/:id/password',{},({params,body,user})=>{ if(user.id!==params.id) need(user,'settings'); const u=S().users.find(x=>x.id===params.id); if(!u) throw notFound();
    if(user.id===params.id&&u.passHash&&!A.verifyPassword(body.oldPassword,u.passHash)&&!D.can(S(),user,'settings')) throw forbid('Mật khẩu hiện tại không đúng.');
    if(!body.newPassword||String(body.newPassword).length<8) throw bad('Mật khẩu tối thiểu 8 ký tự.'); u.passHash=A.hashPassword(body.newPassword); aud(user,'Đổi mật khẩu',u.username,'',''); store.touch(); return {ok:true}; });
  route('GET','/api/roles',{},({user})=>{ need(user,'settings'); return S().roles; });
  route('PUT','/api/roles/:name',{},({params,body,user})=>{ need(user,'settings'); const name=decodeURIComponent(params.name); const r=S().roles[name]; if(!r) throw notFound();
    const perms=(body.perms||[]).filter(p=>p==='*'||D.PERMS[p]); const test=Object.assign({},S().roles,{[name]:Object.assign({},r,{perms})});
    if(!S().users.some(u=>u.status==='Active'&&test[u.role]&&(test[u.role].perms.includes('*')||test[u.role].perms.includes('settings')))) throw new HttpError(409,'Phải còn ít nhất một người dùng đang hoạt động có quyền Cấu hình.');
    r.perms=perms; if(body.desc!==undefined) r.desc=body.desc; aud(user,'Đổi phân quyền',name,'',perms.join(',')); store.touch(); return r; });
  route('GET','/api/audit',{},({query,user})=>{ need(user,'audit'); const s=String(query.q||'').toLowerCase(); return page(S().audit.filter(a=>!s||JSON.stringify(a).toLowerCase().includes(s)),query); });
  route('GET','/api/recalc-logs',{},({query,user})=>{ need(user,'audit'); return page(S().recalcLogs,query); });
  /* ---------- đồng bộ toàn bộ trạng thái cho web ---------- */
  route('GET','/api/state',{},async({user})=>{
    if(store.dirty && store.flush) await store.flush();
    const out=JSON.parse(store.serialize());
    (out.users||[]).forEach(u=>{ delete u.passHash; });
    return {state:out,rev:store.rev==null?null:store.rev,user:pub(user)};
  });
  route('PUT','/api/state',{},async({body,user})=>{
    need(user,'settings');
    const next=body&&body.state;
    if(!next||next.ver!==3||!next.docs||!Array.isArray(next.users)) throw bad('Trạng thái không hợp lệ (cần ver=3, docs và users).');
    ['openings','receipts','costs','outbounds','returns','disposals','adjustments'].forEach(k=>{ if(!Array.isArray(next.docs[k])) throw bad('Thiếu danh sách chứng từ "'+k+'".'); });
    if(store.rev!=null&&body.rev!=null&&+body.rev!==+store.rev) throw new HttpError(409,'Dữ liệu đã thay đổi ở nơi khác. Hãy tải lại trước khi lưu.',{rev:store.rev,code:'STATE_CONFLICT'});
    const curUsers=Array.isArray(S().users)?S().users:[];
    const oldOf=u=>curUsers.find(x=>x.id===u.id)||curUsers.find(x=>x.username&&u.username&&x.username===u.username)||curUsers.find(x=>x.username&&!u.username&&x.username===slug(u.name));
    next.users=next.users.map(u=>{ const o=oldOf(u); if(!o) return u; if(!u.username&&o.username) u.username=o.username; if(!u.passHash&&o.passHash) u.passHash=o.passHash; return u; });
    if(!next.users.some(u=>u.status==='Active'&&D.can(next,u,'settings'))) throw new HttpError(409,'Phải còn ít nhất một người dùng đang hoạt động có quyền Cấu hình.');
    delete next.derived;
    store.S=next; store.migrate(); E.rebuildAll(store.S); store.dirty=true;
    await store.flush();
    return {ok:true,rev:store.rev==null?null:store.rev};
  });
  route('GET','/api/admin/export',{},({user})=>{ need(user,'settings'); return JSON.parse(store.serialize()); });
  route('POST','/api/admin/restore',{},async({body,user})=>{ need(user,'settings'); try{ await store.restore(body); }catch(e){ throw bad(e.message); } return {ok:true,restoredBy:user.name}; });
  route('POST','/api/admin/backup',{},async({user})=>{ need(user,'settings'); return {file:await store.backup('thu-cong')}; });
  route('POST','/api/admin/reset',{},async({body,user})=>{ need(user,'settings'); if(body.confirm!=='XOA-TOAN-BO') throw bad('Gửi {"confirm":"XOA-TOAN-BO"} để xác nhận.'); await store.backup('truoc-khi-xoa');
    const sample=body.sample||'none'; const keep=S().users.filter(u=>u.passHash).map(u=>Object.assign({},u)); const n=E.emptyState(); if(sample!=='none'){ require('./seed').seed(n); if(sample==='big') Object.assign(n,require('./seed').seedBig(n)); }
    n.ver=3; n.users=keep.length?keep:n.users; store.S=n; store.migrate(); E.rebuildAll(n); aud(user,'Xóa dữ liệu','','','reset '+sample); await store.flush(); return {ok:true,sample}; });

  /* ---------- HTTP ---------- */
  const CORS=process.env.MI_CORS_ORIGIN||'*', SYNC_KEY=process.env.MI_SYNC_KEY||'';
  const syncOk=req=>{ if(!SYNC_KEY) return false; const given=String(req.headers['x-mi-sync-key']||''); if(!given||given.length!==SYNC_KEY.length) return false;
    try{ return require('crypto').timingSafeEqual(Buffer.from(given),Buffer.from(SYNC_KEY)); }catch(e){ return false; } };
  const syncUser=()=>({id:'SYNC',name:'Ứng dụng web',role:Object.keys(S().roles||{}).find(k=>(S().roles[k].perms||[]).includes('*'))||'Quản trị viên',status:'Active'});
  const server=http.createServer((req,res)=>{
    const h={'Access-Control-Allow-Origin':CORS,'Access-Control-Allow-Headers':'Authorization, Content-Type, X-MI-Sync-Key','Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS','Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'};
    const send=(code,obj)=>{ res.writeHead(code,h); res.end(JSON.stringify(obj)); };
    if(req.method==='OPTIONS'){ res.writeHead(204,h); return res.end(); }
    const url=new URL(req.url,'http://x'); const query=Object.fromEntries(url.searchParams);
    if(req.method==='GET'&&(url.pathname==='/'||url.pathname==='/index.html')){
      const file=process.env.MI_WEB_FILE||path.join(__dirname,'..','..','..','MANAGEMENT INVENTORY - ERP quản lý tồn kho FIFO.html');
      return fs.readFile(file,(e,b)=>{ if(e) return send(404,{error:'Không tìm thấy bản web. Đặt MI_WEB_FILE trỏ tới file HTML.'});
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}); res.end(b); });
    }
    let raw=''; req.on('data',c=>{ raw+=c; if(raw.length>20e6){ req.destroy(); } });
    req.on('end',async()=>{
      try{
        if(!url.pathname.startsWith('/api/')) return send(404,{error:'Không tìm thấy.'});
        let body={}; if(raw){ try{ body=JSON.parse(raw); }catch(e){ throw bad('Nội dung JSON không hợp lệ.'); } }
        let hit=null, params={}; for(const r of routes){ if(r.method!==req.method) continue; const m=r.re.exec(url.pathname); if(m){ hit=r; r.keys.forEach((k,i)=>params[k]=decodeURIComponent(m[i+1])); break; } }
        if(!hit){ if(routes.some(r=>r.re.test(url.pathname))) throw new HttpError(405,'Phương thức không được hỗ trợ.'); throw notFound('Không có API '+req.method+' '+url.pathname); }
        let user=null; if(!hit.public){
          if(url.pathname==='/api/state'&&syncOk(req)) user=syncUser();
          else { const tk=(req.headers.authorization||'').replace(/^Bearer\s+/i,''); const p=A.verify(secret,tk); user=p&&S().users.find(u=>u.id===p.uid&&u.status==='Active'); }
          if(!user) throw new HttpError(401,'Cần đăng nhập (Authorization: Bearer <token>).'); }
        const out=await hit.fn({params,query,body,user});
        if(out&&out.status&&out.body!==undefined) send(out.status,out.body); else send(200,out===undefined?{ok:true}:out);
      }catch(e){
        if(e instanceof HttpError) return send(e.status,Object.assign({error:e.message},e.extra));
        console.error(e); send(500,{error:'Lỗi hệ thống: '+e.message});
      }
    });
  });
  const stop=async()=>{
    let err=null;
    try{ await store.flush(); }catch(e){ err=e; }
    if(store.close){ try{ await store.close(); }catch(e){ err=err||e; } }
    await new Promise(r=>server.close(r));
    if(err) throw err;
  };
  return {server,store,stop,bootstrap,state};
}

async function createAppSupabase(opts){
  opts=opts||{};
  const conn=process.env.DATABASE_URL;
  if(!conn) throw new Error('Thiếu DATABASE_URL (chuỗi kết nối PostgreSQL/Supabase).');
  const {PgStore,createPool}=require('./pgstore');
  const pool=createPool(conn); const store=new PgStore(pool);
  try{ await store.load({sample:opts.sample||process.env.MI_SAMPLE||'basic'}); }
  catch(e){ await pool.end().catch(()=>{}); throw e; }
  return createApp(Object.assign({},opts,{store}));
}

module.exports={createApp,createAppSupabase};

if(require.main===module){
  const port=+(process.env.PORT||3000);
  const run=async()=>{
    const app=process.env.DATABASE_URL?await createAppSupabase():createApp();
    app.server.listen(port,'0.0.0.0',()=>{ console.log('Management Inventory API chạy tại http://0.0.0.0:'+port+'  (dữ liệu: '+app.store.dir+')');
      app.bootstrap.forEach(b=>console.log('Tài khoản quản trị: '+b.username+' / '+b.password+(b.generated?'  (mật khẩu ngẫu nhiên, chỉ hiện một lần, hãy đổi sau khi đăng nhập)':''))); });
    const bye=()=>app.stop().then(()=>process.exit(0)).catch(e=>{ console.error('Lỗi khi dừng:',e.message); process.exit(1); });
    process.on('SIGINT',bye); process.on('SIGTERM',bye);
  };
  run().catch(e=>{ console.error('Không khởi động được:',e.message); process.exit(1); });
}
