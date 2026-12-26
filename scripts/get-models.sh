#!/bin/bash
# Puts what src/vision.js loads into public/vision/: MediaPipe's wasm from node_modules and two models from Google's public model storage.
set -e
cd "$(dirname "$0")/.."
mkdir -p public/vision
cp node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.{js,wasm} public/vision/
get() {
  echo "$2  public/vision/$1" | sha256sum -c --status 2>/dev/null && return
  curl -fsS --retry 3 -o "public/vision/$1" "https://storage.googleapis.com/mediapipe-models/$3/$1"
  echo "$2  public/vision/$1" | sha256sum -c --quiet
}
get pose_landmarker_full.task 5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1 pose_landmarker/pose_landmarker_full/float16/1
get selfie_multiclass_256x256.tflite c6748b1253a99067ef71f7e26ca71096cd449baefa8f101900ea23016507e0e0 image_segmenter/selfie_multiclass_256x256/float32/1
