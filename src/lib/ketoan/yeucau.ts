// Thẻ Yêu cầu: doanh nghiệp hỏi, kế toán trả lời.
import { $, call, due, esc, key, ME, send, toast, when, type Any, type Tab } from './chung';
let L: Any[] = [], mark = '', chu = '', khoa = key(), dang = '';
const load = async () => { L = (await call('yeu-cau')).items; const s = JSON.stringify(L), moi = s !== mark; mark = s; return moi; };
const st = (t: Any) => (t.status === 'xong' ? '<span class="pill ok">Đã xong</span>' : t.status === 'doanh_nghiep' ? '<span class="pill">Chờ doanh nghiệp</span>' : due(t.due_at, 'Trả lời trước')) + (t.urgent && t.status !== 'xong' ? '<span class="pill bad">Gấp</span>' : '');
function list(el: HTMLElement) {
  el.innerHTML = `<div class="page-h"><div><h1>Yêu cầu từ doanh nghiệp</h1><p>Hỏi đáp ngoài các lỗi đã nhắc trong từng bộ. Không tính phí theo lượt.</p></div></div>${L.map((t) => `<a class="k-row card" href="#yeu-cau/${t.id}"><span class="k-l">${st(t)}</span><b>${t.title == null ? 'Nội dung chỉ hai bên xem' : esc(t.title)}</b><span class="muted">${esc(t.tenant)}, ${esc(t.topic)}${t.doc_no ? ', ' + esc(t.doc_no) : ''}</span></a>`).join('') || '<p class="card empty">Chưa có yêu cầu nào.</p>'}`;
}
async function thread(el: HTMLElement, id: string) {
  const { yc: t, tin } = await call('yeu-cau/' + encodeURIComponent(id)); if (dang !== id) { dang = id; chu = ''; khoa = key(); }
  el.innerHTML = `<p><a href="#yeu-cau">Tất cả yêu cầu</a></p><div class="page-h"><div><h1>${esc(t.title)}</h1><p>${esc(t.tenant)}, ${esc(t.topic)}${t.doc_no ? ', phiếu ' + esc(t.doc_no) : ''}</p></div><div class="k-l">${st(t)}</div></div>${t.shared_at ? '<p class="alert info">Salefronts đang được nhờ xem yêu cầu này. Cả hai bên đều thấy dòng này.</p>' : ''}
    <section class="card card-b k-nl">${tin.map((m: Any) => `<div class="k-msg${m.side === 'kt' ? ' me' : ''}"><span class="muted">${esc(m.author)}${m.side === 'dn' ? ', ' + esc(t.tenant) : ''}, ${esc(when(m.created_at))}</span>${m.body ? `<p>${esc(m.body)}</p>` : ''}${m.file_name ? `<button type="button" class="btn sm" data-tep="${m.id}" data-mime="${esc(m.file_mime)}" data-ten="${esc(m.file_name)}">${esc(m.file_name)}</button>` : ''}</div>`).join('') || '<p class="muted">Doanh nghiệp chưa viết thêm nội dung.</p>'}</section>
    ${t.status === 'xong' ? '<p class="muted">Yêu cầu đã đóng.</p>' : ME.via ? '' : `<form id="k-tl" class="card card-b"><div class="field"><label for="k-body">Trả lời</label><textarea class="input" id="k-body" rows="4" maxlength="4000">${esc(chu)}</textarea></div><div class="field"><label for="k-tep">Đính kèm ảnh hoặc PDF (không bắt buộc)</label><input type="file" id="k-tep" accept="image/*,application/pdf"></div><div class="k-l"><button class="btn p" type="submit">Gửi trả lời</button>${t.shared_at ? '' : '<button class="btn" type="button" data-sf>Nhờ Salefronts xem</button>'}</div></form>`}<div id="k-pg" class="k-pg" hidden></div>`;
  el.querySelectorAll<HTMLButtonElement>('[data-tep]').forEach((b) => b.addEventListener('click', async () => { const { xem } = await import('./xem'); const box = $('k-pg'); box.hidden = false; void xem(box, { name: b.dataset.ten!, mime: b.dataset.mime!, path: `tep-yeu-cau/${b.dataset.tep}?yc=${t.id}` }); box.scrollIntoView(); }));
  $('k-body')?.addEventListener('input', (e) => { chu = (e.target as HTMLTextAreaElement).value; });
  $('k-tl')?.addEventListener('submit', (e) => { e.preventDefault(); const f = ($('k-tep') as HTMLInputElement).files![0]; if (!chu.trim() && !f) { toast('Nhập nội dung trả lời hoặc đính kèm tệp.', true); return; }
    void send((e.target as HTMLElement).querySelector('.p'), async () => { const d = new FormData(); d.append('body', chu); d.append('key', khoa); if (f) d.append('file', f, f.name); await call('tra-loi/' + t.id, d); chu = ''; khoa = key(); await load(); await thread(el, id); return 'Đã gửi trả lời'; }); });
  el.querySelector<HTMLButtonElement>('[data-sf]')?.addEventListener('click', (e) => send(e.currentTarget as HTMLButtonElement, async () => { await call('nho-salefronts/' + t.id, {}); await thread(el, id); return 'Salefronts xem được yêu cầu này từ bây giờ'; }));
}
export const yeuCau: Tab = {
  key: 'yeu-cau', label: 'Yêu cầu', count: () => L.filter((t) => t.status === 'ke_toan').length, busy: () => !!chu,
  async show(el, arg) { await load(); if (arg) await thread(el, arg); else list(el); },
  async poll() { const moi = await load(); if (moi && location.hash === '#yeu-cau') list($('k-main')); return moi; },
};
