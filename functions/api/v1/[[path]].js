// REST API mở cho hệ thống khác (xác thực bằng API key của doanh nghiệp, không dùng cookie).
//   Header: Authorization: Bearer sfw_xxxxxxxx_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
//   GET  /api/v1                          thông tin key, doanh nghiệp, phạm vi quyền
//   GET  /api/v1/openapi.json             đặc tả OpenAPI (công khai)
//   GET  /api/v1/overview                 tổng quan: tồn theo kho, chứng từ chờ xử lý, cảnh báo
//   GET  /api/v1/products[?q&category&status&withStock&limit&offset]   GET /api/v1/products/:idOrCode
//   GET  /api/v1/warehouses
//   GET  /api/v1/customers | /suppliers[?q&kind]  GET /api/v1/customers/:idOrCode
//   GET  /api/v1/stock[?product&warehouse&category&groupBy=product|warehouse|lot|location&asOf]
//   GET  /api/v1/lots[?product&warehouse&lot&openOnly&expiringWithinDays&olderThanDays&sort=fifo|expiry|value]
//   GET  /api/v1/documents[?kind&status&from&to&partner&warehouse&product&q]   GET /api/v1/documents/:idOrNo[?kind]
//   GET  /api/v1/ledger[?product&warehouse&lot&from&to&order]
//   GET  /api/v1/search?q=
//   GET  /api/v1/debts[?party=customer|supplier&partner&outstandingOnly]      (finance:read)
//   GET  /api/v1/payments[?type=REC|PAY&party&partner&from&to]                (finance:read)
//   GET  /api/v1/compliance[?kind&status&from&to&exportOnly&includeComplete]  phiếu thiếu tệp bắt buộc / thông tin xuất khẩu
//   GET  /api/v1/bk02[?month=YYYY-MM]                                           (finance:read) Bảng kê 02 mẫu 02/TNDN
//   POST /api/v1/documents/receipts | /documents/outbounds                     (docs:write) tạo phiếu Nháp / Chờ duyệt
//   PUT  /api/v1/documents/outbounds/:idOrNo/export-info                       (docs:write) ghi thông tin xuất khẩu
//   PUT  /api/v1/products/:code | /customers/:code | /suppliers/:code          (master:write) thêm hoặc cập nhật theo mã
import { json, fail, readJson } from '../../_lib/auth.js';
import { authenticate, needScope, logCall } from '../../_lib/apikeys.js';
import * as A from '../../_lib/whapi.js';
import { openapi } from '../../_lib/openapi.js';
import { serverFault } from '../../_lib/syslog.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-API-Key, Idempotency-Key',
  'Access-Control-Max-Age': '86400',
};
const withCors = (res) => { const r = new Response(res.body, res); for (const [k, v] of Object.entries(CORS)) r.headers.set(k, v); return r; };

export async function onRequest(context) {
  const { request, env, params } = context;
  const parts = (Array.isArray(params.path) ? params.path : params.path ? [params.path] : []).map(decodeURIComponent);
  const path = '/' + parts.join('/');
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (path === '/openapi.json' && request.method === 'GET') return withCors(json(openapi(new URL(request.url).origin)));

  const t0 = Date.now();
  const a = await authenticate(env, request);
  if (!a.ok) return withCors(a.res);
  const auth = a.auth;
  context.data.apiAuth = auth;
  let res, err;
  try { res = await route(context, auth, parts, path); }
  catch (e) {
    if (e instanceof A.ApiErr) res = fail(e.status, e.message, e.extra);
    else res = serverFault(context, e);
  }
  if (res.status >= 400 && !err) { try { err = (await res.clone().json()).message; } catch { /* bỏ qua */ } }
  context.waitUntil(logCall(env, request, auth, { channel: 'rest', path: request.method + ' ' + path + (new URL(request.url).search || ''), status: res.status, ms: Date.now() - t0, error: err }));
  const out = withCors(res);
  out.headers.set('X-RateLimit-Limit', String(auth.rateLimit));
  return out;
}

async function route(context, auth, parts, path) {
  const { request, env } = context;
  const m = request.method;
  const q = Object.fromEntries(new URL(request.url).searchParams);
  const ctx = new A.Ctx(env, auth);
  const [r0, r1, r2, r3] = parts;
  const read = () => needScope(auth, 'read');

  if (m === 'GET') {
    let deny = read(); if (deny) return deny;
    if (!r0) return json(await A.me(ctx));
    if (r0 === 'overview') return json(await A.overview(ctx, q));
    if (r0 === 'products') return json(r1 ? await A.getProduct(ctx, r1) : await A.listProducts(ctx, q));
    if (r0 === 'warehouses') return json(await A.listWarehouses(ctx));
    if (r0 === 'customers' || r0 === 'suppliers') { const t = r0 === 'customers' ? 'customer' : 'supplier'; return json(r1 ? await A.getPartner(ctx, t, r1) : await A.listPartners(ctx, t, q)); }
    if (r0 === 'stock') return json(await A.getStock(ctx, q));
    if (r0 === 'lots') return json(await A.listLots(ctx, q));
    if (r0 === 'documents' && !r3) {
      if (r1 && r2) return json(await A.getDocument(ctx, { kind: r1, id: r2 }));
      if (r1 && A.DOC_KINDS.includes(r1)) return json(await A.listDocuments(ctx, { ...q, kind: r1 }));
      return json(r1 ? await A.getDocument(ctx, { kind: q.kind, id: r1 }) : await A.listDocuments(ctx, q));
    }
    if (r0 === 'ledger') return json(await A.getLedger(ctx, q));
    if (r0 === 'search') return json(await A.search(ctx, q));
    if (r0 === 'compliance') return json(await A.compliance(ctx, q));
    if (r0 === 'bk02') { deny = needScope(auth, 'finance:read'); if (deny) return deny; return json(await A.bk02(ctx, q)); }
    if (r0 === 'documents' && r1 === 'outbounds' && r2 && r3 === 'export-info') { const d = await A.getDocument(ctx, { kind: 'outbounds', id: r2 }); return json({ no: d.no, exportInfo: d.exportInfo || null }); }
    if (r0 === 'debts' || r0 === 'payments') {
      deny = needScope(auth, 'finance:read'); if (deny) return deny;
      return json(r0 === 'debts' ? await A.debts(ctx, q) : await A.listPayments(ctx, q));
    }
    return fail(404, 'Không có API ' + path + '. Xem /api/v1/openapi.json.');
  }

  if (m === 'POST' && r0 === 'documents' && r1 && !r2) {
    const deny = needScope(auth, 'docs:write'); if (deny) return deny;
    const body = await readJson(request); if (!body || typeof body !== 'object') return fail(400, 'Nội dung JSON không hợp lệ.');
    if (!body.externalRef && request.headers.get('Idempotency-Key')) body.externalRef = request.headers.get('Idempotency-Key');
    const out = await A.createDocument(ctx, r1, body);
    return json(out, out.created ? 201 : 200);
  }

  if ((m === 'PUT' || m === 'PATCH') && r0 === 'documents' && r1 === 'outbounds' && r2 && r3 === 'export-info') {
    const deny = needScope(auth, 'docs:write'); if (deny) return deny;
    const body = await readJson(request); if (!body || typeof body !== 'object') return fail(400, 'Nội dung JSON không hợp lệ.');
    return json(await A.updateExportInfo(ctx, r2, body));
  }

  if ((m === 'PUT' || m === 'POST') && A.MASTER_ENTITIES.includes(r0)) {
    const deny = needScope(auth, 'master:write'); if (deny) return deny;
    const body = await readJson(request); if (!body || typeof body !== 'object') return fail(400, 'Nội dung JSON không hợp lệ.');
    if (r1) body.code = r1;
    const out = await A.upsertMaster(ctx, r0, body);
    return json(out, out.created ? 201 : 200);
  }
  return fail(405, 'Phương thức ' + m + ' không hỗ trợ cho ' + path + '.');
}
