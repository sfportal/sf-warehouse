// Ký PAdES (ETSI.CAdES.detached) cho PDF: chuẩn bị chỗ chữ ký, dựng CMS, gắn chữ ký, kiểm tra.
// Dùng chung cho Cloudflare Pages Functions và test Node. Không phụ thuộc Buffer.
import { PDFDocument, PDFName, PDFArray, PDFHexString, PDFString, PDFNumber, PDFDict } from 'pdf-lib';
import forge from 'node-forge';

const asn1 = forge.asn1;
const T = asn1.Type;
const C = asn1.Class;

export const SIG_CONTENTS_BYTES = 16384; // chỗ chứa CMS (bytes)
const BR_PLACEHOLDER = '**********';

export const OID = {
  data: '1.2.840.113549.1.7.1',
  signedData: '1.2.840.113549.1.7.2',
  contentType: '1.2.840.113549.1.9.3',
  messageDigest: '1.2.840.113549.1.9.4',
  signingTime: '1.2.840.113549.1.9.5',
  signingCertificateV2: '1.2.840.113549.1.9.16.2.47',
  sha256: '2.16.840.1.101.3.4.2.1',
  rsaEncryption: '1.2.840.113549.1.1.1',
  sha256WithRSA: '1.2.840.113549.1.1.11',
  ecPublicKey: '1.2.840.10045.2.1',
  ecdsaWithSHA256: '1.2.840.10045.4.3.2',
};

import { bytesToBin, binToBytes, toHex, fromHex, b64ToBytes, bytesToB64, sha256 } from './bytes.js';
export { bytesToBin, binToBytes, toHex, fromHex, b64ToBytes, bytesToB64, sha256 };
const enc = new TextEncoder();

function indexOfBytes(hay, needle, from = 0) {
  outer: for (let i = from; i <= hay.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}
function lastIndexOfBytes(hay, needle) {
  outer: for (let i = hay.length - needle.length; i >= 0; i--) {
    for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}
function concat(...parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

export function hasSignature(pdfBytes) {
  return indexOfBytes(pdfBytes, enc.encode('/ByteRange')) !== -1;
}

// ---------- 1. Chuẩn bị PDF ----------
// fields: [{page (0-based), x, y, w, h (tỉ lệ 0..1 tính từ góc trên trái), image (Uint8Array PNG/JPEG)}]
// Hình chữ ký/con dấu được vẽ vào nội dung trang, nên cũng được chữ ký số bảo vệ.
export async function preparePdf(pdfBytes, { fields = [], name = '', reason = '', location = '', signingTime = new Date() } = {}) {
  if (hasSignature(pdfBytes)) throw new Error('Tài liệu đã có chữ ký số. Bản demo chưa hỗ trợ ký nối tiếp.');
  const doc = await PDFDocument.load(pdfBytes, { updateMetadata: false });
  const pages = doc.getPages();
  let widgetPage = pages[0];
  let widgetRect = [0, 0, 0, 0];

  for (const f of fields) {
    const page = pages[f.page];
    if (!page) throw new Error(`Trang ${f.page + 1} không tồn tại`);
    const { width: W, height: H } = page.getSize();
    const box = page.getMediaBox();
    const x = box.x + f.x * W;
    const y = box.y + H - (f.y + f.h) * H;
    const w = f.w * W;
    const h = f.h * H;
    if (f.image && f.image.length) {
      const isPng = f.image[0] === 0x89 && f.image[1] === 0x50;
      const img = isPng ? await doc.embedPng(f.image) : await doc.embedJpg(f.image);
      page.drawImage(img, { x, y, width: w, height: h });
    }
    if (f.kind !== 'stamp' && widgetRect[2] === 0) {
      widgetPage = page;
      widgetRect = [x, y, x + w, y + h];
    }
  }

  const ctx = doc.context;
  const byteRange = PDFArray.withContext(ctx);
  byteRange.push(PDFNumber.of(0));
  byteRange.push(PDFName.of(BR_PLACEHOLDER));
  byteRange.push(PDFName.of(BR_PLACEHOLDER));
  byteRange.push(PDFName.of(BR_PLACEHOLDER));

  const sigDict = ctx.obj({
    Type: 'Sig',
    Filter: 'Adobe.PPKLite',
    SubFilter: 'ETSI.CAdES.detached',
    ByteRange: byteRange,
    Contents: PDFHexString.of('0'.repeat(SIG_CONTENTS_BYTES * 2)),
    M: PDFString.fromDate(signingTime),
  });
  if (name) sigDict.set(PDFName.of('Name'), PDFHexString.fromText(name));
  if (reason) sigDict.set(PDFName.of('Reason'), PDFHexString.fromText(reason));
  if (location) sigDict.set(PDFName.of('Location'), PDFHexString.fromText(location));
  const sigRef = ctx.register(sigDict);

  const ap = ctx.stream('', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, Math.max(1, widgetRect[2] - widgetRect[0]), Math.max(1, widgetRect[3] - widgetRect[1])] });
  const apRef = ctx.register(ap);
  const widget = ctx.obj({
    Type: 'Annot',
    Subtype: 'Widget',
    FT: 'Sig',
    Rect: widgetRect,
    V: sigRef,
    T: PDFHexString.fromText('ChuKySo1'),
    F: 132, // Print | Locked
    P: widgetPage.ref,
    AP: { N: apRef },
  });
  const widgetRef = ctx.register(widget);
  let annots = widgetPage.node.lookup(PDFName.of('Annots'));
  if (annots instanceof PDFArray) annots.push(widgetRef);
  else widgetPage.node.set(PDFName.of('Annots'), ctx.obj([widgetRef]));

  let acro = doc.catalog.lookup(PDFName.of('AcroForm'));
  if (!(acro instanceof PDFDict)) {
    acro = ctx.obj({ Fields: [] });
    doc.catalog.set(PDFName.of('AcroForm'), acro);
  }
  let fieldsArr = acro.lookup(PDFName.of('Fields'));
  if (!(fieldsArr instanceof PDFArray)) { fieldsArr = ctx.obj([]); acro.set(PDFName.of('Fields'), fieldsArr); }
  fieldsArr.push(widgetRef);
  acro.set(PDFName.of('SigFlags'), PDFNumber.of(3));

  let out = await doc.save({ useObjectStreams: false });

  // Điền ByteRange thật
  const brText = `/ByteRange [ 0 /${BR_PLACEHOLDER} /${BR_PLACEHOLDER} /${BR_PLACEHOLDER} ]`;
  let brPos = indexOfBytes(out, enc.encode(brText));
  let brLen = brText.length;
  if (brPos === -1) {
    const alt = `/ByteRange [0 /${BR_PLACEHOLDER} /${BR_PLACEHOLDER} /${BR_PLACEHOLDER}]`;
    brPos = indexOfBytes(out, enc.encode(alt));
    brLen = alt.length;
  }
  if (brPos === -1) throw new Error('Không tìm thấy ByteRange');
  const zeros = enc.encode('<' + '0'.repeat(SIG_CONTENTS_BYTES * 2) + '>');
  const cStart = indexOfBytes(out, zeros);
  if (cStart === -1) throw new Error('Không tìm thấy Contents');
  const cEnd = cStart + zeros.length;
  const br = [0, cStart, cEnd, out.length - cEnd];
  const brReal = `/ByteRange [${br.join(' ')}]`.padEnd(brLen, ' ');
  if (brReal.length > brLen) throw new Error('ByteRange quá dài');
  out.set(enc.encode(brReal), brPos);

  const messageDigest = await sha256(concat(out.subarray(0, br[1]), out.subarray(br[2])));
  return { prepared: out, byteRange: br, messageDigest };
}

// ---------- 2. Thuộc tính ký (signedAttrs) ----------
function attr(oid, valueNode) {
  return asn1.create(C.UNIVERSAL, T.SEQUENCE, true, [
    asn1.create(C.UNIVERSAL, T.OID, false, asn1.oidToDer(oid).getBytes()),
    asn1.create(C.UNIVERSAL, T.SET, true, [valueNode]),
  ]);
}

function signedAttrsNodes(certDer, messageDigest, certHash, signingTime) {
  return [
    attr(OID.contentType, asn1.create(C.UNIVERSAL, T.OID, false, asn1.oidToDer(OID.data).getBytes())),
    attr(OID.signingTime, asn1.create(C.UNIVERSAL, T.UTCTIME, false, asn1.dateToUtcTime(signingTime))),
    attr(OID.messageDigest, asn1.create(C.UNIVERSAL, T.OCTETSTRING, false, bytesToBin(messageDigest))),
    // SigningCertificateV2 { certs SEQUENCE OF ESSCertIDv2 { certHash } } (hash mặc định SHA-256)
    attr(OID.signingCertificateV2, asn1.create(C.UNIVERSAL, T.SEQUENCE, true, [
      asn1.create(C.UNIVERSAL, T.SEQUENCE, true, [
        asn1.create(C.UNIVERSAL, T.SEQUENCE, true, [
          asn1.create(C.UNIVERSAL, T.OCTETSTRING, false, bytesToBin(certHash)),
        ]),
      ]),
    ])),
  ];
}

// Trả về DER của SET signedAttrs: đây chính là dữ liệu người ký phải ký (RSASSA-PKCS1-v1_5/ECDSA + SHA-256).
export async function buildSignedAttrs(certDer, messageDigest, signingTime = new Date()) {
  const certHash = await sha256(certDer);
  const set = asn1.create(C.UNIVERSAL, T.SET, true, signedAttrsNodes(certDer, messageDigest, certHash, signingTime));
  return binToBytes(asn1.toDer(set).getBytes());
}

// ---------- 3. Dựng CMS SignedData ----------
function certInfo(certDer) {
  const node = asn1.fromDer(bytesToBin(certDer));
  const tbs = node.value[0];
  let i = 0;
  if (tbs.value[0].tagClass === C.CONTEXT_SPECIFIC) i = 1; // version [0]
  const serial = tbs.value[i];
  const issuer = tbs.value[i + 2];
  const spki = tbs.value[i + 5];
  const keyAlgOid = asn1.derToOid(spki.value[0].value[0].value);
  let curveOid = null;
  if (keyAlgOid === OID.ecPublicKey && spki.value[0].value[1]) curveOid = asn1.derToOid(spki.value[0].value[1].value);
  return { node, serial, issuer, spki, keyAlgOid, curveOid };
}

export function assembleCms(signedAttrsDer, signature, certDers) {
  const signer = certInfo(certDers[0]);
  const isEc = signer.keyAlgOid === OID.ecPublicKey;
  const algId = (oid, withNull = true) => asn1.create(C.UNIVERSAL, T.SEQUENCE, true, [
    asn1.create(C.UNIVERSAL, T.OID, false, asn1.oidToDer(oid).getBytes()),
    ...(withNull ? [asn1.create(C.UNIVERSAL, T.NULL, false, '')] : []),
  ]);
  // signedAttrs dạng [0] IMPLICIT
  const sa = asn1.fromDer(bytesToBin(signedAttrsDer));
  const saImplicit = asn1.create(C.CONTEXT_SPECIFIC, 0, true, sa.value);

  const signerInfo = asn1.create(C.UNIVERSAL, T.SEQUENCE, true, [
    asn1.create(C.UNIVERSAL, T.INTEGER, false, asn1.integerToDer(1).getBytes()),
    asn1.create(C.UNIVERSAL, T.SEQUENCE, true, [signer.issuer, signer.serial]),
    algId(OID.sha256),
    saImplicit,
    isEc ? algId(OID.ecdsaWithSHA256, false) : algId(OID.rsaEncryption),
    asn1.create(C.UNIVERSAL, T.OCTETSTRING, false, bytesToBin(signature)),
  ]);

  const signedData = asn1.create(C.UNIVERSAL, T.SEQUENCE, true, [
    asn1.create(C.UNIVERSAL, T.INTEGER, false, asn1.integerToDer(1).getBytes()),
    asn1.create(C.UNIVERSAL, T.SET, true, [algId(OID.sha256)]),
    asn1.create(C.UNIVERSAL, T.SEQUENCE, true, [
      asn1.create(C.UNIVERSAL, T.OID, false, asn1.oidToDer(OID.data).getBytes()),
    ]),
    asn1.create(C.CONTEXT_SPECIFIC, 0, true, certDers.map((d) => asn1.fromDer(bytesToBin(d)))),
    asn1.create(C.UNIVERSAL, T.SET, true, [signerInfo]),
  ]);
  const contentInfo = asn1.create(C.UNIVERSAL, T.SEQUENCE, true, [
    asn1.create(C.UNIVERSAL, T.OID, false, asn1.oidToDer(OID.signedData).getBytes()),
    asn1.create(C.CONTEXT_SPECIFIC, 0, true, [signedData]),
  ]);
  return binToBytes(asn1.toDer(contentInfo).getBytes());
}

// ---------- 4. Gắn CMS vào PDF ----------
export function embedCms(prepared, byteRange, cmsDer) {
  const hex = toHex(cmsDer);
  if (hex.length > SIG_CONTENTS_BYTES * 2) throw new Error('Chữ ký quá lớn so với chỗ dành sẵn');
  const out = new Uint8Array(prepared);
  out.set(enc.encode(hex.padEnd(SIG_CONTENTS_BYTES * 2, '0')), byteRange[1] + 1);
  return out;
}

// ---------- 5. Kiểm tra chữ ký ----------
function dnToObj(dnNode) {
  const map = { '2.5.4.3': 'CN', '2.5.4.10': 'O', '2.5.4.11': 'OU', '2.5.4.6': 'C', '2.5.4.7': 'L', '2.5.4.8': 'ST', '0.9.2342.19200300.100.1.1': 'UID', '1.2.840.113549.1.9.1': 'E' };
  const out = {};
  for (const rdn of dnNode.value) for (const atv of rdn.value) {
    const oid = asn1.derToOid(atv.value[0].value);
    let v = atv.value[1].value;
    if (atv.value[1].type === T.UTF8) v = forge.util.decodeUtf8(v);
    else if (atv.value[1].type === T.BMPSTRING) v = new TextDecoder('utf-16be').decode(binToBytes(v));
    const k = map[oid] || oid;
    out[k] = out[k] ? out[k] + ', ' + v : v;
  }
  return out;
}

function parseTime(node) {
  return node.type === T.UTCTIME ? asn1.utcTimeToDate(node.value) : asn1.generalizedTimeToDate(node.value);
}

export function describeCert(certDer) {
  const { node, serial, issuer, keyAlgOid } = certInfo(certDer);
  const tbs = node.value[0];
  const i = tbs.value[0].tagClass === C.CONTEXT_SPECIFIC ? 1 : 0;
  const validity = tbs.value[i + 3];
  const subject = dnToObj(tbs.value[i + 4]);
  const iss = dnToObj(issuer);
  return {
    subject, issuer: iss,
    serial: toHex(binToBytes(serial.value)),
    notBefore: parseTime(validity.value[0]).toISOString(),
    notAfter: parseTime(validity.value[1]).toISOString(),
    keyAlg: keyAlgOid === OID.ecPublicKey ? 'ECDSA' : 'RSA',
    selfSigned: JSON.stringify(subject) === JSON.stringify(iss),
  };
}

async function importSpki(certDer) {
  const { spki, keyAlgOid, curveOid } = certInfo(certDer);
  const spkiDer = binToBytes(asn1.toDer(spki).getBytes());
  if (keyAlgOid === OID.ecPublicKey) {
    const named = { '1.2.840.10045.3.1.7': 'P-256', '1.3.132.0.34': 'P-384' }[curveOid] || 'P-256';
    return { key: await crypto.subtle.importKey('spki', spkiDer, { name: 'ECDSA', namedCurve: named }, false, ['verify']), ec: true, curve: named };
  }
  return { key: await crypto.subtle.importKey('spki', spkiDer, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']), ec: false };
}

// ECDSA trong CMS dùng DER (r,s); WebCrypto cần dạng raw r||s
function ecDerToRaw(sigBin, size) {
  const n = asn1.fromDer(sigBin);
  const fix = (v) => { let b = binToBytes(v); while (b.length > size && b[0] === 0) b = b.subarray(1); const o = new Uint8Array(size); o.set(b, size - b.length); return o; };
  return concat(fix(n.value[0].value), fix(n.value[1].value));
}

export async function verifyPdf(pdfBytes) {
  const brTok = enc.encode('/ByteRange');
  const results = [];
  let from = 0;
  const text = new TextDecoder('latin1');
  while (true) {
    const pos = indexOfBytes(pdfBytes, brTok, from);
    if (pos === -1) break;
    from = pos + 1;
    const snippet = text.decode(pdfBytes.subarray(pos, pos + 120));
    const m = snippet.match(/\/ByteRange\s*\[\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*\]/);
    if (!m) continue;
    const br = m.slice(1).map(Number);
    const r = { byteRange: br, ok: false, errors: [] };
    results.push(r);
    try {
      const hex = text.decode(pdfBytes.subarray(br[1] + 1, br[2] - 1)).replace(/0+$/, '');
      const cmsDer = fromHex(hex.length % 2 ? hex + '0' : hex);
      const ci = asn1.fromDer(bytesToBin(cmsDer), { strict: false });
      const sd = ci.value[1].value[0];
      let idx = 3;
      let certs = [];
      if (sd.value[idx].tagClass === C.CONTEXT_SPECIFIC && sd.value[idx].type === 0) {
        certs = sd.value[idx].value.map((c) => binToBytes(asn1.toDer(c).getBytes()));
        idx++;
      }
      if (sd.value[idx].tagClass === C.CONTEXT_SPECIFIC) idx++; // crls
      const si = sd.value[idx].value[0];
      const sid = si.value[1];
      // tìm cert theo serial
      const sidSerial = toHex(binToBytes(sid.value[1].value));
      const signerCert = certs.find((c) => describeCert(c).serial === sidSerial) || certs[0];
      if (!signerCert) throw new Error('Không có chứng thư trong chữ ký');
      r.signer = describeCert(signerCert);
      r.chain = certs.map(describeCert);
      const saNode = si.value[3];
      if (!(saNode.tagClass === C.CONTEXT_SPECIFIC && saNode.type === 0)) throw new Error('Thiếu thuộc tính ký');
      const saSet = asn1.create(C.UNIVERSAL, T.SET, true, saNode.value);
      const saDer = binToBytes(asn1.toDer(saSet).getBytes());
      let md = null;
      for (const a of saNode.value) {
        const oid = asn1.derToOid(a.value[0].value);
        if (oid === OID.messageDigest) md = binToBytes(a.value[1].value[0].value);
        if (oid === OID.signingTime) r.signingTime = parseTime(a.value[1].value[0]).toISOString();
      }
      const actual = await sha256(concat(pdfBytes.subarray(br[0], br[0] + br[1]), pdfBytes.subarray(br[2], br[2] + br[3])));
      r.integrity = md && toHex(md) === toHex(actual);
      if (!r.integrity) r.errors.push('Nội dung tài liệu đã bị thay đổi sau khi ký');
      const sigBin = si.value[5].value;
      const { key, ec, curve } = await importSpki(signerCert);
      const sig = ec ? ecDerToRaw(sigBin, curve === 'P-384' ? 48 : 32) : binToBytes(sigBin);
      r.signatureValid = await crypto.subtle.verify(ec ? { name: 'ECDSA', hash: 'SHA-256' } : { name: 'RSASSA-PKCS1-v1_5' }, key, sig, saDer);
      if (!r.signatureValid) r.errors.push('Giá trị chữ ký không khớp với chứng thư');
      r.coversWholeFile = br[0] === 0 && br[2] + br[3] === pdfBytes.length;
      if (!r.coversWholeFile) r.errors.push('Tài liệu có phần được thêm sau khi ký (chữ ký không bao toàn bộ tệp)');
      const now = Date.now();
      const st = r.signingTime ? Date.parse(r.signingTime) : now;
      r.certValidAtSigning = st >= Date.parse(r.signer.notBefore) && st <= Date.parse(r.signer.notAfter);
      if (!r.certValidAtSigning) r.errors.push('Chứng thư không còn hiệu lực tại thời điểm ký');
      r.demo = r.signer.selfSigned || /DEMO|THỬ NGHIỆM/i.test(r.signer.issuer.CN || '') ;
      r.ok = r.integrity && r.signatureValid && r.certValidAtSigning;
    } catch (e) {
      r.errors.push('Không đọc được chữ ký: ' + e.message);
    }
  }
  return results;
}
