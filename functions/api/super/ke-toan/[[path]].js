// Cổng kế toán, API cho Superadmin. Danh sách API khai trong functions/_lib/ketoan/.
import { serve } from '../../../_lib/ketoan/index.js';
export const onRequest = serve('super');
