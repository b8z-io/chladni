#!/bin/sh
# Rebuilds web/model.js from tools/model.src.js. Only needed if you change that file.
set -e; cd "$(dirname "$0")"; npm install --no-save --no-package-lock three@0.188.0 esbuild@0.25
npx esbuild model.src.js --bundle --minify --format=esm --outfile=../web/model.js
mkdir -p ../web/vendor/draco; cp node_modules/three/examples/jsm/libs/draco/gltf/draco_decoder.* node_modules/three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js ../web/vendor/draco/ ; cp node_modules/three/LICENSE ../web/vendor/three-LICENSE.txt
