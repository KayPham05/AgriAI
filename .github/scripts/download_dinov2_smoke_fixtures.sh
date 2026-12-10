#!/usr/bin/env bash
# Download the 58 private field smoke fixtures from a private Hugging Face dataset
# and verify SHA-256 before extracting alongside the 2 public PlantDoc (CC BY 4.0) fixtures.
set -euo pipefail

target='ai/tests/checkpoint/fixtures/dinov2_base_kd_demo'
archive='.cache/dinov2_base_kd_private_fixtures.zip'
repo="${DINOV2_SMOKE_DATASET_REPO:-}"
revision="${DINOV2_SMOKE_DATASET_REV:-}"
expected_sha="${DINOV2_SMOKE_ARCHIVE_SHA256:-}"
token="${HF_TOKEN:-}"

if [ -z "$repo" ] || [ -z "$revision" ] || [ -z "$expected_sha" ]; then
  echo "ERROR: Set DINOV2_SMOKE_DATASET_REPO, DINOV2_SMOKE_DATASET_REV, and DINOV2_SMOKE_ARCHIVE_SHA256." >&2
  exit 1
fi
if [ -z "$token" ]; then
  echo "ERROR: Set HF_TOKEN with read access to the private Hugging Face dataset." >&2
  exit 1
fi

mkdir -p .cache "$target"
curl --fail --location --silent --show-error --retry 3 --max-time 300 \
  -H "Authorization: Bearer ${token}" \
  "https://huggingface.co/datasets/${repo}/resolve/${revision}/dinov2_base_kd_private_fixtures.zip" \
  --output "$archive"
echo "${expected_sha}  ${archive}" | sha256sum --check
python3 -c "import zipfile; zipfile.ZipFile('${archive}').extractall('${target}')"
