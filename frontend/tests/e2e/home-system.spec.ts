import { ApiStub } from './support/api-stub';
import { makePlant, makeUser } from './support/factories';
import { expect, injectSession, test } from './support/fixtures';

test('test_home_hero_cta_buttons_navigate_to_diagnose_and_diseases', {
  tag: ['@E2E-HOME-01', '@P1'],
}, async ({ page, context }) => {
  const user = makeUser();
  const stub = new ApiStub({ user });
  await injectSession(context, user);
  await stub.mount(page);

  await page.goto('/home', { waitUntil: 'networkidle' });
  let hero = page.getByRole('region', { name: 'Khám phá AgriAI', exact: true });
  await hero.getByRole('button', { name: 'Kiểm tra lá', exact: true }).click();
  await expect(page).toHaveURL(/\/diagnose$/);

  await page.goto('/home', { waitUntil: 'networkidle' });
  hero = page.getByRole('region', { name: 'Khám phá AgriAI', exact: true });
  await hero.getByRole('button', { name: 'Tra cứu bệnh', exact: true }).click();
  await expect(page).toHaveURL(/\/diseases$/);
});

test('test_home_photo_tips_and_plant_guide_selection_navigates_to_plant_detail', {
  tag: ['@E2E-HOME-02', '@P1'],
}, async ({ page, context }) => {
  const user = makeUser();
  const tomato = makePlant({
    id: '11111111-1111-4111-8111-111111111101',
    name: 'Tomato',
    vietnameseName: 'Cà chua',
    scientificName: 'Solanum lycopersicum',
  });
  const stub = new ApiStub({ user, plants: [tomato] });
  await injectSession(context, user);
  await stub.mount(page);

  await page.goto('/home', { waitUntil: 'networkidle' });
  await expect(
    page.getByRole('heading', { name: 'Trước khi chụp ảnh: 3 lưu ý vàng', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('list', { name: 'Lưu ý chụp ảnh', exact: true }).getByRole('listitem'),
  ).toHaveCount(3);
  await expect(
    page.getByRole('heading', { name: 'Tìm hiểu cây bạn đang trồng', exact: true }),
  ).toBeVisible();

  const guide = page.locator('section', {
    has: page.getByRole('heading', { name: 'Tìm hiểu cây bạn đang trồng', exact: true }),
  });
  await guide.getByRole('button', { name: 'Tìm hiểu cây Cà chua', exact: true }).click();
  await expect(page).toHaveURL(/\/plants\//);
});

test('test_home_responsive_viewports_have_no_horizontal_overflow', {
  tag: ['@E2E-HOME-03', '@P2'],
}, async ({ newContext }) => {
  const user = makeUser();
  const stub = new ApiStub({ user });
  for (const [width, height] of [
    [1280, 900],
    [768, 900],
    [375, 812],
  ]) {
    const { context, page } = await newContext({ viewport: { width, height } });
    await injectSession(context, user);
    await stub.mount(page);
    await page.goto('/home', { waitUntil: 'networkidle' });
    await expect(
      page.getByRole('heading', { name: 'Hiểu từng chiếc lá Giữ trọn mùa xanh' }),
    ).toBeAttached();
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(width);
  }
});

test('test_home_renders_cleanly_under_reduced_motion', { tag: ['@E2E-HOME-04', '@P2'] }, async ({
  newContext,
}) => {
  const user = makeUser();
  const stub = new ApiStub({ user });
  const { context, page } = await newContext({ reducedMotion: 'reduce' });
  await injectSession(context, user);
  await stub.mount(page);

  await page.goto('/home', { waitUntil: 'networkidle' });
  await expect(page.getByRole('region', { name: 'Khám phá AgriAI', exact: true })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Trước khi chụp ảnh: 3 lưu ý vàng', exact: true }),
  ).toBeVisible();
});

test('test_responsive_navigation_desktop_bar_and_mobile_drawer_with_touch_targets', {
  tag: ['@E2E-SYS-01', '@P1'],
}, async ({ newContext }) => {
  const stub = new ApiStub({ user: null });

  // Desktop
  const { page: desktop } = await newContext({ viewport: { width: 1280, height: 900 } });
  await stub.mount(desktop);
  await desktop.goto('/diagnose', { waitUntil: 'networkidle' });
  const desktopNav = desktop.getByRole('navigation', { name: 'Điều hướng chính', exact: true });
  await expect(desktopNav).toBeVisible();
  await desktopNav.getByRole('link', { name: 'Cây trồng', exact: true }).click();
  await expect(desktop).toHaveURL(/\/plants$/);

  // Mobile
  const { page: mobile } = await newContext({ viewport: { width: 375, height: 812 } });
  await stub.mount(mobile);
  await mobile.goto('/diagnose', { waitUntil: 'networkidle' });
  const menuButton = mobile.getByRole('button', { name: 'Mở menu', exact: true });
  const box = await menuButton.boundingBox();
  expect(box).not.toBeNull();
  expect(box?.height).toBeGreaterThanOrEqual(40);
  await menuButton.click();
  const mobileNav = mobile.getByRole('navigation', {
    name: 'Điều hướng trên điện thoại',
    exact: true,
  });
  await expect(mobileNav).toBeVisible();
  await mobileNav.getByRole('link', { name: 'Về dự án', exact: true }).click();
  await expect(mobile).toHaveURL(/\/about$/);
});

test('test_not_found_404_page_has_noindex_and_recovery_actions', {
  tag: ['@E2E-SYS-02', '@P2'],
}, async ({ page }) => {
  const stub = new ApiStub({ user: null });
  await stub.mount(page);

  const response = await page.goto('/duong-dan-khong-ton-tai', { waitUntil: 'networkidle' });
  expect(response).not.toBeNull();
  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Không tìm thấy trang', exact: true }),
  ).toBeVisible();
  expect(await page.locator('meta[name=robots]').getAttribute('content')).toBe('noindex');
  await expect(page.getByRole('link', { name: 'Về trang chủ', exact: true })).toHaveAttribute(
    'href',
    '/',
  );

  await page.getByRole('link', { name: 'Về trang chủ', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('test_about_page_loads_survives_reload_and_navigates_to_diagnose', {
  tag: ['@E2E-SYS-04', '@P2'],
}, async ({ page }) => {
  const stub = new ApiStub({ user: null });
  await stub.mount(page);

  const response = await page.goto('/about', { waitUntil: 'networkidle' });
  expect(response).not.toBeNull();
  expect(response?.status()).toBe(200);
  const title = page.getByRole('heading', {
    level: 1,
    name: 'Hiểu kết quả trước khi sử dụng',
    exact: true,
  });
  await expect(title).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Từ ảnh đến kết quả', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Phạm vi hiện tại', exact: true })).toBeVisible();

  await page.reload({ waitUntil: 'networkidle' });
  await expect(title).toBeVisible();

  await page.getByRole('main').getByRole('button', { name: 'Kiểm tra lá', exact: true }).click();
  await expect(page).toHaveURL(/\/diagnose$/);
});
