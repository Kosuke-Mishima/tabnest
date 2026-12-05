#!/usr/bin/env bash
# Chrome ウェブストアにアップロードする zip を dist/ に作る（Mac / Linux）
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(python3 -c "import json;print(json.load(open('manifest.json'))['version'])")
mkdir -p dist
out="dist/tabnest-${version}.zip"
rm -f "$out"
zip -qr "$out" manifest.json background.js sidepanel.html sidepanel.css sidepanel.js \
  options.html options.js lib _locales icons LICENSE -x '*.DS_Store'
echo "Created $out"
