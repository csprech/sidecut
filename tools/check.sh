#!/bin/sh
# syntax check of every module
for f in src/*.js src/render/*.js src/audio/*.js; do node --input-type=module --check < $f || echo "BAD $f"; done
node tools/preload.mjs check
