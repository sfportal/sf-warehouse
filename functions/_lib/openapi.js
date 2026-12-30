// Đặc tả OpenAPI 3.1 của REST API /api/v1 (phục vụ công khai tại /api/v1/openapi.json, không chứa dữ liệu).
import pkg from '../../package.json';

const p = (name, description, schema = { type: 'string' }, required = false) => ({ name, in: 'query', description, required, schema });
const path = (name, description) => ({ name, in: 'path', required: true, description, schema: { type: 'string' } });
const paging = [p('limit', 'Số dòng tối đa (1–500, mặc định 50)', { type: 'integer' }), p('offset', 'Bỏ qua bao nhiêu dòng đầu', { type: 'integer' })];
const ok = (description) => ({ 200: { description, content: { 'application/json': { schema: { type: 'object' } } } }, 401: { $ref: '#/components/responses/Unauthorized' }, 403: { $ref: '#/components/responses/Forbidden' }, 429: { $ref: '#/components/responses/RateLimited' } });
const get = (summary, scope, params = [], description) => ({ get: { summary, description, tags: [scope], parameters: params, responses: ok(summary), 'x-scope': scope } });
const KINDS = ['openings', 'receipts', 'costs', 'outbounds', 'returns', 'disposals', 'adjustments'];

export function openapi(origin) {
  return {
    openapi: '3.1.0',
    info: {
      title: 'SF Warehouse API', version: pkg.version,
      description: 'API mở của SF Warehouse cho hệ thống khác. Mỗi API key thuộc một doanh nghiệp, có phạm vi quyền (read, finance:read, docs:write, master:write) và có thể giới hạn theo kho. '
        + 'Tạo key ở trang "API & MCP" (quản trị viên). Gửi key bằng header Authorization: Bearer <key>. Tham số product, warehouse, partner nhận id hoặc mã. '
        + 'Chứng từ tạo qua API luôn ở trạng thái Nháp hoặc Chờ duyệt; việc duyệt và ghi sổ làm trong ứng dụng. MCP server cho AI ở ' + origin + '/mcp.',
    },
    servers: [{ url: origin + '/api/v1' }],
    security: [{ bearer: [] }],
    components: {
      securitySchemes: { bearer: { type: 'http', scheme: 'bearer', description: 'API key dạng sfw_xxxxxxxx_xxxxxxxx…' } },
      responses: {
        Unauthorized: { description: 'Thiếu, sai, hết hạn hoặc đã thu hồi API key' },
        Forbidden: { description: 'API key không có phạm vi quyền cần thiết hoặc không được xem kho này' },
        RateLimited: { description: 'Vượt giới hạn số yêu cầu mỗi phút của key' },
      },
      schemas: {
        ReceiptInput: { type: 'object', required: ['warehouse', 'supplier', 'lines'], properties: {
          warehouse: { type: 'string' }, supplier: { type: 'string' }, date: { type: 'string', format: 'date' }, no: { type: 'string', description: 'Bỏ trống để tự đánh số' },
          invoiceNo: { type: 'string' }, purchaseDoc: { enum: ['invoice', 'bk02'] }, bkNo: { type: 'string' }, dueDate: { type: 'string', format: 'date' }, deliverer: { type: 'string' }, note: { type: 'string' },
          externalRef: { type: 'string', description: 'Chống tạo trùng: gọi lại với cùng giá trị sẽ trả chứng từ đã tạo' }, submit: { type: 'boolean', description: 'true = Chờ duyệt' },
          lines: { type: 'array', items: { type: 'object', required: ['product', 'qty', 'price'], properties: { product: { type: 'string' }, lot: { type: 'string' }, location: { type: 'string' }, qty: { type: 'number' }, price: { type: 'number' }, mfgDate: { type: 'string', format: 'date' }, expDate: { type: 'string', format: 'date' } } } } } },
        OutboundInput: { type: 'object', required: ['warehouse', 'lines'], properties: {
          warehouse: { type: 'string' }, outType: { enum: ['Sales', 'Internal', 'Other', 'Custom'], description: 'Mặc định Sales. Phiếu xuất nguyên liệu cho sản xuất (Production) lập trong ứng dụng, API chỉ đọc' }, customer: { type: 'string' }, outReason: { type: 'string' }, date: { type: 'string', format: 'date' }, no: { type: 'string' },
          refNo: { type: 'string' }, containerNo: { type: 'string' }, sealNo: { type: 'string' }, dueDate: { type: 'string', format: 'date' }, note: { type: 'string' }, externalRef: { type: 'string' }, submit: { type: 'boolean' },
          lines: { type: 'array', items: { type: 'object', required: ['product', 'qty'], properties: { product: { type: 'string' }, qty: { type: 'number' }, price: { type: 'number' }, note: { type: 'string' } } } } } },
        ExportInfo: { type: 'object', description: 'Chỉ gửi trường cần đổi', properties: { msvt: { type: 'string', description: 'Mã số vùng trồng' }, packCode: { type: 'string', description: 'Mã cơ sở đóng gói' }, destCountry: { type: 'string' }, contractNo: { type: 'string' }, incoterms: { enum: ['EXW', 'FCA', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP'] }, borderGate: { type: 'string' }, customsNo: { type: 'string' }, bolNo: { type: 'string' }, phytoNo: { type: 'string' }, coNo: { type: 'string' }, invoiceNo: { type: 'string' }, vatNo: { type: 'string' }, customsDate: { type: 'string', format: 'date' }, vatDate: { type: 'string', format: 'date' }, labNo: { type: 'string' } } },
        Product: { type: 'object', properties: { name: { type: 'string' }, barcode: { type: 'string', description: 'Mã vạch đơn vị tính chính (nhiều mã cách nhau dấu phẩy)' }, altBarcode: { type: 'string', description: 'Mã vạch thùng / bao (đơn vị quy đổi)' }, unit: { type: 'string' }, altUnit: { type: 'string' }, altFactor: { type: 'number' }, category: { type: 'string' }, spec: { type: 'string' }, kind: { type: 'string' }, vat: { type: 'string' }, minStock: { type: 'number' }, weightKg: { type: 'number' }, trackLot: { type: 'boolean' }, status: { enum: ['Active', 'Inactive'] },
          ptype: { type: 'string', description: 'Ngành vật tư nông nghiệp: Phân bón, Thuốc bảo vệ thực vật, Giống cây trồng…' }, regNo: { type: 'string', description: 'Số đăng ký / QĐ lưu hành' }, regExpiry: { type: 'string', format: 'date' }, ingredient: { type: 'string', description: 'Hoạt chất / thành phần' }, maker: { type: 'string' }, toxic: { enum: ['', 'I', 'II', 'III', 'IV'] }, shelfMonths: { type: 'number', description: 'Hạn dùng (tháng)' },
          brand: { type: 'string', description: 'Ngành FMCG: nhãn hàng' }, declNo: { type: 'string', description: 'Ngành FMCG: số công bố sản phẩm' }, noExpiry: { type: 'boolean', description: 'Ngành FMCG: hàng không có hạn dùng' } } },
        Partner: { type: 'object', properties: { name: { type: 'string' }, kind: { type: 'string' }, tax: { type: 'string' }, phone: { type: 'string' }, email: { type: 'string' }, contact: { type: 'string' }, address: { type: 'string' }, country: { type: 'string' }, idNo: { type: 'string' }, area: { type: 'number', description: 'Diện tích ha (thành viên hợp tác xã)' }, planQty: { type: 'number', description: 'Sản lượng đăng ký kg (thành viên hợp tác xã)' }, msvt: { type: 'string', description: 'Mã số vùng trồng (nhà cung cấp)' }, csdg: { type: 'string', description: 'Mã cơ sở đóng gói (nhà cung cấp)' }, bank: { type: 'string' }, note: { type: 'string' }, status: { enum: ['Active', 'Inactive'] } } },
      },
    },
    paths: {
      '/': get('Thông tin API key, doanh nghiệp, phạm vi quyền', 'read'),
      '/overview': get('Tổng quan: tồn theo kho, chứng từ chờ xử lý, cảnh báo', 'read', [p('expiringDays', 'Cảnh báo LOT hết hạn trong N ngày (mặc định 30)', { type: 'integer' })]),
      '/products': get('Danh sách sản phẩm', 'read', [p('q', 'Tìm theo mã, tên'), p('category', 'Nhóm'), p('status', 'Active | Inactive'), p('withStock', 'Kèm tồn hiện tại', { type: 'boolean' }), ...paging]),
      '/products/{ref}': {
        ...get('Chi tiết sản phẩm, tồn theo kho, LOT còn tồn', 'read', [path('ref', 'Id hoặc mã sản phẩm')]),
        put: { summary: 'Thêm hoặc cập nhật sản phẩm theo mã', tags: ['master:write'], parameters: [path('ref', 'Mã sản phẩm')], requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Product' } } } }, responses: ok('Sản phẩm sau khi lưu'), 'x-scope': 'master:write' },
      },
      '/warehouses': get('Danh sách kho và vị trí', 'read'),
      '/customers': get('Danh sách khách hàng', 'read', [p('q', 'Tìm theo mã, tên, SĐT, MST'), p('kind', 'Loại'), ...paging]),
      '/customers/{ref}': { ...get('Chi tiết khách hàng', 'read', [path('ref', 'Id hoặc mã')]), put: { summary: 'Thêm hoặc cập nhật khách hàng theo mã', tags: ['master:write'], parameters: [path('ref', 'Mã khách hàng')], requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Partner' } } } }, responses: ok('Khách hàng sau khi lưu') } },
      '/suppliers': get('Danh sách nhà cung cấp', 'read', [p('q', 'Tìm theo mã, tên, SĐT, MST, CCCD'), p('kind', 'Loại'), ...paging]),
      '/suppliers/{ref}': { ...get('Chi tiết nhà cung cấp', 'read', [path('ref', 'Id hoặc mã')]), put: { summary: 'Thêm hoặc cập nhật nhà cung cấp theo mã', tags: ['master:write'], parameters: [path('ref', 'Mã nhà cung cấp')], requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Partner' } } } }, responses: ok('Nhà cung cấp sau khi lưu') } },
      '/stock': get('Tồn kho FIFO', 'read', [p('product', 'Id hoặc mã sản phẩm'), p('warehouse', 'Id hoặc mã kho'), p('category', 'Nhóm'), p('groupBy', 'product | warehouse | lot | location'), p('asOf', 'Tồn tại cuối ngày YYYY-MM-DD'), p('includeZero', 'Kèm sản phẩm tồn 0', { type: 'boolean' }), ...paging]),
      '/lots': get('LOT / FIFO layer', 'read', [p('product', 'Id hoặc mã'), p('warehouse', 'Id hoặc mã kho'), p('lot', 'Một phần mã LOT'), p('openOnly', 'Chỉ LOT còn tồn (mặc định true)', { type: 'boolean' }), p('expiringWithinDays', 'HSD trong N ngày', { type: 'integer' }), p('olderThanDays', 'Nhập trước N ngày', { type: 'integer' }), p('sort', 'fifo | expiry | value'), ...paging]),
      '/documents': get('Danh sách chứng từ (mới nhất trước)', 'read', [p('kind', KINDS.join(' | ')), p('status', 'DRAFT,SUBMITTED,APPROVED,POSTED,CANCELLED (phân cách dấu phẩy)'), p('from', 'Từ ngày'), p('to', 'Đến ngày'), p('partner', 'Mã, id hoặc tên đối tác'), p('warehouse', 'Id hoặc mã kho'), p('product', 'Có dòng chứa sản phẩm'), p('q', 'Số phiếu, hóa đơn, container, LOT…'), ...paging]),
      '/documents/{ref}': get('Chi tiết chứng từ (phiếu xuất đã ghi sổ kèm phân bổ FIFO, giá vốn, lãi gộp; phiếu nhập / xuất kèm tệp đính kèm, nhóm bắt buộc còn thiếu; phiếu xuất khẩu kèm thông tin xuất khẩu)', 'read', [path('ref', 'Id hoặc số phiếu'), p('kind', 'Loại chứng từ')]),
      '/documents/receipts': { post: { summary: 'Tạo phiếu nhập (Nháp / Chờ duyệt)', tags: ['docs:write'], parameters: [{ name: 'Idempotency-Key', in: 'header', schema: { type: 'string' }, description: 'Giống externalRef' }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/ReceiptInput' } } } }, responses: { 201: { description: 'Đã tạo' }, 200: { description: 'Đã tồn tại (externalRef trùng)' }, 422: { description: 'Chứng từ chưa hợp lệ' } }, 'x-scope': 'docs:write' } },
      '/documents/outbounds': { post: { summary: 'Tạo phiếu xuất (Nháp / Chờ duyệt)', tags: ['docs:write'], parameters: [{ name: 'Idempotency-Key', in: 'header', schema: { type: 'string' } }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/OutboundInput' } } } }, responses: { 201: { description: 'Đã tạo' }, 200: { description: 'Đã tồn tại (externalRef trùng)' }, 422: { description: 'Chứng từ chưa hợp lệ' } }, 'x-scope': 'docs:write' } },
      '/documents/outbounds/{ref}/export-info': {
        ...get('Thông tin xuất khẩu của phiếu xuất', 'read', [path('ref', 'Id hoặc số phiếu xuất')]),
        put: { summary: 'Ghi thông tin xuất khẩu (MSVT, mã đóng gói, số tờ khai, vận đơn, KDTV, hóa đơn…)', description: 'Không đổi tồn kho nên áp dụng cả khi phiếu đã ghi sổ; có ghi nhật ký. PATCH cũng được.', tags: ['docs:write'], parameters: [path('ref', 'Id hoặc số phiếu xuất')], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/ExportInfo' } } } }, responses: ok('Thông tin xuất khẩu sau khi lưu'), 'x-scope': 'docs:write' },
      },
      '/compliance': get('Phiếu nhập / xuất thiếu tệp đính kèm bắt buộc hoặc thông tin xuất khẩu', 'read', [p('kind', 'receipts | outbounds'), p('status', 'Mặc định POSTED'), p('from', 'Từ ngày'), p('to', 'Đến ngày'), p('exportOnly', 'Chỉ phiếu xuất khẩu', { type: 'boolean' }), p('includeComplete', 'Kèm phiếu đã đủ', { type: 'boolean' }), ...paging]),
      '/bk02': get('Bảng kê 02 (mẫu 02/TNDN) theo tháng', 'finance:read', [p('month', 'YYYY-MM, mặc định tháng hiện tại')]),
      '/ledger': get('Sổ kho chi tiết', 'read', [p('product', 'Id hoặc mã'), p('warehouse', 'Id hoặc mã kho'), p('lot', 'Một phần mã LOT'), p('from', 'Từ ngày'), p('to', 'Đến ngày'), p('order', 'desc | asc'), ...paging]),
      '/search': get('Tìm nhanh sản phẩm, đối tác, chứng từ, LOT', 'read', [p('q', 'Từ khóa', { type: 'string' }, true)]),
      '/debts': get('Công nợ phải thu / phải trả', 'finance:read', [p('party', 'customer | supplier'), p('partner', 'Mã đối tác để xem chi tiết'), p('outstandingOnly', 'Chỉ đối tác còn nợ', { type: 'boolean' }), ...paging]),
      '/payments': get('Phiếu thu / chi', 'finance:read', [p('type', 'REC | PAY'), p('party', 'customer | supplier'), p('partner', 'Mã, id hoặc tên'), p('from', 'Từ ngày'), p('to', 'Đến ngày'), p('q', 'Số phiếu, ghi chú'), ...paging]),
    },
  };
}
