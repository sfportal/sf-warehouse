'use strict';
/* Lưu trạng thái hệ thống vào một file JSON (ghi nguyên tử, giữ bản sao lưu xoay vòng). */
const fs=require('fs'), path=require('path');
const E=require('./engine'), D=require('./domain'), SEED=require('./seed');

class Store{
  constructor(dir){ this.dir=dir; this.file=path.join(dir,'state.json'); this.bdir=path.join(dir,'backups'); this.S=null; this.timer=null; this.dirty=false; fs.mkdirSync(this.bdir,{recursive:true}); }
  load(opts){
    opts=opts||{};
    if(fs.existsSync(this.file)){
      const o=JSON.parse(fs.readFileSync(this.file,'utf8'));
      this.S=o; this.migrate(); E.rebuildAll(this.S); return 'loaded';
    }
    this.S=E.emptyState();
    if(opts.sample!=='none'){ SEED.seed(this.S); if(opts.sample==='big') this.S=SEED.seedBig(this.S); }
    this.S.ver=3; this.migrate(); E.rebuildAll(this.S); this.flush(); return 'created';
  }
  migrate(){ const S=this.S; S.ver=3; D.ensureRoles(S); D.ensureProducts(S); D.ensureLocations(S); S.users=S.users||[]; S.audit=S.audit||[]; S.recalcLogs=S.recalcLogs||[]; }
  serialize(){ return JSON.stringify(Object.assign({},this.S,{derived:{}})); }
  /** Đánh dấu có thay đổi, ghi file sau 150ms (gộp nhiều thay đổi liên tiếp). */
  touch(){ this.dirty=true; if(this.timer) return; this.timer=setTimeout(()=>{ this.timer=null; this.flush(); },150); }
  flush(){
    if(this.timer){ clearTimeout(this.timer); this.timer=null; }
    const tmp=this.file+'.tmp'; fs.writeFileSync(tmp,this.serialize()); fs.renameSync(tmp,this.file); this.dirty=false;
  }
  backup(label){
    this.flush(); const name='state-'+new Date().toISOString().replace(/[:.]/g,'-')+(label?'-'+label:'')+'.json';
    fs.copyFileSync(this.file,path.join(this.bdir,name));
    const all=fs.readdirSync(this.bdir).filter(f=>f.startsWith('state-')).sort(); while(all.length>20) fs.unlinkSync(path.join(this.bdir,all.shift()));
    return name;
  }
  restore(obj){
    if(!obj||obj.ver!==3||!obj.docs) throw new Error('File sao lưu không hợp lệ (cần ver=3 và docs).');
    this.backup('truoc-khi-khoi-phuc'); this.S=obj; this.migrate(); E.rebuildAll(this.S); this.flush();
  }
}
module.exports=Store;
