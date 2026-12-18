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

For example, run only the catalog normalization test:

~~~powershell
pnpm --dir frontend exec vitest run tests/unit/catalogText.test.ts -t "normalizes spacing"
~~~

Every Vitest run (single case, multiple files, group, or full suite) writes an interactive HTML report to `.cache/test-reports/frontend/index.html` (overwriting the previous run). Open it with:

~~~powershell
pnpm --dir frontend test:report
~~~

## Playwright E2E

Start Next.js first. The default base URL is `http://127.0.0.1:3000`. If you use a different isolated server, set `$env:E2E_BASE_URL` in the same PowerShell session to match it. Install Chromium once with `pnpm --dir frontend exec playwright install chromium`.

~~~powershell
# Run the entire suite headless.
pnpm --dir frontend test:e2e

# List the matching case without executing it.
pnpm --dir frontend exec playwright test tests/e2e/auth.spec.ts --grep '@E2E-AUTH-01(?![0-9A-Z-])' --list

# Run one registered case and record local testcase evidence.
python tools/testcase-workflow/workflow.py run-case E2E-AUTH-01

# Open the interactive Playwright runner with the case selected by its tag.
pnpm --dir frontend test:e2e:ui --grep '@E2E-AUTH-01(?![0-9A-Z-])'

# Run that case immediately in a visible Chromium window.
pnpm --dir frontend test:e2e:headed --grep '@E2E-AUTH-01(?![0-9A-Z-])'

# Open the HTML report from the last default Playwright run.
pnpm --dir frontend test:e2e:report
~~~

The registry runner writes the HTML report for a single Playwright case under `.cache/playwright-report-case/<case-id>`. Open the example with:

~~~powershell
pnpm --dir frontend exec playwright show-report ../.cache/playwright-report-case/E2E-AUTH-01
~~~

To let Playwright start a production build automatically instead of starting Next.js yourself:

~~~powershell
pnpm --dir frontend build
$env:PLAYWRIGHT_AUTO_START = "1"
try {
    pnpm --dir frontend test:e2e:ui
} finally {
    Remove-Item Env:PLAYWRIGHT_AUTO_START
}
~~~

The startup helper copies static assets into the standalone build. Playwright can reuse a server already running at the configured base URL. Use the Docker guide for real-system UI checks. The automated Playwright suite uses API stubs.

Choose the relevant suites or all tests; there is no need to repeat all suites. Lint uses Biome; typecheck is a separate `corepack pnpm --dir frontend typecheck` command. Branch coverage target is 80%, current CI floor is 60%. Tests/mocks do not establish real web-to-model inference.

All frontend tests live in `frontend/tests/`. The four group commands partition the suite; `test` and `test:coverage` run every group. See [test layout](../../frontend/tests/README.md). Shared setup/helpers stay outside production `src/`.
