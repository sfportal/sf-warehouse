-- Nhóm tệp đính kèm (hợp đồng, chứng từ tiền mặt, biên bản giao nhận, vận đơn, hóa đơn GTGT, hóa đơn thương mại, tờ khai hải quan…). Tệp cũ coi như nhóm "Khác".
ALTER TABLE attachments ADD COLUMN category TEXT;
