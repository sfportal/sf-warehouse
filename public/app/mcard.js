/* Bảng trên điện thoại: bảng nào rộng hơn màn hình thì mỗi dòng thành một thẻ, khỏi kéo ngang. Phần trình bày ở cuối theme.css (.mc).
 * Chạy sau mỗi lần vẽ, chỉ gắn lớp và nhãn cột vào ô có sẵn: không đổi dữ liệu, không đổi ô nhập, dùng chung cho mọi trang và mọi ngành.
 * Bảng đã có cách trình bày riêng (.pd-list, .tx-t, .db-bal) thì bỏ qua. Bảng từ 11 cột: thu hẹp khoảng cách trên máy tính (.many). */
(function(){
const mq=matchMedia('(max-width:760px)');
const MAIN=/^(số phiếu|số chứng từ|phiếu|chứng từ|container|người bán|mã|tên|sản phẩm|thành viên|vai trò|lot)/i, NAME=/^(tên|sản phẩm|khách hàng|nhà cung cấp|thành viên|đối tác)/i, MOVED=/^(đã (xuất|hoàn|hủy)|giá vốn đã xuất)/i, ST=/^(trạng thái|tình trạng|kết quả|trễ|status)$/i;
const CTL='input:not([type=checkbox]),select,textarea';
function tag(t){
  const hr=t.tHead&&t.tHead.rows; if(!hr||hr.length!==1||t.tHead.querySelector('input,select,button')) return;
  const H=[]; [...hr[0].cells].forEach(c=>{ for(let i=0;i<c.colSpan;i++) H.push(c.textContent.trim()); });
  const edit=ROUTE[0]==='doc'&&!!t.querySelector(CTL), main=Math.max(0,H.findIndex(h=>MAIN.test(h))), st=H.findIndex(h=>ST.test(h));
  [...t.rows].forEach(r=>{ if(r.parentNode===t.tHead) return; const foot=r.parentNode===t.tFoot; let at=0, seen=false;
    [...r.cells].forEach((c,i)=>{ const k=at, h=H[k]||'', tx=c.textContent.trim(), ctl=c.querySelector(CTL+',button,a.btn'); at+=c.colSpan;
      if(c.colSpan>=H.length-1&&H.length>2){ c.classList.add('mc-h'); return; }
      if(foot&&i===0){ c.classList.add('mc-h'); return; }
      if(!edit&&(tx===''||tx==='—')&&!c.querySelector('input,svg,img,button')||(foot&&!tx&&!c.id)){ c.classList.add('mc-e'); return; }
      if(foot){ c.dataset.l=h; return; }
      if(k===main){ c.classList.add('mc-t'); if(st<0||!tx) c.classList.add('mc-w'); return; }
      if(k===st&&st!==main){ c.classList.add('mc-s'); return; }
      if(k<main&&c.querySelector('input[type=checkbox]')){ c.classList.add('mc-c'); r.classList.add('mc-ck'); return; }
      if(MOVED.test(h)&&tx==='0'){ c.classList.add('mc-e'); return; }
      if(!h&&!tx&&c.querySelectorAll('button').length===1&&!c.querySelector(CTL)){ c.classList.add('mc-x'); r.classList.add('mc-rx'); return; }
      if(!seen&&c.querySelector(CTL)){ seen=true; c.classList.add('mc-1'); }
      c.dataset.l=/^tên/i.test(h)&&k===main+1?'':h; if(!c.classList.contains('n')&&(tx.length>22&&!ctl||NAME.test(h)&&tx.length>14||c.querySelector('[data-act]+[data-act]'))) c.classList.add('mc-w'); }); });
  t.classList.add('mc');
}
function run(root){
  (root||document).querySelectorAll('#page .tw>table.t').forEach(t=>{ const w=t.parentNode; if(t.tHead&&t.tHead.rows[0]&&t.tHead.rows[0].cells.length>10) t.classList.add('many');
    if(!mq.matches||t.classList.contains('mc')||w.matches('.pd-list')||t.matches('.tx-t')||t.closest('.db-bal,.kyso')) return;
    if(w.scrollWidth>w.clientWidth+2) tag(t); });
}
const _after=typeof afterRender==='function'?afterRender:null;
afterRender=function(){ if(_after) _after.apply(this,arguments); try{ run(); }catch(e){ console.error(e); } };
mq.addEventListener('change',()=>run());
})();
