// Cổng kế toán, API cho đơn vị kế toán (phiên kiểm tra ở _lib/ketoan/cong.js). Danh sách API khai trong functions/_lib/ketoan/.
import { serve } from '../../_lib/ketoan/index.js';
export const onRequest = serve('firm');
