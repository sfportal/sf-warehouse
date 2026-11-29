// Trang kiểm tra chữ ký số công khai: /kiem-tra-ky-so/?c=MÃ
import { renderVerify, esc, fmtDate } from './common.js';
const $ = (s) => document.querySelector(s);
const code = new URLSearchParams(location.search).get('c');
let expected = null;

async function showRecord() {
  if (!code) return;
  const r = await fetch('/api/kyso/verify/' + encodeURIComponent(code));
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { $('#rec').innerHTML = '<div class="alert bad">' + esc(j.message || 'Không tìm thấy hồ sơ') + '</div>'; return; }
  const d = j.doc; expected = d.signed_sha256;
  $('#rec').innerHTML = '<div class="card"><h2>Hồ sơ mã ' + esc(d.verify_code) + '</h2><table>'
    + '<tr><td class="hint">Tên hồ sơ</td><td><b>' + esc(d.title) + '</b> · ' + d.pages + ' trang</td></tr>'
    + '<tr><td class="hint">Ký bởi</td><td>' + esc(d.signer_cn) + (d.mst ? ' · MST ' + esc(d.mst) : '') + '</td></tr>'
    + '<tr><td class="hint">Chứng thư cấp bởi</td><td>' + esc(d.issuer_cn || '') + (d.source === 'demo' ? ' <span class="pill warn">Thử nghiệm</span>' : '') + '</td></tr>'
    + '<tr><td class="hint">Thời điểm ký</td><td>' + fmtDate(d.signed_at) + '</td></tr>'
    + '<tr><td class="hint">Dấu vân tay SHA-256</td><td class="ks-mono">' + esc(d.signed_sha256) + '</td></tr></table>'
    + '<p class="hint">Tải tệp bạn nhận được lên bên dưới để đối chiếu với bản lưu trữ.</p></div>';
}

async function check(file) {
  $('#out').innerHTML = '<div class="card"><p class="hint">Đang kiểm tra…</p></div>';
  const fd = new FormData(); fd.append('file', file);
  const r = await fetch('/api/kyso/verify', { method: 'POST', body: fd });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { $('#out').innerHTML = '<div class="alert bad">' + esc(j.message || 'Lỗi kiểm tra') + '</div>'; return; }
  const arch = j.archived
    ? '<div class="alert ok">Tệp trùng khớp với hồ sơ lưu trữ <b>' + esc(j.archived.title) + '</b> (mã ' + esc(j.archived.verify_code) + '), ký lúc ' + fmtDate(j.archived.signed_at) + '.</div>'
    : expected ? '<div class="alert bad">Tệp này KHÁC với bản đã ký được lưu trữ cho mã kiểm tra trên.</div>' : '';
  $('#out').innerHTML = '<div class="card"><h2>' + esc(file.name) + '</h2>' + arch + renderVerify(j.signatures) + '<p class="hint ks-mono">SHA-256: ' + esc(j.sha256) + '</p></div>';
}

const drop = $('#drop'); const input = $('#file');
drop.onclick = () => input.click();
input.onchange = () => input.files[0] && check(input.files[0]);
drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('on'); };
drop.ondragleave = () => drop.classList.remove('on');
drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('on'); e.dataTransfer.files[0] && check(e.dataTransfer.files[0]); };
showRecord();
