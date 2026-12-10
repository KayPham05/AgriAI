// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../../src/index.css', import.meta.url), 'utf8');

function printRule(selector: string): string {
  const printBlock = css.slice(css.indexOf('@media print'));
  const start = printBlock.indexOf(`${selector} {`);
  expect(start).toBeGreaterThanOrEqual(0);
  return printBlock.slice(start, printBlock.indexOf('}', start));
}

describe('print layout of the report dialog', () => {
  // Tailwind v4 centers the dialog with the `translate` property, not `transform`,
  // so `transform: none` alone leaves the printed report shifted off the page.
  it.each(['translate', 'animation'])(
    'resets %s so the printed page is not shifted',
    (property) => {
      expect(printRule('.report-dialog')).toMatch(new RegExp(`${property}:\\s*none`));
    },
  );
});
