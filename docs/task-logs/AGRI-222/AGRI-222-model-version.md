# AGRI-222 - Switch Default AI Inference Model to DINOv2-Base KD

- **Status:** Complete locally (PR #118 review P2/P3 fixes applied and verified; ready to push)
- **Branch:** `AGRI-222-model-version`
- **Report:** [docs/reports/AGRI-222/README.md](../../reports/AGRI-222/README.md)
- **Updated:** 2026-12-10 19:24 +07:00

### [2026-12-10 17:15 +07:00] Integrate `dinov2-base-kd` default model with `gsmocnn-v8` rollback

- **Changed:**
  - Created branch `AGRI-222-model-version` from `main` (`c913bb1`).
  - Added `Dinov2BaseKdNet` (`ai/networks/dinov2_base_kd.py`) and `Dinov2BaseKdPredictor` (`ai/service/dinov2_base_kd.py`) with pinned SHA-256 verification, `weights_only=True`, `strict=True`, `AspectPadResize(392)`, 2× horizontal flip TTA, `PLANT_GATE_WEIGHT=1.6`, and `tau_plant=0.7`.
  - Updated `ai/service/app.py` and `ai/service/gsmocnn_v8.py` to default to `AGRIVISION_MODEL_VERSION=dinov2-base-kd` while preserving instant rollback via `AGRIVISION_MODEL_VERSION=gsmocnn-v8`.
  - Updated `docker-compose.yml`, `ai/Dockerfile`, `.env.example`, `AGENTS.md`, and `.agents/commands/docker.md`.
  - Added TDD unit tests (`ai/tests/unit/inference/test_dinov2_base_kd.py`), real checkpoint tests (`ai/tests/checkpoint/test_dinov2_base_kd_checkpoint.py`), download script (`.github/scripts/download_dinov2_base_kd.sh`), and teammate setup guide (`docs/notes/dinov2_base_kd_setup_guide.md`).
- **Verified:**
  - `python -m unittest ai.tests.unit.inference.test_dinov2_base_kd ai.tests.integration.test_inference_service -v` → 25/25 PASS.
  - `python -m unittest ai.tests.checkpoint.test_dinov2_base_kd_checkpoint -v` → 4/4 PASS (10/10 tomato classes + 2/2 non-tomato `422 UNSUPPORTED_SPECIES`).
  - `docker compose build ai-service` + `docker compose up -d --wait` → all 4 containers `healthy`; `/v1/predictions` on `ca_chua_chay_la_som.jpg` returned `200` (`modelVersion: "dinov2-base-kd"`, `Ca_chua / Chay_la_som`, `97.59%`); `/predict` on `rice-leaf-cutout.png` returned `422 UNSUPPORTED_SPECIES`; `/api/health/deps` returned `Healthy`.
- **Remaining:**
  - Pin public HuggingFace URL/revision in `.github/scripts/download_dinov2_base_kd.sh` (and CI workflows if desired) once the user provides the link.
  - Un-ignore `AGRI-222` files under `ai/` before staging/committing when the user requests a commit.

### [2026-12-10 17:23 +07:00] Pin HuggingFace `FOEHT/dinov2_base_kd` revision in download script and CI

- **Changed:**
  - Pinned HuggingFace `FOEHT/dinov2_base_kd` revision `11a3a387dabad379d7d336c68ac846ec7a0f3252` and SHA-256 checksums for `dinov2_base_kd.pth` and `dinov2_base_kd_summary.json` in `.github/scripts/download_dinov2_base_kd.sh` and `ai/service/dinov2_base_kd.py`.
  - Updated `.github/workflows/ci.yml` (`compose-smoke`) and `.github/workflows/testcase-workflow.yml` to download `dinov2_base_kd` via `.github/scripts/download_dinov2_base_kd.sh`.
  - Updated setup guide (`docs/notes/dinov2_base_kd_setup_guide.md`), `.agents/commands/docker.md`, and `docs/reports/AGRI-222/README.md`.
- **Verified:**
  - Verified HuggingFace API metadata (`FOEHT/dinov2_base_kd` @ `11a3a387dabad379d7d336c68ac846ec7a0f3252`, `dinov2_base_kd.pth` LFS SHA-256 `255c75d9e26e932580259f45903e03abf3703f59fd6019fbc9445239b7b7e5b4`), script syntax, URL reachability, and fresh unit/integration tests.
- **Remaining:**
  - Un-ignore `AGRI-222` files under `ai/` and commit/push when explicitly requested by the user.

### [2026-12-10 18:02 +07:00] Add `timm` to `ai/requirements_ci.txt` to fix CI `python-tests`

- **Changed:**
  - Added `timm==1.0.32` to `ai/requirements_ci.txt` so CI `python-tests` (GitHub Actions run `48529150062` / SHA `3d6b95a`) can import `ai/networks/dinov2_base_kd.py`.
- **Verified:**
  - Verified full `ai/tests/unit` discovery locally (85/85 PASS) and `commitlint` (0 problems).
  - Prior GitHub Actions run `48529150062` on `3d6b95a` already passed `commitlint`, `secret-scan`, `compose-smoke`, `backend-tests`, and `frontend`.
- **Remaining:**
  - Re-open/create PR with title `AGRI-222 ...` and confirm all 7 CI checks (`ci-gate`) pass on GitHub Actions.

### [2026-12-10 19:24 +07:00] Address PR #118 review findings (P2 docs + P3 extreme aspect ratio)

- **Changed:**
  - **P2 (Default checkpoint docs):** Updated `README.md`, `docs/notes/docker_run_guide.md`, and `docs/vps_deployment.md` to instruct downloading the default `dinov2-base-kd` checkpoint (`download_dinov2_base_kd.sh` -> `ai/models/checkpoints/dino_base_kd/`) before starting Compose, while preserving GSMOCNN v8 download instructions under rollback (`AGRIVISION_MODEL_VERSION=gsmocnn-v8`).
  - **P3 (Extreme aspect ratio):** Updated `AspectPadResize` in `ai/service/dinov2_base_kd.py` to clamp resized dimensions to at least `1 px` (`max(1, min(self.size, round(...)))`) instead of letting `ImageOps.contain` round a short side to `0`.
  - Added regression tests in `ai/tests/unit/inference/test_dinov2_base_kd.py` for both `799×1` (landscape) and `1×799` (portrait) PNGs at unit and HTTP (`/predict`, `/v1/predictions`) levels.
- **Verified:**
  - `python -m unittest discover -s ai/tests/unit -t . -p "test_*.py"` -> 87/87 PASS (`20.863s`).
  - `python -m unittest discover -s ai/tests/integration -t . -p "test_*.py"` -> 16/16 PASS (`0.868s`).
  - `python -m unittest ai.tests.checkpoint.test_dinov2_base_kd_checkpoint -v` -> 4/4 PASS (`14.642s`).
  - Real `dinov2_base_kd.pth` check with `799×1` and `1×799` PNGs on both `/predict` and `/v1/predictions` -> all 4 returned `422 UNSUPPORTED_SPECIES` (no `500 INFERENCE_FAILED`).
- **Remaining:**
  - Commit and push these review fixes to `origin/AGRI-222-model-version` when explicitly requested by the user.
