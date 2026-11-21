#!/usr/bin/env bash
# Reproducible Linux one-file build. Run from the repository root or via this script.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 -m pip install -r requirements-dev.txt
python3 -m PyInstaller --noconfirm --clean \
  --distpath dist/linux --workpath build/linux \
  packaging/bridge.spec
echo "Built: dist/linux/local-execution-bridge"
