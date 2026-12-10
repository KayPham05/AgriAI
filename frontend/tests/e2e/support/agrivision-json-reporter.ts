import { mkdirSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestResult,
} from '@playwright/test/reporter';

type CaseStatus = 'Passed' | 'Failed' | 'Skipped';

type CaseRecord = {
  id: string;
  test: string;
  status: CaseStatus;
  detail?: string;
  duration_ms: number;
  attempts: number;
};

const CASE_TAG = /^@(E2E-[A-Z0-9-]+)$/;
// Matches the colour escape sequences Playwright adds to error messages.
// biome-ignore lint/suspicious/noControlCharactersInRegex: ESC is the point of this pattern.
const ANSI_PATTERN = /\u001b\[[0-9;]*m/g;

function extractCaseId(test: TestCase): string | undefined {
  for (const tag of test.tags) {
    const match = CASE_TAG.exec(tag);
    if (match) return match[1];
  }
  return undefined;
}

function toStatus(status: TestResult['status']): CaseStatus {
  if (status === 'passed') return 'Passed';
  if (status === 'skipped') return 'Skipped';
  return 'Failed';
}

function describeErrors(result: TestResult): string {
  return result.errors
    .map((error) => error.stack ?? error.message ?? '')
    .join('\n')
    .replace(ANSI_PATTERN, '')
    .trim();
}

/** Writes the flat `{ cases: [...] }` report consumed by tools/testcase-workflow. */
export default class AgrivisionJsonReporter implements Reporter {
  private readonly records = new Map<string, CaseRecord>();
  private readonly expected = new Map<string, string>();
  private readonly configErrors: string[] = [];
  private baseUrl = '';

  onBegin(config: FullConfig, suite: Suite): void {
    this.baseUrl = config.projects[0]?.use.baseURL ?? '';
    for (const test of suite.allTests()) {
      const id = extractCaseId(test);
      if (!id) {
        this.configErrors.push(`Test "${test.title}" has no @E2E-* tag`);
      } else if (this.expected.has(id)) {
        this.configErrors.push(`Duplicate testcase ID ${id}`);
      } else {
        this.expected.set(id, test.title);
      }
    }
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const id = extractCaseId(test);
    if (!id) return;
    const status = toStatus(result.status);
    const record: CaseRecord = {
      id,
      test: test.title,
      status,
      duration_ms: Math.round(result.duration),
      attempts: result.retry + 1,
    };
    if (status === 'Failed') record.detail = describeErrors(result) || result.status;
    // Later attempts overwrite earlier ones, so a retried test keeps one record.
    this.records.set(id, record);
  }

  async onEnd(_result?: FullResult): Promise<{ status: 'failed' } | undefined> {
    if (this.configErrors.length > 0) {
      for (const message of this.configErrors)
        console.error(`[agrivision-json-reporter] ${message}`);
      return { status: 'failed' };
    }
    for (const [id, title] of this.expected) {
      if (!this.records.has(id)) {
        this.records.set(id, {
          id,
          test: title,
          status: 'Failed',
          detail: 'Test did not run to completion',
          duration_ms: 0,
          attempts: 0,
        });
      }
    }
    const target = process.env.PLAYWRIGHT_JSON_REPORT;
    if (!target) return undefined;

    const cases = [...this.records.values()];
    const count = (status: CaseStatus) => cases.filter((item) => item.status === status).length;
    const report = {
      base_url: this.baseUrl,
      build_mode: 'next-production',
      browser: 'chromium-headless',
      viewport: '1280x900 (responsive: 768x900, 375x812)',
      api_mode: 'intercepted (ApiStub)',
      ai_mode: 'stubbed',
      total: cases.length,
      passed: count('Passed'),
      failed: count('Failed'),
      skipped: count('Skipped'),
      cases,
    };
    const path = resolve(process.cwd(), target);
    mkdirSync(dirname(path), { recursive: true });
    const temporary = `${path}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    renameSync(temporary, path);
    return undefined;
  }
}
