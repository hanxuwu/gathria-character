#!/usr/bin/env bash
# Run from any directory. Chromium, FFmpeg, Pillow and the original pack reader
# must be available. Use an existing dependency installation if explicitly set.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p night out
if command -v flock >/dev/null; then
  exec 9>night/regression.lock
  flock -n 9 || { echo 'Another regression is running.' >&2; exit 75; }
fi
if [[ ! -d node_modules && -d ../gathria-character/node_modules ]]; then
  export NODE_PATH="$(cd ../gathria-character/node_modules && pwd)${NODE_PATH:+:$NODE_PATH}"
fi
npm run build
node qa/motion-test.mjs > qa/motion-results.txt
npm test
node qa/fitting.cjs --sequence
node qa/fitting.cjs --sequence --midpoint
node qa/jump-profile.mjs
node qa/expression.cjs
node qa/test-exports.cjs
node qa/sequence-ui.cjs
node qa/gif-test.cjs
python3 qa/gif-check.py
npm run reel
python3 -B tools/collect-packs.py
python3 -B tools/release.py --verify-build --verify-downloads
