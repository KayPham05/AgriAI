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

  newContext: async ({ browser, baseURL, pageErrors }, use) => {
    const contexts: BrowserContext[] = [];
    const create: NewContext = async (options = {}) => {
      const context = await browser.newContext({
        baseURL,
        viewport: options.viewport ?? { width: 1280, height: 900 },
        reducedMotion: options.reducedMotion ?? 'reduce',
      });
      contexts.push(context);
      trackContext(context, pageErrors);
      const page = await context.newPage();
      if (options.fixedUtc) await page.clock.install({ time: options.fixedUtc });
      return { context, page };
    };
    await use(create);
    for (const context of contexts) await context.close();
  },
});
