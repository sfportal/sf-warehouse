/* Hợp tác xã: báo cáo Giao dịch với thành viên (#/htx).
 * Loại hình đơn vị (S.settings.orgType) khai ở biz.js, chọn cùng chỗ với ngành kinh doanh:
 *  - 'htx-sx': HTX sản xuất, thành viên trồng rồi giao hàng cho HTX. Hồ sơ thành viên có diện tích, sản lượng đăng ký.
 *  - 'htx-tm': HTX thu mua của thành viên và người ngoài.
 *  - 'htx-ca': cả hai.
 * Thành viên là nhà cung cấp hoặc khách hàng loại "Thành viên HTX". Chỉ đọc chứng từ đã ghi sổ, không ghi thêm dữ liệu. */
(function(){
const M=BIZ.MEMBER, isM=x=>!!x&&x.kind===M;
const kgOf=(p,q)=>{ const u=String((p||{}).unit||''); return /^kg$/i.test(u)?+q||0:/^t(ấn)?$/i.test(u)?(+q||0)*1000:(+(p||{}).weightKg||0)*(+q||0); };
const pct=(a,b)=>b?String(Math.round(a/b*1000)/10).replace('.',',')+'%':'—';
const ui=()=>UI.htx=UI.htx||{from:todayISO().slice(0,4)+'-01-01',to:todayISO(),q:''};

function calc(from,to){
  const inR=d=>d.status==='POSTED'&&(!from||d.date>=from)&&(!to||d.date<=to), D=window.DEBT;
  const rcs=S.docs.receipts.filter(inR), obs=S.docs.outbounds.filter(d=>inR(d)&&d.outType==='Sales');
  const add=(m,id)=>m[id]||(m[id]={n:0,kg:0,buy:0,sell:0}), by={};
  const t={buyIn:0,buyOut:0,sellIn:0,sellOut:0};
  rcs.forEach(d=>{ const v=D.rcAmt(d); if(!isM(sup(d.supplierId))){ t.buyOut+=v; return; } t.buyIn+=v; const r=add(by,d.supplierId); r.n++; r.buy+=v; r.kg+=d.lines.reduce((s,l)=>s+kgOf(prod(l.productId),l.qty),0); });
  obs.forEach(d=>{ const v=D.obAmt(d); if(isM(cus(d.customerId))) t.sellIn+=v; else t.sellOut+=v; });
  const rows=S.suppliers.filter(x=>isM(x)&&(x.status!=='Inactive'||by[x.id])).map(x=>({x,r:by[x.id]||{n:0,kg:0,buy:0},bal:D.ledgerOf('supplier',x.id).bal})).sort((a,b)=>b.r.buy-a.r.buy);
  const buyers=S.customers.filter(isM).map(x=>({x,v:obs.filter(d=>d.customerId===x.id).reduce((s,d)=>s+D.obAmt(d),0),bal:D.ledgerOf('customer',x.id).bal})).filter(z=>z.v||z.bal>0.5).sort((a,b)=>b.v-a.v);
  return {t,rows,buyers,kg:rows.reduce((s,z)=>s+z.r.kg,0)};
}
function cols(C){
  const L=[['Mã',z=>z.x.code],['Thành viên',z=>z.x.name]];
  if(BIZ.htxGrows()) L.push(['Diện tích (ha)',z=>+z.x.area||0,1],['Đăng ký (kg)',z=>+z.x.planQty||0,1]);
  L.push(['Số lần giao',z=>z.r.n,1],['Đã giao (kg)',z=>z.r.kg,1]);
  if(BIZ.htxGrows()) L.push(['Đạt đăng ký',z=>pct(z.r.kg,+z.x.planQty||0),2]);
  L.push(['Giá trị (đ)',z=>z.r.buy,3],['Tỷ trọng',z=>pct(z.r.buy,C.t.buyIn),2],['Còn phải trả (đ)',z=>Math.round(z.bal),3]);
  return L;
}
function vHtx(){
  const f=ui(), C=calc(f.from,f.to), t=C.t, L=cols(C), q=String(f.q||'').toLowerCase(), rows=C.rows.filter(z=>!q||(z.x.code+' '+z.x.name).toLowerCase().includes(q));
  const k=(l,v,s)=>'<div class="db-kpi"><div class="t"><span>'+l+'</span></div><div class="vr"><b>'+v+'</b></div><div class="s">'+s+'</div></div>';
  const cell=(c,z)=>{ const v=c[1](z); return c[2]===3?fm(v):c[2]===1?fq(v):esc(v); };
  return head('Giao dịch với thành viên','Tách phần mua, bán với thành viên và với bên ngoài, theo chứng từ đã ghi sổ. Tỷ trọng dùng để tham khảo khi chia thu nhập theo mức độ sử dụng sản phẩm, dịch vụ; tỷ lệ chia theo điều lệ của HTX.',
      '<button class="btn" data-act="htxCsv">'+ico('dl')+'Xuất CSV</button>')
    +'<div class="db-kpis">'+k('Mua của thành viên',fm(t.buyIn)+' đ',pct(t.buyIn,t.buyIn+t.buyOut)+' giá trị mua vào')+k('Mua bên ngoài',fm(t.buyOut)+' đ',pct(t.buyOut,t.buyIn+t.buyOut)+' giá trị mua vào')
      +k('Bán cho thành viên',fm(t.sellIn)+' đ',pct(t.sellIn,t.sellIn+t.sellOut)+' doanh thu')+k('Bán bên ngoài',fm(t.sellOut)+' đ',pct(t.sellOut,t.sellIn+t.sellOut)+' doanh thu')+'</div>'
    +(BIZ.type()==='fresh'?'<div class="panel"><div class="ph"><h2>Thành viên giao hàng</h2><span class="hint" style="margin-left:8px">Còn phải trả là số nợ tới hôm nay, không theo kỳ</span></div><div class="filters">'+uiIn('htx.from','Từ ngày',f.from,'date')+uiIn('htx.to','Đến ngày',f.to,'date')+uiIn('htx.q','Tìm',f.q,'text','s','Mã, tên thành viên…')+'</div>'
    +'<div class="tw"><table class="t"><thead><tr>'+L.map(c=>'<th'+(c[2]?' class="n"':'')+'>'+c[0]+'</th>').join('')+'</tr></thead><tbody>'
    +(rows.map(z=>'<tr class="clk" data-act="goDebt" data-a="sup/'+esc(z.x.id)+'">'+L.map((c,i)=>'<td'+(c[2]?' class="n"':'')+'>'+(i===1?'<b>'+cell(c,z)+'</b>':cell(c,z))+'</td>').join('')+'</tr>').join('')||'<tr><td colspan="'+L.length+'">'+empty('Chưa có thành viên','Thêm ở Danh mục, chọn loại “'+M+'”.')+'</td></tr>')+'</tbody></table></div></div>'
    :'<div class="panel"><div class="filters">'+uiIn('htx.from','Từ ngày',f.from,'date')+uiIn('htx.to','Đến ngày',f.to,'date')+'</div></div>')
    +'<div class="panel mt"><div class="ph"><h2>Thành viên mua của HTX</h2><span class="hint" style="margin-left:8px">Vật tư, giống, dịch vụ. Khai thành viên ở danh mục Khách hàng, loại “'+M+'”</span></div><div class="tw"><table class="t"><thead><tr><th>Mã</th><th>Thành viên</th><th class="n">Đã mua (đ)</th><th class="n">Còn nợ HTX (đ)</th></tr></thead><tbody>'
    +(C.buyers.map(z=>'<tr class="clk" data-act="goDebt" data-a="cus/'+esc(z.x.id)+'"><td>'+esc(z.x.code)+'</td><td><b>'+esc(z.x.name)+'</b></td><td class="n">'+fm(z.v)+'</td><td class="n">'+fm(z.bal)+'</td></tr>').join('')||'<tr><td colspan="4">'+empty('Chưa có phiếu bán cho thành viên','')+'</td></tr>')+'</tbody></table></div></div>';
}
ACT.htxCsv=()=>{ const f=ui(), C=calc(f.from,f.to), L=cols(C);
  csvOut('giao-dich-thanh-vien',[['Từ '+fd(f.from)+' đến '+fd(f.to)],L.map(c=>c[0]),...C.rows.map(z=>L.map(c=>c[1](z)))]); };
const _view=view;
view=function(r){ return r[0]==='htx'&&BIZ.isHtx()?vHtx():_view(r); };
const g=NAV.find(x=>x.h==='Báo cáo'); if(g) g.i.unshift(['htx','Giao dịch với thành viên','users']);
window.HTX={calc};
})();
