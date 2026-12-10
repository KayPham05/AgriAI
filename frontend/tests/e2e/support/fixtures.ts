import { rmSync } from 'node:fs';
import {
  type BrowserContext,
  expect,
  type Page,
  test as base,
  type ViewportSize,
} from '@playwright/test';

export { expect };

export const AUTH_STORAGE_KEY = 'leafai_auth_session';

export type NewContextOptions = {
  viewport?: ViewportSize;
  reducedMotion?: 'reduce' | 'no-preference';
  fixedUtc?: Date;
};

export type NewContext = (options?: NewContextOptions) => Promise<{
  context: BrowserContext;
  page: Page;
}>;

/** Seeds the persisted auth session before any page script runs. */
export async function injectSession(
  context: BrowserContext,
  user: Record<string, unknown>,
  token = 'fixture-jwt-token',
): Promise<void> {
  const payload = JSON.stringify({ token, user });
  await context.addInitScript(
    ({ key, value }) => {
      localStorage.setItem(key, value);
    },
    { key: AUTH_STORAGE_KEY, value: payload },
  );
}

function trackPageErrors(page: Page, errors: string[]): void {
  page.on('pageerror', (error) => {
    errors.push(`pageerror: ${error.message}`);
  });
}

function trackContext(context: BrowserContext, errors: string[]): void {
  for (const page of context.pages()) trackPageErrors(page, errors);
  context.on('page', (page) => trackPageErrors(page, errors));
}

type Fixtures = {
  pageErrors: string[];
  newContext: NewContext;
};

export const test = base.extend<Fixtures>({
  // Shared collector: any uncaught page error fails the test during teardown.
  pageErrors: [
    async ({ context }, use) => {
      const errors: string[] = [];
      trackContext(context, errors);
      await use(errors);
      expect(errors, `Uncaught page errors: ${errors.join('; ')}`).toEqual([]);
    },
    { auto: true },
  ],

  newContext: async ({ browser, baseURL, pageErrors, video }, use, testInfo) => {
    const contexts: BrowserContext[] = [];
    const pages: Page[] = [];
    // Playwright Test only records video for its own `context` fixture, so mirror the `video` option here.
    const videoMode = typeof video === 'string' ? video : video.mode;
    const recordVideo = videoMode !== 'off';
    const create: NewContext = async (options = {}) => {
      const viewport = options.viewport ?? { width: 1280, height: 900 };
      const context = await browser.newContext({
        baseURL,
        viewport,
        reducedMotion: options.reducedMotion ?? 'reduce',
        ...(recordVideo
          ? {
              recordVideo: { dir: testInfo.outputPath(`video-${contexts.length}`), size: viewport },
            }
          : {}),
      });
      contexts.push(context);
      trackContext(context, pageErrors);
      const page = await context.newPage();
      pages.push(page);
      if (options.fixedUtc) await page.clock.install({ time: options.fixedUtc });
      return { context, page };
    };
    await use(create);
    const videos = pages.map((page) => page.video()).filter((item) => item !== null);
    for (const context of contexts) await context.close();
    const failed = testInfo.status !== testInfo.expectedStatus || pageErrors.length > 0;
    const keep = videoMode === 'on' || (failed && videoMode !== 'off');
    for (const [index, recording] of videos.entries()) {
      const path = await recording.path();
      if (keep) {
        await testInfo.attach(`video-${index}`, { path, contentType: 'video/webm' });
      } else {
        rmSync(path, { force: true });
      }
    }
  },
});
