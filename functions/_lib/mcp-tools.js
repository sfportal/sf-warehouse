// Danh sách tool MCP cho AI. Mỗi tool gọi cùng lớp dữ liệu với REST API (whapi.js) và yêu cầu một phạm vi quyền.
import * as A from './whapi.js';

const S = (props, required = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
const str = (description, extra) => ({ type: 'string', description, ...(extra || {}) });
const int = (description, extra) => ({ type: 'integer', description, ...(extra || {}) });
const boolean = (description) => ({ type: 'boolean', description });
const date = (description) => ({ type: 'string', description: description + ' (YYYY-MM-DD)', pattern: '^\\d{4}-\\d{2}-\\d{2}$' });
const paging = { limit: int('Số dòng tối đa (mặc định 50, tối đa 500)', { minimum: 1, maximum: 500 }), offset: int('Bỏ qua bao nhiêu dòng đầu (phân trang)', { minimum: 0 }) };
const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const KINDS = ['openings', 'receipts', 'costs', 'outbounds', 'returns', 'disposals', 'adjustments'];

export const TOOLS = [
  {
    name: 'warehouse_overview', scope: 'read', title: 'Tổng quan kho',
    description: 'Bức tranh tổng quan của doanh nghiệp: tồn kho và giá trị theo từng kho, số chứng từ đang Nháp / Chờ duyệt / Đã duyệt, cảnh báo sắp hết hàng, LOT sắp hết hạn, LOT tồn lâu, lỗi FIFO. Nên gọi đầu tiên để nắm bối cảnh.',
    inputSchema: S({ expiringDays: int('Cảnh báo LOT hết hạn trong bao nhiêu ngày tới (mặc định 30)', { minimum: 1, maximum: 365 }) }),
    run: (c, a) => A.overview(c, a),
  },
  {
    name: 'search', scope: 'read', title: 'Tìm nhanh',
    description: 'Tìm cùng lúc sản phẩm, khách hàng, nhà cung cấp, chứng từ (số phiếu, số hóa đơn, container, seal, bảng kê) và LOT theo từ khóa. Gõ không dấu vẫn khớp. Dùng khi chỉ biết tên hoặc mã gần đúng.',
    inputSchema: S({ q: str('Từ khóa, tối thiểu 2 ký tự'), limit: int('Số kết quả tối đa mỗi nhóm (mặc định 10)', { minimum: 1, maximum: 50 }) }, ['q']),
    run: (c, a) => A.search(c, a),
  },
  {
    name: 'list_products', scope: 'read', title: 'Danh sách sản phẩm',
    description: 'Danh mục sản phẩm (mã, tên, ĐVT, quy đổi, nhóm, tồn tối thiểu). withStock=true để kèm tồn và giá trị hiện tại.',
    inputSchema: S({ q: str('Lọc theo mã, tên, tên khác, quy cách'), category: str('Nhóm sản phẩm'), status: str('Active hoặc Inactive', { enum: ['Active', 'Inactive'] }), withStock: boolean('Kèm số tồn và giá trị tồn'), ...paging }),
    run: (c, a) => A.listProducts(c, a),
  },
  {
    name: 'get_product', scope: 'read', title: 'Chi tiết sản phẩm',
    description: 'Một sản phẩm theo id hoặc mã: thông tin, tồn theo kho, các LOT còn tồn theo thứ tự FIFO (LOT cũ xuất trước) kèm giá vốn đơn vị.',
    inputSchema: S({ product: str('Id hoặc mã sản phẩm') }, ['product']),
    run: (c, a) => A.getProduct(c, a.product),
  },
  {
    name: 'list_warehouses', scope: 'read', title: 'Danh sách kho',
    description: 'Các kho (mà API key được phép xem) và vị trí lưu kho trong từng kho.',
    inputSchema: S({}),
    run: (c) => A.listWarehouses(c),
  },
  {
    name: 'list_partners', scope: 'read', title: 'Khách hàng / nhà cung cấp',
    description: 'Danh sách khách hàng (type=customer) hoặc nhà cung cấp (type=supplier): mã, tên, loại, MST, SĐT, người liên hệ, địa chỉ, tài khoản ngân hàng.',
    inputSchema: S({ type: str('customer hoặc supplier', { enum: ['customer', 'supplier'] }), q: str('Lọc theo mã, tên, SĐT, MST, CCCD'), kind: str('Loại (vd: Nhà vườn, Lái cá nhân, Xuất khẩu, Nội địa)'), ...paging }, ['type']),
    run: (c, a) => A.listPartners(c, a.type, a),
  },
  {
    name: 'get_stock', scope: 'read', title: 'Tồn kho',
    description: 'Tồn kho hiện tại (hoặc tại cuối một ngày với asOf) tính theo FIFO, nhóm theo sản phẩm, sản phẩm + kho, LOT hoặc vị trí. Trả số lượng, giá trị, giá vốn bình quân và tổng.',
    inputSchema: S({ product: str('Id hoặc mã sản phẩm'), warehouse: str('Id hoặc mã kho'), category: str('Nhóm sản phẩm'), groupBy: str('Cách nhóm (mặc định product)', { enum: ['product', 'warehouse', 'lot', 'location'] }), asOf: date('Tồn tại cuối ngày'), includeZero: boolean('Kèm sản phẩm tồn bằng 0 (khi groupBy=product)'), ...paging }),
    run: (c, a) => A.getStock(c, a),
  },
  {
    name: 'list_lots', scope: 'read', title: 'LOT / FIFO layer',
    description: 'Các LOT (FIFO layer): ngày nhập, chứng từ nguồn, số lượng gốc, còn lại, giá vốn, NSX, HSD, nhà cung cấp, vị trí. Lọc LOT sắp hết hạn (expiringWithinDays) hoặc tồn lâu (olderThanDays).',
    inputSchema: S({ product: str('Id hoặc mã sản phẩm'), warehouse: str('Id hoặc mã kho'), lot: str('Một phần mã LOT'), openOnly: boolean('Chỉ LOT còn tồn (mặc định true)'),
      expiringWithinDays: int('Chỉ LOT có HSD trong số ngày tới', { minimum: 0 }), olderThanDays: int('Chỉ LOT nhập trước số ngày này', { minimum: 0 }), sort: str('fifo (mặc định), expiry, value', { enum: ['fifo', 'expiry', 'value'] }), ...paging }),
    run: (c, a) => A.listLots(c, a),
  },
  {
    name: 'list_documents', scope: 'read', title: 'Danh sách chứng từ',
    description: 'Chứng từ kho mới nhất trước: tồn đầu kỳ, phiếu nhập, chi phí thu mua, phiếu xuất, hoàn hàng, hủy hàng, điều chỉnh. Trạng thái: DRAFT (Nháp), SUBMITTED (Chờ duyệt), APPROVED (Đã duyệt), POSTED (Đã ghi sổ), CANCELLED (Đã hủy/đảo).',
    inputSchema: S({ kind: str('Loại chứng từ', { enum: KINDS }), status: str('Một hoặc nhiều trạng thái, cách nhau dấu phẩy, vd "DRAFT,SUBMITTED"'), from: date('Từ ngày'), to: date('Đến ngày'),
      partner: str('Mã, id hoặc tên khách hàng / nhà cung cấp'), warehouse: str('Id hoặc mã kho'), product: str('Có dòng chứa sản phẩm này'), q: str('Tìm theo số phiếu, hóa đơn, container, seal, LOT, ghi chú'), ...paging }),
    run: (c, a) => A.listDocuments(c, a),
  },
  {
    name: 'get_document', scope: 'read', title: 'Chi tiết chứng từ',
    description: 'Một chứng từ theo id hoặc số phiếu (vd NK001, XK012): dòng chi tiết, đối tác, lịch sử trạng thái. Phiếu xuất đã ghi sổ kèm phân bổ FIFO theo LOT, giá vốn và lãi gộp.',
    inputSchema: S({ ref: str('Id hoặc số chứng từ'), kind: str('Loại chứng từ (không bắt buộc, giúp tìm nhanh hơn)', { enum: KINDS }) }, ['ref']),
    run: (c, a) => A.getDocument(c, a),
  },
  {
    name: 'get_ledger', scope: 'read', title: 'Sổ kho',
    description: 'Sổ chi tiết nhập xuất tồn (mỗi dòng là một lần nhập, xuất, hoàn, hủy, chuyển LOT) kèm tổng nhập, xuất, giá trị trong khoảng. Mặc định mới nhất trước.',
    inputSchema: S({ product: str('Id hoặc mã sản phẩm'), warehouse: str('Id hoặc mã kho'), lot: str('Một phần mã LOT'), from: date('Từ ngày'), to: date('Đến ngày'), order: str('desc (mặc định) hoặc asc', { enum: ['asc', 'desc'] }), ...paging }),
    run: (c, a) => A.getLedger(c, a),
  },
  {
    name: 'get_debts', scope: 'finance:read', title: 'Công nợ',
    description: 'Công nợ phải thu khách hàng (party=customer) hoặc phải trả nhà cung cấp (party=supplier): tổng phát sinh, đã thanh toán, còn nợ, quá hạn. Có partner thì trả chi tiết từng chứng từ và phiếu thu chi của đối tác đó.',
    inputSchema: S({ party: str('customer (phải thu) hoặc supplier (phải trả)', { enum: ['customer', 'supplier'] }), partner: str('Mã hoặc id đối tác để xem chi tiết'), outstandingOnly: boolean('Chỉ đối tác còn nợ (mặc định true)'), ...paging }, ['party']),
    run: (c, a) => A.debts(c, a),
  },
  {
    name: 'list_payments', scope: 'finance:read', title: 'Phiếu thu / chi',
    description: 'Phiếu thu (REC) và phiếu chi (PAY): ngày, đối tác, số tiền, hình thức, chứng từ được thanh toán, giao dịch ngân hàng đối chiếu.',
    inputSchema: S({ type: str('REC (thu) hoặc PAY (chi)', { enum: ['REC', 'PAY'] }), party: str('customer hoặc supplier', { enum: ['customer', 'supplier'] }), partner: str('Mã, id hoặc tên đối tác'), from: date('Từ ngày'), to: date('Đến ngày'), q: str('Tìm theo số phiếu, ghi chú'), ...paging }),
    run: (c, a) => A.listPayments(c, a),
  },
  {
    name: 'create_receipt_draft', scope: 'docs:write', title: 'Tạo phiếu nhập nháp',
    description: 'Tạo phiếu nhập kho ở trạng thái Nháp (hoặc Chờ duyệt nếu submit=true). KHÔNG ghi sổ: người có quyền sẽ duyệt và ghi sổ trong ứng dụng. Xác nhận lại với người dùng trước khi gọi. Dùng externalRef để tránh tạo trùng khi gọi lại.',
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    inputSchema: S({
      warehouse: str('Id hoặc mã kho'), supplier: str('Id hoặc mã nhà cung cấp'), date: date('Ngày chứng từ, mặc định hôm nay'), invoiceNo: str('Số hóa đơn'), purchaseDoc: str('invoice (hóa đơn) hoặc bk02 (bảng kê 02)', { enum: ['invoice', 'bk02'] }), bkNo: str('Số bảng kê'),
      dueDate: date('Hạn thanh toán'), deliverer: str('Người giao hàng'), note: str('Ghi chú'), externalRef: str('Mã tham chiếu bên ngoài, chống tạo trùng'), submit: boolean('Gửi duyệt ngay (Chờ duyệt)'),
      lines: { type: 'array', minItems: 1, maxItems: 500, description: 'Các dòng hàng', items: S({ product: str('Id hoặc mã sản phẩm'), lot: str('Mã LOT (bắt buộc nếu sản phẩm theo dõi LOT)'), location: str('Vị trí lưu kho'), qty: { type: 'number', exclusiveMinimum: 0, description: 'Số lượng theo ĐVT chính' }, price: { type: 'number', minimum: 0, description: 'Đơn giá mua' }, mfgDate: date('Ngày sản xuất'), expDate: date('Hạn sử dụng') }, ['product', 'qty', 'price']) },
    }, ['warehouse', 'supplier', 'lines']),
    run: (c, a) => A.createDocument(c, 'receipts', a),
  },
  {
    name: 'create_outbound_draft', scope: 'docs:write', title: 'Tạo phiếu xuất nháp',
    description: 'Tạo phiếu xuất kho ở trạng thái Nháp (hoặc Chờ duyệt nếu submit=true). KHÔNG ghi sổ; khi ghi sổ hệ thống tự phân bổ FIFO. Có cảnh báo nếu tồn hiện tại không đủ. Xác nhận lại với người dùng trước khi gọi.',
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    inputSchema: S({
      warehouse: str('Id hoặc mã kho'), outType: str('Sales (bán hàng, mặc định), Internal, Other, Custom', { enum: ['Sales', 'Internal', 'Other', 'Custom'] }), customer: str('Id hoặc mã khách hàng (bắt buộc khi Sales)'), outReason: str('Lý do (bắt buộc khi Custom)'),
      date: date('Ngày chứng từ, mặc định hôm nay'), refNo: str('Số hợp đồng / đơn hàng'), containerNo: str('Số container'), sealNo: str('Số seal'), dueDate: date('Hạn thanh toán'), note: str('Ghi chú'), externalRef: str('Mã tham chiếu bên ngoài, chống tạo trùng'), submit: boolean('Gửi duyệt ngay (Chờ duyệt)'),
      lines: { type: 'array', minItems: 1, maxItems: 500, description: 'Các dòng hàng', items: S({ product: str('Id hoặc mã sản phẩm'), qty: { type: 'number', exclusiveMinimum: 0, description: 'Số lượng theo ĐVT chính' }, price: { type: 'number', minimum: 0, description: 'Đơn giá bán' }, note: str('Ghi chú dòng') }, ['product', 'qty']) },
    }, ['warehouse', 'lines']),
    run: (c, a) => A.createDocument(c, 'outbounds', a),
  },
  {
    name: 'upsert_product', scope: 'master:write', title: 'Thêm / sửa sản phẩm',
    description: 'Thêm sản phẩm mới hoặc cập nhật sản phẩm có sẵn theo mã (chỉ sửa các trường được gửi). Xác nhận với người dùng trước khi gọi.',
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: S({ code: str('Mã sản phẩm'), name: str('Tên'), unit: str('ĐVT chính, vd Kg'), altUnit: str('ĐVT phụ'), altFactor: { type: 'number', description: '1 ĐVT phụ = bao nhiêu ĐVT chính' }, category: str('Nhóm'), spec: str('Quy cách'), kind: str('Chủng loại'), vat: str('Thuế suất, vd 0%'), minStock: { type: 'number', description: 'Tồn tối thiểu cảnh báo' }, weightKg: { type: 'number', description: 'Trọng lượng kg / ĐVT' }, trackLot: boolean('Theo dõi LOT'), status: str('Active/Inactive', { enum: ['Active', 'Inactive'] }) }, ['code']),
    run: (c, a) => A.upsertMaster(c, 'products', a),
  },
  {
    name: 'upsert_partner', scope: 'master:write', title: 'Thêm / sửa khách hàng, nhà cung cấp',
    description: 'Thêm mới hoặc cập nhật theo mã một khách hàng (type=customer) hoặc nhà cung cấp (type=supplier). Chỉ sửa các trường được gửi. Xác nhận với người dùng trước khi gọi.',
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    inputSchema: S({ type: str('customer hoặc supplier', { enum: ['customer', 'supplier'] }), code: str('Mã'), name: str('Tên'), kind: str('Loại'), tax: str('MST'), phone: str('SĐT'), email: str('Email'), contact: str('Người liên hệ'), address: str('Địa chỉ'), country: str('Quốc gia (khách hàng)'), idNo: str('CCCD (nhà cung cấp cá nhân)'), bank: str('Tài khoản ngân hàng'), note: str('Ghi chú'), status: str('Active/Inactive', { enum: ['Active', 'Inactive'] }) }, ['type', 'code']),
    run: (c, a) => { const { type, ...b } = a; if (!['customer', 'supplier'].includes(type)) throw new A.ApiErr(400, 'type phải là customer hoặc supplier.'); if (type === 'supplier') delete b.country; else delete b.idNo; return A.upsertMaster(c, type === 'supplier' ? 'suppliers' : 'customers', b); },
  },
];
for (const t of TOOLS) if (!t.annotations) t.annotations = RO;

export const toolsFor = (scopes) => TOOLS.filter((t) => scopes.includes(t.scope));
