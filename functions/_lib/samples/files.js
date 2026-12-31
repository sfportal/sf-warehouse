// Tệp đi kèm một bộ dữ liệu mẫu: tệp đính kèm của chứng từ và hồ sơ ký số. Gói nằm ở public/mau, dựng bằng scripts/mau-krongpac/tep.mjs.
// Chỉ thêm, xóa đúng phần do bộ mẫu sinh ra (created_by = BY, mã kyso bắt đầu bằng mau-<tid>-), không đụng tệp người dùng tự tải lên.
const BY = 'Dữ liệu mẫu', PER = 10;

/** Tải gói tệp của bộ mẫu từ tài nguyên tĩnh của chính ứng dụng. */
export async function fetchPack(env, url, path) {
  const r = await env.ASSETS.fetch(new URL(path, url)); if (!r.ok) throw new Error('Không tải được gói tệp mẫu: ' + r.status);
  return readPack(await r.arrayBuffer());
}
export function readPack(buf) {
  const dec = new TextDecoder(), n = +dec.decode(new Uint8Array(buf, 0, 8)); if (!(n > 0 && n < buf.byteLength)) throw new Error('Gói tệp mẫu không đúng định dạng.');
  const pack = JSON.parse(dec.decode(new Uint8Array(buf, 8, n))); pack.bytes = ([at, len]) => buf.slice(8 + n + at, 8 + n + at + len); return pack;
}
/** Xóa phần tệp của lần nạp mẫu trước. */
export async function clearFiles(env, tid) {
  const db = env.DB, like = 'mau-' + tid + '-%';
  if (env.KYSO_FILES) {
    const q = await db.prepare('SELECT original_key AS a, signed_key AS b FROM kyso_documents WHERE tenant_id = ?1 AND id LIKE ?2 UNION ALL SELECT r2_key, NULL FROM kyso_appearances WHERE tenant_id = ?1 AND id LIKE ?2').bind(tid, like).all();
    const keys = (q.results || []).flatMap((r) => [r.a, r.b]).filter(Boolean); if (keys.length) await env.KYSO_FILES.delete(keys);
  }
  await db.batch([
    db.prepare('DELETE FROM attachments WHERE tenant_id = ? AND created_by = ?').bind(tid, BY),
    db.prepare('DELETE FROM kyso_audit WHERE tenant_id = ? AND doc_id LIKE ?').bind(tid, like),
    ...['kyso_documents', 'kyso_appearances', 'kyso_certificates'].map((t) => db.prepare('DELETE FROM ' + t + ' WHERE tenant_id = ? AND id LIKE ?').bind(tid, like)),
  ]);
}
const code = () => { const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', b = crypto.getRandomValues(new Uint8Array(10)); return Array.from(b, (x) => abc[x % abc.length]).join('').replace(/(.{5})/, '$1-'); };

export async function loadFiles(env, tid, pack) {
  const db = env.DB, pre = 'mau-' + tid + '-', F = pack.files;
  const row = (L) => db.prepare('INSERT INTO attachments (tenant_id, doc_kind, doc_id, name, mime, size, data, created_by, created_at, category) VALUES ' + L.map(() => '(?,?,?,?,?,?,?,?,?,?)').join(','))
    .bind(...L.flatMap((f) => [tid, f.kind, f.doc, f.name, 'application/pdf', f.b[1], pack.bytes(f.b), BY, f.at, f.cat]));
  for (let i = 0; i < F.length; i += PER * 10) await db.batch(Array.from({ length: Math.ceil(Math.min(PER * 10, F.length - i) / PER) }, (_, k) => row(F.slice(i + k * PER, Math.min(i + (k + 1) * PER, F.length))))); // 100 tệp mỗi lượt, D1 cho tối đa 100 tham số một câu
  if (!env.KYSO_FILES || !pack.cert) return F.length; // bộ mẫu không có hồ sơ ký số
  const put = (key, b, type) => env.KYSO_FILES.put(key, pack.bytes(b), { httpMetadata: { contentType: type } }), c = pack.cert, [uid, who] = pack.signer, q = [], up = [];
  q.push(db.prepare("INSERT INTO kyso_certificates (id, tenant_id, user_id, user_name, label, source, subject_cn, subject_o, mst, issuer_cn, serial, not_before, not_after, cert_b64, chain_b64) VALUES (?,?,?,?,?,'demo',?,?,?,?,?,?,?,?,'[]')")
    .bind(pre + 'cert', tid, uid, who, c.cn, c.cn, c.o, c.mst, c.issuer, c.serial, c.from, c.to, c.b64));
  pack.apps.forEach((a, i) => { const id = pre + 'app' + i, key = 't' + tid + '/appearances/' + id + '.png'; up.push(put(key, a.b, 'image/png')); q.push(db.prepare('INSERT INTO kyso_appearances (id, tenant_id, user_id, user_name, kind, label, r2_key, shared) VALUES (?,?,?,?,?,?,?,1)').bind(id, tid, uid, who, a.kind, a.label, key)); });
  const log = db.prepare('INSERT INTO kyso_audit (tenant_id, doc_id, user_id, user_name, action, detail, ip, ua, at) VALUES (?,?,?,?,?,?,?,?,?)');
  pack.docs.forEach((d, i) => {
    const id = pre + 'doc' + i, key = 't' + tid + '/originals/' + id + '.pdf', sk = d.s ? 't' + tid + '/signed/' + id + '.pdf' : null;
    up.push(put(key, d.o, 'application/pdf')); if (sk) up.push(put(sk, d.s, 'application/pdf'));
    q.push(db.prepare(`INSERT INTO kyso_documents (id, tenant_id, title, category, note, owner_id, owner_name, status, verify_code, original_key, original_name, original_sha256, original_size, pages, signed_key, signed_sha256, signed_size, signed_at, signed_by, signed_by_name, cert_id, signer_cn, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,1,?,?,?,?,?,?,?,?,?,?)`).bind(id, tid, d.title, d.category, 'Hồ sơ mẫu', d.by[0], d.by[1], sk ? 'signed' : 'draft', code(), key, d.title.replace(/[/\\]/g, '-') + '.pdf', d.sha, d.o[1], sk, sk ? d.ssha : null, sk ? d.s[1] : null, sk ? d.signedAt : null, sk ? uid : null, sk ? who : null, sk ? pre + 'cert' : null, sk ? c.cn : null, d.at, d.signedAt || d.at));
    q.push(log.bind(tid, id, d.by[0], d.by[1], 'upload', JSON.stringify({ name: d.title + '.pdf', size: d.o[1], sha256: d.sha }), '', BY, d.at)); if (sk) q.push(log.bind(tid, id, uid, who, 'signed', JSON.stringify({ sha256: d.ssha, cert: c.serial, signer: c.cn }), '', BY, d.signedAt));
  });
  await Promise.all(up); await db.batch(q); return F.length + pack.docs.length;
}
