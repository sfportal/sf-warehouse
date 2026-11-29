// Hàm dùng chung cho ứng dụng và trang kiểm tra công khai
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmtDate = (s) => { if (!s) return ''; const d = new Date(s.includes('T') ? s : s.replace(' ', 'T') + 'Z'); return d.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }); };
export const fmtDay = (s) => s ? new Date(s.includes('T') ? s : s.replace(' ', 'T') + 'Z').toLocaleDateString('vi-VN') : '';

export function renderVerify(sigs, matchesArchive) {
  if (!sigs.length) return '<div class="alert warn">Tệp này không có chữ ký số.</div>';
  return sigs.map((s, i) => {
    const item = (ok, text, warn) => `<div class="ks-ci"><span class="i ${ok ? 'ok' : warn ? 'warn' : 'bad'}">${ok ? '✓' : warn ? '!' : '✕'}</span><span>${text}</span></div>`;
    return `<div style="margin-bottom:12px">
      ${sigs.length > 1 ? `<h3>Chữ ký ${i + 1}</h3>` : ''}
      <div class="alert ${s.ok ? (s.demo ? 'warn' : 'ok') : 'bad'}"><b>${s.ok ? (s.demo ? 'Chữ ký hợp lệ về kỹ thuật, chứng thư thử nghiệm' : 'Chữ ký hợp lệ') : 'Chữ ký không hợp lệ'}</b></div>
      ${s.signer ? `<div><b>${esc(s.signer.subject.CN)}</b></div><div class="hint">${esc(s.signer.subject.O || '')}${s.signer.subject.UID ? ' · ' + esc(s.signer.subject.UID) : ''}<br>Cấp bởi: ${esc(s.signer.issuer.CN || '')} · hiệu lực ${fmtDay(s.signer.notBefore)} - ${fmtDay(s.signer.notAfter)}${s.signingTime ? '<br>Thời điểm ký: ' + fmtDate(s.signingTime) : ''}</div>` : ''}
      <div style="margin-top:8px">
        ${item(s.integrity, s.integrity ? 'Nội dung không bị thay đổi kể từ khi ký' : 'Nội dung đã bị thay đổi sau khi ký')}
        ${item(s.signatureValid, s.signatureValid ? 'Giá trị chữ ký khớp với chứng thư của người ký' : 'Giá trị chữ ký không khớp')}
        ${item(s.coversWholeFile, s.coversWholeFile ? 'Chữ ký bao phủ toàn bộ tệp' : 'Có phần được thêm vào sau khi ký', true)}
        ${item(s.certValidAtSigning, s.certValidAtSigning ? 'Chứng thư còn hiệu lực tại thời điểm ký' : 'Chứng thư hết hiệu lực tại thời điểm ký')}
        ${item(!s.demo, s.demo ? 'Chứng thư tự tạo (demo), chưa do tổ chức cung cấp dịch vụ chứng thực được cấp phép phát hành' : 'Chứng thư do tổ chức bên ngoài phát hành', true)}
        ${matchesArchive !== undefined ? item(matchesArchive, matchesArchive ? 'Trùng khớp với bản lưu trữ trên hệ thống' : 'Không khớp bản lưu trữ') : ''}
      </div>
      ${s.errors && s.errors.length ? `<div class="alert bad small">${s.errors.map(esc).join('<br>')}</div>` : ''}
    </div>`;
  }).join('');
}

