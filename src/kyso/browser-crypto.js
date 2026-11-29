// Gói mã hóa chạy trong trình duyệt cho mục Ký số: tạo/nhập chữ ký số, ký dữ liệu. Khóa bí mật không rời máy.
// Build: npm run build:kyso → public/app/kyso/kyso-crypto.js
import forge from 'node-forge';
import { bytesToBin } from '../../functions/_lib/kyso/bytes.js';
export { generateKey, createDemoCert, signWithKey, importP12, exportP12 } from '../../functions/_lib/kyso/democert.js';
export { bytesToB64, b64ToBytes } from '../../functions/_lib/kyso/bytes.js';

export function certSummary(der) {
  const c = forge.pki.certificateFromAsn1(forge.asn1.fromDer(bytesToBin(der)));
  const get = (dn, n) => { const a = dn.getField(n); return a ? forge.util.decodeUtf8(a.value) : ''; };
  const uidAttr = c.subject.attributes.find((a) => a.type === '0.9.2342.19200300.100.1.1');
  return {
    cn: get(c.subject, 'CN'), o: get(c.subject, 'O'), issuer: get(c.issuer, 'CN'),
    mst: uidAttr ? String(uidAttr.value).replace(/^MST:/, '') : '',
    serial: c.serialNumber, notBefore: c.validity.notBefore.toISOString(), notAfter: c.validity.notAfter.toISOString(),
    selfSigned: c.isIssuer(c),
  };
}
