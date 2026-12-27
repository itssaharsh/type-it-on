#!/bin/bash
# bash scripts/measure.sh: makes lib/measure/ again from public/clothes/. Run it after every change to a piece. PY: a Python with numpy and OpenCV.
set -e
cd "$(dirname "$0")/.."
raw=${RAW:-$(mktemp -d)}
node scripts/measure.mjs "$raw"
${PY:-python3} scripts/measure.py "$raw"
