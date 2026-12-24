// MCP server (Model Context Protocol, Streamable HTTP, không giữ phiên) cho AI truy cập dữ liệu kho.
//   Địa chỉ: POST /mcp   (header Authorization: Bearer <API key>)
//            POST /mcp/<API key>   (cho công cụ không đặt được header; key nằm trong URL nên chỉ dùng khi bắt buộc)
// Tool hiện ra theo phạm vi quyền của API key; mọi lần gọi tool được ghi nhật ký.
import { json } from '../_lib/auth.js';
import { authenticate, logCall } from '../_lib/apikeys.js';
import { toolsFor } from '../_lib/mcp-tools.js';
import { Ctx, ApiErr } from '../_lib/whapi.js';
import { serverFault, faultText } from '../_lib/syslog.js';
import pkg from '../../package.json';

const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-API-Key, Mcp-Session-Id, Mcp-Protocol-Version, Accept',
  'Access-Control-Expose-Headers': 'Mcp-Session-Id, WWW-Authenticate',
};
const reply = (body, status = 200, extra = {}) => {
  const r = body == null ? new Response(null, { status }) : json(body, status);
  for (const [k, v] of Object.entries({ ...CORS, ...extra })) r.headers.set(k, v);
  return r;
};
const rpcErr = (id, code, message, data) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data ? { data } : {}) } });

const INSTRUCTIONS = `Đây là dữ liệu kho của một doanh nghiệp trên SF Warehouse (quản lý tồn kho FIFO theo LOT).
- Gọi warehouse_overview trước để nắm tồn kho, chứng từ chờ xử lý và cảnh báo.
- Tra mã chưa rõ bằng search; mọi tham số product, warehouse, partner nhận id hoặc mã.
- Số lượng tính theo ĐVT chính của sản phẩm; tiền tính bằng VND.
- Giá vốn theo FIFO: LOT nhập trước xuất trước; get_document của phiếu xuất đã ghi sổ cho phân bổ LOT và lãi gộp.
- Tool tạo chứng từ chỉ tạo bản Nháp/Chờ duyệt, không ghi sổ; luôn xác nhận với người dùng trước khi tạo hoặc sửa dữ liệu.`;

export async function onRequest(context) {
  const { request, env, params } = context;
  if (request.method === 'OPTIONS') return reply(null, 204);
  const seg = Array.isArray(params.path) ? params.path : params.path ? [params.path] : [];
  const pathKey = seg[0] && /^sfw_/.test(seg[0]) ? seg[0] : null;
  if (seg.length && !pathKey) return reply({ message: 'Không có địa chỉ này. MCP server ở /mcp.' }, 404);

  if (request.method === 'GET') {
    // Không mở luồng SSE do máy chủ chủ động gửi (máy chủ không giữ phiên).
    return reply({ message: 'SF Warehouse MCP server. Gửi JSON-RPC bằng POST tới địa chỉ này, kèm header Authorization: Bearer <API key>.' }, 405, { Allow: 'POST, OPTIONS' });
  }
  if (request.method === 'DELETE') return reply(null, 204);
  if (request.method !== 'POST') return reply({ message: 'Dùng POST.' }, 405, { Allow: 'POST, OPTIONS' });

  const a = await authenticate(env, request, pathKey);
  if (!a.ok) {
    const r = a.res; const body = await r.json();
    return reply(rpcErr(null, -32001, body.message, { code: body.code }), r.status, r.status === 401 ? { 'WWW-Authenticate': 'Bearer realm="sf-warehouse", error="invalid_token"' } : {});
  }
  const auth = a.auth;
  context.data.apiAuth = auth;
  let msg;
  try { msg = JSON.parse(await request.text()); } catch { return reply(rpcErr(null, -32700, 'Parse error: nội dung không phải JSON.'), 400); }

  const batch = Array.isArray(msg);
  const list = batch ? msg : [msg];
  if (!list.length) return reply(rpcErr(null, -32600, 'Invalid Request: lô rỗng.'), 400);
  const out = [];
  for (const m of list) { const r = await handle(context, auth, m); if (r) out.push(r); }
  if (!out.length) return reply(null, 202); // chỉ có notification / response
  const extra = {};
  const init = list.find((m) => m && m.method === 'initialize');
  if (init) extra['Mcp-Session-Id'] = 'stateless-' + crypto.randomUUID();
  return reply(batch ? out : out[0], 200, extra);
}

async function handle(context, auth, m) {
  const { env, request } = context;
  if (!m || m.jsonrpc !== '2.0' || typeof m.method !== 'string') {
    if (m && m.jsonrpc === '2.0' && (m.result !== undefined || m.error !== undefined)) return null; // response từ client
    return rpcErr(m && m.id, -32600, 'Invalid Request.');
  }
  const isNote = m.id === undefined || m.id === null;
  const ok = (result) => (isNote ? null : { jsonrpc: '2.0', id: m.id, result });
  const p = m.params || {};
  switch (m.method) {
    case 'initialize': {
      const v = VERSIONS.includes(p.protocolVersion) ? p.protocolVersion : VERSIONS[0];
      return ok({
        protocolVersion: v,
        capabilities: { tools: { listChanged: false }, logging: {} },
        serverInfo: { name: 'sf-warehouse', title: 'SF Warehouse · ' + auth.tenant.name, version: pkg.version },
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping': return ok({});
    case 'logging/setLevel': return ok({});
    case 'tools/list':
      return ok({ tools: toolsFor(auth.scopes).map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema, annotations: { title: t.title, ...t.annotations } })) });
    case 'resources/list': return ok({ resources: [] });
    case 'resources/templates/list': return ok({ resourceTemplates: [] });
    case 'prompts/list': return ok({ prompts: [] });
    case 'tools/call': {
      const t0 = Date.now();
      const tool = toolsFor(auth.scopes).find((t) => t.name === p.name);
      if (!tool) {
        context.waitUntil(logCall(env, request, auth, { channel: 'mcp', path: String(p.name || ''), status: 404, ms: 0, error: 'Không có tool hoặc thiếu quyền' }));
        return rpcErr(m.id, -32602, 'Không có tool "' + p.name + '" hoặc API key không có quyền dùng tool này.');
      }
      let status = 200, error = null, result;
      try {
        const data = await tool.run(new Ctx(env, auth), (p.arguments && typeof p.arguments === 'object') ? p.arguments : {});
        result = { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data, isError: false };
      } catch (e) {
        status = e instanceof ApiErr ? e.status : 500;
        if (status === 500) serverFault(context, e);
        error = e instanceof ApiErr ? e.message : faultText(context);
        result = { content: [{ type: 'text', text: 'Lỗi: ' + error + (e.extra && e.extra.errors ? '\n- ' + e.extra.errors.join('\n- ') : '') }], isError: true };
      }
      context.waitUntil(logCall(env, request, auth, { channel: 'mcp', path: tool.name, status, ms: Date.now() - t0, error }));
      return ok(result);
    }
    default:
      if (m.method.startsWith('notifications/')) return null;
      return rpcErr(m.id, -32601, 'Method not found: ' + m.method);
  }
}
