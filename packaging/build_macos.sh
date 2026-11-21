#!/usr/bin/env bash
# Reproducible macOS one-file build (run on macOS; universal2 requires a signed toolchain).
set -euo pipefail
cd "$(dirname "$0")/.."
python3 -m pip install -r requirements-dev.txt
python3 -m PyInstaller --noconfirm --clean \
  --distpath dist/macos --workpath build/macos \
  packaging/bridge.spec
echo "Built: dist/macos/local-execution-bridge"
