#!/usr/bin/env bash
# Quét lỗi bảo mật trong mã nguồn bằng Semgrep.
#   scripts/semgrep.sh <thư mục semgrep-rules> [commit gốc]
# Có commit gốc: chỉ báo phát hiện MỚI so với commit đó và trả mã lỗi nếu có (dùng cho pull request).
# Không có: liệt kê toàn bộ, chỉ các quy tắc riêng trong .semgrep/ mới làm lượt chạy thất bại.
set -euo pipefail
rules=$1; base=${2:-}
configs=(--config .semgrep)
for d in javascript/lang/security javascript/browser/security javascript/audit javascript/jsonwebtoken javascript/jose typescript/lang/security html/security; do
  [ -d "$rules/$d" ] && configs+=(--config "$rules/$d")
done
[ ${#configs[@]} -gt 4 ] || { echo "Không thấy bộ quy tắc trong $rules" >&2; exit 2; }
common=(--metrics=off --disable-version-check --exclude vendor --exclude '*ERP*.html' --exclude mi-backend/mi-backend/public)
if [ -n "$base" ]; then
  # Giao diện dựng HTML bằng chuỗi và hàm esc(), nên các quy tắc "có dùng innerHTML" báo ở mọi chỗ; chỉ đưa chúng vào báo cáo định kỳ.
  skip=()
  while IFS= read -r id; do skip+=(--exclude-rule "$id"); done < <(
    python3 - "$rules" <<'PY'
import os, re, sys
root = sys.argv[1].strip('/').replace('/', '.')
for name in ('insecure-document-method', 'insecure-innerhtml', 'raw-html-concat', 'raw-html-join', 'raw-html-format', 'html-in-template-string'):
    for d, _, fs in os.walk(sys.argv[1]):
        for f in fs:
            if f.endswith(('.yaml', '.yml')) and re.search(r'^\s*-?\s*id:\s*%s\s*$' % name, open(os.path.join(d, f), encoding='utf-8').read(), re.M):
                rel = os.path.relpath(d, sys.argv[1]).replace('/', '.')
                print(f'{root}.{rel}.{name}')
PY
  )
  semgrep scan "${common[@]}" "${configs[@]}" "${skip[@]}" --baseline-commit "$base" --error .
else
  semgrep scan "${common[@]}" "${configs[@]}" .
  semgrep scan "${common[@]}" --config .semgrep --error --quiet .
fi
