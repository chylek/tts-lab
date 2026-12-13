#!/bin/sh
# Bundle the Pocket TTS browser worker. Needs ~/src/pocket-tts-onnx (git clone of thewh1teagle/pocket-tts-onnx)
# with `npm install --ignore-scripts` run in packages/pocket-tts-onnx. onnxruntime-web is loaded from jsDelivr.
set -e
D=$(cd "$(dirname "$0")" && pwd); PKG=$HOME/src/pocket-tts-onnx/packages/pocket-tts-onnx
OUT=$D/../../pocket-worker.js
V=$(node -p "require('$PKG/node_modules/onnxruntime-web/package.json').version")
sed "s|POCKET_SRC|$PKG/src|; s|ORT_VERSION_PLACEHOLDER|$V|" "$D/worker.ts" > "$PKG/src/_ttslab_worker.ts"
cd "$PKG" && npx --yes esbuild src/_ttslab_worker.ts --bundle --format=esm --minify --target=es2022 \
  --alias:#ort=./src/ort.web.ts --alias:#platform=./src/platform.web.ts --external:onnxruntime-web/wasm --outfile="$OUT"
rm -f "$PKG/src/_ttslab_worker.ts"
# a worker has no import map: point the bare onnxruntime import at the CDN build of the same version
sed -i "s|\"onnxruntime-web/wasm\"|\"https://cdn.jsdelivr.net/npm/onnxruntime-web@$V/dist/ort.wasm.min.mjs\"|g" "$OUT"
ls -la "$OUT"
