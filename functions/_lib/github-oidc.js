// Xác nhận lời gọi đến từ đúng một lịch hẹn GitHub Actions của kho mã này, bằng chữ ký OIDC của GitHub. Không cần lưu mật khẩu ở đâu.
// GitHub ký phiếu có hạn vài phút, khóa công khai lấy tại JWKS. Kho mã công khai nên phải khớp cả kho, nhánh main và đúng tệp workflow:
// bản sao của người khác hay nhánh khác đều không ký được phiếu khớp.
const ISS = 'https://token.actions.githubusercontent.com';
const REPO_ID = '1475287826', REPO = 'sfportal/sf-warehouse';
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const obj = (s) => JSON.parse(new TextDecoder().decode(bytes(s)));

export async function fromWorkflow(request, { aud, workflow, ref = 'refs/heads/main', now = Date.now(), get = fetch }) {
  const m = /^Bearer ([\w-]+)\.([\w-]+)\.([\w-]+)$/.exec(request.headers.get('Authorization') || '');
  if (!m || m[0].length > 8000) return false;
  try {
    const head = obj(m[1]), c = obj(m[2]), t = now / 1000;
    // Xem nội dung trước cho rẻ, sai thì khỏi tải khóa; phiếu chỉ được nhận sau khi chữ ký đúng.
    if (head.alg !== 'RS256' || c.iss !== ISS || c.aud !== aud || String(c.repository_id) !== REPO_ID || c.ref !== ref) return false;
    if (c.workflow_ref !== `${REPO}/.github/workflows/${workflow}@${ref}` || !['schedule', 'workflow_dispatch'].includes(c.event_name)) return false;
    if (!(c.exp > t) || !(c.nbf <= t + 60)) return false;
    const r = await get(ISS + '/.well-known/jwks', { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return false;
    const k = ((await r.json()).keys || []).find((x) => x.kid === head.kid && x.kty === 'RSA');
    if (!k) return false;
    const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
    const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: k.n, e: k.e }, alg, false, ['verify']);
    return await crypto.subtle.verify(alg, key, bytes(m[3]), new TextEncoder().encode(m[1] + '.' + m[2]));
  } catch { return false; }
}
