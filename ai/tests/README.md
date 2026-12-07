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
| `checkpoint/` | Real GSMOCNN v8 checkpoints, notebook/HTTP parity and catalog | Pinned ensemble and repo demo fixtures |
| `manual/` | Explicit GPU environment diagnostic; not an automated suite | Compatible CUDA GPU |

From repository root with existing Python dependencies and `PYTHONPATH` set to the
repository root:

```powershell
python -m unittest discover -s ai/tests/unit -t . -p "test_*.py"
python -m unittest discover -s ai/tests/integration -t . -p "test_*.py"
python -m unittest ai.tests.checkpoint.test_real_checkpoint -v
```

The checkpoint command uses `ai/models/checkpoints/gsmocnn-v8/` by default.
Set `AGRIVISION_GSMOCNN_V8_DIR` to use another local directory for the same pinned
revision. The demo images live in `ai/tests/checkpoint/fixtures/gsmocnn_v8_demo/`:
one `ca_chua_<condition>.jpg` per tomato class (indices 0–9, including
`ca_chua_khoe_manh.jpg`) plus the out-of-scope `la_lua.jpg` and `la_xoai.jpg`. Set
`AGRIVISION_GSMOCNN_V8_SMOKE_DIR` only to use another directory with the same files.
The test requires those fixtures plus `ensemble.json` and both checkpoints with their
pinned SHA-256. It performs local smoke and parity checks with one image per class;
it is not an accuracy evaluation.
`python -m unittest discover -s ai/tests -t .` includes every automated group,
including checkpoint tests, and therefore needs those artifacts.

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
