// Thẻ Yêu cầu: doanh nghiệp hỏi, kế toán trả lời.
import { $, call, chon, due, esc, khachList, key, lam, ME, nguoiList, nhieuNguoi, send, toast, trangHtml, when, type Any, type Tab } from './chung';
import { field, hop, val } from './hop';
const TT: [string, string][] = [['', 'Mọi trạng thái'], ['ke_toan', 'Chờ kế toán trả lời'], ['doanh_nghiep', 'Chờ doanh nghiệp'], ['xong', 'Đã xong']];
let D: Any = { items: [], counts: {} }, tt = '', kh = '', ng = '', trang = 1, box: HTMLElement, mark = '', chu = '', khoa = key(), dang = '';
const load = async () => { D = await call('yeu-cau?' + new URLSearchParams({ trang: String(trang), ...(tt && { tt }), ...(kh && { lk: kh }), ...(ng && { nguoi: ng }) })); trang = D.trang; const s = JSON.stringify(D), moi = s !== mark; mark = s; return moi; };
const st = (t: Any) => (t.status === 'xong' ? '<span class="pill ok">Đã xong</span>' : t.status === 'doanh_nghiep' ? '<span class="pill">Chờ doanh nghiệp</span>' : due(t.due_at, 'Trả lời trước')) + (t.urgent && t.status !== 'xong' ? '<span class="pill bad">Gấp</span>' : '');
function list(el: HTMLElement) {
  el.innerHTML = `<div class="page-h"><div><h1>Yêu cầu từ doanh nghiệp</h1><p>Hỏi đáp ngoài các lỗi đã nhắc trong từng bộ. Không tính phí theo lượt.</p></div></div><div class="k-l k-loc">${chon('k-ytt', 'Lọc theo trạng thái', TT.map(([k, l]) => [k, k ? `${l} (${D.counts[k] || 0})` : l]), tt)}${ME.links.length > 1 ? chon('k-ykh', 'Lọc theo khách', khachList(), kh) : ''}${nhieuNguoi() ? chon('k-yng', 'Lọc theo người phụ trách', nguoiList(), ng) : ''}</div>${D.items.map((t: Any) => `<a class="k-row card" href="#yeu-cau/${t.id}"><span class="k-l">${st(t)}</span><b>${t.title == null ? 'Nội dung chỉ hai bên xem' : esc(t.title)}</b><span class="muted">${esc(t.tenant)}, ${esc(t.topic)}${t.doc_no ? ', ' + esc(t.doc_no) : ''}</span></a>`).join('') || `<p class="card empty">${tt || kh || ng ? 'Không có yêu cầu nào khớp với bộ lọc.' : 'Chưa có yêu cầu nào.'}</p>`}${trangHtml(D, 'yêu cầu')}`;
}
async function thread(el: HTMLElement, id: string) {
  const { yc: t, tin } = await call('yeu-cau/' + encodeURIComponent(id)); if (dang !== id) { dang = id; chu = ''; khoa = key(); }
  el.innerHTML = `<p><a href="#yeu-cau">Tất cả yêu cầu</a></p><div class="page-h"><div><h1>${esc(t.title)}</h1><p>${esc(t.tenant)}, ${esc(t.topic)}${t.doc_no ? ', phiếu ' + esc(t.doc_no) : ''}</p></div><div class="k-l">${st(t)}</div></div>${t.shared_at ? '<p class="alert info">Salefronts đang được nhờ xem yêu cầu này. Cả hai bên đều thấy dòng này.</p>' : ''}
    <section class="card card-b k-nl">${tin.map((m: Any) => `<div class="k-msg${m.side === 'kt' ? ' me' : ''}"><span class="muted">${esc(m.author)}${m.side === 'dn' ? ', ' + esc(t.tenant) : ''}, ${esc(when(m.created_at))}</span>${m.body ? `<p>${esc(m.body)}</p>` : ''}${m.file_name ? `<button type="button" class="btn sm" data-tep="${m.id}" data-mime="${esc(m.file_mime)}" data-ten="${esc(m.file_name)}">${esc(m.file_name)}</button>` : ''}</div>`).join('') || '<p class="muted">Doanh nghiệp chưa viết thêm nội dung.</p>'}</section>
    ${t.status === 'xong' ? '<p class="muted">Yêu cầu đã đóng.</p>' : !lam('traloi') ? '' : `<form id="k-tl" class="card card-b"><div class="field"><label for="k-body">Trả lời</label><textarea class="input" id="k-body" rows="4" maxlength="4000">${esc(chu)}</textarea></div><div class="field"><label for="k-tep">Đính kèm ảnh hoặc PDF (không bắt buộc)</label><input type="file" id="k-tep" accept="image/*,application/pdf"></div><div class="k-l"><button class="btn p" type="submit">Gửi trả lời</button><button class="btn" type="button" data-mau>Câu trả lời mẫu</button>${t.shared_at ? '' : '<button class="btn" type="button" data-sf>Nhờ Salefronts xem</button>'}</div></form>`}<div id="k-pg" class="k-pg" hidden></div>`;
  el.querySelectorAll<HTMLButtonElement>('[data-tep]').forEach((b) => b.addEventListener('click', async () => { const { xem } = await import('./xem'); const box = $('k-pg'); box.hidden = false; void xem(box, { name: b.dataset.ten!, mime: b.dataset.mime!, path: `tep-yeu-cau/${b.dataset.tep}?yc=${t.id}` }); box.scrollIntoView(); }));
  el.querySelector('[data-mau]')?.addEventListener('click', () => void mau());
  $('k-body')?.addEventListener('input', (e) => { chu = (e.target as HTMLTextAreaElement).value; });
  $('k-tl')?.addEventListener('submit', (e) => { e.preventDefault(); const f = ($('k-tep') as HTMLInputElement).files![0]; if (!chu.trim() && !f) { toast('Nhập nội dung trả lời hoặc đính kèm tệp.', true); return; }
    void send((e.target as HTMLElement).querySelector('.p'), async () => { const d = new FormData(); d.append('body', chu); d.append('key', khoa); if (f) d.append('file', f, f.name); await call('tra-loi/' + t.id, d); chu = ''; khoa = key(); await load(); await thread(el, id); return 'Đã gửi trả lời'; }); });
  el.querySelector<HTMLButtonElement>('[data-sf]')?.addEventListener('click', (e) => send(e.currentTarget as HTMLButtonElement, async () => { await call('nho-salefronts/' + t.id, {}); await thread(el, id); return 'Salefronts xem được yêu cầu này từ bây giờ'; }));
}
/** Chèn câu mẫu của đơn vị vào ô trả lời, lưu ô đang viết thành mẫu, hoặc xóa mẫu. */
async function mau() {
  const o = $('k-body') as HTMLTextAreaElement; let M: Any[]; try { M = (await call('mau')).items; } catch (e) { toast((e as Error).message, true); return; }
  const ds = () => M.map((m) => `<div class="k-mau"><div><b>${esc(m.title)}</b><p class="muted">${esc(m.body.slice(0, 160))}${m.body.length > 160 ? '…' : ''}</p></div><button type="button" class="btn sm" data-chen="${m.id}">Chèn</button><button type="button" class="btn sm" data-xm="${m.id}" aria-label="Xóa mẫu ${esc(m.title)}">Xóa</button></div>`).join('') || '<p class="muted">Đơn vị chưa có câu mẫu nào. Viết câu trả lời rồi lưu lại thành mẫu.</p>';
  const d = hop('Câu trả lời mẫu', `<div id="k-ml" class="k-cuon">${ds()}</div>${o.value.trim() ? field('mt', 'Lưu nội dung đang viết thành mẫu, đặt tên', '', 'maxlength="80" placeholder="Ví dụ: Hóa đơn nhận trễ"') : ''}`, o.value.trim() ? 'Lưu mẫu' : 'Đóng', async () => { if (!o.value.trim()) return; await call('mau', { title: val('mt'), body: o.value }); toast('Đã lưu câu mẫu'); }, async () => {});
  d.addEventListener('click', async (e) => { const x = (e.target as HTMLElement).closest('button')?.dataset; if (x?.chen) { o.value = chu = (chu.trim() ? chu.trimEnd() + '\n' : '') + M.find((m) => String(m.id) === x.chen)!.body; d.close(); o.focus(); } if (x?.xm) try { await call('mau-xoa', { id: +x.xm }); M = M.filter((m) => String(m.id) !== x.xm); $('k-ml').innerHTML = ds(); } catch (er) { toast((er as Error).message, true); } });
}
function bind() {
  const loc = () => void load().then(() => list(box), (e) => toast(e.message, true));
  box.addEventListener('change', (e) => { const t = e.target as HTMLSelectElement; if (t.id === 'k-ytt') tt = t.value; else if (t.id === 'k-ykh') kh = t.value; else if (t.id === 'k-yng') ng = t.value; else return; trang = 1; loc(); });
  box.addEventListener('click', (e) => { const p = (e.target as HTMLElement).closest<HTMLElement>('[data-trang]')?.dataset.trang; if (p) { trang = +p; loc(); scrollTo(0, 0); } });
}
export const yeuCau: Tab = {
  key: 'yeu-cau', label: 'Yêu cầu', count: () => D.cho || 0, busy: () => !!chu,
  async show(el, arg) { if (box !== el) { box = el; bind(); } await load(); if (arg) await thread(el, arg); else list(el); },
  async poll() { const moi = await load(); if (moi && location.hash === '#yeu-cau') list(box); return moi; },
};
