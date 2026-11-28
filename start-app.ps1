$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root 'mi-backend\mi-backend'
function Test-Api {
  try { $r = Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:3000/api/health' -TimeoutSec 2; return ($r.StatusCode -eq 200) } catch { return $false }
}
if (-not (Test-Api)) {
  $node = (Get-Command node -ErrorAction SilentlyContinue)
  if (-not $node) { Write-Host 'Không tìm thấy Node.js. Hãy cài Node.js 18 trở lên.' -ForegroundColor Red; Read-Host 'Nhấn Enter để đóng'; exit 1 }
  $log = Join-Path $env:TEMP 'mi-backend.log'
  $err = Join-Path $env:TEMP 'mi-backend.err.log'
  Start-Process -FilePath $node.Source -ArgumentList 'src/server.js' -WorkingDirectory $backend -WindowStyle Minimized -RedirectStandardOutput $log -RedirectStandardError $err
}
$ok = $false
for ($i = 0; $i -lt 40; $i++) { if (Test-Api) { $ok = $true; break }; Start-Sleep -Milliseconds 500 }
if (-not $ok) {
  Write-Host 'Không kết nối được backend tại http://localhost:3000.' -ForegroundColor Red
  Write-Host 'Xem log: ' + (Join-Path $env:TEMP 'mi-backend.err.log')
  Read-Host 'Nhấn Enter để đóng'; exit 1
}
Start-Process 'http://localhost:3000/'