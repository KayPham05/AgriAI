#!/usr/bin/env bash
# Download the pinned DINOv2-Base KD artifacts and verify them before Compose mounts them read-only.
set -euo pipefail

revision='11a3a387dabad379d7d336c68ac846ec7a0f3252'
target='ai/models/checkpoints/dino_base_kd'
mkdir -p "$target"
while read -r sha file; do
  curl --fail --location --silent --show-error --retry 3 --max-time 600 \
    "https://huggingface.co/FOEHT/dinov2_base_kd/resolve/${revision}/${file}" \
    --output "${target}/${file}"
  echo "${sha}  ${target}/${file}" | sha256sum --check
done <<'ARTIFACTS'
255c75d9e26e932580259f45903e03abf3703f59fd6019fbc9445239b7b7e5b4 dinov2_base_kd.pth
71623b5616b5bbdc743c38ac81f1b63a0e679927754219d2a14f58071bfacad4 dinov2_base_kd_summary.json
ARTIFACTS
