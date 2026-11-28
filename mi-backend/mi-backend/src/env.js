'use strict';
/* Nạp .env đơn giản (không cần thư viện). Biến môi trường đã có sẽ được ưu tiên. */
const fs = require('fs'), path = require('path');

function loadEnv(file) {
  const f = file || path.join(__dirname, '..', '.env');
  let txt;
  try { txt = fs.readFileSync(f, 'utf8'); } catch (e) { return; }
  txt.split(/\r?\n/).forEach(line => {
    line = line.trim();
    if (!line || line.startsWith('#')) return;
    const i = line.indexOf('=');
    if (i < 1) return;
    const k = line.slice(0, i).trim();
    let v = line.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[k] === undefined) process.env[k] = v;
  });
}

module.exports = { loadEnv };
