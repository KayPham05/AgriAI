# Docker: startup and checks

Run from the root in PowerShell. Docker Desktop must use Linux containers. Keep the existing .env; if absent, copy .env.example and set POSTGRES_PASSWORD and JWT_SECRET first. Keep secrets out of Git.

Base Compose includes CPU FastAPI inference with the DINOv2-Base KD tomato classifier by default (`AGRIVISION_MODEL_VERSION=dinov2-base-kd`, rollback to `gsmocnn-v8` via `AGRIVISION_MODEL_VERSION=gsmocnn-v8`).
Before starting the full stack with the default model, download `dinov2_base_kd.pth` and `dinov2_base_kd_summary.json` to `ai/models/checkpoints/dino_base_kd/` (pinned revision `11a3a387dabad379d7d336c68ac846ec7a0f3252` and SHA-256 checks) using Git's bash:
`& "$(Split-Path (Split-Path (Get-Command git).Source))\bin\bash.exe" .github/scripts/download_dinov2_base_kd.sh` (see [DINOv2-Base KD setup guide](../../docs/notes/dinov2_base_kd_setup_guide.md)).
For `gsmocnn-v8` rollback, download `gsmo.pth`, `pmjdm_inspired.pth` and `ensemble.json` to `ai/models/checkpoints/gsmocnn-v8/` using Git's bash:
`& "$(Split-Path (Split-Path (Get-Command git).Source))\bin\bash.exe" .github/scripts/download_gsmocnn_v8.sh`. They are mounted read-only. Missing or invalid checkpoints keep AI unhealthy
and prevent backend startup. Keep `ai/models/` outside Git and the image.

## Build and start with explicit migration

[Back up and review migrations](database.md) before changing an existing database. Run commands one at a time; continue only after success:

~~~powershell
docker version
docker compose version
docker compose config --quiet
docker compose build
docker compose up -d --wait --wait-timeout 120 postgres
docker compose run --rm --no-deps backend --migrate
docker compose up -d --wait --wait-timeout 180
~~~

Startup does not migrate or seed. Migration seeds the 59-class v1.4 catalog via DatasetV14Catalog, then TomatoOnlyCatalog removes the nine non-tomato dataset plants (10 tomato classes remain; plants not named like the nine dataset plants are kept), without demo users or automatic content approval. A fresh database does not need a separate SQL import; do not run the old dataset v1.4 SQL import. Full Compose config output may expose secrets; use --quiet.

Medicine and knowledge content is imported separately after `--migrate` (details in [database.md](database.md#import-reviewed-tomato-catalog-content)). Dry-run first, then import, then dry-run again and expect `0 changes`:

~~~powershell
docker compose run --rm --no-deps -v ./database/content:/app/content:ro backend --import-catalog-content /app/content/tomato_catalog_content.json --dry-run
docker compose run --rm --no-deps -v ./database/content:/app/content:ro backend --import-catalog-content /app/content/tomato_catalog_content.json
docker compose run --rm --no-deps -v ./database/content:/app/content:ro backend --import-catalog-content /app/content/tomato_catalog_content.json --dry-run
~~~

Run them one at a time, and stop if the first dry-run shows pending entries, `Warnings` or an error.

If images and schema are already current:

~~~powershell
docker compose up -d --wait --wait-timeout 180
~~~

For a backend-only rebuild:

~~~powershell
docker compose build backend
docker compose up -d --wait --wait-timeout 120 postgres
docker compose run --rm --no-deps backend --migrate
docker compose up -d --no-deps --wait --wait-timeout 120 backend
~~~

## Status, logs and ports

~~~powershell
docker compose ps --all
docker compose logs --tail 100 backend frontend postgres ai-service
docker compose logs --follow backend
docker compose port backend 8080
docker compose port frontend 3000
docker compose port postgres 5432
docker compose port ai-service 8000
~~~

Ctrl+C stops log following. PostgreSQL uses 5432 inside Compose; use the reported host port for host connections.

## Web/API checks

Examples use default host ports; adjust URLs if API_HOST_PORT or FRONTEND_HOST_PORT changes in .env.

~~~powershell
(Invoke-WebRequest http://localhost:3000/ -UseBasicParsing -TimeoutSec 20).StatusCode
Invoke-RestMethod http://localhost:5080/api/health -TimeoutSec 20
Invoke-RestMethod http://localhost:3000/api/health -TimeoutSec 20
(Invoke-WebRequest http://localhost:5080/swagger/index.html -UseBasicParsing -TimeoutSec 20).StatusCode
Invoke-RestMethod http://localhost:5080/swagger/v1/swagger.json -TimeoutSec 20
Invoke-RestMethod http://localhost:5080/api/health/deps -TimeoutSec 20
Invoke-RestMethod http://localhost:8000/health -TimeoutSec 20
~~~

Base Compose runs web/API/DB/AI. Backend waits for DB and AI health at startup;
frontend waits for backend health. AI health confirms model loading, not real
prediction acceptance. If AI becomes unavailable after startup, the AI
dependency check returns 503 while API/DB may remain healthy.

## Real AI smoke with a separate test database

The CI override adds a separate migration job and retains real AI from base
Compose. Provide the DINOv2-Base KD checkpoint under `ai/models/checkpoints/dino_base_kd/`
as described above; GitHub CI downloads it with `.github/scripts/download_dinov2_base_kd.sh`
and verifies SHA-256 first (for `gsmocnn-v8` rollback, use `.github/scripts/download_gsmocnn_v8.sh`).
Host ports must be free: a separate project name does not isolate host ports.

~~~powershell
docker compose -p agrivision-smoke -f docker-compose.yml -f docker-compose.ci.yml config --quiet
docker compose -p agrivision-smoke -f docker-compose.yml -f docker-compose.ci.yml up --build -d --wait --wait-timeout 180
docker compose -p agrivision-smoke -f docker-compose.yml -f docker-compose.ci.yml ps --all
docker compose -p agrivision-smoke -f docker-compose.yml -f docker-compose.ci.yml logs --tail 100 migrations backend ai-service
~~~

CI also calls real `/predict`, directly and through Next.js `/api/predictions`:
`frontend/src/assets/diagnosis/ca_chua_chay_la_som.jpg` must return
`Ca_chua___Chay_la_som`, and `frontend/src/assets/banner-leaves/rice-leaf-cutout.png`
must return `422 UNSUPPORTED_SPECIES`. This checks inference
execution, not model accuracy. Use the same -p and both -f options to stop/remove
this smoke project's containers.

## Stop when needed

~~~powershell
docker compose stop
docker compose start
docker compose down
~~~

Choose the appropriate command, rather than running all three in sequence. Down keeps named volumes; do not add --volumes.
