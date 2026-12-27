/* Ghi nhận lỗi JavaScript khi người dùng sử dụng và gửi về máy chủ (Superadmin xem ở trang Hệ thống).
 * Nạp trước app.js. Không gửi dữ liệu kho, chỉ thông điệp lỗi, vị trí trong mã và trang đang mở.
 * Mỗi lần mở trang gửi tối đa 10 lỗi khác nhau. */
(function(){
  var sent={}, n=0, ver=(document.currentScript&&(document.currentScript.src.match(/[?&]v=([^&]+)/)||[])[1])||'';
  function send(kind,message,stack){
    try{
      message=String(message||'').slice(0,1000); if(!message) return;
      if(/ResizeObserver loop|Script error\.?$/.test(message)) return;
      var key=kind+'|'+message; if(sent[key]||n>=10) return; sent[key]=1; n++;
      var body=JSON.stringify({kind:kind,message:message,stack:String(stack||'').slice(0,4000),url:location.pathname+location.hash,version:ver});
      fetch('/api/errors',{method:'POST',headers:{'Content-Type':'application/json'},body:body,keepalive:true,credentials:'same-origin'}).catch(function(){});
    }catch(e){}
  }
  window.SF_LOG=function(err,kind){ send(kind||'app',err&&err.message||String(err),err&&err.stack); };
  window.addEventListener('error',function(e){
    if(e.target&&e.target!==window&&(e.target.src||e.target.href)){ var s=e.target.src||e.target.href; if(/\/app\//.test(s)) send('resource','Không tải được '+s.replace(location.origin,''),''); return; }
    send('error',e.message,e.error&&e.error.stack||(e.filename?e.filename.replace(location.origin,'')+':'+e.lineno+':'+e.colno:''));
  },true);
  // Chính sách bảo mật nội dung chặn nhầm (hoặc chặn mã lạ) thì Superadmin thấy ở trang Hệ thống.
  document.addEventListener('securitypolicyviolation',function(e){ if(/extension:/.test(e.blockedURI+e.sourceFile)) return; send('csp',e.effectiveDirective+' chặn '+(e.blockedURI||'inline'),(e.sourceFile||'')+':'+e.lineNumber); });
  window.addEventListener('unhandledrejection',function(e){ var r=e.reason; send('promise',r&&r.message||String(r),r&&r.stack); });
})();
