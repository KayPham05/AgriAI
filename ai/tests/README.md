# AI tests

All AI tests live here. Runtime modules remain in `ai/data`, `ai/networks`,
`ai/configs`, `ai/utils` and the application entrypoints. Offline scripts remain in
`ai/tasks/<task>/scripts`; tests import them without moving production code.

| Directory | Scope | Artifacts required |
|---|---|---|
| `unit/data/` | Transforms, manifests, label/version mappings | Synthetic fixtures only |
| `unit/inference/` | Predictor logic with controlled logits/checkpoint fixtures | No trained checkpoint |
| `unit/training/` | Metrics, evaluation helpers and training schedule | Synthetic fixtures only |
| `unit/tasks/agri_21/` | Dataset audit/build/split/relabel scripts | Temporary fixtures only |
| `integration/` | FastAPI validation/contracts/errors with fake model | Python API dependencies |
| `checkpoint/` | Real DINOv2-Base KD (default) & GSMOCNN v8 (rollback) checkpoints, HTTP parity and catalog | Pinned checkpoints and repo demo fixtures |
| `manual/` | Explicit GPU environment diagnostic; not an automated suite | Compatible CUDA GPU |

From repository root with existing Python dependencies and `PYTHONPATH` set to the
repository root:

```powershell
python -m unittest discover -s ai/tests/unit -t . -p "test_*.py"
python -m unittest discover -s ai/tests/integration -t . -p "test_*.py"
python -m unittest ai.tests.checkpoint.test_dinov2_base_kd_checkpoint -v
python -m unittest ai.tests.checkpoint.test_real_checkpoint -v
```

- **DINOv2-Base KD (default):** `test_dinov2_base_kd_checkpoint` uses `ai/models/checkpoints/dino_base_kd/` by default (`AGRIVISION_DINOV2_BASE_KD_DIR` override) and 60 unseen JPEG fixtures in `ai/tests/checkpoint/fixtures/dinov2_base_kd_demo/` (`AGRIVISION_SMOKE_DIR` override): 5 images per tomato class (pass threshold ≥ 3/5), 10 hard-negative non-tomato images (pass threshold ≥ 8/10 rejected with `422`), Top-3 reference checks on 12 canonical fixtures, and extreme aspect ratio (`799×1`, `1×799`) checks. Only the 2 PlantDoc (CC BY 4.0) images and `ATTRIBUTION.md` are tracked in Git; before running locally, download the checkpoint and the 58 private field fixtures (requiring an `HF_TOKEN` with read access to private dataset `FOEHT/agrivision-dinov2-smoke-fixtures`), otherwise the test fails with `Expected >= 5 fixtures`:

```powershell
# PowerShell (using Git Bash)
& "$(Split-Path (Split-Path (Get-Command git).Source))\bin\bash.exe" .github/scripts/download_dinov2_base_kd.sh
$env:HF_TOKEN = "<your-read-token>"
& "$(Split-Path (Split-Path (Get-Command git).Source))\bin\bash.exe" .github/scripts/download_dinov2_smoke_fixtures.sh
```

```bash
# Git Bash / Linux / macOS
bash .github/scripts/download_dinov2_base_kd.sh
HF_TOKEN="<your-read-token>" bash .github/scripts/download_dinov2_smoke_fixtures.sh
```
- **GSMOCNN v8 (rollback):** `test_real_checkpoint` uses `ai/models/checkpoints/gsmocnn-v8/` (`AGRIVISION_GSMOCNN_V8_DIR` override) and `ai/tests/checkpoint/fixtures/gsmocnn_v8_demo/` (`AGRIVISION_GSMOCNN_V8_SMOKE_DIR` override) with pinned SHA-256 verification.
`python -m unittest discover -s ai/tests -t .` includes every automated group,
including both checkpoint tests, and therefore needs both artifact sets.

Run the hardware diagnostic explicitly with `python -m ai.tests.manual.check_gpu`.
CPU CI does not run this GPU diagnostic. Its status messages are not an automated
training-readiness acceptance result.

For merged unit/integration branch coverage, reuse `.coveragerc`:

```powershell
python -m coverage run -m unittest discover -s ai/tests/unit -t . -p "test_*.py"
python -m coverage run --append -m unittest discover -s ai/tests/integration -t . -p "test_*.py"
python -m coverage xml
```

Keep generated reports, fixtures and checkpoints outside Git. See
[system QA report](../../docs/reports/AGRI-127/system_qa.md) for the migration record
and actual verification; dated reports mentioning old test paths remain historical.
