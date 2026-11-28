'use strict';
/* Quy tắc nghiệp vụ ngoài bộ máy FIFO: phân quyền, migrate dữ liệu, danh mục, chuẩn hóa chứng từ.
   Các khối PERMS, DEFAULT_ROLES, ensure* được lấy nguyên từ bản web để hai bên cùng một luật. */
const E=require('./engine');
const {computeAlloc,costTarget,COST_TYPES}=E;
const PERMS={master:'Danh mục',create_receipt:'Tạo phiếu nhập',create_cost:'Tạo chi phí thu mua',create_outbound:'Tạo phiếu xuất',create_return:'Tạo hoàn hàng',create_disposal:'Tạo hủy hàng',create_adjust:'Tạo điều chỉnh tồn',create_opening:'Tạo tồn đầu kỳ',approve:'Phê duyệt',post:'Ghi sổ',reverse:'Đảo chứng từ',import:'Tải lên Excel',audit:'Xem Nhật ký thay đổi',settings:'Cấu hình & người dùng'};
const DEFAULT_ROLES={
  'Quản trị viên':{perms:['*'],desc:'Toàn quyền'},
  'Thủ kho':{perms:['master','create_receipt','create_outbound','create_return','create_disposal','create_adjust','create_opening','import'],desc:'Tạo chứng từ kho'},
  'Kế toán':{perms:['post','reverse'],desc:'Ghi sổ, đảo chứng từ, xem giá vốn'},
  'Thu mua':{perms:['create_receipt','create_cost','import'],desc:'Tạo nhập kho, chi phí thu mua'},
  'Kinh doanh':{perms:['create_outbound','create_return','import'],desc:'Tạo phiếu xuất, hoàn hàng'},
  'Quản lý':{perms:['approve'],desc:'Phê duyệt chứng từ'},
  'Kiểm toán':{perms:['audit'],desc:'Xem dữ liệu và Nhật ký thay đổi'},
  'Chỉ xem':{perms:[],desc:'Chỉ đọc'}
};
const CREATE_PERM={receipts:'create_receipt',costs:'create_cost',outbounds:'create_outbound',returns:'create_return',disposals:'create_disposal',adjustments:'create_adjust',openings:'create_opening'};
function ensureLocations(x){ if(!x.locations) x.locations=[]; if(x.settings&&x.settings.requireLocation===undefined) x.settings.requireLocation=true; const have=new Set(x.locations.map(l=>l.warehouseId+'|'+String(l.code).toLowerCase()));
  ['receipts','openings'].forEach(k=>((x.docs&&x.docs[k])||[]).forEach(d=>(d.lines||[]).forEach(l=>{ const c=String(l.location||'').trim(); if(!c||!d.warehouseId) return; const key=d.warehouseId+'|'+c.toLowerCase(); if(have.has(key)) return; have.add(key); x.locations.push({id:'LOC'+(x.locations.length+1)+'-'+uid(),code:c,name:c,warehouseId:d.warehouseId,zone:'',status:'Active',createdBy:'Hệ thống'}); })));
  const z=c=>{ const m=/^(Kệ|Khu)\s*([A-Za-z]+)/i.exec(c); return m?'Khu '+m[2].toUpperCase():''; }; x.locations.forEach(l=>{ if(l.zone==null) l.zone=''; if(!l.zone&&z(l.code)) l.zone=z(l.code); }); }
function ensureProducts(x){
  (x.products||[]).forEach(p=>{
    if(p.weightKg===undefined){ p.weightKg=p.conversion!==undefined?p.conversion:''; } delete p.conversion;
    if(p.weightVal===undefined){ p.weightVal=p.weightKg; p.weightUnit='Kg'; }
    if(p.altUnit===undefined){ const m={SP001:['Bao',50,'Kg'],SP002:['Bao',50,'Kg'],SP003:['Thùng',4,'Can']}[p.code];
      if(m&&p.unit===m[2]){ p.altUnit=m[0]; p.altFactor=m[1]; } else { p.altUnit=''; p.altFactor=''; } }
  });
  ['Bao','Thùng','Kg','Can'].forEach(u=>{ if(x.units&&!x.units.includes(u)) x.units.push(u); });
}
const ROLE_MIG={'Admin':'Quản trị viên','Warehouse Staff':'Thủ kho','Accountant':'Kế toán','Purchasing':'Thu mua','Sales':'Kinh doanh','Manager':'Quản lý','Auditor':'Kiểm toán','Viewer':'Chỉ xem'};
function ensureRoles(x){
  if(!x.roles){ x.roles=JSON.parse(JSON.stringify(DEFAULT_ROLES)); x.permVer=2; }
  Object.keys(ROLE_MIG).forEach(o=>{ const n=ROLE_MIG[o]; if(x.roles[o]&&!x.roles[n]){ const ne={}; Object.keys(x.roles).forEach(k=>{ ne[k===o?n:k]=x.roles[k]; }); x.roles=ne; } });
  (x.users||[]).forEach(u=>{ if(!x.roles[u.role]&&ROLE_MIG[u.role]&&x.roles[ROLE_MIG[u.role]]) u.role=ROLE_MIG[u.role]; });
  if(x.permVer!==2){ const MAP={create_in:['create_receipt','create_cost'],create_out:['create_outbound','create_return'],create_other:['create_disposal','create_adjust','create_opening']};
    Object.values(x.roles).forEach(r=>{ if(r.perms.includes('*')) return; let np=[]; r.perms.forEach(p=>{ if(p==='view') return; (MAP[p]||[p]).forEach(q=>{ if(!np.includes(q)) np.push(q); }); }); if(r.perms.includes('post')&&!np.includes('reverse')) np.push('reverse'); r.perms=np; }); x.permVer=2; }
  const cfg=r=>!!r&&(r.perms.includes('*')||r.perms.includes('settings')), full=Object.keys(x.roles).find(k=>x.roles[k].perms.includes('*'));
  if(x.users&&x.users.length&&full&&!x.users.some(u=>u.status==='Active'&&cfg(x.roles[u.role]))){ x.users[0].role=full; x.users[0].status='Active'; }
}

const uid=()=>Math.random().toString(36).slice(2,9);
const cmpL=(a,b)=>a.receiptDate<b.receiptDate?-1:a.receiptDate>b.receiptDate?1:a.seq-b.seq;
const layersOf=(S,p,w)=>{ const r=S.derived[E.pk(p,w)]; return r?r.layers:[]; };

/* ---------- Danh mục (master data) ---------- */
const MASTER={
  products:{label:'Sản phẩm',list:'products',txn:'productId',prefix:'P',req:['code','name','category','unit','status'],
    fields:['code','name','category','kind','spec','unit','altUnit','altFactor','alias','vat','defSupplier','minStock','weightKg','trackLot','trackFifo','status']},
  warehouses:{label:'Kho',list:'warehouses',txn:'warehouseId',prefix:'W',req:['code','name','status'],fields:['code','name','location','manager','status']},
  suppliers:{label:'Nhà cung cấp',list:'suppliers',txn:'supplierId',prefix:'S',req:['code','name','status'],fields:['code','name','tax','address','phone','email','contact','status']},
  customers:{label:'Khách hàng',list:'customers',txn:'customerId',prefix:'C',req:['code','name','status'],fields:['code','name','tax','address','phone','email','contact','status']},
  locations:{label:'Vị trí kho',list:'locations',txn:'location',prefix:'LOC',req:['code','name','warehouseId','status'],fields:['code','name','warehouseId','zone','status']}
};
const hasTxn=(S,field,val)=>Object.keys(S.docs).some(k=>S.docs[k].some(d=>d[field]===val||(d.lines||[]).some(l=>l[field]===val)));

function pick(o,keys){ const r={}; keys.forEach(k=>{ if(o[k]!==undefined) r[k]=o[k]; }); return r; }
/** Kiểm tra bản ghi danh mục. Trả về mảng lỗi (rỗng nếu hợp lệ). */
function validateMaster(S,ent,data,id){
  const M=MASTER[ent], errs=[], list=S[M.list], code=String(data.code||'').trim();
  M.req.forEach(k=>{ if(data[k]==null||String(data[k]).trim()==='') errs.push('Thiếu '+k+'.'); });
  if(code&&list.some(x=>x.id!==id&&String(x.code).toLowerCase()===code.toLowerCase())) errs.push('Mã '+code+' đã tồn tại.');
  if(data.status&&!['Active','Inactive'].includes(data.status)) errs.push('status phải là Active hoặc Inactive.');
  if(ent==='products'){
    if(data.altUnit&&data.altUnit===data.unit) errs.push('Đơn vị quy đổi phải khác ĐVT chính.');
    if(data.altUnit&&!(+data.altFactor>0)) errs.push('Cần hệ số quy đổi > 0.');
    if(data.weightKg!==undefined&&data.weightKg!==null&&data.weightKg!==''&&!(+data.weightKg>0)) errs.push('Trọng lượng phải > 0 kg hoặc để trống.');
    if(id){ const old=list.find(x=>x.id===id); if(old&&hasTxn(S,'productId',id)&&(old.code!==code||old.unit!==data.unit)) errs.push('Sản phẩm đã phát sinh giao dịch: không đổi mã hoặc ĐVT, chỉ được chuyển Inactive.'); }
  }
  if(ent==='locations'&&data.warehouseId&&!S.warehouses.some(w=>w.id===data.warehouseId)) errs.push('Kho không tồn tại.');
  return errs;
}
function saveMaster(S,ent,data,id,user){
  const M=MASTER[ent], list=S[M.list], clean=pick(data,M.fields); if(clean.code!=null) clean.code=String(clean.code).trim();
  if(ent==='products'){ if(!clean.altUnit){ clean.altUnit=''; clean.altFactor=''; } ['minStock','altFactor','weightKg'].forEach(k=>{ if(clean[k]!==undefined&&clean[k]!=='') clean[k]=+clean[k]; }); }
  if(id){ const t=list.find(x=>x.id===id); Object.assign(t,clean); return t; }
  const o=Object.assign({id:E.nextId(S,M.prefix),createdBy:user,createdAt:new Date().toISOString()},clean); list.push(o); return o;
}
function deleteMaster(S,ent,id){
  const M=MASTER[ent], list=S[M.list], x=list.find(y=>y.id===id); if(!x) return {ok:false,status:404,error:'Không tìm thấy.'};
  if(hasTxn(S,M.txn,ent==='locations'?x.code:id)) return {ok:false,status:409,error:'"'+x.code+'" đã phát sinh giao dịch nên không được xóa. Hãy chuyển sang Inactive.'};
  list.splice(list.indexOf(x),1); return {ok:true,item:x};
}

/* ---------- Chuẩn hóa chứng từ trước khi lưu (giống bản web) ---------- */
function mapAdj(S,l,d){
  const a=l.adj||'inc';
  if(a==='inc') l.type='IN'; else if(a==='dec') l.type='OUT';
  else if(a==='relot'){ l.type='RELOT'; l.newDate=''; } else if(a==='redate'){ l.type='RELOT'; l.newLot=''; }
  else if(a==='price') l.type='COST';
  else if(a==='qty'){ const dl=+l.delta||0, ls=layersOf(S,l.productId,d.warehouseId).filter(x=>x.lot===l.lot).sort(cmpL), src=ls[ls.length-1];
    if(dl>=0){ l.type='IN'; l.qty=dl; l.unitCost=src?src.unitCost:0; l.receiptDate=src?src.receiptDate:d.date; } else { l.type='OUT'; l.qty=-dl; } }
}
function recomputeCost(S,d){
  const r=costTarget(S,d); d.receiptId=E.costReceiptIds(d)[0]||'';
  (d.lines||[]).forEach(cl=>{ const T=COST_TYPES[cl.type]; if(!T) return; cl.capitalize=!!T.cap; cl.sign=T.sign; cl.alloc=(r&&T.cap)?computeAlloc(S,r,cl):{}; });
}
function normalizeDoc(S,kind,d){
  if(kind!=='returns'&&kind!=='costs') d.lines=(d.lines||[]).filter(l=>l.productId||l.qty||l.lot||l.delta||l.newUnitCost);
  if(kind==='returns'){ const o=S.docs.outbounds.find(x=>x.id===d.outboundId); d.outboundNo=o?o.no:''; if(o) d.warehouseId=o.warehouseId; d.lines=(d.lines||[]).filter(l=>+l.qty>0); }
  if(kind==='adjustments') d.lines.forEach(l=>mapAdj(S,l,d));
  if(kind!=='costs') d.lines.forEach(l=>{ const p=S.products.find(x=>x.id===l.productId); if(p) l.unit=p.unit; });
  if(kind==='costs') recomputeCost(S,d);
  return d;
}
const summ=(kind,d)=>(d.lines||[]).length+' dòng · '+d.date;

/* ---------- Phân quyền ---------- */
const roleOf=(S,u)=>(S.roles||DEFAULT_ROLES)[u&&u.role];
const can=(S,u,p)=>{ const r=roleOf(S,u); return !!r&&(r.perms.includes('*')||r.perms.includes(p)); };

module.exports=Object.assign({mapAdj,PERMS,DEFAULT_ROLES,CREATE_PERM,ROLE_MIG,ensureRoles,ensureProducts,ensureLocations,uid,cmpL,layersOf,MASTER,hasTxn,validateMaster,saveMaster,deleteMaster,normalizeDoc,recomputeCost,summ,roleOf,can});
