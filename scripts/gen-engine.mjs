// Sinh functions/_lib/engine.js từ phần ENGINE FIFO của public/app/app.js (thuần logic, không phụ thuộc DOM),
// để API /api/v1 và MCP tính tồn kho, LOT, sổ kho đúng y như ứng dụng web. Chạy: node scripts/gen-engine.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';
const src = readFileSync('public/app/app.js', 'utf8');
const start = src.indexOf('/* =====================================================================\n   MANAGEMENT INVENTORY – FIFO ENGINE');
const end = src.indexOf('\nconst esc=');
if (start < 0 || end < 0 || end < start) { console.error('gen-engine: không tìm thấy phần ENGINE trong public/app/app.js'); process.exit(1); }
const names = ['COST_TYPES', 'KIND_INFO', 'OUT_TYPES_SAFE', 'NOLOT', 'pk', 'lotOf', 'replay', 'buildEvents', 'allPairs', 'docPairs', 'rebuildAll', 'allLayers', 'allAllocs', 'allLedger', 'createDoc', 'validateDoc', 'reverseBlockers', 'errMsg', 'checkIntegrity', 'costReceiptIds', 'nextId', 'idTaken', 'prodOf', 'prodCalc', 'prodInputs', 'prodOutputs', 'prodWip', 'prodDrift', 'prodDone'];
const body = src.slice(start, end);
const out = '// TỆP SINH TỰ ĐỘNG từ public/app/app.js bởi scripts/gen-engine.mjs. Không sửa tay.\n'
  + '/* eslint-disable */\nconst LANG = \'vi\';\nconst OUT_TYPES_SAFE = {Sales:\'Bán hàng\',Internal:\'Xuất nội bộ\',Other:\'Xuất khác\',Custom:\'Tự tạo lý do\'};\n'
  + body + '\n\nexport { ' + names.join(', ') + ' };\n';
if (process.argv.includes('--check')) {
  const cur = readFileSync('functions/_lib/engine.js', 'utf8');
  if (cur !== out) { console.error('functions/_lib/engine.js chưa khớp app.js. Chạy: node scripts/gen-engine.mjs'); process.exit(1); }
  console.log('engine.js khớp app.js');
} else { writeFileSync('functions/_lib/engine.js', out); console.log('Đã sinh functions/_lib/engine.js (' + out.length + ' byte)'); }
