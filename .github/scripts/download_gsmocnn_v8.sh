#!/usr/bin/env bash
# Download the pinned GSMOCNN v8 artifacts and verify them before Compose mounts them read-only.
set -euo pipefail

revision='ca3603b9058149412bf3db444139584de58c1736'
target='ai/models/checkpoints/gsmocnn-v8'
mkdir -p "$target"
while read -r sha file; do
  curl --fail --location --silent --show-error --retry 3 --max-time 600 \
    "https://huggingface.co/FOEHT/agrivision-gsmocnn-v8/resolve/${revision}/${file}" \
    --output "${target}/${file}"
  echo "${sha}  ${target}/${file}" | sha256sum --check
done <<'ARTIFACTS'
1bbd7ecae64d4adf4f22352a734db6b231cc119f9c484670ae43875d5f252b6b gsmo.pth
5ae6fe57eef476a56a4ccac7239471033931de7efbe3c76ded6e0f311ec548f4 pmjdm_inspired.pth
75b6156edaad47d3ebd1213a27221e7a5c4e6f251beaacd8ad1ddae1e5a4dc59 ensemble.json
ARTIFACTS
