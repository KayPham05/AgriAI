import type { Page } from '@playwright/test';
import { AUTH_STORAGE_KEY } from './fixtures';

/** Reads the 5-character CAPTCHA code rendered inside the active LoginModal. */
export async function readDialogCaptcha(page: Page): Promise<string> {
  const text = await page
    .getByRole('dialog')
    .locator('fieldset[aria-label^="Mã CAPTCHA:"] strong')
    .innerText();
  return text.trim();
}

/** Extracts the active JWT token from browser storage if present. */
export async function extractAuthToken(page: Page): Promise<string | null> {
  const raw = await page.evaluate(
    (key) => localStorage.getItem(key) || sessionStorage.getItem(key),
    AUTH_STORAGE_KEY,
  );
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { token?: string };
    return parsed.token ?? null;
  } catch {
    return null;
  }
}
