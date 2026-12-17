#!/usr/bin/env bash
# Download the inference assets and verify them against the shipped manifest.
set -euo pipefail
cd "$(dirname "$0")/.."

HF=https://huggingface.co
get () { # get <dest> <url>
  local dest="$1" url="$2"
  if sed -n "\|  ${dest}$|p" scripts/edge-models.sha256 | sha256sum --check --status; then echo "skip $dest"; return 0; fi
  mkdir -p "$(dirname "$dest")"
  echo "GET $url"
  curl -fsSL --connect-timeout 20 --max-time 300 --retry 3 -o "$dest.part" "$url" && mv "$dest.part" "$dest"
}

SWIN=$HF/onnx-community/swin-finetuned-food101-ONNX/resolve/main
get public/models/swin-food101/onnx/model_int8.onnx   "$SWIN/onnx/model_int8.onnx"
get public/models/swin-food101/config.json            "$SWIN/config.json"
MC=$HF/Xenova/mobileclip_s2/resolve/main
get public/models/mobileclip-s2/onnx/vision_model_fp16.onnx "$MC/onnx/vision_model_fp16.onnx"
SAM=$HF/Xenova/slimsam-77-uniform/resolve/main
get public/models/slimsam/onnx/vision_encoder_quantized.onnx "$SAM/onnx/vision_encoder_quantized.onnx"
get public/models/slimsam/onnx/prompt_encoder_mask_decoder_quantized.onnx "$SAM/onnx/prompt_encoder_mask_decoder_quantized.onnx"

sha256sum --check scripts/edge-models.sha256
