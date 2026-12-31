// Ký số hồ sơ: kho hồ sơ PDF, chứng thư (phần công khai), mẫu chữ ký/con dấu, ký PAdES, kiểm tra chữ ký.
// Dữ liệu tách theo doanh nghiệp (tenant_id). Tệp lưu ở R2 (binding KYSO_FILES).
// Khóa bí mật không bao giờ lên máy chủ: máy chủ chuẩn bị dữ liệu cần ký, trình duyệt ký, máy chủ gắn chữ ký và tự kiểm tra.
//
//   GET    /api/kyso/docs                     danh sách hồ sơ (?q&status)
//   POST   /api/kyso/docs                     tải PDF lên (multipart: file, title, category, note)
//   GET    /api/kyso/docs/:id                 chi tiết + nhật ký
//   GET    /api/kyso/docs/:id/file            tệp (?v=original|signed&dl=1)
//   GET    /api/kyso/docs/:id/verify          kiểm tra chữ ký bản lưu trữ
//   PATCH  /api/kyso/docs/:id                 sửa tên/loại/ghi chú/vị trí ký
//   DELETE /api/kyso/docs/:id                 xóa hồ sơ chưa ký
//   POST   /api/kyso/docs/:id/prepare         bước 1 ký: trả signedAttrs cần ký
//   POST   /api/kyso/jobs/:id/complete        bước 2 ký: nhận chữ ký, gắn vào PDF, lưu
//   GET/POST/DELETE /api/kyso/certs[/:id]     chứng thư số
//   GET/POST/DELETE /api/kyso/appearances[/:id], GET /api/kyso/appearances/:id/image
//   POST   /api/kyso/verify                   (công khai) kiểm tra một tệp PDF
//   GET    /api/kyso/verify/:code             (công khai) thông tin hồ sơ đã ký theo mã kiểm tra
import { json, fail, readJson } from '../../_lib/auth.js';
import {
  preparePdf, buildSignedAttrs, assembleCms, embedCms, verifyPdf, describeCert,
  sha256, toHex, b64ToBytes, bytesToB64, hasSignature,
} from '../../_lib/kyso/pades.js';
import { PDFDocument } from 'pdf-lib';
import { fileGate } from '../../_lib/ketoan/tep.js';

const MAX_PDF = 25 * 1024 * 1024;
const canWrite = (s) => s.perms.includes('*') || s.perms.some((p) => p !== 'audit');
const uid = () => { const b = new Uint8Array(16); crypto.getRandomValues(b); return toHex(b); };
function verifyCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = new Uint8Array(10); crypto.getRandomValues(b);
  return Array.from(b, (x) => abc[x % abc.length]).join('').replace(/(.{5})/, '$1-');
}
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const stop = (status, msg) => { throw new HttpError(status, msg); };

async function audit(env, req, s, { docId = null, action, detail = null }) {
  await env.DB.prepare('INSERT INTO kyso_audit (tenant_id, doc_id, user_id, user_name, action, detail, ip, ua) VALUES (?,?,?,?,?,?,?,?)')
    .bind(s ? s.tid : 0, docId, s ? s.user.id : null, s ? s.user.name : null, action, detail ? JSON.stringify(detail) : null,
      req.headers.get('CF-Connecting-IP') || '', (req.headers.get('User-Agent') || '').slice(0, 200)).run();
}
const needWrite = (s) => { if (!canWrite(s)) stop(403, 'Tài khoản chỉ có quyền xem.'); };
const files = (env) => { if (!env.KYSO_FILES) stop(500, 'Chưa gắn kho tệp R2 (binding "KYSO_FILES").'); return env.KYSO_FILES; };

const routes = [];
const on = (method, pattern, fn, pub = false) => routes.push({ method, pub, re: new RegExp('^' + pattern.replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn });

export async function onRequest({ request, env, params, data }) {
  const path = '/' + [].concat(params.path || []).join('/');
  for (const r of routes) {
    if (r.method !== request.method) continue;
    const m = path.match(r.re);
    if (!m) continue;
    const s = data.session || null;
    if (!r.pub && !s) return fail(401, 'Cần đăng nhập.');
    try {
      return await r.fn({ req: request, env, p: m.groups || {}, s, url: new URL(request.url) });
    } catch (e) {
      if (e instanceof HttpError) return fail(e.status, e.message);
      throw e;
    }
  }
  return fail(404, 'Không tìm thấy.');
}

// ---------- chứng thư số (phần công khai) ----------
on('GET', '/certs', async ({ env, s }) => {
  const { results } = await env.DB.prepare(
    `SELECT id, user_id, user_name, label, source, subject_cn, subject_o, mst, issuer_cn, serial, not_before, not_after, revoked, created_at
     FROM kyso_certificates WHERE tenant_id = ? AND (user_id = ? OR ?) ORDER BY created_at DESC`).bind(s.tid, s.user.id, s.isAdmin ? 1 : 0).all();
  return json({ certs: results, me: s.user.id, isAdmin: s.isAdmin, canWrite: canWrite(s) });
});

on('POST', '/certs', async ({ req, env, s }) => {
  needWrite(s);
  const b = (await readJson(req)) || {};
  let info;
  try { info = describeCert(b64ToBytes(b.cert || '')); } catch { stop(400, 'Chứng thư không hợp lệ.'); }
  const id = uid();
  await env.DB.prepare(`INSERT INTO kyso_certificates (id, tenant_id, user_id, user_name, label, source, subject_cn, subject_o, mst, issuer_cn, serial, not_before, not_after, cert_b64, chain_b64)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id, s.tid, s.user.id, s.user.name, String(b.label || info.subject.CN || 'Chứng thư').slice(0, 200),
    b.source === 'p12' ? 'p12' : 'demo', info.subject.CN || null, info.subject.O || null, (info.subject.UID || '').replace(/^MST:/, '') || null,
    info.issuer.CN || null, info.serial, info.notBefore, info.notAfter, b.cert, JSON.stringify(Array.isArray(b.chain) ? b.chain.slice(0, 5) : [])).run();
  await audit(env, req, s, { action: 'cert_register', detail: { id, cn: info.subject.CN, serial: info.serial, source: b.source } });
  return json({ id, info });
});

on('DELETE', '/certs/:id', async ({ req, env, s, p }) => {
  const c = await env.DB.prepare('SELECT user_id FROM kyso_certificates WHERE id = ? AND tenant_id = ?').bind(p.id, s.tid).first();
  if (!c) stop(404, 'Không tìm thấy chứng thư.');
  if (c.user_id !== s.user.id && !s.isAdmin) stop(403, 'Không có quyền.');
  await env.DB.prepare('UPDATE kyso_certificates SET revoked = 1 WHERE id = ?').bind(p.id).run();
  await audit(env, req, s, { action: 'cert_revoke', detail: { id: p.id } });
  return json({ ok: true });
});

// ---------- mẫu chữ ký / con dấu ----------
on('GET', '/appearances', async ({ env, s }) => {
  const { results } = await env.DB.prepare(
    `SELECT id, kind, label, shared, user_id, user_name, created_at FROM kyso_appearances
     WHERE tenant_id = ? AND (user_id = ? OR shared = 1) ORDER BY created_at DESC`).bind(s.tid, s.user.id).all();
  return json({ appearances: results });
});

on('POST', '/appearances', async ({ req, env, s }) => {
  needWrite(s);
  const b = (await readJson(req)) || {};
  if (!['signature', 'stamp'].includes(b.kind)) stop(400, 'Loại không hợp lệ.');
  const img = b64ToBytes(String(b.image || '').replace(/^data:image\/png;base64,/, ''));
  if (img.length > 2 * 1024 * 1024) stop(400, 'Ảnh tối đa 2 MB.');
  if (!(img[0] === 0x89 && img[1] === 0x50)) stop(400, 'Chỉ nhận ảnh PNG.');
  const id = uid(); const key = `t${s.tid}/appearances/${id}.png`;
  await files(env).put(key, img, { httpMetadata: { contentType: 'image/png' } });
  await env.DB.prepare('INSERT INTO kyso_appearances (id, tenant_id, user_id, user_name, kind, label, r2_key, shared) VALUES (?,?,?,?,?,?,?,?)')
    .bind(id, s.tid, s.user.id, s.user.name, b.kind, String(b.label || '').slice(0, 100) || null, key, b.kind === 'stamp' && s.isAdmin && b.shared ? 1 : 0).run();
  return json({ id });
});

on('GET', '/appearances/:id/image', async ({ env, s, p }) => {
  const a = await env.DB.prepare('SELECT r2_key FROM kyso_appearances WHERE id = ? AND tenant_id = ? AND (user_id = ? OR shared = 1)').bind(p.id, s.tid, s.user.id).first();
  if (!a) stop(404, 'Không tìm thấy.');
  const obj = await files(env).get(a.r2_key);
  if (!obj) stop(404, 'Không tìm thấy tệp.');
  return new Response(obj.body, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=3600' } });
});

on('DELETE', '/appearances/:id', async ({ env, s, p }) => {
  const a = await env.DB.prepare('SELECT * FROM kyso_appearances WHERE id = ? AND tenant_id = ?').bind(p.id, s.tid).first();
  if (!a) stop(404, 'Không tìm thấy.');
  if (a.user_id !== s.user.id && !s.isAdmin) stop(403, 'Không có quyền.');
  await files(env).delete(a.r2_key);
  await env.DB.prepare('DELETE FROM kyso_appearances WHERE id = ?').bind(p.id).run();
  return json({ ok: true });
});

// ---------- hồ sơ ----------
on('GET', '/docs', async ({ env, s, url }) => {
  const q = (url.searchParams.get('q') || '').trim();
  const st = url.searchParams.get('status');
  const where = ['tenant_id = ?']; const vals = [s.tid];
  if (q) { where.push('(title LIKE ? OR category LIKE ? OR verify_code LIKE ? OR signer_cn LIKE ? OR owner_name LIKE ?)'); vals.push(...Array(5).fill(`%${q}%`)); }
  if (st === 'draft' || st === 'signed') { where.push('status = ?'); vals.push(st); }
  const { results } = await env.DB.prepare(
    `SELECT id, title, category, status, verify_code, pages, original_name, owner_name, created_at, signed_at, signer_cn, signed_by_name
     FROM kyso_documents WHERE ${where.join(' AND ')} ORDER BY updated_at DESC LIMIT 500`).bind(...vals).all();
  const counts = await env.DB.prepare('SELECT status, COUNT(*) AS n FROM kyso_documents WHERE tenant_id = ? GROUP BY status').bind(s.tid).all();
  return json({ docs: results, counts: Object.fromEntries(counts.results.map((r) => [r.status, r.n])), canWrite: canWrite(s) });
});

on('POST', '/docs', async ({ req, env, s }) => {
  needWrite(s);
  const form = await req.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string') stop(400, 'Chưa chọn tệp PDF.');
  if (file.size > MAX_PDF) stop(400, 'Tệp tối đa 25 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') stop(400, 'Tệp không phải PDF.');
  let pages;
  try { pages = (await PDFDocument.load(bytes, { updateMetadata: false })).getPageCount(); } catch (e) {
    stop(400, /encrypt/i.test(e.message) ? 'PDF đang đặt mật khẩu, hãy gỡ mật khẩu trước khi tải lên.' : 'Không đọc được tệp PDF.');
  }
  const id = uid(); const key = `t${s.tid}/originals/${id}.pdf`;
  const digest = toHex(await sha256(bytes));
  await files(env).put(key, bytes, { httpMetadata: { contentType: 'application/pdf' } });
  const title = String(form.get('title') || file.name.replace(/\.pdf$/i, '')).slice(0, 200);
  await env.DB.prepare(`INSERT INTO kyso_documents (id, tenant_id, title, category, note, owner_id, owner_name, verify_code, original_key, original_name, original_sha256, original_size, pages)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id, s.tid, title, String(form.get('category') || '').slice(0, 100) || null, String(form.get('note') || '').slice(0, 1000) || null,
    s.user.id, s.user.name, verifyCode(), key, String(file.name).slice(0, 200), digest, bytes.length, pages).run();
  await audit(env, req, s, { docId: id, action: 'upload', detail: { name: file.name, size: bytes.length, sha256: digest, alreadySigned: hasSignature(bytes) } });
  return json({ id });
});

async function loadDoc(env, s, id) {
  const d = await env.DB.prepare('SELECT * FROM kyso_documents WHERE id = ? AND tenant_id = ?').bind(id, s.tid).first();
  if (!d) stop(404, 'Không tìm thấy hồ sơ.');
  return d;
}

on('GET', '/docs/:id', async ({ env, s, p }) => {
  const d = await loadDoc(env, s, p.id);
  const { results } = await env.DB.prepare('SELECT action, detail, ip, at, user_name FROM kyso_audit WHERE tenant_id = ? AND doc_id = ? ORDER BY id').bind(s.tid, d.id).all();
  const { layout_json, original_key, signed_key, ...rest } = d;
  return json({ doc: { ...rest, hasSigned: !!signed_key, layout: layout_json ? JSON.parse(layout_json) : null }, log: results, canWrite: canWrite(s), isAdmin: s.isAdmin, me: s.user.id });
});

on('GET', '/docs/:id/file', async ({ req, env, s, p, url }) => {
  const no = await fileGate({ request: req, env, data: { session: s } }); if (no) return no; // doanh nghiệp đang ở chế độ tệp chỉ xem
  const d = await loadDoc(env, s, p.id);
  const v = url.searchParams.get('v') === 'signed' ? 'signed' : 'original';
  const key = v === 'signed' ? d.signed_key : d.original_key;
  if (!key) stop(404, 'Chưa có bản đã ký.');
  const obj = await files(env).get(key);
  if (!obj) stop(404, 'Không tìm thấy tệp.');
  const dl = !!url.searchParams.get('dl');
  if (dl) await audit(env, req, s, { docId: d.id, action: 'download', detail: { version: v } });
  const name = `${d.title}${v === 'signed' ? ' (da ky)' : ''}.pdf`;
  return new Response(obj.body, { headers: {
    'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store',
    'Content-Disposition': `${dl ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(name)}`,
  } });
});

on('GET', '/docs/:id/verify', async ({ env, s, p }) => {
  const d = await loadDoc(env, s, p.id);
  if (!d.signed_key) stop(404, 'Chưa có bản đã ký.');
  const obj = await files(env).get(d.signed_key);
  const bytes = new Uint8Array(await obj.arrayBuffer());
  const digest = toHex(await sha256(bytes));
  return json({ sha256: digest, matchesArchive: digest === d.signed_sha256, signatures: await verifyPdf(bytes) });
});

on('PATCH', '/docs/:id', async ({ req, env, s, p }) => {
  needWrite(s);
  const d = await loadDoc(env, s, p.id);
  const b = (await readJson(req)) || {};
  const sets = []; const vals = [];
  for (const k of ['title', 'category', 'note']) if (b[k] !== undefined) { sets.push(`${k} = ?`); vals.push(String(b[k]).slice(0, 500)); }
  if (b.layout !== undefined) {
    if (d.status === 'signed') stop(400, 'Hồ sơ đã ký, không sửa vị trí ký.');
    sets.push('layout_json = ?'); vals.push(JSON.stringify(b.layout).slice(0, 100000));
  }
  if (!sets.length) return json({ ok: true });
  await env.DB.prepare(`UPDATE kyso_documents SET ${sets.join(', ')}, updated_at = datetime('now') WHERE id = ?`).bind(...vals, d.id).run();
  return json({ ok: true });
});

on('DELETE', '/docs/:id', async ({ req, env, s, p }) => {
  needWrite(s);
  const d = await loadDoc(env, s, p.id);
  if (d.status === 'signed') stop(400, 'Hồ sơ đã ký được lưu trữ, không xóa được.');
  if (d.owner_id !== s.user.id && !s.isAdmin) stop(403, 'Chỉ người tải lên hoặc quản trị viên được xóa.');
  await files(env).delete(d.original_key);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM kyso_sign_jobs WHERE doc_id = ?').bind(d.id),
    env.DB.prepare('DELETE FROM kyso_documents WHERE id = ?').bind(d.id),
  ]);
  await audit(env, req, s, { docId: d.id, action: 'delete', detail: { title: d.title } });
  return json({ ok: true });
});

// ---------- ký ----------
on('POST', '/docs/:id/prepare', async ({ req, env, s, p }) => {
  needWrite(s);
  const d = await loadDoc(env, s, p.id);
  if (d.status === 'signed') stop(400, 'Hồ sơ đã được ký.');
  const b = (await readJson(req)) || {};
  const cert = await env.DB.prepare('SELECT * FROM kyso_certificates WHERE id = ? AND tenant_id = ? AND user_id = ? AND revoked = 0').bind(b.certId, s.tid, s.user.id).first();
  if (!cert) stop(400, 'Chữ ký số không hợp lệ hoặc không thuộc về bạn.');
  const now = new Date();
  if (now < new Date(cert.not_before) || now > new Date(cert.not_after)) stop(400, 'Chứng thư đã hết hạn hoặc chưa có hiệu lực.');
  if (!Array.isArray(b.fields) || !b.fields.length) stop(400, 'Chưa đặt vị trí chữ ký.');
  if (b.fields.length > 30) stop(400, 'Tối đa 30 vị trí.');
  const n = (v) => Math.max(0, Math.min(1, Number(v) || 0));
  const fields = b.fields.map((f) => {
    const image = f.image ? b64ToBytes(String(f.image).replace(/^data:image\/png;base64,/, '')) : null;
    if (image && image.length > 3 * 1024 * 1024) stop(400, 'Ảnh vị trí ký quá lớn.');
    return { page: Math.max(0, Math.floor(Number(f.page) || 0)), x: n(f.x), y: n(f.y), w: n(f.w), h: n(f.h), kind: f.kind === 'stamp' ? 'stamp' : 'signature', image };
  });
  if (!fields.some((f) => f.kind === 'signature')) stop(400, 'Cần ít nhất một ô chữ ký.');
  const obj = await files(env).get(d.original_key);
  const original = new Uint8Array(await obj.arrayBuffer());
  let prep;
  try {
    prep = await preparePdf(original, {
      fields, signingTime: now, name: cert.subject_cn || s.user.name,
      reason: String(b.reason || 'Ký duyệt hồ sơ').slice(0, 200), location: String(b.location || '').slice(0, 200),
    });
  } catch (e) { stop(400, e.message); }
  const signedAttrs = await buildSignedAttrs(b64ToBytes(cert.cert_b64), prep.messageDigest, now);
  const jobId = uid(); const key = `t${s.tid}/prepared/${jobId}.pdf`;
  await files(env).put(key, prep.prepared, { httpMetadata: { contentType: 'application/pdf' } });
  await env.DB.batch([
    env.DB.prepare('INSERT INTO kyso_sign_jobs (id, tenant_id, doc_id, user_id, cert_id, provider, prepared_key, byte_range, signed_attrs_b64) VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(jobId, s.tid, d.id, s.user.id, cert.id, 'browser', key, JSON.stringify(prep.byteRange), bytesToB64(signedAttrs)),
    env.DB.prepare(`UPDATE kyso_documents SET layout_json = ?, updated_at = datetime('now') WHERE id = ?`).bind(JSON.stringify((b.layout || []).slice(0, 30)), d.id),
  ]);
  await audit(env, req, s, { docId: d.id, action: 'sign_start', detail: { job: jobId, cert: cert.serial, fields: fields.length } });
  return json({ jobId, signedAttrs: bytesToB64(signedAttrs) });
});

on('POST', '/jobs/:id/complete', async ({ req, env, s, p }) => {
  needWrite(s);
  const job = await env.DB.prepare('SELECT * FROM kyso_sign_jobs WHERE id = ? AND tenant_id = ? AND user_id = ?').bind(p.id, s.tid, s.user.id).first();
  if (!job) stop(404, 'Không tìm thấy phiên ký.');
  if (job.status !== 'pending') stop(400, 'Phiên ký đã kết thúc.');
  const d = await loadDoc(env, s, job.doc_id);
  if (d.status === 'signed') stop(400, 'Hồ sơ đã được ký.');
  const b = (await readJson(req)) || {};
  const cert = await env.DB.prepare('SELECT * FROM kyso_certificates WHERE id = ?').bind(job.cert_id).first();
  const chain = [b64ToBytes(cert.cert_b64), ...JSON.parse(cert.chain_b64 || '[]').map(b64ToBytes)];
  const obj = await files(env).get(job.prepared_key);
  if (!obj) stop(400, 'Phiên ký đã hết hạn, hãy ký lại.');
  const prepared = new Uint8Array(await obj.arrayBuffer());
  let signed;
  try { signed = embedCms(prepared, JSON.parse(job.byte_range), assembleCms(b64ToBytes(job.signed_attrs_b64), b64ToBytes(b.signature || ''), chain)); }
  catch (e) { stop(400, 'Không gắn được chữ ký: ' + e.message); }
  const check = await verifyPdf(signed);
  const last = check[check.length - 1];
  if (!last || !last.ok) {
    const err = (last && last.errors.join('; ')) || 'Không kiểm tra được chữ ký';
    await env.DB.prepare(`UPDATE kyso_sign_jobs SET status = 'failed', error = ? WHERE id = ?`).bind(err, job.id).run();
    await audit(env, req, s, { docId: d.id, action: 'sign_failed', detail: { job: job.id, error: err } });
    stop(400, 'Chữ ký không hợp lệ: ' + err);
  }
  const key = `t${s.tid}/signed/${d.id}.pdf`;
  const digest = toHex(await sha256(signed));
  await files(env).put(key, signed, { httpMetadata: { contentType: 'application/pdf' } });
  await files(env).delete(job.prepared_key);
  await env.DB.batch([
    env.DB.prepare(`UPDATE kyso_sign_jobs SET status = 'done' WHERE id = ?`).bind(job.id),
    env.DB.prepare(`UPDATE kyso_documents SET status = 'signed', signed_key = ?, signed_sha256 = ?, signed_size = ?, signed_at = datetime('now'),
      signed_by = ?, signed_by_name = ?, cert_id = ?, signer_cn = ?, updated_at = datetime('now') WHERE id = ?`)
      .bind(key, digest, signed.length, s.user.id, s.user.name, cert.id, cert.subject_cn, d.id),
  ]);
  await audit(env, req, s, { docId: d.id, action: 'signed', detail: { job: job.id, sha256: digest, cert: cert.serial, signer: cert.subject_cn } });
  return json({ ok: true, sha256: digest });
});

// ---------- kiểm tra công khai ----------
on('POST', '/verify', async ({ req, env }) => {
  const form = await req.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string') stop(400, 'Chưa chọn tệp.');
  if (file.size > MAX_PDF) stop(400, 'Tệp tối đa 25 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const digest = toHex(await sha256(bytes));
  const signatures = await verifyPdf(bytes);
  const match = await env.DB.prepare(`SELECT title, verify_code, signed_at, signer_cn FROM kyso_documents WHERE signed_sha256 = ? AND status = 'signed'`).bind(digest).first();
  return json({ sha256: digest, signatures, archived: match || null });
}, true);

on('GET', '/verify/:code', async ({ env, p }) => {
  const d = await env.DB.prepare(
    `SELECT d.title, d.verify_code, d.signed_at, d.signer_cn, d.signed_sha256, d.status, d.pages, c.issuer_cn, c.source, c.subject_o, c.mst
     FROM kyso_documents d LEFT JOIN kyso_certificates c ON c.id = d.cert_id WHERE d.verify_code = ?`).bind(String(p.code).toUpperCase()).first();
  if (!d || d.status !== 'signed') stop(404, 'Không tìm thấy hồ sơ đã ký với mã này.');
  return json({ doc: d });
}, true);
