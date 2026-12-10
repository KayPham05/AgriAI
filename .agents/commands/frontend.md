# Frontend

Use locked dependencies from the root:

~~~powershell
pnpm --dir frontend install --frozen-lockfile
pnpm --dir frontend dev
~~~

Dev occupies the terminal and port 3000; stop Docker frontend first if needed.

Independent checks:

~~~powershell
pnpm --dir frontend lint
pnpm --dir frontend test:unit
pnpm --dir frontend test:component
pnpm --dir frontend test:integration
pnpm --dir frontend test:tooling
pnpm --dir frontend test
pnpm --dir frontend build
pnpm --dir frontend test:coverage
~~~

Run a single Vitest file or test case (unit, component, integration, or tooling):

~~~powershell
pnpm --dir frontend exec vitest run tests/unit/<path>.test.ts -t "<test name>"
pnpm --dir frontend exec vitest run tests/integration/<path>.test.tsx -t "<test name>"
~~~

Playwright E2E (`@playwright/test`, requires Next.js running at `http://127.0.0.1:3000`, or set `$env:PLAYWRIGHT_AUTO_START = "1"` after `build` to auto-start `.next/standalone/server.js`):

~~~powershell
pnpm --dir frontend exec playwright install chromium   # first-time browser setup
pnpm --dir frontend test:e2e
pnpm --dir frontend test:e2e:ui
pnpm --dir frontend test:e2e:headed
pnpm --dir frontend test:e2e:report
pnpm --dir frontend exec playwright test tests/e2e/auth.spec.ts --grep "@E2E-AUTH-01"
~~~

Choose the relevant suites or all tests; there is no need to repeat all suites. Lint uses Biome; typecheck is a separate `corepack pnpm --dir frontend typecheck` command. Branch coverage target is 80%, current CI floor is 60%. Tests/mocks do not establish real web-to-model inference.

All frontend tests live in `frontend/tests/`. The four group commands partition the suite; `test` and `test:coverage` run every group. See [test layout](../../frontend/tests/README.md). Shared setup/helpers stay outside production `src/`.
