#!/usr/bin/env bash
# Download the 58 private field smoke fixtures from the pinned private Hugging Face dataset
# and verify SHA-256 before extracting alongside the 2 public PlantDoc (CC BY 4.0) fixtures.
set -euo pipefail

repo='FOEHT/agrivision-dinov2-smoke-fixtures'
revision='10aeb71732e5bde9db7841591527194e48113e01'
expected_sha='79daed9fdad81ed28675555b5017c44acda1bc35a7328e7dd8eb05967b04ec79'
target='ai/tests/checkpoint/fixtures/dinov2_base_kd_demo'
archive='.cache/dinov2_base_kd_private_fixtures.zip'
token="${HF_TOKEN:-}"

if [ -z "$token" ]; then
  echo "ERROR: Set HF_TOKEN with read access to private dataset ${repo}." >&2
  exit 1
fi

mkdir -p .cache "$target"
curl --fail --location --silent --show-error --retry 3 --max-time 300 \
  -H "Authorization: Bearer ${token}" \
  "https://huggingface.co/datasets/${repo}/resolve/${revision}/dinov2_base_kd_private_fixtures.zip" \
  --output "$archive"
echo "${expected_sha}  ${archive}" | sha256sum --check
python3 -c "import zipfile; zipfile.ZipFile('${archive}').extractall('${target}')"
