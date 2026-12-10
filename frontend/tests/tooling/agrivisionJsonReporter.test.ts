// @vitest-environment node
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import type { FullConfig, Suite, TestCase, TestResult } from '@playwright/test/reporter';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AgrivisionJsonReporter from '../e2e/support/agrivision-json-reporter';

type ReportCase = {
  id: string;
  test: string;
  status: string;
  detail?: string;
  duration_ms: number;
  attempts: number;
};

type Report = {
  total: number;
  passed: number;
  failed: number;
  skipped: number;
  cases: ReportCase[];
};

const config = {
  projects: [{ use: { baseURL: 'http://127.0.0.1:3000' } }],
} as unknown as FullConfig;

function makeTest(title: string, tags: string[], extra: Record<string, unknown> = {}): TestCase {
  return { title, tags, ...extra } as unknown as TestCase;
}

function makeSuite(tests: TestCase[]): Suite {
  return { allTests: () => tests } as unknown as Suite;
}

function makeResult(
  status: TestResult['status'],
  options: { retry?: number; duration?: number; message?: string } = {},
): TestResult {
  const errors = options.message ? [{ message: options.message, stack: options.message }] : [];
  return {
    status,
    retry: options.retry ?? 0,
    duration: options.duration ?? 12.4,
    errors,
  } as unknown as TestResult;
}

describe('AgrivisionJsonReporter', () => {
  let directory: string;
  let target: string;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'agrivision-reporter-'));
    target = join(directory, 'nested', 'report.json');
    process.env.PLAYWRIGHT_JSON_REPORT = target;
  });

  afterEach(() => {
    delete process.env.PLAYWRIGHT_JSON_REPORT;
    vi.restoreAllMocks();
    rmSync(directory, { recursive: true, force: true });
  });

  function readReport(): Report {
    return JSON.parse(readFileSync(target, 'utf8')) as Report;
  }

  it('writes Passed, Failed and Skipped records when PLAYWRIGHT_JSON_REPORT is set', async () => {
    const passed = makeTest('test_a', ['@E2E-AUTH-01', '@P0']);
    const failed = makeTest('test_b', ['@E2E-AUTH-02', '@P1']);
    const timedOut = makeTest('test_c', ['@E2E-AUTH-03', '@P1']);
    const skipped = makeTest('test_d', ['@E2E-AUTH-04', '@P2']);
    const reporter = new AgrivisionJsonReporter();
    reporter.onBegin(config, makeSuite([passed, failed, timedOut, skipped]));
    reporter.onTestEnd(passed, makeResult('passed'));
    reporter.onTestEnd(failed, makeResult('failed', { message: 'expected visible' }));
    reporter.onTestEnd(timedOut, makeResult('timedOut', { message: 'Test timeout of 30000ms' }));
    reporter.onTestEnd(skipped, makeResult('skipped'));

    expect(await reporter.onEnd()).toBeUndefined();

    const report = readReport();
    expect(report.cases.map((item) => [item.id, item.test, item.status])).toEqual([
      ['E2E-AUTH-01', 'test_a', 'Passed'],
      ['E2E-AUTH-02', 'test_b', 'Failed'],
      ['E2E-AUTH-03', 'test_c', 'Failed'],
      ['E2E-AUTH-04', 'test_d', 'Skipped'],
    ]);
    expect(report.cases[1].detail).toContain('expected visible');
    expect(report.cases[0].duration_ms).toBe(12);
    expect(report).toMatchObject({ total: 4, passed: 1, failed: 2, skipped: 1 });
  });

  it('deduplicates retried tests by case ID keeping only the final attempt', async () => {
    const test = makeTest('test_a', ['@E2E-AUTH-01', '@P0']);
    const reporter = new AgrivisionJsonReporter();
    reporter.onBegin(config, makeSuite([test]));
    reporter.onTestEnd(test, makeResult('failed', { retry: 0, message: 'flaky' }));
    reporter.onTestEnd(test, makeResult('passed', { retry: 1 }));
    await reporter.onEnd();

    const { cases } = readReport();
    expect(cases).toHaveLength(1);
    expect(cases[0]).toMatchObject({ id: 'E2E-AUTH-01', status: 'Passed', attempts: 2 });
    expect(cases[0].detail).toBeUndefined();
  });

  it('records tests that never reported as Failed', async () => {
    const finished = makeTest('test_a', ['@E2E-AUTH-01', '@P0']);
    const lost = makeTest('test_b', ['@E2E-AUTH-02', '@P0']);
    const reporter = new AgrivisionJsonReporter();
    reporter.onBegin(config, makeSuite([finished, lost]));
    reporter.onTestEnd(finished, makeResult('passed'));
    await reporter.onEnd();

    const lostCase = readReport().cases.find((item) => item.id === 'E2E-AUTH-02');
    expect(lostCase).toMatchObject({
      status: 'Failed',
      detail: 'Test did not run to completion',
    });
  });

  it('strips ANSI escape codes from detail', async () => {
    const test = makeTest('test_a', ['@E2E-AUTH-01', '@P0']);
    const reporter = new AgrivisionJsonReporter();
    reporter.onBegin(config, makeSuite([test]));
    reporter.onTestEnd(test, makeResult('failed', { message: '\u001b[31mError:\u001b[39m boom' }));
    await reporter.onEnd();

    expect(readReport().cases[0].detail).toBe('Error: boom');
  });

  it('fails the run when a test has no @E2E tag or two tests share one', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const untagged = makeTest('test_a', ['@P0']);
    const first = makeTest('test_b', ['@E2E-AUTH-01', '@P0']);
    const second = makeTest('test_c', ['@E2E-AUTH-01', '@P1']);
    const reporter = new AgrivisionJsonReporter();
    reporter.onBegin(config, makeSuite([untagged, first, second]));
    reporter.onTestEnd(first, makeResult('passed'));

    expect(await reporter.onEnd()).toEqual({ status: 'failed' });
    expect(existsSync(target)).toBe(false);
  });

  it('accepts --repeat-each runs of one declaration without a duplicate-ID error', async () => {
    const location = { file: '/tests/e2e/auth.spec.ts', line: 15, column: 1 };
    const tags = ['@E2E-AUTH-01', '@P0'];
    const firstRun = makeTest('test_a', tags, { location, repeatEachIndex: 0 });
    const secondRun = makeTest('test_a', tags, { location, repeatEachIndex: 1 });
    const reporter = new AgrivisionJsonReporter();
    reporter.onBegin(config, makeSuite([firstRun, secondRun]));
    reporter.onTestEnd(firstRun, makeResult('passed'));
    reporter.onTestEnd(secondRun, makeResult('failed', { message: 'flaky' }));

    expect(await reporter.onEnd()).toBeUndefined();
    const report = readReport();
    expect(report.total).toBe(1);
    expect(report.cases[0]).toMatchObject({ id: 'E2E-AUTH-01', status: 'Failed', detail: 'flaky' });
  });

  it('never reports Passed when a repeat run is missing or skipped', async () => {
    const location = { file: '/tests/e2e/auth.spec.ts', line: 15, column: 1 };
    const tags = ['@E2E-AUTH-01', '@P0'];
    const missing = makeTest('test_a', tags, { location, repeatEachIndex: 0 });
    const lost = makeTest('test_a', tags, { location, repeatEachIndex: 1 });
    let reporter = new AgrivisionJsonReporter();
    reporter.onBegin(config, makeSuite([missing, lost]));
    reporter.onTestEnd(missing, makeResult('passed'));
    await reporter.onEnd();
    expect(readReport().cases[0]).toMatchObject({
      status: 'Failed',
      detail: 'Test did not run to completion',
    });

    const first = makeTest('test_a', tags, { location, repeatEachIndex: 0 });
    const second = makeTest('test_a', tags, { location, repeatEachIndex: 1 });
    reporter = new AgrivisionJsonReporter();
    reporter.onBegin(config, makeSuite([first, second]));
    reporter.onTestEnd(first, makeResult('passed'));
    reporter.onTestEnd(second, makeResult('skipped'));
    await reporter.onEnd();
    expect(readReport().cases[0].status).toBe('Skipped');
  });

  it('still rejects two different declarations that share one ID', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const tags = ['@E2E-AUTH-01', '@P0'];
    const first = makeTest('test_a', tags, {
      location: { file: '/a.spec.ts', line: 3, column: 1 },
    });
    const second = makeTest('test_a', tags, {
      location: { file: '/a.spec.ts', line: 30, column: 1 },
    });
    const reporter = new AgrivisionJsonReporter();
    reporter.onBegin(config, makeSuite([first, second]));

    expect(await reporter.onEnd()).toEqual({ status: 'failed' });
  });

  it('resolves a relative PLAYWRIGHT_JSON_REPORT against process.cwd() and leaves no tmp file', async () => {
    process.env.PLAYWRIGHT_JSON_REPORT = relative(process.cwd(), target);
    const test = makeTest('test_a', ['@E2E-AUTH-01', '@P0']);
    const reporter = new AgrivisionJsonReporter();
    reporter.onBegin(config, makeSuite([test]));
    reporter.onTestEnd(test, makeResult('passed'));
    await reporter.onEnd();

    expect(readReport().total).toBe(1);
    expect(existsSync(`${target}.tmp`)).toBe(false);
  });

  it('does not write any file when PLAYWRIGHT_JSON_REPORT is unset', async () => {
    delete process.env.PLAYWRIGHT_JSON_REPORT;
    const test = makeTest('test_a', ['@E2E-AUTH-01', '@P0']);
    const reporter = new AgrivisionJsonReporter();
    reporter.onBegin(config, makeSuite([test]));
    reporter.onTestEnd(test, makeResult('passed'));
    await reporter.onEnd();

    expect(existsSync(target)).toBe(false);
  });
});
