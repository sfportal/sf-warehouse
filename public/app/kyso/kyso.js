/* Ký số hồ sơ: kho hồ sơ PDF, editor đặt chữ ký và con dấu, chữ ký số (khóa giữ trong trình duyệt), kiểm tra chữ ký.
   Nạp dạng module sau các script của app; dùng chung NAV, view, afterRender, head, ico, toast, esc của app.js. */
import * as K from './kyso-crypto.js';
import { keyStore } from './keystore.js';
import { renderVerify, fmtDate, fmtDay } from '/assets/kyso/common.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const PDFJS = '/app/kyso/vendor/';

/* ---------- Menu ---------- */
IC.sign = 'M3 21h18M5 17l3-1 10-10a2.1 2.1 0 00-3-3L5 13l-1 3zM14 5l3 3';
IC.key = 'M15 7a4 4 0 11-3.9 4.9L3 20v-3h3v-3h3l2.1-2.1A4 4 0 0115 7zM16 8h.01';
IC.stamp = 'M8 21h8M6 17h12v-3a2 2 0 00-2-2h-2V9a2 2 0 10-4 0v3H8a2 2 0 00-2 2z';
GICON['Ký số'] = 'sign';
if (!NAV.some((g) => g.h === 'Ký số')) {
  const at = NAV.findIndex((g) => g.h === 'Quản trị');
  NAV.splice(at >= 0 ? at : NAV.length, 0, { h: 'Ký số', i: [['kyso/docs', 'Hồ sơ ký số', 'sign'], ['kyso/keys', 'Chữ ký số', 'key'], ['kyso/appearance', 'Mẫu chữ ký & con dấu', 'stamp']] });
}

const _view = view;
view = function (r) { if (r[0] === 'kyso') return '<div id="kyso-root" class="kyso"></div>'; return _view(r); };
const _title = titleOf;
titleOf = function () { if (ROUTE[0] === 'kyso') return { docs: 'Hồ sơ ký số', keys: 'Chữ ký số', appearance: 'Mẫu chữ ký & con dấu', edit: 'Ký số hồ sơ', doc: 'Hồ sơ ký số' }[ROUTE[1]] || 'Ký số'; return _title(); };
const _after = afterRender;
let cache = { key: null, el: null };
afterRender = function () { _after(); mount(); };

function mount() {
  const root = document.getElementById('kyso-root');
  if (!root) return;
  const key = location.hash;
  if (cache.key === key && cache.el) { root.replaceWith(cache.el); return; }
  const el = document.createElement('div'); el.id = 'kyso-root'; el.className = 'kyso';
  el.innerHTML = '<p class="hint">Đang tải…</p>';
  root.replaceWith(el);
  cache = { key, el };
  const [, page, id] = ROUTE;
  const views = { docs: vDocs, doc: (e) => vDoc(e, id), edit: (e) => vEditor(e, id), keys: vKeys, appearance: vAppearance };
  (views[page] || vDocs)(el).catch((e) => { console.error(e); el.innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
}
function reload() { cache = { key: null, el: null }; render(); }
const nav = (r) => { cache = { key: null, el: null }; location.hash = '#/kyso/' + r; };

async function api(path, opts = {}) {
  const init = { method: opts.method || 'GET', headers: {}, credentials: 'same-origin' };
  if (opts.form) init.body = opts.form;
  else if (opts.body !== undefined) { init.body = JSON.stringify(opts.body); init.headers['Content-Type'] = 'application/json'; }
  const r = await fetch('/api/kyso' + path, init);
  const j = (r.headers.get('Content-Type') || '').includes('json') ? await r.json() : null;
  if (!r.ok) throw new Error((j && (j.message || j.error)) || 'Lỗi ' + r.status);
  return j;
}
const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { console.error(e); toast(e.message, true); } };

function modal(title, body, buttons) {
  const wrap = document.createElement('div');
  wrap.innerHTML = '<div class="ov" style="z-index:60"></div><div class="modal" style="z-index:61" role="dialog" aria-modal="true"><div class="mh">' + esc(title) + '</div><div class="mb">' + body + '</div><div class="mf">' + (buttons || '') + '</div></div>';
  document.body.appendChild(wrap);
  const close = () => wrap.remove();
  $('.ov', wrap).onclick = close;
  $$('[data-close]', wrap).forEach((b) => b.onclick = close);
  return { el: wrap, close };
}
function confirmTwice(btn) {
  if (btn.dataset.armed) return true;
  btn.dataset.armed = '1'; const t = btn.innerHTML; btn.textContent = 'Bấm lần nữa để xác nhận';
  setTimeout(() => { delete btn.dataset.armed; btn.innerHTML = t; }, 3000);
  return false;
}
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
const statusPill = (s) => s === 'signed' ? '<span class="pill ok">Đã ký</span>' : '<span class="pill mute">Chờ ký</span>';
const company = () => ({ name: (S.settings && S.settings.company) || (TENANT && TENANT.name) || '', code: TENANT && TENANT.code });
const demoNote = '<div class="alert warn">Bản demo: chữ ký số do hệ thống tự tạo là <b>chứng thư thử nghiệm, không có giá trị pháp lý</b>. Khi tích hợp nhà cung cấp được cấp phép (VNPT SmartCA, Viettel MySign…), quy trình ký giữ nguyên.</div>';
const ACTION = {
  upload: 'Tải hồ sơ lên', sign_start: 'Bắt đầu ký', signed: 'Ký số thành công', sign_failed: 'Ký thất bại', download: 'Tải xuống', delete: 'Xóa hồ sơ',
};

/* ================= Danh sách hồ sơ ================= */
async function vDocs(el) {
  const f = UI.kyso = UI.kyso || { q: '', st: '' };
  const data = await api(`/docs?q=${encodeURIComponent(f.q)}&status=${f.st}`);
  el.innerHTML = head('Hồ sơ ký số', 'Tải hồ sơ PDF lên, đặt chữ ký và con dấu, ký số và lưu trữ bản đã ký. Mỗi hồ sơ đã ký có mã kiểm tra công khai.',
    data.canWrite ? '<button class="btn p" id="ksUp">' + ico('upload') + 'Tải hồ sơ PDF lên</button>' : '')
    + demoNote
    + '<div class="db-kpis"><div class="db-kpi"><div class="t"><i>' + ico('clock') + '</i><span>Chờ ký</span></div><div class="vr"><b>' + (data.counts.draft || 0) + '</b></div></div>'
    + '<div class="db-kpi"><div class="t"><i>' + ico('check') + '</i><span>Đã ký, lưu trữ</span></div><div class="vr"><b>' + (data.counts.signed || 0) + '</b></div></div></div>'
    + '<div class="panel"><div class="filters"><div class="f w2"><label>Tìm kiếm</label><input id="ksQ" value="' + esc(f.q) + '" placeholder="Tên hồ sơ, loại, người ký, mã kiểm tra"></div>'
    + '<div class="f"><label>Trạng thái</label><select id="ksSt"><option value="">Tất cả</option><option value="draft"' + (f.st === 'draft' ? ' selected' : '') + '>Chờ ký</option><option value="signed"' + (f.st === 'signed' ? ' selected' : '') + '>Đã ký</option></select></div></div>'
    + (data.docs.length ? '<div class="tw"><table class="t"><thead><tr><th>Hồ sơ</th><th>Loại</th><th>Trạng thái</th><th>Người ký</th><th>Cập nhật</th></tr></thead><tbody>'
      + data.docs.map((d) => '<tr class="clk" data-id="' + d.id + '"><td><b>' + esc(d.title) + '</b><div class="hint">' + d.pages + ' trang · ' + esc(d.owner_name || '') + ' · mã ' + esc(d.verify_code) + '</div></td>'
        + '<td>' + esc(d.category || '') + '</td><td>' + statusPill(d.status) + '</td><td>' + (d.signed_at ? esc(d.signer_cn) + '<div class="hint">' + fmtDate(d.signed_at) + '</div>' : '') + '</td>'
        + '<td class="hint">' + fmtDate(d.signed_at || d.created_at) + '</td></tr>').join('') + '</tbody></table></div>'
      : '<div class="pb">' + empty('Chưa có hồ sơ' + (f.q || f.st ? ' khớp bộ lọc' : ''), data.canWrite ? 'Bấm "Tải hồ sơ PDF lên" để bắt đầu.' : '') + '</div>')
    + '</div>';
  let t; $('#ksQ', el).oninput = (e) => { clearTimeout(t); t = setTimeout(() => { f.q = e.target.value; reload(); }, 400); };
  $('#ksSt', el).onchange = (e) => { f.st = e.target.value; reload(); };
  $$('tr[data-id]', el).forEach((tr) => tr.onclick = () => nav('doc/' + tr.dataset.id));
  if ($('#ksUp', el)) $('#ksUp', el).onclick = uploadDialog;
}

function uploadDialog() {
  const m = modal('Tải hồ sơ PDF lên',
    '<div class="ks-drop" id="ksDrop">Kéo thả tệp PDF vào đây hoặc bấm để chọn<div class="hint" id="ksFn">Tối đa 25 MB</div></div><input type="file" id="ksFile" accept="application/pdf,.pdf" hidden>'
    + '<div class="fg" style="margin-top:12px"><div class="f w2"><label>Tên hồ sơ</label><input id="ksTitle"></div>'
    + '<div class="f"><label>Loại hồ sơ</label><input id="ksCat" list="ksCats" placeholder="Hợp đồng, Biên bản…"><datalist id="ksCats"><option>Hợp đồng</option><option>Phụ lục hợp đồng</option><option>Biên bản nghiệm thu</option><option>Biên bản giao nhận</option><option>Hồ sơ xuất khẩu</option><option>Báo giá</option><option>Công văn</option></datalist></div>'
    + '<div class="f w3"><label>Ghi chú</label><input id="ksNote"></div></div>',
    '<button class="btn" data-close>Hủy</button><button class="btn p" id="ksGo">' + ico('upload') + 'Tải lên</button>');
  const el = m.el; const file = $('#ksFile', el); const drop = $('#ksDrop', el);
  const pick = (f) => { if (!f) return; const dt = new DataTransfer(); dt.items.add(f); file.files = dt.files; $('#ksFn', el).textContent = f.name; if (!$('#ksTitle', el).value) $('#ksTitle', el).value = f.name.replace(/\.pdf$/i, ''); };
  drop.onclick = () => file.click();
  file.onchange = () => pick(file.files[0]);
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('on'); };
  drop.ondragleave = () => drop.classList.remove('on');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('on'); pick(e.dataTransfer.files[0]); };
  $('#ksGo', el).onclick = guard(async () => {
    if (!file.files[0]) return toast('Chưa chọn tệp PDF', true);
    const fd = new FormData(); fd.append('file', file.files[0]); fd.append('title', $('#ksTitle', el).value); fd.append('category', $('#ksCat', el).value); fd.append('note', $('#ksNote', el).value);
    $('#ksGo', el).disabled = true;
    try { const r = await api('/docs', { method: 'POST', form: fd }); m.close(); nav('edit/' + r.id); } finally { $('#ksGo', el).disabled = false; }
  });
}

/* ================= Chi tiết hồ sơ ================= */
async function vDoc(el, id) {
  const { doc: d, log, canWrite, isAdmin, me: myId } = await api('/docs/' + id);
  const vUrl = location.origin + '/kiem-tra-ky-so/?c=' + d.verify_code;
  const acts = '<button class="btn" id="ksBack">' + ico('back') + 'Danh sách</button>'
    + (d.status === 'draft' && canWrite ? '<button class="btn p" id="ksEdit">' + ico('sign') + 'Mở editor để ký</button>' : '')
    + (d.hasSigned ? '<a class="btn p" href="/api/kyso/docs/' + d.id + '/file?v=signed&dl=1">' + ico('dl') + 'Tải bản đã ký</a>' : '')
    + '<a class="btn" href="/api/kyso/docs/' + d.id + '/file?v=original&dl=1">' + ico('dl') + 'Bản gốc</a>'
    + (d.status === 'draft' && canWrite && (d.owner_id === myId || isAdmin) ? '<button class="btn d" id="ksDel">' + ico('trash') + 'Xóa</button>' : '');
  const row = (k, v) => '<tr><td class="hint" style="width:150px">' + k + '</td><td>' + v + '</td></tr>';
  el.innerHTML = head(esc(d.title) + ' ' + statusPill(d.status), esc(d.category || ''), acts)
    + '<div class="ks-two"><div>'
    + '<div class="panel"><div class="ph"><h2>Thông tin</h2></div><div class="tw"><table class="t">'
    + row('Tệp gốc', esc(d.original_name) + ' · ' + d.pages + ' trang · ' + Math.round(d.original_size / 1024) + ' KB')
    + row('Tải lên', esc(d.owner_name || '') + ' · ' + fmtDate(d.created_at))
    + (d.note ? row('Ghi chú', esc(d.note)) : '')
    + row('SHA-256 bản gốc', '<span class="ks-mono">' + d.original_sha256 + '</span>')
    + (d.signed_at ? row('Ký bởi', esc(d.signer_cn) + '<div class="hint">' + esc(d.signed_by_name || '') + ' · ' + fmtDate(d.signed_at) + '</div>') + row('SHA-256 bản đã ký', '<span class="ks-mono">' + d.signed_sha256 + '</span>') : '')
    + row('Mã kiểm tra', '<b>' + esc(d.verify_code) + '</b>' + (d.status === 'signed' ? '<div><a href="' + vUrl + '" target="_blank" rel="noopener">' + esc(vUrl) + '</a> <button class="btn sm" id="ksCp">Chép link</button></div>' : ''))
    + '</table></div></div>'
    + (d.status === 'signed' ? '<div class="panel mt" id="ksVr"><div class="ph"><h2>Kiểm tra chữ ký</h2></div><div class="pb"><p class="hint">Đang kiểm tra…</p></div></div>' : '')
    + '<div class="panel mt"><div class="ph"><h2>Nhật ký hồ sơ</h2></div><div class="pb"><div class="ks-tl">'
    + log.map((l) => '<div><b>' + esc(ACTION[l.action] || l.action) + '</b> <span class="hint">' + fmtDate(l.at) + ' · ' + esc(l.user_name || '') + (l.ip ? ' · IP ' + esc(l.ip) : '') + '</span></div>').join('')
    + '</div></div></div></div>'
    + '<div class="panel ks-prev"><div class="ph"><h2>' + (d.hasSigned ? 'Bản đã ký' : 'Bản gốc') + '</h2></div><div class="ks-pages" id="ksPrev"><p class="hint">Đang mở PDF…</p></div></div></div>';
  $('#ksBack', el).onclick = () => nav('docs');
  if ($('#ksEdit', el)) $('#ksEdit', el).onclick = () => nav('edit/' + d.id);
  if ($('#ksCp', el)) $('#ksCp', el).onclick = () => navigator.clipboard.writeText(vUrl).then(() => toast('Đã chép link kiểm tra'));
  if ($('#ksDel', el)) $('#ksDel', el).onclick = guard(async (e) => { if (!confirmTwice(e.currentTarget)) return; await api('/docs/' + d.id, { method: 'DELETE' }); toast('Đã xóa hồ sơ'); nav('docs'); });
  renderPdf($('#ksPrev', el), `/api/kyso/docs/${d.id}/file?v=${d.hasSigned ? 'signed' : 'original'}`, 560).catch((e) => { $('#ksPrev', el).innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; });
  if (d.status === 'signed') {
    try { const v = await api(`/docs/${d.id}/verify`); $('#ksVr .pb', el).innerHTML = renderVerify(v.signatures, v.matchesArchive); }
    catch (e) { $('#ksVr .pb', el).innerHTML = '<div class="alert bad">' + esc(e.message) + '</div>'; }
  }
}

let pdfjsLib = null;
async function loadPdfjs() {
  if (pdfjsLib) return pdfjsLib;
  pdfjsLib = await import(PDFJS + 'pdf.min.mjs');
  pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
  return pdfjsLib;
}
// Vẽ các trang PDF vào container, trả về [{el, w, h}]
async function renderPdf(container, url, maxW) {
  const pdfjs = await loadPdfjs();
  const pdf = await pdfjs.getDocument({ url, withCredentials: true, wasmUrl: PDFJS + 'wasm/', iccUrl: PDFJS + 'iccs/' }).promise;
  container.innerHTML = '';
  const out = [];
  const width = Math.min(maxW, (container.clientWidth || maxW) - 32);
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const scale = width / page.getViewport({ scale: 1 }).width; const vp = page.getViewport({ scale });
    const wrap = document.createElement('div'); wrap.className = 'ks-page'; wrap.dataset.p = i - 1;
    wrap.style.width = vp.width + 'px'; wrap.style.height = vp.height + 'px';
    const cv = document.createElement('canvas'); const dpr = window.devicePixelRatio || 1;
    cv.width = vp.width * dpr; cv.height = vp.height * dpr; cv.style.width = vp.width + 'px'; cv.style.height = vp.height + 'px';
    wrap.innerHTML = '<span class="ks-pno">' + i + '</span>'; wrap.appendChild(cv); container.appendChild(wrap);
    await page.render({ canvasContext: cv.getContext('2d'), viewport: page.getViewport({ scale: scale * dpr }) }).promise;
    out.push({ el: wrap, w: vp.width, h: vp.height, cv });
  }
  return out;
}

/* ================= Editor ký ================= */
// Vẽ hình hiển thị của một ô thành PNG (canvas của trình duyệt nên hiển thị đúng tiếng Việt)
async function composeBox(box, ctx) {
  const W = Math.max(60, Math.round(box.wPx * 3)); const H = Math.max(30, Math.round(box.hPx * 3));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const img = box.appearanceId ? await loadImg(`/api/kyso/appearances/${box.appearanceId}/image`).catch(() => null) : null;
  const fit = (im, x, y, w, h) => { const r = Math.min(w / im.width, h / im.height); const iw = im.width * r, ih = im.height * r; g.drawImage(im, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); };
  if (box.kind === 'stamp') { if (img) fit(img, 0, 0, W, H); return c.toDataURL('image/png'); }
  const lines = box.caption ? [
    'Ký số bởi: ' + (ctx.signerName || ''), ctx.company || null,
    'Ngày ký: ' + new Date().toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }), 'Mã kiểm tra: ' + ctx.code,
  ].filter(Boolean) : [];
  const textH = lines.length ? Math.min(H * 0.55, lines.length * H * 0.13) : 0;
  if (img) fit(img, 0, 0, W, H - textH);
  if (lines.length) {
    const fs = Math.max(10, Math.floor(textH / lines.length * 0.82));
    g.fillStyle = '#0b3a8c'; g.font = '600 ' + fs + 'px system-ui, "Segoe UI", Roboto, sans-serif'; g.textBaseline = 'top';
    lines.forEach((l, i) => { let t = l; while (g.measureText(t).width > W - 8 && t.length > 4) t = t.slice(0, -2) + '…'; g.fillText(t, 4, H - textH + i * (textH / lines.length)); });
    if (!img) { g.strokeStyle = '#0b3a8c'; g.lineWidth = 3; g.strokeRect(1.5, 1.5, W - 3, H - 3); }
  }
  return c.toDataURL('image/png');
}

async function vEditor(el, id) {
  const [{ doc: d, canWrite }, { appearances }, { certs, me: myId }, localKeys] = await Promise.all([api('/docs/' + id), api('/appearances'), api('/certs'), keyStore.list()]);
  if (d.status === 'signed' || !canWrite) return nav('doc/' + id);
  const usable = certs.filter((c) => c.user_id === myId && !c.revoked && new Date(c.not_after) > new Date() && localKeys.some((k) => k.certId === c.id));
  const sigs = appearances.filter((a) => a.kind === 'signature'); const stamps = appearances.filter((a) => a.kind === 'stamp');
  const ed = { boxes: (d.layout || []).map((b) => ({ ...b })), sel: null, pages: [], aSig: sigs[0] ? sigs[0].id : null, aStamp: stamps[0] ? stamps[0].id : null, cur: 0 };
  const sw = (list, key) => list.map((a) => '<button class="ks-sw" data-k="' + key + '" data-id="' + a.id + '" title="' + esc(a.label || '') + '" style="background-image:url(/api/kyso/appearances/' + a.id + '/image)"></button>').join('');
  el.innerHTML = head('Ký số: ' + esc(d.title), 'Kéo để di chuyển ô, kéo góc dưới phải để đổi kích thước. Bấm vào một trang để chọn trang trước khi thêm ô.', '<button class="btn" id="ksBack">' + ico('back') + 'Quay lại hồ sơ</button>')
    + '<div class="ks-editor"><div class="ks-side"><div class="panel"><div class="pb">'
    + '<div class="f"><label>Chữ ký số dùng để ký</label>' + (usable.length ? '<select id="ksCert">' + usable.map((c) => '<option value="' + c.id + '">' + esc(c.subject_cn) + ' (hết hạn ' + fmtDay(c.not_after) + ')</option>').join('') + '</select>'
      : '<div class="alert warn" style="margin:0">Trình duyệt này chưa có chữ ký số của bạn. <a href="#/kyso/keys">Tạo hoặc nhập chữ ký số</a>.</div>') + '</div>'
    + '<div class="f mt"><label>Hình chữ ký</label><div class="ks-sws">' + sw(sigs, 'aSig') + '<button class="ks-sw none" data-k="aSig" data-id="">Chỉ chữ</button></div></div>'
    + '<div class="f mt"><label>Con dấu</label><div class="ks-sws">' + (sw(stamps, 'aStamp') || '<span class="hint">Chưa có. <a href="#/kyso/appearance">Thêm con dấu</a></span>') + '</div></div>'
    + '<div class="row mt" style="gap:8px"><button class="btn" id="ksAddSig">' + ico('plus') + 'Ô chữ ký</button><button class="btn" id="ksAddStamp"' + (stamps.length ? '' : ' disabled') + '>' + ico('plus') + 'Con dấu</button></div>'
    + '<label class="ks-chk mt"><input type="checkbox" id="ksCap" checked> Ghi người ký, ngày ký, mã kiểm tra dưới chữ ký</label>'
    + '<div class="f mt"><label>Lý do ký</label><input id="ksReason" value="Ký duyệt hồ sơ"></div>'
    + '<div class="row mt" style="gap:8px"><button class="btn p" id="ksSign" style="flex:1"' + (usable.length ? '' : ' disabled') + '>' + ico('sign') + 'Ký số</button><button class="btn" id="ksSave">Lưu vị trí</button></div>'
    + '</div></div><p class="hint" style="margin-top:10px">Hình chữ ký và con dấu được in vào trang trước khi ký nên cũng được chữ ký số bảo vệ. Khóa bí mật chỉ dùng trong trình duyệt này, không gửi lên máy chủ.</p></div>'
    + '<div class="ks-pages" id="ksPages"><p class="hint">Đang mở PDF…</p></div></div>';

  $('#ksBack', el).onclick = () => nav('doc/' + d.id);
  const markSw = () => $$('.ks-sw', el).forEach((b) => b.classList.toggle('on', (b.dataset.id || null) === ed[b.dataset.k]));
  $$('.ks-sw', el).forEach((b) => b.onclick = () => {
    ed[b.dataset.k] = b.dataset.id || null; markSw();
    const bx = ed.sel != null && ed.boxes[ed.sel];
    if (bx && (b.dataset.k === 'aSig') === (bx.kind === 'signature')) { bx.appearanceId = ed[b.dataset.k]; drawBoxes(); }
  });
  markSw();

  ed.pages = await renderPdf($('#ksPages', el), `/api/kyso/docs/${d.id}/file?v=original`, 820);
  ed.pages.forEach((pg, i) => pg.cv.addEventListener('pointerdown', () => { ed.cur = i; ed.sel = null; drawBoxes(); }));
  if (!ed.boxes.length) { ed.cur = ed.pages.length - 1; ed.boxes.push({ kind: 'signature', page: ed.cur, x: 0.56, y: 0.74, w: 0.34, h: 0.12, appearanceId: ed.aSig, caption: true }); }

  const certSel = () => usable.find((c) => c.id === ($('#ksCert', el) || {}).value) || usable[0];
  const pctx = () => { const c = certSel(); return { signerName: c ? String(c.subject_cn || '').split(' - ')[0] : me().name, company: (c && c.subject_o) || company().name, code: d.verify_code }; };
  function drawBoxes() {
    $$('.ks-box', el).forEach((b) => b.remove());
    ed.boxes.forEach((b, idx) => {
      const pg = ed.pages[b.page]; if (!pg) return;
      const bx = document.createElement('div');
      bx.className = 'ks-box ' + b.kind + (ed.sel === idx ? ' sel' : '');
      const pos = () => Object.assign(bx.style, { left: b.x * 100 + '%', top: b.y * 100 + '%', width: b.w * 100 + '%', height: b.h * 100 + '%' });
      pos();
      bx.innerHTML = '<img alt=""><span class="rz"></span><button class="x" title="Xóa ô">×</button>';
      pg.el.appendChild(bx);
      b.wPx = b.w * pg.w; b.hPx = b.h * pg.h;
      composeBox(b, pctx()).then((u) => { $('img', bx).src = u; });
      $('.x', bx).onclick = (e) => { e.stopPropagation(); ed.boxes.splice(idx, 1); ed.sel = null; drawBoxes(); };
      bx.addEventListener('pointerdown', (e) => {
        if (e.target.classList.contains('x')) return;
        e.preventDefault(); ed.sel = idx; ed.cur = b.page;
        $$('.ks-box', el).forEach((x) => x.classList.remove('sel')); bx.classList.add('sel');
        const resize = e.target.classList.contains('rz'); const sx = e.clientX, sy = e.clientY, o = { ...b };
        const move = (ev) => {
          const dx = (ev.clientX - sx) / pg.w, dy = (ev.clientY - sy) / pg.h;
          if (resize) { b.w = Math.min(1 - b.x, Math.max(0.05, o.w + dx)); b.h = Math.min(1 - b.y, Math.max(0.03, o.h + dy)); }
          else { b.x = Math.min(1 - b.w, Math.max(0, o.x + dx)); b.y = Math.min(1 - b.h, Math.max(0, o.y + dy)); }
          pos();
        };
        const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); if (resize) drawBoxes(); };
        addEventListener('pointermove', move); addEventListener('pointerup', up);
      });
    });
  }
  drawBoxes();
  ed.pages[ed.cur] && ed.pages[ed.cur].el.scrollIntoView({ block: 'center' });

  const add = (kind) => {
    const pg = ed.pages[ed.cur];
    ed.boxes.push(kind === 'stamp'
      ? { kind, page: ed.cur, x: 0.4, y: 0.7, w: 0.18, h: 0.18 * (pg.w / pg.h), appearanceId: ed.aStamp }
      : { kind, page: ed.cur, x: 0.56, y: 0.72, w: 0.34, h: 0.12, appearanceId: ed.aSig, caption: $('#ksCap', el).checked });
    ed.sel = ed.boxes.length - 1; drawBoxes(); pg.el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  $('#ksAddSig', el).onclick = () => add('signature');
  $('#ksAddStamp', el).onclick = () => add('stamp');
  $('#ksCap', el).onchange = (e) => { ed.boxes.forEach((b, i) => { if (b.kind === 'signature' && (ed.sel == null || ed.sel === i)) b.caption = e.target.checked; }); drawBoxes(); };
  if ($('#ksCert', el)) $('#ksCert', el).onchange = drawBoxes;
  const layout = () => ed.boxes.map(({ wPx, hPx, ...b }) => b);
  $('#ksSave', el).onclick = guard(async () => { await api('/docs/' + d.id, { method: 'PATCH', body: { layout: layout() } }); toast('Đã lưu vị trí ký'); });

  $('#ksSign', el).onclick = guard(async () => {
    if (!ed.boxes.some((b) => b.kind === 'signature')) return toast('Cần ít nhất một ô chữ ký', true);
    const cert = certSel();
    const nS = ed.boxes.filter((b) => b.kind === 'signature').length, nD = ed.boxes.length - nS;
    const m = modal('Xác nhận ký số',
      '<p>Ký hồ sơ <b>' + esc(d.title) + '</b> bằng chữ ký số:</p><div class="alert info"><b>' + esc(cert.subject_cn) + '</b><br><span class="hint">' + esc(cert.subject_o || '') + (cert.mst ? ' · MST ' + esc(cert.mst) : '') + ' · cấp bởi ' + esc(cert.issuer_cn || '') + '</span></div>'
      + '<p class="hint">' + nS + ' ô chữ ký, ' + nD + ' con dấu. Sau khi ký, hồ sơ được khóa và lưu trữ; mọi chỉnh sửa về sau sẽ làm chữ ký mất hiệu lực.</p><p class="hint" id="ksSt"></p>',
      '<button class="btn" data-close>Hủy</button><button class="btn p" id="ksYes">' + ico('sign') + 'Ký ngay</button>');
    $('#ksYes', m.el).onclick = guard(async () => {
      const btn = $('#ksYes', m.el); const st = $('#ksSt', m.el); btn.disabled = true;
      try {
        st.textContent = 'Đang chuẩn bị tài liệu…';
        const ctx = pctx(); const fields = [];
        for (const b of ed.boxes) fields.push({ page: b.page, x: b.x, y: b.y, w: b.w, h: b.h, kind: b.kind, image: await composeBox(b, ctx) });
        const prep = await api(`/docs/${d.id}/prepare`, { method: 'POST', body: { certId: cert.id, fields, layout: layout(), reason: $('#ksReason', el).value } });
        st.textContent = 'Đang ký bằng khóa trong trình duyệt…';
        const key = localKeys.find((k) => k.certId === cert.id);
        const sig = await K.signWithKey(key.privateKey, K.b64ToBytes(prep.signedAttrs));
        st.textContent = 'Đang gắn chữ ký và kiểm tra…';
        await api(`/jobs/${prep.jobId}/complete`, { method: 'POST', body: { signature: K.bytesToB64(sig) } });
        if (typeof aud === 'function') { aud('Ký số hồ sơ', d.title, 'Chờ ký', 'Đã ký · ' + cert.subject_cn, ''); save(); }
        m.close(); toast('Đã ký số và lưu trữ hồ sơ'); nav('doc/' + d.id);
      } catch (e) { btn.disabled = false; st.textContent = ''; throw e; }
    });
  });
}

/* ================= Chữ ký số ================= */
async function vKeys(el) {
  const [{ certs, me: myId, canWrite, isAdmin }, localKeys] = await Promise.all([api('/certs'), keyStore.list()]);
  const mine = certs.filter((c) => c.user_id === myId); const others = certs.filter((c) => c.user_id !== myId);
  const row = (c, mineRow) => {
    const local = mineRow && localKeys.some((k) => k.certId === c.id);
    const stt = c.revoked ? '<span class="pill bad">Đã thu hồi</span>' : new Date(c.not_after) < new Date() ? '<span class="pill bad">Hết hạn</span>'
      : mineRow ? (local ? '<span class="pill ok">Ký được trên máy này</span>' : '<span class="pill mute">Khóa ở máy khác</span>') : esc(c.user_name || '');
    return '<tr><td><b>' + esc(c.subject_cn) + '</b><div class="hint">' + esc(c.subject_o || '') + (c.mst ? ' · MST ' + esc(c.mst) : '') + '</div><div class="hint ks-mono">Số hiệu ' + esc(c.serial) + '</div></td>'
      + '<td>' + (c.source === 'demo' ? '<span class="pill warn">Demo tự tạo</span>' : '<span class="pill mute">Nhập .p12</span>') + '<div class="hint">' + esc(c.issuer_cn || '') + '</div></td>'
      + '<td>' + fmtDay(c.not_before) + ' – ' + fmtDay(c.not_after) + '</td><td>' + stt + '</td>'
      + '<td>' + (!c.revoked && (mineRow || isAdmin) ? '<button class="btn sm d" data-rv="' + c.id + '">Thu hồi</button>' : '') + '</td></tr>';
  };
  const table = (list, mineRow) => '<div class="tw"><table class="t"><thead><tr><th>Chủ thể</th><th>Nguồn</th><th>Hiệu lực</th><th>Trạng thái</th><th></th></tr></thead><tbody>' + list.map((c) => row(c, mineRow)).join('') + '</tbody></table></div>';
  el.innerHTML = head('Chữ ký số', 'Chữ ký số dùng để ký hồ sơ. Khóa bí mật giữ trong trình duyệt của máy này (không xuất ra được), máy chủ chỉ lưu phần chứng thư công khai.',
    canWrite ? '<button class="btn p" id="ksMk">' + ico('plus') + 'Tạo chữ ký số demo</button><button class="btn" id="ksImp">' + ico('upload') + 'Nhập tệp .p12 / .pfx</button>' : '')
    + demoNote
    + '<div class="panel"><div class="ph"><h2>Của tôi</h2></div>' + (mine.length ? table(mine, true) : '<div class="pb">' + empty('Chưa có chữ ký số', canWrite ? 'Tạo chữ ký số demo để thử ký hồ sơ.' : '') + '</div>') + '</div>'
    + (others.length ? '<div class="panel mt"><div class="ph"><h2>Của nhân sự khác</h2></div>' + table(others, false) + '</div>' : '')
    + '<p class="hint mt">Muốn ký trên máy khác: khi tạo, đặt mật khẩu sao lưu để tải tệp .p12, rồi dùng "Nhập tệp .p12" trên máy kia.</p>';
  $$('[data-rv]', el).forEach((b) => b.onclick = guard(async () => { if (!confirmTwice(b)) return; await api('/certs/' + b.dataset.rv, { method: 'DELETE' }); await keyStore.removeByCert(b.dataset.rv); toast('Đã thu hồi chữ ký số'); reload(); }));
  if (!canWrite) return;
  $('#ksMk', el).onclick = () => {
    const u = me(); const c = company();
    const m = modal('Tạo chữ ký số demo', '<div class="fg">'
      + '<div class="f w2"><label>Tên doanh nghiệp</label><input id="kmCo" value="' + esc(c.name) + '"></div>'
      + '<div class="f"><label>Mã số thuế</label><input id="kmMst"></div><div class="f"><label>Tỉnh/thành</label><input id="kmProv"></div>'
      + '<div class="f w2"><label>Người ký (để trống nếu là chứng thư của tổ chức)</label><input id="kmSigner" value="' + esc(u.virtual ? '' : u.name) + '"></div>'
      + '<div class="f"><label>Email</label><input id="kmEmail" type="email" value="' + esc((ACCOUNT && ACCOUNT.email) || '') + '"></div>'
      + '<div class="f"><label>Thời hạn</label><select id="kmYears"><option value="1">1 năm</option><option value="2">2 năm</option><option value="3">3 năm</option></select></div>'
      + '<div class="f w2"><label>Mật khẩu sao lưu .p12 (khuyên dùng, để ký trên máy khác)</label><input id="kmPw" type="password" placeholder="Để trống nếu không sao lưu"></div>'
      + '</div><div class="alert warn mt">Đây là chứng thư thử nghiệm, chỉ để trải nghiệm quy trình. Văn bản cần giá trị pháp lý phải ký bằng chứng thư của nhà cung cấp được cấp phép.</div><p class="hint" id="kmSt"></p>',
      '<button class="btn" data-close>Hủy</button><button class="btn p" id="kmGo">Tạo chữ ký số</button>');
    const v = (id) => $('#' + id, m.el).value.trim();
    $('#kmGo', m.el).onclick = guard(async () => {
      if (!v('kmCo')) return toast('Nhập tên doanh nghiệp', true);
      if (v('kmPw') && v('kmPw').length < 6) return toast('Mật khẩu sao lưu tối thiểu 6 ký tự', true);
      const btn = $('#kmGo', m.el); btn.disabled = true; $('#kmSt', m.el).textContent = 'Đang tạo cặp khóa RSA 2048…';
      try {
        const backup = !!v('kmPw');
        const kp = await K.generateKey(backup);
        const cert = await K.createDemoCert(kp, { company: v('kmCo'), mst: v('kmMst'), signer: v('kmSigner'), email: v('kmEmail'), province: v('kmProv'), years: Number(v('kmYears')) });
        let privateKey = kp.privateKey;
        if (backup) {
          const p12 = await K.exportP12(kp, cert, v('kmPw'));
          download(new Blob([p12], { type: 'application/x-pkcs12' }), 'chu-ky-so-demo-' + (v('kmMst') || (c.code || 'dn')) + '.p12');
          privateKey = (await K.importP12(p12, v('kmPw'))).privateKey; // giữ bản không xuất được
        }
        const r = await api('/certs', { method: 'POST', body: { cert: K.bytesToB64(cert), source: 'demo', label: v('kmSigner') || v('kmCo') } });
        await keyStore.put({ certId: r.id, privateKey, cert: K.bytesToB64(cert), createdAt: new Date().toISOString() });
        m.close(); toast(backup ? 'Đã tạo chữ ký số và tải tệp sao lưu .p12' : 'Đã tạo chữ ký số'); reload();
      } catch (e) { btn.disabled = false; $('#kmSt', m.el).textContent = ''; throw e; }
    });
  };
  $('#ksImp', el).onclick = () => {
    const m = modal('Nhập chữ ký số từ tệp .p12 / .pfx',
      '<div class="fg"><div class="f w2"><label>Tệp</label><input type="file" id="kiFile" accept=".p12,.pfx"></div><div class="f"><label>Mật khẩu tệp</label><input id="kiPw" type="password"></div></div>'
      + '<p class="hint">Tệp được đọc ngay trong trình duyệt, khóa không gửi lên máy chủ. USB token không xuất được tệp .p12; khi tích hợp nhà cung cấp ký từ xa sẽ ký qua ứng dụng của họ.</p>',
      '<button class="btn" data-close>Hủy</button><button class="btn p" id="kiGo">Nhập</button>');
    $('#kiGo', m.el).onclick = guard(async () => {
      const f = $('#kiFile', m.el).files[0]; if (!f) return toast('Chưa chọn tệp', true);
      let res;
      try { res = await K.importP12(new Uint8Array(await f.arrayBuffer()), $('#kiPw', m.el).value); } catch (e) { throw new Error('Không mở được tệp: sai mật khẩu hoặc tệp không hợp lệ'); }
      const info = K.certSummary(res.certs[0]);
      const r = await api('/certs', { method: 'POST', body: { cert: K.bytesToB64(res.certs[0]), chain: res.certs.slice(1).map(K.bytesToB64), source: 'p12', label: info.cn } });
      await keyStore.put({ certId: r.id, privateKey: res.privateKey, cert: K.bytesToB64(res.certs[0]), createdAt: new Date().toISOString() });
      m.close(); toast('Đã nhập chữ ký số ' + info.cn); reload();
    });
  };
}

/* ================= Mẫu chữ ký & con dấu ================= */
async function vAppearance(el) {
  const [{ appearances }, { canWrite, isAdmin, me: myId }] = await Promise.all([api('/appearances'), api('/certs')]);
  const list = (kind) => appearances.filter((a) => a.kind === kind).map((a) => '<div class="ks-ap"><div class="ks-sw big" style="background-image:url(/api/kyso/appearances/' + a.id + '/image)"></div>'
    + '<div class="hint">' + esc(a.label || '') + (a.shared ? ' · dùng chung' : '') + '</div>' + (a.user_id === myId || isAdmin ? '<button class="btn sm d" data-del="' + a.id + '">Xóa</button>' : '') + '</div>').join('') || '<p class="hint">Chưa có.</p>';
  el.innerHTML = head('Mẫu chữ ký & con dấu', 'Hình hiển thị trên hồ sơ khi ký. Giá trị pháp lý nằm ở chữ ký số đi kèm, không nằm ở hình ảnh.', '')
    + '<div class="ks-two eq"><div class="panel"><div class="ph"><h2>Hình chữ ký</h2></div><div class="pb"><div class="ks-aps">' + list('signature') + '</div>'
    + (canWrite ? '<h3 class="mt">Thêm hình chữ ký</h3><div class="tabs"><button class="on" data-t="draw">Vẽ tay</button><button data-t="up">Tải ảnh</button></div>'
      + '<div id="apDraw"><canvas class="ks-pad" id="apPad"></canvas><div class="row mt" style="gap:8px"><button class="btn sm" id="apClr">Xóa nét</button><input id="apLabel" placeholder="Tên mẫu" style="flex:1"><button class="btn sm p" id="apSaveDraw">Lưu</button></div></div>'
      + '<div id="apUp" hidden><input type="file" accept="image/*" id="apSigFile"><label class="ks-chk"><input type="checkbox" id="apSigBg" checked> Xóa nền trắng</label><button class="btn sm p mt" id="apSaveUp">Lưu</button></div>' : '')
    + '</div></div><div class="panel"><div class="ph"><h2>Con dấu</h2></div><div class="pb"><div class="ks-aps">' + list('stamp') + '</div>'
    + (canWrite ? '<h3 class="mt">Thêm con dấu</h3><div class="f"><label>Ảnh chụp hoặc scan con dấu</label><input type="file" accept="image/*" id="apStFile"></div><label class="ks-chk"><input type="checkbox" id="apStBg" checked> Xóa nền trắng</label>'
      + '<div class="f mt"><label>Tên mẫu</label><input id="apStLabel" placeholder="VD: Dấu tròn công ty"></div>'
      + (isAdmin ? '<label class="ks-chk"><input type="checkbox" id="apStShared" checked> Cho mọi nhân sự trong doanh nghiệp dùng</label>' : '')
      + '<button class="btn sm p mt" id="apSaveSt">Lưu con dấu</button>' : '')
    + '</div></div></div>';
  $$('[data-del]', el).forEach((b) => b.onclick = guard(async () => { if (!confirmTwice(b)) return; await api('/appearances/' + b.dataset.del, { method: 'DELETE' }); reload(); }));
  if (!canWrite) return;
  $$('.tabs button', el).forEach((b) => b.onclick = () => { $$('.tabs button', el).forEach((x) => x.classList.toggle('on', x === b)); $('#apDraw', el).hidden = b.dataset.t !== 'draw'; $('#apUp', el).hidden = b.dataset.t !== 'up'; });
  const pad = $('#apPad', el); const dpr = window.devicePixelRatio || 1;
  pad.width = pad.clientWidth * dpr; pad.height = pad.clientHeight * dpr;
  const g = pad.getContext('2d'); g.scale(dpr, dpr); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#0b3a8c'; g.lineWidth = 2.6;
  let drawing = false, drawn = false;
  pad.onpointerdown = (e) => { drawing = drawn = true; pad.setPointerCapture(e.pointerId); g.beginPath(); g.moveTo(e.offsetX, e.offsetY); };
  pad.onpointermove = (e) => { if (drawing) { g.lineTo(e.offsetX, e.offsetY); g.stroke(); } };
  pad.onpointerup = () => { drawing = false; };
  $('#apClr', el).onclick = () => { g.clearRect(0, 0, pad.width, pad.height); drawn = false; };
  const saveAp = async (kind, image, label, shared) => { await api('/appearances', { method: 'POST', body: { kind, image, label, shared } }); toast('Đã lưu mẫu'); reload(); };
  $('#apSaveDraw', el).onclick = guard(async () => { if (!drawn) return toast('Hãy ký vào khung', true); await saveAp('signature', trimCanvas(pad).toDataURL('image/png'), $('#apLabel', el).value || 'Chữ ký tay'); });
  $('#apSaveUp', el).onclick = guard(async () => { const f = $('#apSigFile', el).files[0]; if (!f) return toast('Chưa chọn ảnh', true); await saveAp('signature', await imageToPng(f, $('#apSigBg', el).checked), f.name); });
  $('#apSaveSt', el).onclick = guard(async () => { const f = $('#apStFile', el).files[0]; if (!f) return toast('Chưa chọn ảnh', true); await saveAp('stamp', await imageToPng(f, $('#apStBg', el).checked), $('#apStLabel', el).value || f.name, ($('#apStShared', el) || {}).checked); });
}

function trimCanvas(c) {
  const g = c.getContext('2d'); const { width: w, height: h } = c; const d = g.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 <= x0) return c;
  const p = 8; x0 = Math.max(0, x0 - p); y0 = Math.max(0, y0 - p); x1 = Math.min(w, x1 + p); y1 = Math.min(h, y1 + p);
  const o = document.createElement('canvas'); o.width = x1 - x0; o.height = y1 - y0; o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o;
}
async function imageToPng(file, removeWhite) {
  const url = URL.createObjectURL(file); const img = await loadImg(url); URL.revokeObjectURL(url);
  const k = Math.min(1, 1200 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
  if (removeWhite) {
    const id = g.getImageData(0, 0, c.width, c.height); const px = id.data;
    for (let i = 0; i < px.length; i += 4) { const m = Math.min(px[i], px[i + 1], px[i + 2]); if (m > 225) px[i + 3] = 0; else if (m > 180) px[i + 3] = Math.round(px[i + 3] * (225 - m) / 45); }
    g.putImageData(id, 0, 0);
  }
  return trimCanvas(c).toDataURL('image/png');
}

// Module nạp sau khi app đã vẽ: vẽ lại nếu đang ở trang ký số.
if (typeof render.last === 'string' && render.last.startsWith('kyso')) render();
