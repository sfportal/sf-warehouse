'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('fs'), os=require('os'), path=require('path');
process.env.MI_ADMIN_PASSWORD='Admin#12345';
const {createApp}=require('../src/server');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mi-'));
let app,base,tok;
const api=async(m,p,b,t)=>{ const r=await fetch(base+p,{method:m,headers:{'Content-Type':'application/json',...((t||tok)?{Authorization:'Bearer '+(t||tok)}:{})},body:b?JSON.stringify(b):undefined}); return {s:r.status,b:await r.json()}; };
const start=async()=>{ app=createApp({dir,sample:'basic'}); await new Promise(r=>app.server.listen(0,r)); base='http://127.0.0.1:'+app.server.address().port; };

test('khởi động và đăng nhập',async()=>{
  await start();
  assert.equal((await api('GET','/api/health')).s,200);
  assert.equal((await api('GET','/api/me')).s,401);
  assert.equal((await api('POST','/api/login',{username:'admin',password:'sai'})).s,401);
  const r=await api('POST','/api/login',{username:'admin',password:'Admin#12345'}); assert.equal(r.s,200); tok=r.b.token;
  assert.equal((await api('GET','/api/me')).b.user.username,'admin');
});
let prod,wh,loc,CUST; const TODAY=new Date().toISOString().slice(0,10);
test('nhập kho có vị trí, duyệt, ghi sổ',async()=>{
  CUST=(await api('GET','/api/master/customers')).b[0].id; const stock=(await api('GET','/api/master/products')).b; prod=stock[0]; wh=(await api('GET','/api/master/warehouses')).b[0];
  loc=(await api('GET','/api/master/locations?wh='+wh.id)).b[0];
  const r=await api('POST','/api/docs/receipts',{date:TODAY,warehouseId:wh.id,supplierId:(await api('GET','/api/master/suppliers')).b[0].id,lines:[{productId:prod.id,qty:100,price:10000,lot:'TEST-A',location:loc&&loc.code}]});
  assert.equal(r.s,201,JSON.stringify(r.b)); assert.equal(r.b.status,'DRAFT');
  const p=await api('POST','/api/docs/receipts/'+r.b.id+'/status',{to:'APPROVEPOST',confirmed:true}); assert.equal(p.s,200,JSON.stringify(p.b)); assert.equal(p.b.doc.status,'POSTED');
  const lay=(await api('GET','/api/layers?lot=TEST-A')).b.items; assert.equal(lay.length,1); assert.equal(lay[0].remaining,100);
  if(loc) assert.equal(lay[0].location,loc.code);
});
test('xem trước và xuất kho FIFO, hiển thị phiếu nguồn',async()=>{
  const draft={date:TODAY,warehouseId:wh.id,outType:"Sales",customerId:CUST,lines:[{productId:prod.id,qty:5}]};
  const pv=await api('POST','/api/docs/outbounds/preview',draft); assert.equal(pv.s,200); assert.ok(pv.b.allocations.length>0); assert.ok(pv.b.allocations[0].srcLabel);
  const c=await api('POST','/api/docs/outbounds',draft); assert.equal(c.s,201);
  const p=await api('POST','/api/docs/outbounds/'+c.b.id+'/status',{to:'APPROVEPOST',confirmed:true}); assert.equal(p.s,200,JSON.stringify(p.b));
  const d=await api('GET','/api/docs/outbounds/'+c.b.id); assert.ok(d.b.allocations.length>0); assert.ok(d.b.allocations.every(a=>a.srcNo));
});
test('xuất vượt tồn bị chặn',async()=>{
  const c=await api('POST','/api/docs/outbounds',{date:TODAY,warehouseId:wh.id,outType:"Sales",customerId:CUST,lines:[{productId:prod.id,qty:999999}]});
  const p=await api('POST','/api/docs/outbounds/'+c.b.id+'/status',{to:'APPROVEPOST',confirmed:true}); assert.ok(p.s>=400,'phải lỗi'); 
});
test('toàn vẹn dữ liệu & báo cáo',async()=>{
  assert.equal((await api('GET','/api/integrity')).b.ok,true);
  assert.equal((await api('GET','/api/stock')).s,200);
  assert.equal((await api('GET','/api/stock-by-location')).s,200);
  assert.equal((await api('GET','/api/reports/cogs')).s,200);
  assert.equal((await api('GET','/api/dashboard')).s,200);
});
test('phân quyền: người chỉ xem không được tạo',async()=>{
  await api('POST','/api/users/U8/password',{newPassword:'Viewer#1234'});
  const l=await api('POST','/api/login',{username:'xem',password:'Viewer#1234'}); assert.equal(l.s,200);
  const r=await api('POST','/api/docs/receipts',{date:TODAY,warehouseId:wh.id,lines:[]},l.b.token); assert.equal(r.s,403);
  assert.equal((await api('GET','/api/stock',null,l.b.token)).s,200);
});
test('dữ liệu bền qua khởi động lại',async()=>{
  const n=(await api('GET','/api/docs/receipts')).b.total; await app.stop(); tok=null; await start();
  const r=await api('POST','/api/login',{username:'admin',password:'Admin#12345'}); tok=r.b.token;
  assert.equal((await api('GET','/api/docs/receipts')).b.total,n); await app.stop();
});
