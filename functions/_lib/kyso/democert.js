// Tạo chứng thư số DEMO tự ký cho doanh nghiệp. Khóa bí mật là CryptoKey của WebCrypto
// (trong trình duyệt tạo với extractable=false nên không thể lấy ra khỏi máy).
import forge from 'node-forge';
import { bytesToBin, binToBytes } from './bytes.js';

export async function generateKey(extractable = false) {
  return crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    extractable, ['sign', 'verify'],
  );
}

// info: { company, mst, signer, email, province, years }
export async function createDemoCert(keyPair, info) {
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', keyPair.publicKey));
  const pub = forge.pki.publicKeyFromAsn1(forge.asn1.fromDer(bytesToBin(spki)));
  const cert = forge.pki.createCertificate();
  cert.publicKey = pub;
  const serial = new Uint8Array(16);
  crypto.getRandomValues(serial);
  serial[0] &= 0x7f;
  cert.serialNumber = Array.from(serial, (b) => b.toString(16).padStart(2, '0')).join('');
  const now = new Date();
  cert.validity.notBefore = new Date(now.getTime() - 60_000);
  cert.validity.notAfter = new Date(now.getTime() + (info.years || 1) * 365 * 86400_000);
  const attrs = [
    { shortName: 'C', value: 'VN' },
    ...(info.province ? [{ shortName: 'ST', value: info.province, valueTagClass: forge.asn1.Type.UTF8 }] : []),
    { shortName: 'O', value: info.company, valueTagClass: forge.asn1.Type.UTF8 },
    { shortName: 'OU', value: 'CHỨNG THƯ THỬ NGHIỆM - KHÔNG CÓ GIÁ TRỊ PHÁP LÝ', valueTagClass: forge.asn1.Type.UTF8 },
    { shortName: 'CN', value: info.signer ? `${info.signer} - ${info.company}` : info.company, valueTagClass: forge.asn1.Type.UTF8 },
    ...(info.mst ? [{ type: '0.9.2342.19200300.100.1.1', value: 'MST:' + info.mst }] : []),
  ];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.setExtensions([
    { name: 'basicConstraints', cA: false, critical: true },
    { name: 'keyUsage', digitalSignature: true, nonRepudiation: true, critical: true },
    { name: 'extKeyUsage', emailProtection: true },
    ...(info.email ? [{ name: 'subjectAltName', altNames: [{ type: 1, value: info.email }] }] : []),
    { name: 'subjectKeyIdentifier' },
  ]);
  cert.siginfo.algorithmOid = forge.pki.oids.sha256WithRSAEncryption;
  cert.signatureOid = forge.pki.oids.sha256WithRSAEncryption;
  const tbs = forge.pki.getTBSCertificate(cert);
  const tbsDer = binToBytes(forge.asn1.toDer(tbs).getBytes());
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, tbsDer));
  cert.signature = bytesToBin(sig);
  return binToBytes(forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes());
}

// Ký signedAttrs bằng CryptoKey (WebCrypto tự băm SHA-256)
export async function signWithKey(privateKey, signedAttrsDer) {
  return new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, signedAttrsDer));
}

// Nhập file .p12/.pfx: trả về { privateKey (CryptoKey không xuất được), certs: [DER...] }
export async function importP12(p12Bytes, password) {
  const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(bytesToBin(p12Bytes)), password);
  const keyBags = [
    ...(p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] || []),
    ...(p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] || []),
  ];
  if (!keyBags.length || !keyBags[0].key) throw new Error('Không tìm thấy khóa RSA trong tệp');
  const certBags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] || [];
  const pkcs8 = forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(keyBags[0].key));
  const pkcs8Der = binToBytes(forge.asn1.toDer(pkcs8).getBytes());
  const privateKey = await crypto.subtle.importKey('pkcs8', pkcs8Der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const n = keyBags[0].key.n.toString(16);
  const all = certBags.map((b) => b.cert);
  all.sort((a, b) => (a.publicKey && a.publicKey.n && a.publicKey.n.toString(16) === n ? -1 : 0) - (b.publicKey && b.publicKey.n && b.publicKey.n.toString(16) === n ? -1 : 0));
  const certs = all.map((c) => binToBytes(forge.asn1.toDer(forge.pki.certificateToAsn1(c)).getBytes()));
  return { privateKey, certs };
}

// Xuất bản sao lưu .p12 (chỉ dùng khi khóa tạo ở chế độ xuất được)
export async function exportP12(keyPair, certDer, password) {
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', keyPair.privateKey));
  const key = forge.pki.privateKeyFromAsn1(forge.asn1.fromDer(bytesToBin(pkcs8)));
  const cert = forge.pki.certificateFromAsn1(forge.asn1.fromDer(bytesToBin(certDer)));
  const p12 = forge.pkcs12.toPkcs12Asn1(key, [cert], password, { algorithm: '3des' });
  return binToBytes(forge.asn1.toDer(p12).getBytes());
}
