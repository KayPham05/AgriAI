# AGRI-222 — DINOv2-Base KD Default Inference Model

- **Status:** PR #118 open (`AGRI-222-model-version`); CI passed on `5c42f9a` (`48550491625`, `48550491463`, `48552222496`); review follow-up (60-image independent JPEG smoke suite with per-class pass thresholds + `AGRIVISION_SMOKE_DIR` + `timm==1.0.32` sync) verified locally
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
| `unittest ai.tests.checkpoint.test_dinov2_base_kd_checkpoint` | 4/4 PASS (`25.863s`, 60 independent JPEG fixtures in `fixtures/dinov2_base_kd_demo/`: 10 tomato classes × 5 images = 41/50, every class >= 3/5; 10/10 Solanaceae/field hard negatives rejected `422 UNSUPPORTED_SPECIES` >= 8/10; env `AGRIVISION_SMOKE_DIR`) |
| `docker compose build ai-service` + `docker compose up -d --wait` | 4/4 containers `healthy` (`postgres`, `ai-service`, `backend`, `frontend`) |
| Live Docker `/v1/predictions` (`ca_chua_chay_la_som.jpg`) | `200`, `modelVersion: "dinov2-base-kd"`, `Ca_chua / Chay_la_som` (`97.59%`, `3115.91 ms`) |
| Live Docker `/predict` (`rice-leaf-cutout.png`) | `422 UNSUPPORTED_SPECIES` |

## Source & Documentation Paths

- Network: `ai/networks/dinov2_base_kd.py`
- Predictor & API selector: `ai/service/dinov2_base_kd.py`, `ai/service/app.py`, `ai/service/gsmocnn_v8.py`
- Tests: `ai/tests/unit/inference/test_dinov2_base_kd.py`, `ai/tests/checkpoint/test_dinov2_base_kd_checkpoint.py`, `ai/tests/integration/test_inference_service.py`, `ai/tests/checkpoint/test_real_checkpoint.py`
- Docker & Scripts: `docker-compose.yml`, `ai/Dockerfile`, `.env.example`, `.github/scripts/download_dinov2_base_kd.sh`
- Setup guide: `docs/notes/dinov2_base_kd_setup_guide.md`
- Task log: `docs/task-logs/AGRI-222/AGRI-222-model-version.md`
