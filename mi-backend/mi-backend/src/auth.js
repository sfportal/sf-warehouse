'use strict';
/* Mật khẩu: scrypt + salt. Token: HMAC-SHA256 có hạn dùng (không cần thư viện ngoài). */
const crypto=require('crypto'), fs=require('fs'), path=require('path');
const b64=b=>Buffer.from(b).toString('base64url');
function hashPassword(pw){ const salt=crypto.randomBytes(16).toString('hex'); const h=crypto.scryptSync(String(pw),salt,32).toString('hex'); return 'scrypt$'+salt+'$'+h; }
function verifyPassword(pw,stored){ if(!stored) return false; const [t,salt,h]=String(stored).split('$'); if(t!=='scrypt') return false;
  const x=crypto.scryptSync(String(pw),salt,32); const y=Buffer.from(h,'hex'); return x.length===y.length&&crypto.timingSafeEqual(x,y); }
function loadSecret(dir){ if(process.env.MI_SECRET) return process.env.MI_SECRET; const f=path.join(dir,'secret.key');
  if(fs.existsSync(f)) return fs.readFileSync(f,'utf8').trim(); const s=crypto.randomBytes(32).toString('hex'); fs.writeFileSync(f,s,{mode:0o600}); return s; }
function sign(secret,payload,ttlSec){ const body=b64(JSON.stringify(Object.assign({},payload,{exp:Math.floor(Date.now()/1000)+(ttlSec||28800)})));
  const sig=crypto.createHmac('sha256',secret).update(body).digest('base64url'); return body+'.'+sig; }
function verify(secret,token){ if(!token||token.indexOf('.')<0) return null; const [body,sig]=token.split('.');
  const exp=crypto.createHmac('sha256',secret).update(body).digest('base64url'); const a=Buffer.from(sig), b=Buffer.from(exp);
  if(a.length!==b.length||!crypto.timingSafeEqual(a,b)) return null;
  try{ const p=JSON.parse(Buffer.from(body,'base64url').toString()); return p.exp>Date.now()/1000?p:null; }catch(e){ return null; } }
module.exports={hashPassword,verifyPassword,loadSecret,sign,verify};
