# AGRI-222 — DINOv2-Base KD Default Inference Model

- **Status:** PR #119 open (`AGRI-222-model-version`); review items addressed (60-image independent fixtures + Top-3 reference + real-checkpoint `799×1`/`1×799` test + CI `compose-smoke` `modelVersion` assertion + full repo docs sync)
- **Branch:** `AGRI-222-model-version` (from `main` @ `c913bb1`)
- **Default Model:** `dinov2-base-kd` (`AGRIVISION_MODEL_VERSION=dinov2-base-kd`)
- **Rollback Model:** `gsmocnn-v8` (`AGRIVISION_MODEL_VERSION=gsmocnn-v8`)

## Key Configuration & Artifact Summary

| Item | Value |
|---|---|
| Architecture | `Dinov2BaseKdNet` (`ViTFoundationV9_1`, `vit_base_patch14_reg4_dinov2.lvd142m`, `use_cosine=True`) |
| Input preprocessing | `392×392` `AspectPadResize` (fill `(124, 116, 104)`), ImageNet mean/std |
| Inference math | 2× horizontal flip TTA, `PLANT_GATE_WEIGHT=1.6`, `tau_plant=0.7` |
| Checkpoint path | `ai/models/checkpoints/dino_base_kd/dinov2_base_kd.pth` |
| HuggingFace source | `FOEHT/dinov2_base_kd` @ `11a3a387dabad379d7d336c68ac846ec7a0f3252` |
| Pinned SHA-256 | `255c75d9e26e932580259f45903e03abf3703f59fd6019fbc9445239b7b7e5b4` |
| Training summary metrics (`dinov2_base_kd_summary.json`) | `v10_test_acc = 0.99257`, `v10_test_f1 = 0.99115`, `v9_5349_acc = 0.9942`, `hard_neg_rejection = 0.93333` |

## Verification Summary (2026-12-10)

| Check | Result |
|---|---|
| `unittest ai.tests.unit.inference.test_dinov2_base_kd ai.tests.integration.test_inference_service` | 25/25 PASS (`1.930s`) |
| `unittest ai.tests.checkpoint.test_dinov2_base_kd_checkpoint` | 6/6 PASS (`29.866s`, 60 independent JPEG fixtures in `fixtures/dinov2_base_kd_demo/`: 41/50 tomato across 10 classes all >= 3/5; 10/10 hard negatives `422` >= 8/10; Top-3 reference probabilities on 12 canonical fixtures; real-checkpoint `799×1`/`1×799` PNGs `422`; env `AGRIVISION_SMOKE_DIR`) |
| `docker compose build ai-service` + `docker compose up -d --wait` | 4/4 containers `healthy` (`postgres`, `ai-service`, `backend`, `frontend`) |
| Live Docker `/v1/predictions` (`ca_chua_chay_la_som.jpg`) | `200`, `modelVersion: "dinov2-base-kd"`, `Ca_chua / Chay_la_som` (`97.59%`, `3115.91 ms`) |
| Live Docker `/predict` (`rice-leaf-cutout.png`) | `422 UNSUPPORTED_SPECIES` |

## Fixture Sources, License & Threshold Rationale

- **Sources & license (`ai/tests/checkpoint/fixtures/dinov2_base_kd_demo/`):**
  - **Publicly tracked in repo (2 images + `ATTRIBUTION.md`):** `09_plantdoc_hn1.jpg`, `10_plantdoc_hn2.jpg` from PlantDoc (Singh et al., 2020, **CC BY 4.0**).
  - **Private archive (kept out of public Git, `.gitignore` protected):** 58 field-crawled JPEGs (50 tomato from `01_handcraw_98` + 8 field hard negatives from `03_tomato2_60` / `02_argivision_test_vn`), hosted in private Hugging Face dataset `FOEHT/agrivision-dinov2-smoke-fixtures` @ `10aeb71732e5bde9db7841591527194e48113e01` (SHA-256 `79daed9fdad81ed28675555b5017c44acda1bc35a7328e7dd8eb05967b04ec79`) and downloaded via `.github/scripts/download_dinov2_smoke_fixtures.sh` in CI job `ai-checkpoint-tests` (gated by `dorny/paths-filter` and wired into `ci-gate`).
- **Why `41/50 (82%)` differs from `v10_test_acc = 0.99257` & why `>= 3/5`:**
  - `v10_test_acc = 0.99257` is measured on the in-distribution `V10 Test` split (`5,656` lab + field images).
  - The 50 fixture images are strictly out-of-distribution blind field photos (where full 437-image blind benchmark `all_test` measures `82.76%` tomato disease accuracy after the plant gate, with visual overlap among `Septoria` / `Bacterial Spot` / `Target Spot`).
  - `>= 3/5` per class acts as a coarse regression gate against preprocessing/loading regressions, complemented by `REFERENCE_TOP_THREE` (exact Top-3 indices + probabilities within `1e-3` on 12 canonical fixtures).

## Source & Documentation Paths

- Network: `ai/networks/dinov2_base_kd.py`
- Predictor & API selector: `ai/service/dinov2_base_kd.py`, `ai/service/app.py`, `ai/service/gsmocnn_v8.py`
- Tests: `ai/tests/unit/inference/test_dinov2_base_kd.py`, `ai/tests/checkpoint/test_dinov2_base_kd_checkpoint.py`, `ai/tests/integration/test_inference_service.py`, `ai/tests/checkpoint/test_real_checkpoint.py`
- Docker & Scripts: `docker-compose.yml`, `ai/Dockerfile`, `.env.example`, `.github/scripts/download_dinov2_base_kd.sh`
- Setup guide: `docs/notes/dinov2_base_kd_setup_guide.md`
- Task log: `docs/task-logs/AGRI-222/AGRI-222-model-version.md`
