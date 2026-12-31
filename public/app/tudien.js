/* Biểu tượng (i) giải thích từ chuyên môn. Thêm từ mới: ghi thêm một dòng ở T, khóa là đúng chữ trên nhãn hoặc tiêu đề cột (viết thường, bỏ phần trong ngoặc).
 * Chạy sau mỗi lần vẽ, mỗi từ chỉ gắn một lần trên một màn hình. Thẻ rỗng, chữ i vẽ bằng CSS nên không làm đổi nội dung nhãn (bảng điện thoại, bản in, tìm kiếm vẫn đọc như cũ). */
(function(){
'use strict';
const W={ // từ dùng chung cho nhiều nhãn
fifo:'Nhập trước xuất trước: hàng nhập kho trước được tính là bán ra trước, giá vốn lấy theo đơn giá của đúng lần nhập đó.',
cogs:'Số tiền đã bỏ ra để có số hàng vừa xuất, gồm giá mua và chi phí mua hàng được phân bổ. Tính theo cách nhập trước xuất trước.',
layer:'Mỗi dòng hàng nhập kho tạo một lớp tồn riêng, giữ ngày nhập và đơn giá riêng để tính giá vốn.',
lot:'Mã của một lần nhập hoặc một mẻ hàng. Có mã lô thì truy được hàng này từ đâu tới, đã bán cho ai.',
gross:'Tiền bán trừ giá vốn của hàng đã bán. Chưa trừ chi phí bán hàng, lương, thuê mặt bằng.',
yield:'Khối lượng thành phẩm chia cho khối lượng nguyên liệu đưa vào, không tính bao bì. 1.000 kg trái ra 640 kg là thu hồi 64%.',
cost:'Toàn bộ chi phí để làm ra hàng: nguyên liệu, nhân công, điện, bao bì, trừ phụ phẩm bán được và phần hỏng bất thường.',
norm:'Lượng nguyên liệu đáng lẽ cần cho số thành phẩm này, tính theo công thức và đã gồm hao hụt bình thường.',
loss:'Phần mất đi khi gọt vỏ, ép, sấy, dính bồn, tính trên lượng đưa vào. 100 kg trái còn 64 kg ruột là hao hụt 36%.',
wip:'Tiền nguyên liệu và chi phí đã đưa vào các mẻ chưa làm xong. Hàng này không còn trong kho nguyên liệu, cũng chưa thành hàng bán.',
cap:'Chi phí mua hàng được cộng vào giá trị hàng tồn kho, thay vì tính hết vào chi phí tháng này.',
byprod:'Hàng phụ thu được khi sản xuất như vỏ, hạt, vụn. Tiền bán phụ phẩm trừ bớt vào giá thành.',
rev:'Tiền bán hàng đã ghi sổ, dù khách đã trả tiền hay chưa.'};
const T={
/* sản xuất */
'công thức':'Bảng kê một mẻ chuẩn cần những gì, bao nhiêu và ra bao nhiêu thành phẩm. Còn gọi là định mức nguyên vật liệu (BOM).','định mức':W.norm,'cần cấp theo định mức':W.norm,'so với định mức':'So lượng thật đã dùng với lượng đáng lẽ cần cho đúng số thành phẩm đã làm ra. Dương là dùng nhiều hơn.',
'nguyên liệu so với định mức':'Tiền nguyên liệu thật so với định mức của số thành phẩm đã ra, cùng một đơn giá. Chỉ phản ánh dùng nhiều hay ít, không lẫn chuyện giá mua lên xuống.','nguyên liệu so định mức':'Tiền nguyên liệu thật so với định mức của số thành phẩm đã ra, cùng một đơn giá.',
'chênh lệch':'Số thật trừ định mức. Dấu cộng là dùng nhiều hơn, dấu trừ là dùng ít hơn.','hao hụt':W.loss+' Số trước là định mức, số đậm phía sau là thực tế.','hao hụt chung':'Phần mất của cả mẻ như dính bồn, đường ống, rơi vãi. Tính thêm cho mọi nguyên liệu, phụ gia, không tính cho bao bì.',
'lệch cho phép':'Dùng nhiều hoặc ít hơn định mức trong khoảng này vẫn coi là bình thường. Ra ngoài khoảng thì phần mềm báo.','vượt mức':'Dùng nhiều hơn định mức và quá khoảng lệch cho phép ghi ở công thức.','lượng tinh':'Phần thật sự nằm trong thành phẩm, sau khi gọt, ép, sấy.','cần cấp':'Lượng cân lúc đưa vào, đã gồm phần sẽ hao hụt. Bằng lượng tinh chia cho phần còn lại: 64 kg ruột, hao hụt 36% thì cần 64 ÷ 0,64 = 100 kg.',
'tỉ lệ':'Phần của mỗi nguyên liệu trong ruột sản phẩm, tính theo khối lượng. Bao bì không tính.','thu hồi':W.yield,'thu hồi định mức':W.yield,'cân bằng khối lượng':'Cộng lượng tinh của mọi nguyên liệu và nước phải bằng khối lượng thành phẩm. Lệch nhiều là công thức ghi thiếu hoặc thừa.','bình quân trước':'Thu hồi trung bình của năm mẻ gần nhất cùng thành phẩm.',
'thành phẩm của một mẻ chuẩn':'Mẻ dùng để ghi công thức. Mẻ thật to hay nhỏ hơn thì phần mềm nhân theo tỉ lệ.','nguyên liệu, phụ gia, bao bì':'Định mức là lượng đáng lẽ cần cho số thành phẩm, đã gồm hao hụt bình thường. Hao hụt là phần mất khi gọt, ép, sấy, tính trên lượng đưa vào.','nước, chất không theo dõi tồn kho':'Thứ có vào sản phẩm nhưng không nhập kho như nước. Vẫn phải ghi để tính đúng thu hồi.',
'tổng giá thành':W.cost,'giá thành':W.cost,'giá thành tạm tính':W.cost,'giá thành đã chốt':W.cost,'giá thành một đơn vị':'Tổng giá thành chia cho số thành phẩm làm ra.','giá thành bình quân':'Tổng giá thành chia cho số thành phẩm làm ra.','giá thành ước tính':'Nguyên liệu theo đơn giá nhập gần nhất cộng chi phí định mức, chia cho số thành phẩm.','giá tạm':'Đơn giá ước tính khi mẻ chưa hoàn tất. Hoàn tất xong phần mềm thay bằng giá thật và tính lại giá vốn hàng đã bán.',
'gánh chi phí':'Phần chi phí của mẻ chia cho từng thành phẩm. Mặc định theo giá trị bán: hàng bán giá cao gánh nhiều hơn.','hỏng bất thường':'Hàng hỏng do sự cố như mất điện, máy hư. Không tính vào giá thành sản phẩm mà ghi vào chi phí trong kỳ.','phụ phẩm bán được':W.byprod,'đang nằm trong sản xuất':W.wip,'đang sản xuất':W.wip,'lãi gộp dự kiến':'Giá bán dự kiến trừ giá thành.',
/* kho */
'giá vốn fifo':W.cogs+' '+W.fifo,'lot / giá vốn':W.cogs,'giá vốn đã xuất':W.cogs,'đơn giá vốn':'Giá mua cộng chi phí mua hàng phân bổ cho một đơn vị hàng.','đơn giá bq':'Giá trị tồn chia cho số lượng tồn.','lot':W.lot,'số lot':W.lot,'mã fifo layer':W.layer,'layer':W.layer,'số layer':W.layer,'tồn layer':W.layer,'tồn ledger':'Tồn cộng dồn từ sổ nhập xuất. Phải bằng tồn cộng từ các lớp tồn.',
'vốn hóa vào htk':W.cap,'cp thu mua':'Vận chuyển, bốc xếp, kiểm định khi mua, được chia vào giá vốn của hàng nhập.','cp mua hàng':'Vận chuyển, bốc xếp, kiểm định khi mua, được chia vào giá vốn của hàng nhập.','tồn khả dụng hiện tại':'Số còn trong kho có thể xuất ngay lúc này.','ngày chốt':'Ngày lấy số tồn trên sổ để so với số đếm thật.','phân bổ':'Chia một khoản chi phí cho nhiều mặt hàng theo số lượng, giá trị hoặc cách tự nhập.','quy đổi':'Một đơn vị tính bằng bao nhiêu kg hoặc đơn vị khác, ví dụ 1 thùng = 10 kg.',
/* tiền, thuế */
'lãi gộp':W.gross,'doanh thu':W.rev,'tổng doanh thu':W.rev,'phải thu khách':'Tiền khách đã mua hàng nhưng chưa trả.','phải trả ncc':'Tiền mình đã mua hàng nhưng chưa trả nhà cung cấp.','số hóa đơn gtgt':'Số trên hóa đơn giá trị gia tăng.','chênh lệch cân':'Số cân ở kho mình trừ số cân khách nhận.','lãi/kg':'Lãi của container chia cho số kg đã xuất.',
'thuế suất vat':'Tỉ lệ thuế giá trị gia tăng tính trên giá bán.','ngưỡng áp dụng':'Mức tiền từ đó trở lên phải trả qua ngân hàng thì mới được tính vào chi phí hợp lý.','có rủi ro bị loại chi phí':'Khoản cơ quan thuế có thể không cho trừ khi tính thuế thu nhập doanh nghiệp, làm tăng thuế phải nộp.','chi phí có thể bị loại':'Khoản cơ quan thuế có thể không cho trừ khi tính thuế thu nhập doanh nghiệp, làm tăng thuế phải nộp.'};
const key=s=>String(s||'').toLowerCase().replace(/\([^)]*\)/g,'').replace(/[*:]/g,'').replace(/\s+/g,' ').trim();
const SEL=['label','th','h2','h3.pd-h','.db-kpi .t>span'];
function run(){
  if(typeof LANG!=='undefined'&&LANG==='en') return; const seen=new Set();
  ['.modal','#page'].forEach(r=>{ const R=document.querySelector(r); if(!R) return; R.querySelectorAll('.ti').forEach(e=>seen.add(e.dataset.k));
    R.querySelectorAll(SEL.join(',')).forEach(e=>{ if(e.closest('button,a,summary,.kyso')||e.querySelector('input,select,button,a,.ti')) return; const k=key(e.textContent); if(!T[k]||seen.has(k)||!e.offsetParent) return; seen.add(k);
      const i=document.createElement('i'); i.className='ti'; i.dataset.k=k; i.tabIndex=0; i.setAttribute('role','button'); i.setAttribute('aria-label','Giải thích: '+e.textContent.trim()); e.appendChild(i); }); });
  if(tip&&!document.contains(at)) hide();
}
let tip=null, at=null, pinned=false;
function hide(){ if(tip) tip.remove(); if(at) at.removeAttribute('aria-describedby'); tip=at=null; pinned=false; }
function show(i){ if(at===i) return; hide(); at=i; tip=document.createElement('div'); tip.className='ti-pop'; tip.id='tiPop'; tip.setAttribute('role','tooltip'); tip.textContent=T[i.dataset.k]; document.body.appendChild(tip); i.setAttribute('aria-describedby','tiPop');
  const a=i.getBoundingClientRect(), w=tip.offsetWidth, h=tip.offsetHeight, x=Math.max(10,Math.min(innerWidth-w-10,a.left+a.width/2-w/2)), up=a.bottom+h+14>innerHeight&&a.top>h+14; tip.style.left=x+'px'; tip.style.top=(up?a.top-h-8:a.bottom+8)+'px'; }
const of=e=>e.target&&e.target.closest?e.target.closest('.ti'):null;
document.addEventListener('click',e=>{ const i=of(e); if(!i){ if(tip&&!tip.contains(e.target)) hide(); return; } e.preventDefault(); e.stopPropagation(); if(at===i&&pinned) return hide(); show(i); pinned=true; },true);
document.addEventListener('mouseover',e=>{ if(pinned||!matchMedia('(hover:hover)').matches) return; const i=of(e); if(i) show(i); else if(tip&&!tip.contains(e.target)) hide(); });
document.addEventListener('keydown',e=>{ if(e.key==='Escape'&&tip){ e.stopPropagation(); hide(); return; } const i=of(e); if(i&&(e.key==='Enter'||e.key===' ')){ e.preventDefault(); if(at===i&&pinned) hide(); else{ show(i); pinned=true; } } },true);
addEventListener('scroll',()=>{ if(tip) hide(); },true); addEventListener('hashchange',hide);
const _after=typeof afterRender==='function'?afterRender:null; afterRender=function(){ if(_after) _after.apply(this,arguments); try{ run(); }catch(e){ console.error(e); } };
window.TERMS={run,T,key};
})();
