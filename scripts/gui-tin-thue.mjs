// Lịch GitHub Actions chạy tệp này: đọc ba trang nhà nước rồi gửi nguyên văn cho ứng dụng, ứng dụng tự tách tin và lọc.
// Phiếu xác nhận do GitHub cấp cho từng lượt chạy (id-token: write), không có mật khẩu nào.
import { SOURCES, getPage } from '../functions/_lib/tin-thue.js';

const APP = 'https://sf-warehouse.pages.dev/api/tin-thue';
const { ACTIONS_ID_TOKEN_REQUEST_URL: url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: tok } = process.env;
if (!url || !tok) throw new Error('Chỉ chạy trong GitHub Actions có quyền id-token: write');

async function read(u, host) {
  for (let i = 0; ; i++) {
    try { return await getPage(u, host, fetch); } catch (e) { if (i >= 2) { console.log('Chưa đọc được', u, String(e.message)); return null; } await new Promise((r) => setTimeout(r, 5000)); }
  }
}
let bad = 0;
for (const s of SOURCES) {
  const pages = {}; for (const u of s.urls) pages[u] = await read(u, s.host);
  const t = await fetch(url + '&audience=' + encodeURIComponent(APP), { headers: { Authorization: 'Bearer ' + tok } });
  if (!t.ok) throw new Error('Không xin được phiếu xác nhận: ' + t.status);
  const r = await fetch(APP, { method: 'PUT', headers: { Authorization: 'Bearer ' + (await t.json()).value, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: s.id, pages }), signal: AbortSignal.timeout(60000) });
  const b = await r.text(); console.log(s.host, r.status, b.slice(0, 200));
  if (!r.ok || JSON.parse(b).err) bad++;
}
if (bad) { console.log(bad + ' nguồn chưa đủ, lượt sau sẽ thử lại.'); process.exitCode = 1; }
