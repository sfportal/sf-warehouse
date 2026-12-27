/* Giao dịch ngân hàng (SePay thu chi): xem tiền vào / tiền ra và đối chiếu với công nợ phải thu, phải trả bằng phiếu thu / phiếu chi. */
(function(){
const B={cfg:null,list:null,loading:false,err:'',key:'',meta:null};
const D=()=>window.DEBT||{};
const r0=n=>Math.round(+n||0);
const addD=(iso,n)=>{ const d=new Date(iso+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); };
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim();
const marks=()=>(S.bankMarks=S.bankMarks&&typeof S.bankMarks==='object'?S.bankMarks:{});
const canBank=()=>can('debt')||can('post');

/* Menu */
const g=NAV.find(x=>x.h==='Công nợ'); if(g&&!g.i.some(x=>x[0]==='debt/bank')) g.i.splice(3,0,['debt/bank','Giao dịch ngân hàng','coin']);

async function api(path,opt){ const r=await fetch(path,Object.assign({credentials:'same-origin',headers:{'Content-Type':'application/json'}},opt||{})); const j=await r.json().catch(()=>({})); if(!r.ok){ const e=new Error(j.message||('Lỗi '+r.status)); e.code=j.code; throw e; } return j; }
function filt(){ const f=UI.bank=UI.bank||{}; if(!f.from){ f.to=todayISO(); f.from=addD(f.to,-29); } f.st=f.st||'open'; return f; }
async function loadAll(force){
  if(B.loading) return; B.loading=true; B.err=''; { const f=filt(); B.key=JSON.stringify([f.from,f.to,f.type,f.q]); }
  try{
    if(!B.cfg||force) B.cfg=await api('/api/bank/config');
    if(B.cfg.connected){ const f=filt(); const q=new URLSearchParams({from:f.from,to:f.to}); if(f.type) q.set('type',f.type); if(f.q) q.set('q',f.q);
      const all=[]; let page=1, meta=null;
      do{ q.set('page',page); const j=await api('/api/bank/transactions?'+q); (j.data||[]).forEach(x=>all.push(x)); meta=j.meta&&j.meta.pagination; page++; } while(meta&&meta.has_more&&page<=10);
      B.list=all; B.meta=meta; }
  }catch(e){ B.err=e.message; if(e.code==='NOT_CONNECTED'&&B.cfg) B.cfg.connected=false; }
  finally{ B.loading=false; render(); }
}

/* Gợi ý đối tượng và chứng từ */
function suggest(t){
  const isIn=t.transfer_type==='in', party=isIn?'customer':'supplier', list=isIn?S.customers:S.suppliers, kind=isIn?'outbounds':'receipts';
  const txt=' '+norm(t.content)+' ', amt=r0(t.amount);
  const docs=S.docs[kind].filter(d=>d.status==='POSTED');
  for(const d of docs){ if(d.no&&txt.includes(' '+norm(d.no)+' ')){ const pid=isIn?d.customerId:d.supplierId; if(pid) return {party,pid,docIds:[d.id],why:'nội dung có số chứng từ '+d.no}; } }
  for(const x of list){ if(x.code&&txt.includes(' '+norm(x.code)+' ')) return {party,pid:x.id,why:'nội dung có mã '+x.code}; }
  for(const x of list){ const acc=String(x.bank||'').match(/\d{6,}/); if(acc&&txt.replace(/ /g,'').includes(acc[0])) return {party,pid:x.id,why:'trùng số tài khoản'}; }
  for(const x of list){ const n=norm(x.name); if(n.length>=6&&txt.includes(' '+n+' ')) return {party,pid:x.id,why:'nội dung có tên '+x.name}; }
  const L=D().ledgerOf; if(L){ const hits=[]; list.forEach(x=>L(party,x.id).docs.forEach(z=>{ if(z.rem>0.5&&Math.abs(z.rem-amt)<1) hits.push({x,z}); }));
    if(hits.length===1) return {party,pid:hits[0].x.id,docIds:[hits[0].z.d.id],why:'số tiền khớp '+hits[0].z.d.no+' còn nợ'}; }
  return null;
}
const matchOf=t=>(S.payments||[]).find(p=>p.status!=='CANCELLED'&&String(p.bankTxnId)===String(t.id));
const stOf=t=>matchOf(t)?'done':marks()[t.id]&&marks()[t.id].ignored?'skip':'open';

function vBank(){
  const f=filt(), c=B.cfg;
  const k=JSON.stringify([f.from,f.to,f.type,f.q]);
  if(!B.loading&&((!c&&!B.err)||(c&&c.connected&&B.key!==k))) setTimeout(()=>loadAll(),0);
  const acts=(c&&c.connected?'<button class="btn" data-act="bankReload">'+ico('refresh')+'Tải lại</button>':'')+(c&&c.canEdit?'<button class="btn" data-act="bankCfg">'+ico('gear')+'Kết nối</button>':'');
  let h=head('Giao dịch ngân hàng','Tiền vào, tiền ra lấy tự động từ SePay thu chi. Đối chiếu từng giao dịch với khách hàng / nhà cung cấp để ghi phiếu thu, phiếu chi và trừ công nợ.',acts);
  if(!c) return h+(B.err?'<div class="alert bad">'+esc(B.err)+'</div>':'<div class="panel"><div class="pb"><p class="hint">Đang tải…</p></div></div>');
  if(!c.connected) return h+cfgPanel(c);
  const all=B.list||[], rows=all.filter(t=>f.st==='all'||stOf(t)===f.st);
  const sum=(a,ty)=>a.filter(t=>t.transfer_type===ty).reduce((s,t)=>s+(+t.amount||0),0);
  const open=all.filter(t=>stOf(t)==='open');
  h+='<div class="db-kpis">'
    +'<div class="db-kpi"><div class="t"><i>'+ico('in')+'</i><span>Tiền vào</span></div><div class="vr"><b>'+fm(sum(all,'in'))+' đ</b></div><div class="s">'+all.filter(t=>t.transfer_type==='in').length+' giao dịch</div></div>'
    +'<div class="db-kpi"><div class="t"><i>'+ico('out')+'</i><span>Tiền ra</span></div><div class="vr"><b>'+fm(sum(all,'out'))+' đ</b></div><div class="s">'+all.filter(t=>t.transfer_type==='out').length+' giao dịch</div></div>'
    +'<div class="db-kpi'+(open.length?' warn':'')+'"><div class="t"><i>'+ico('clock')+'</i><span>Chưa đối chiếu</span></div><div class="vr"><b>'+open.length+'</b></div><div class="s">Vào '+fm(sum(open,'in'))+' đ · ra '+fm(sum(open,'out'))+' đ</div></div>'
    +'<div class="db-kpi"><div class="t"><i>'+ico('check')+'</i><span>Đã đối chiếu</span></div><div class="vr"><b>'+all.filter(t=>stOf(t)==='done').length+'</b></div><div class="s">'+all.filter(t=>stOf(t)==='skip').length+' giao dịch bỏ qua</div></div>'
    +'</div>';
  h+='<div class="panel"><div class="filters">'+uiIn('bank.from','Từ ngày',f.from,'date')+uiIn('bank.to','Đến ngày',f.to,'date')
    +uiSel('bank.type','Loại',opt([{v:'',l:'Tất cả'},{v:'in',l:'Tiền vào'},{v:'out',l:'Tiền ra'}],f.type||''))
    +uiSel('bank.st','Trạng thái',opt([{v:'open',l:'Chưa đối chiếu'},{v:'done',l:'Đã đối chiếu'},{v:'skip',l:'Bỏ qua'},{v:'all',l:'Tất cả'}],f.st))
    +uiIn('bank.q','Tìm nội dung',f.q||'','text','s','Nội dung, mã tham chiếu…')+'</div>'
    +(B.err?'<div class="alert bad" style="margin:0 16px 12px">'+esc(B.err)+'</div>':'')
    +'<div class="tw"><table class="t"><thead><tr><th>Thời gian</th><th>Tài khoản</th><th>Nội dung</th><th class="n">Tiền vào</th><th class="n">Tiền ra</th><th>Đối chiếu</th><th></th></tr></thead><tbody>'
    +(B.loading&&!B.list?'<tr><td colspan="7"><p class="hint">Đang tải giao dịch…</p></td></tr>':rows.map(t=>{
      const st=stOf(t), p=matchOf(t), sg=st==='open'?suggest(t):null, isIn=t.transfer_type==='in';
      const who=sg?((isIn?cus(sg.pid):sup(sg.pid))||{}).name:'';
      const col=st==='done'?'<span class="pill ok">'+esc(p.no)+'</span> <span class="hint">'+esc(D().partyName?D().partyName(p):'')+'</span>'
        :st==='skip'?'<span class="pill mute">Bỏ qua</span> <span class="hint">'+esc(marks()[t.id].note||'')+'</span>'
        :sg?'<span class="hint">Gợi ý: <b>'+esc(who)+'</b> ('+esc(sg.why)+')</span>':'<span class="hint">Chưa xác định đối tượng</span>';
      const btn=st==='open'&&canBank()?'<button class="btn sm p" data-act="bankMatch" data-a="'+esc(t.id)+'">Đối chiếu</button> <button class="btn sm" data-act="bankSkip" data-a="'+esc(t.id)+'">Bỏ qua</button>'
        :st==='skip'&&canBank()?'<button class="btn sm" data-act="bankUnskip" data-a="'+esc(t.id)+'">Khôi phục</button>':'';
      return '<tr><td>'+esc(String(t.transaction_date||'').slice(0,16))+'</td><td><b>'+esc(t.bank||'')+'</b><div class="hint">'+esc(t.account_number||'')+'</div></td><td style="max-width:360px">'+esc(t.content||'')+(t.reference_code?'<div class="hint">Mã GD: '+esc(t.reference_code)+'</div>':'')+'</td>'
        +'<td class="n">'+(isIn?'<b style="color:var(--ok)">+'+fm(t.amount)+'</b>':'')+'</td><td class="n">'+(!isIn?'<b style="color:var(--bad)">−'+fm(t.amount)+'</b>':'')+'</td><td>'+col+'</td><td class="n" style="white-space:nowrap">'+btn+'</td></tr>'; }).join('')||'<tr><td colspan="7">'+empty('Không có giao dịch phù hợp')+'</td></tr>')
    +'</tbody></table></div>'+(B.meta&&B.meta.has_more?'<p class="hint" style="padding:0 16px 12px">Chỉ hiện 1.000 giao dịch đầu; thu hẹp khoảng ngày để xem thêm.</p>':'')+'</div>';
  return h;
}
function cfgPanel(c){
  const steps='<ol style="margin:6px 0 0 18px;line-height:1.8"><li>Mở SePay thu chi ('+esc(c.base)+'), đăng nhập quản trị.</li><li>Vào mục <b>API keys</b> → tạo key mới, quyền <b>đọc</b>, chọn các tài khoản ngân hàng của doanh nghiệp này.</li><li>Dán key vào ô bên dưới và bấm Kết nối. Key chỉ lưu trên máy chủ, không hiện lại.</li></ol>';
  if(!c.canEdit) return '<div class="panel"><div class="ph"><h2>Chưa kết nối ngân hàng</h2></div><div class="pb"><p>Nhờ quản trị viên doanh nghiệp kết nối SePay thu chi:</p>'+steps+'</div></div>';
  return '<div class="panel"><div class="ph"><h2>'+(c.connected?'Kết nối SePay thu chi':'Kết nối SePay thu chi để lấy giao dịch tự động')+'</h2></div><div class="pb">'+steps
    +'<div class="fg" style="margin-top:14px"><div class="f w2"><label>Địa chỉ SePay thu chi</label><input id="bkBase" value="'+esc(c.base)+'"></div>'
    +'<div class="f w2"><label>API key'+(c.keyHint?' (hiện tại: '+esc(c.keyHint)+')':'')+'</label><input id="bkKey" type="password" autocomplete="off" placeholder="'+(c.connected?'Để trống nếu giữ key cũ':'tc_…')+'"></div></div>'
    +(B.err?'<div class="alert bad">'+esc(B.err)+'</div>':'')
    +'<div style="display:flex;gap:8px;margin-top:12px"><button class="btn p" data-act="bankSave">'+ico('check')+'Kết nối và kiểm tra</button>'+(c.connected?'<button class="btn d" data-act="bankRemove">Ngắt kết nối</button><button class="btn" data-act="bankCfgClose">Đóng</button>':'')+'</div>'
    +(c.updatedBy?'<p class="hint" style="margin-top:10px">Cập nhật bởi '+esc(c.updatedBy)+' lúc '+esc(c.updatedAt||'')+'</p>':'')+'</div></div>';
}

const _view=view;
view=function(r){ if(r[0]==='debt'&&r[1]==='bank') return UI.bankCfg&&B.cfg&&B.cfg.canEdit?head('Kết nối ngân hàng','','')+cfgPanel(B.cfg):vBank(); return _view(r); };
const _titleOf=titleOf;
titleOf=function(){ if(ROUTE[0]==='debt'&&ROUTE[1]==='bank') return 'Giao dịch ngân hàng'; return _titleOf(); };

Object.assign(ACT,{
  bankReload:()=>{ B.list=null; B.key=''; loadAll(true); },
  bankCfg:()=>{ UI.bankCfg=true; B.err=''; render(); },
  bankCfgClose:()=>{ UI.bankCfg=false; render(); },
  bankSave:async()=>{ const base=document.getElementById('bkBase').value, apiKey=document.getElementById('bkKey').value;
    try{ await api('/api/bank/config',{method:'PUT',body:JSON.stringify({base,apiKey})}); UI.bankCfg=false; B.cfg=null; B.list=null; B.err=''; toast('Đã kết nối SePay thu chi'); loadAll(true); }
    catch(e){ B.err=e.message; render(); } },
  bankRemove:()=>openModal({title:'Ngắt kết nối ngân hàng',html:'<p>Xóa API key SePay thu chi khỏi doanh nghiệp này? Phiếu thu/chi đã đối chiếu vẫn giữ nguyên.</p>',actions:[{label:'Quay lại',fn:closeModal},{label:'Ngắt kết nối',cls:'d',fn:async()=>{ closeModal(); try{ await api('/api/bank/config',{method:'PUT',body:JSON.stringify({remove:true,base:B.cfg.base})}); B.cfg=null; B.list=null; UI.bankCfg=false; toast('Đã ngắt kết nối'); loadAll(true); }catch(e){ toast(e.message,true); } }}]}),
  bankMatch:d=>{ const t=(B.list||[]).find(x=>String(x.id)===String(d.a)); if(!t||!D().openPay) return;
    if(matchOf(t)){ toast('Giao dịch đã được đối chiếu.',true); return; }
    const isIn=t.transfer_type==='in', sg=suggest(t);
    window.PAY_PREFILL={date:String(t.transaction_date||'').slice(0,10),amount:r0(t.amount),account:(t.bank||'')+' '+(t.account_number||''),note:String(t.content||'').slice(0,200),docIds:sg&&sg.docIds||[],
      extra:{bankTxnId:t.id,bankRef:t.reference_code||'',method:'Chuyển khoản'},
      banner:'Đối chiếu giao dịch ngân hàng: <b>'+(isIn?'+':'−')+fm(t.amount)+' đ</b> ngày '+esc(String(t.transaction_date||'').slice(0,16))+' · '+esc(t.content||'')+(sg?'<br>Gợi ý: '+esc(sg.why):'')};
    D().openPay(isIn?'RECEIPT':'PAY',sg?sg.pid:''); },
  bankSkip:d=>openModal({title:'Bỏ qua giao dịch',html:'<p>Đánh dấu giao dịch này không liên quan công nợ (VD: chuyển nội bộ, lương, thuế, phí ngân hàng).</p><div class="f"><label>Lý do</label><input id="bkSkipNote" value="Không liên quan công nợ"></div>',actions:[{label:'Quay lại',fn:closeModal},{label:'Bỏ qua',cls:'p',fn:()=>{ const n=(document.getElementById('bkSkipNote')||{}).value||''; marks()[d.a]={ignored:true,note:n.slice(0,120),by:me().name,at:new Date().toISOString()}; aud('Bỏ qua giao dịch ngân hàng','GD#'+d.a,'',n,''); UI.modal=null; commit(); }}]}),
  bankUnskip:d=>{ delete marks()[d.a]; aud('Khôi phục giao dịch ngân hàng','GD#'+d.a,'Bỏ qua','Chưa đối chiếu',''); commit(); },
});
window.BANK={suggest,state:B};
})();
