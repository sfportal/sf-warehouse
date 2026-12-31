// Khung xem giấy tờ của cổng kế toán: vẽ ảnh và PDF lên canvas, có dấu người xem, không có nút tải.
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ME, blob, esc } from './chung';
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
export type Tep = { name: string; mime: string; path: string };
let turn = 0, task: { destroy: () => unknown } | null = null;
export async function xem(box: HTMLElement, f: Tep, zoom = 1) {
  const n = ++turn, live = () => n === turn && box.isConnected; task?.destroy(); task = null;
  box.innerHTML = '<p class="muted">Đang mở…</p>'; box.dataset.dau = [ME.firm, ME.email, new Date().toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })].join(' · ');
  try {
    const b = await blob(f.path); if (!live()) return;
    if (!/pdf/.test(f.mime)) {
      const p = await createImageBitmap(b), c = document.createElement('canvas'); if (!live()) return;
      c.width = p.width; c.height = p.height; c.getContext('2d')!.drawImage(p, 0, 0); show(c, f.name); box.replaceChildren(c);
    } else {
      const t = pdfjs.getDocument({ data: new Uint8Array(await b.arrayBuffer()) }); task = t; const doc = await t.promise; if (!live()) return; box.replaceChildren();
      for (let i = 1; i <= doc.numPages; i++) {
        const pg = await doc.getPage(i), w = pg.getViewport({ scale: 1 }).width, vp = pg.getViewport({ scale: (1400 * Math.max(1, zoom)) / w }), c = document.createElement('canvas'); if (!live()) return;
        c.width = vp.width; c.height = vp.height; show(c, f.name + ', trang ' + i); box.append(c); await pg.render({ canvas: c, canvasContext: c.getContext('2d')!, viewport: vp }).promise; if (!live()) return;
      }
    }
  } catch (e) { if (live()) box.innerHTML = `<p class="alert bad">${esc((e as Error).message)}</p>`; }
  function show(c: HTMLCanvasElement, label: string) { c.setAttribute('role', 'img'); c.setAttribute('aria-label', label); c.style.width = zoom * 100 + '%'; c.addEventListener('contextmenu', (e) => e.preventDefault()); }
}
