# AGRI-222 - Switch Default AI Inference Model to DINOv2-Base KD

- **Status:** PR #119 open; 58 crawled images removed from public tree, PlantDoc CC BY 4.0 attribution + private download script added, 2 small doc fixes applied
- **Branch:** `AGRI-222-model-version`
- **Report:** [docs/reports/AGRI-222/README.md](../../reports/AGRI-222/README.md)
- **Updated:** 2026-12-10 21:58 +07:00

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

### [2026-12-10 20:19 +07:00] Address PR #118 second review (independent fixtures, neutral env var, `timm` pin)

- **Changed:**
  - Added 14 independent unseen smoke fixtures under `ai/tests/checkpoint/fixtures/dinov2_base_kd_demo/` (10 tomato classes from `01_handcraw_98` + 4 Solanaceae/field hard negatives: `hardneg_khoai_tay.jpg`, `hardneg_lu_lu.jpg`, `hardneg_ngai_cuu.jpg`, `hardneg_la_ot.jpg`), keeping `fixtures/gsmocnn_v8_demo/` dedicated to `test_real_checkpoint.py` (`gsmocnn-v8` rollback).
  - Updated `ai/tests/checkpoint/test_dinov2_base_kd_checkpoint.py` to use neutral env var `AGRIVISION_SMOKE_DIR` and the 14-image `dinov2_base_kd_demo` set.
  - Pinned `timm==1.0.32` in `ai/requirements.txt` to match `ai/requirements_ci.txt`.
  - Updated status blocks in `docs/reports/AGRI-222/README.md` and this task log (PR #118 CI passed on `5c42f9a`: runs `48550491625`, `48550491463`, `48552222496`).
- **Verified:**
  - `python -m unittest ai.tests.unit.inference.test_dinov2_base_kd ai.tests.integration.test_inference_service -v` -> 27/27 PASS (`1.416s`).
  - `python -m unittest ai.tests.checkpoint.test_dinov2_base_kd_checkpoint -v` -> 4/4 PASS (`15.013s`, 10/10 unseen tomato classes + 4/4 hard negatives rejected with `422 UNSUPPORTED_SPECIES`).
- **Remaining:**
  - Commit and push these review updates to `origin/AGRI-222-model-version` when explicitly requested by the user.

### [2026-12-10 20:35 +07:00] Expand DINOv2 smoke fixtures to 60 unseen JPEGs with per-class pass thresholds

- **Changed:**
  - Replaced the 14-image demo with 60 compressed unseen JPEG fixtures (2.23 MB total, max 480px, quality 85) under `ai/tests/checkpoint/fixtures/dinov2_base_kd_demo/`: 5 images × 10 tomato classes (50 images from `01_handcraw_98`, threshold >= 3/5 per class) + 10 hard-negative non-tomato images (potato, Solanum nigrum, mugwort, garland chrysanthemum, chili, coffee, grape, PlantDoc, threshold >= 8/10 rejected with `422 UNSUPPORTED_SPECIES`).
  - Updated `ai/tests/checkpoint/test_dinov2_base_kd_checkpoint.py` to enforce per-class pass thresholds (`MIN_PASS_PER_TOMATO_CLASS = 3`, `MIN_PASS_HARD_NEGATIVES = 8`) via `AGRIVISION_SMOKE_DIR`.
- **Verified:**
  - `python -m unittest ai.tests.checkpoint.test_dinov2_base_kd_checkpoint -v` -> 4/4 PASS (`25.863s`): 41/50 tomato (all 10 classes 3/5–5/5) and 10/10 hard negatives rejected with `422 UNSUPPORTED_SPECIES` on both `/predict` and `/v1/predictions`.
- **Remaining:**
  - Commit and push these review updates to `origin/AGRI-222-model-version` when explicitly requested by the user.

### [2026-12-10 21:28 +07:00] Address PR #119 parity review against PR #98

- **Changed:**
  - Added `test_canonical_fixtures_match_top_three_reference_probabilities` (12 canonical fixtures with Top-3 reference probabilities) and `test_extreme_aspect_ratio_pngs_are_rejected_without_500` (`799×1`, `1×799` PNGs against real checkpoint on `/predict` and `/v1/predictions`) to `ai/tests/checkpoint/test_dinov2_base_kd_checkpoint.py`.
  - Updated `.github/workflows/ci.yml` (`compose-smoke`) to call `/v1/predictions` and assert `modelVersion == "dinov2-base-kd"`.
  - Synced remaining stale GSMOCNN references across `AGENTS.md`, `.agents/commands/docker.md`, `ai/tests/README.md`, `.agents/references/qa-project-context.md`, `docs/tech_stack.md`, `docs/development_roadmap.md`, `docs/notes/database_details.md`, `docs/notes/remaining_work.md`, `frontend/src/features/diagnosis/diagnosisScope.ts`, and `frontend/tests/browser/e2e/live_diagnosis.py`.
- **Verified:**
  - `python -m unittest ai.tests.checkpoint.test_dinov2_base_kd_checkpoint -v` -> 6/6 PASS (`29.866s`).
- **Remaining:**
  - Commit and push these review fixes to `origin/AGRI-222-model-version` when explicitly requested by the user, and update PR #119 description with the full sections (including "Cần reviewer quyết định").

### [2026-12-10 21:58 +07:00] Remove 58 crawled fixtures from public repo and fix final doc notes

- **Changed:**
  - Removed the 58 field-crawled JPEGs from `ai/tests/checkpoint/fixtures/dinov2_base_kd_demo/` (archived locally to `.cache/dinov2_base_kd_private_fixtures.zip`, SHA-256 `79daed9fdad81ed28675555b5017c44acda1bc35a7328e7dd8eb05967b04ec79` for private Hugging Face dataset hosting).
  - Kept the 2 PlantDoc (CC BY 4.0) images with `ATTRIBUTION.md` and a directory `.gitignore` to prevent accidental re-commits of private fixtures.
  - Added `.github/scripts/download_dinov2_smoke_fixtures.sh` to fetch and SHA-256 verify the 58 private fixtures.
  - Fixed `.agents/rules/directory_structure.md:19-20` (added `dinov2_base_kd.py` and DINOv2-Base KD loader) and `AGENTS.md:11` (clarified only `compose-smoke` asserts `modelVersion == "dinov2-base-kd"`).
- **Verified:**
  - `bash -n .github/scripts/download_dinov2_smoke_fixtures.sh` -> OK.
  - `commitlint --from main --to HEAD` -> 0 problems, 0 warnings.
- **Remaining:**
  - Use **Squash and merge** when merging PR #119 so the 58 crawled images do not enter `main` history.
  - Follow-up: upload `.cache/dinov2_base_kd_private_fixtures.zip` to a private Hugging Face dataset, configure `HF_TOKEN` secret, and wire `ai-checkpoint-tests` (with `dorny/paths-filter`) into `ci-gate`.

### [2026-12-10 22:09 +07:00] Pin private HF fixture dataset and wire `ai-checkpoint-tests` into CI

- **Changed:**
  - Pinned `FOEHT/agrivision-dinov2-smoke-fixtures` @ `10aeb71732e5bde9db7841591527194e48113e01` (SHA-256 `79daed9fdad81ed28675555b5017c44acda1bc35a7328e7dd8eb05967b04ec79`) in `.github/scripts/download_dinov2_smoke_fixtures.sh`.
  - Added `ai-checkpoint-tests` job to `.github/workflows/ci.yml` using `dorny/paths-filter@v3` (runs when `ai/**` or checkpoint download scripts change, succeeds cleanly when skipped), pulling the 58 private fixtures via `secrets.HF_TOKEN` and running `ai.tests.checkpoint.test_dinov2_base_kd_checkpoint`, and added `ai-checkpoint-tests` to `ci-gate` `needs`.
- **Verified:**
  - Validated `.github/scripts/download_dinov2_smoke_fixtures.sh` with `bash -n`, `.github/workflows/ci.yml` with `yaml.safe_load`, and `commitlint`.
- **Remaining:**
  - Confirm `ai-checkpoint-tests` and `ci-gate` pass on GitHub Actions for PR #119, then Squash and merge.
