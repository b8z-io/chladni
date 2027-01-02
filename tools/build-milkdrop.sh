#!/bin/sh
# Rebuilds web/milkdrop.js from tools/milkdrop.src.js. Only needed if you change that file.
set -e; cd "$(dirname "$0")"; npm install --no-save --no-package-lock butterchurn@2.6.7 butterchurn-presets@2.4.7 esbuild@0.25
npx esbuild milkdrop.src.js --bundle --minify --format=esm --outfile=../web/milkdrop.js
cp node_modules/butterchurn/LICENSE ../web/vendor/butterchurn-LICENSE.txt
