// Cổng kế toán, API cho doanh nghiệp. Danh sách API khai trong functions/_lib/ketoan/.
import { serve } from '../../_lib/ketoan/index.js';
export const onRequest = serve('tenant');
