# Reproducible Windows one-file build (run on Windows).
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')
python -m pip install -r requirements-dev.txt
python -m PyInstaller --noconfirm --clean `
  --distpath dist/windows --workpath build/windows `
  packaging/bridge.spec
Write-Host 'Built: dist/windows/local-execution-bridge.exe'
