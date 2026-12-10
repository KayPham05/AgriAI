import type { Page } from '@playwright/test';
import { ApiStub } from './support/api-stub';
import { CREATED_AT, type Json, makeUser } from './support/factories';
import { expect, injectSession, test } from './support/fixtures';

function makeAdminUserRow(index: number, isActive = true): Json {
  const fullName =
    index === 1 ? 'Nguyễn Văn An' : index === 2 ? 'Trần Thị Bình' : `Người dùng ${index}`;
  return {
    id: `adm-u-${index}`,
    fullName,
    email: index === 1 ? 'an@example.test' : `user${index}@example.test`,
    role: 'User',
    createdAt: CREATED_AT,
    isActive,
    lockReason: isActive ? null : 'Vi phạm nội quy',
    lockedAt: isActive ? null : CREATED_AT,
    predictionCount: index,
  };
}

function makeAdminImageRow(index: number, status = 'Available'): Json {
  return {
    id: `adm-img-${index}`,
    predictionId: `pred-${index}`,
    userId: `adm-u-${index}`,
    userName: index === 1 ? 'Nguyễn Văn An' : `Người dùng ${index}`,
    userEmail: index === 1 ? 'an@example.test' : `user${index}@example.test`,
    imageUrl: status === 'Available' ? '/images/agriai-leaf-mark.png' : null,
    uploadedAt: CREATED_AT,
    expiresAt: '2026-11-20T00:00:00Z',
    status,
  };
}

function makeAdminSessionRow(index: number, status = 'Active'): Json {
  return {
    id: `adm-sess-${index}`,
    userId: `adm-u-${index}`,
    userName: index === 1 ? 'Nguyễn Văn An' : `Người dùng ${index}`,
    userEmail: index === 1 ? 'an@example.test' : `user${index}@example.test`,
    createdAt: CREATED_AT,
    expiresAt: '2026-10-22T00:00:00Z',
    endedAt: status === 'Ended' ? CREATED_AT : null,
    status,
  };
}

const makeAdmin = () =>
  makeUser({ id: 'admin-1', fullName: 'System Admin', email: 'admin@example.test', role: 'Admin' });

function adminNav(page: Page) {
  return page.getByRole('navigation', { name: 'Điều hướng quản trị', exact: true });
}

const scrollWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

test('test_admin_portal_blocks_guest_and_normal_user_and_allows_admin', {
  tag: ['@E2E-ADM-01', '@P0'],
}, async ({ newContext }) => {
  // Guest
  const guest = await newContext();
  await new ApiStub({ user: null }).mount(guest.page);
  await guest.page.goto('/admin', { waitUntil: 'networkidle' });
  await expect(
    guest.page.getByRole('heading', { name: 'Quản trị AgriAI', exact: true }),
  ).toBeVisible();
  await expect(
    guest.page
      .getByRole('status')
      .filter({ hasText: 'Đăng nhập bằng tài khoản Admin để tiếp tục.' }),
  ).toBeVisible();
  await expect(
    guest.page.getByRole('link', { name: 'Về ứng dụng để đăng nhập', exact: true }),
  ).toHaveAttribute('href', '/home');

  // Normal user
  const normal = makeUser({ role: 'User' });
  const userCtx = await newContext();
  await injectSession(userCtx.context, normal, 'user-jwt');
  await new ApiStub({ user: normal }).mount(userCtx.page);
  await userCtx.page.goto('/admin', { waitUntil: 'networkidle' });
  await expect(
    userCtx.page.getByRole('status').filter({ hasText: 'Tài khoản này không có quyền Admin.' }),
  ).toBeVisible();
  await expect(
    userCtx.page.getByRole('heading', { name: 'Tổng quan vận hành', exact: true }),
  ).toHaveCount(0);

  // Admin
  const admin = makeAdmin();
  const adminCtx = await newContext();
  await injectSession(adminCtx.context, admin, 'admin-jwt');
  await new ApiStub({ user: admin }).mount(adminCtx.page);
  await adminCtx.page.goto('/admin', { waitUntil: 'networkidle' });
  await expect(
    adminCtx.page.getByRole('heading', { name: 'Tổng quan vận hành', exact: true }),
  ).toBeVisible();
});

test('test_admin_overview_charts_and_calendar_date_filters_using_mock_provider', {
  tag: ['@E2E-ADM-02', '@P0'],
}, async ({ newContext }) => {
  const admin = makeAdmin();
  const stub = new ApiStub({ user: admin });
  const { context, page } = await newContext({ fixedUtc: new Date('2026-10-21T05:00:00Z') });
  await injectSession(context, admin, 'admin-jwt');
  await stub.mount(page);

  await page.goto('/admin', { waitUntil: 'networkidle' });
  await expect(
    page.getByRole('heading', { name: 'Tổng quan vận hành', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('note').filter({ hasText: 'Trang Tổng quan hiện dùng dữ liệu minh họa.' }),
  ).toBeVisible();

  const summary = page.locator('summary').filter({ hasText: 'Lịch tháng' });
  if (!(await summary.evaluate((el) => (el.parentElement as HTMLDetailsElement).open))) {
    await summary.click();
  }

  const filterStatus = page.getByRole('status', { name: 'Bộ lọc thời gian', exact: true });
  const expectChartPoints = async (count: number) => {
    for (const chart of await page.locator('.admin-chart-bars').all()) {
      await expect(chart.locator('li')).toHaveCount(count);
    }
  };

  await page.getByRole('button', { name: 'Ngày 20/10/2026', exact: true }).click();
  await expect(filterStatus).toContainText('20/10/2026');
  await expectChartPoints(1);

  await page.getByRole('button', { name: 'Chọn tháng', exact: true }).click();
  await page.getByRole('button', { name: 'Tháng 10/2026', exact: true }).click();
  await expect(filterStatus).toContainText('10/2026');
  await expectChartPoints(31);

  await page.getByRole('button', { name: 'Chọn năm', exact: true }).click();
  await page.getByRole('button', { name: 'Năm 2025', exact: true }).click();
  await expect(
    page
      .getByRole('region', { name: 'Ảnh gần đây', exact: true })
      .getByText('Không có ảnh trong thời gian đã chọn.', { exact: true }),
  ).toBeAttached();

  await page.getByRole('button', { name: 'Bỏ lọc thời gian', exact: true }).click();
  await expect(filterStatus).toContainText('Toàn bộ');
  await expectChartPoints(7);
});

test('test_admin_responsive_rail_and_mobile_navigation_across_views', {
  tag: ['@E2E-ADM-03', '@P1'],
}, async ({ newContext }) => {
  const admin = makeAdmin();
  const stub = new ApiStub({
    user: admin,
    adminUsers: [makeAdminUserRow(1)],
    adminImages: [makeAdminImageRow(1)],
    adminSessions: [makeAdminSessionRow(1)],
  });

  // Desktop rail toggle & view switches
  const desktop = await newContext({ viewport: { width: 1280, height: 900 } });
  await injectSession(desktop.context, admin, 'admin-jwt');
  await stub.mount(desktop.page);
  const { page } = desktop;
  await page.goto('/admin', { waitUntil: 'networkidle' });

  const toggle = page.getByRole('button', { name: /thanh điều hướng/ });
  const beforeLabel = await toggle.getAttribute('aria-label');
  await toggle.click();
  expect(await toggle.getAttribute('aria-label')).not.toBe(beforeLabel);

  for (const [navLabel, expectedHeading] of [
    ['Người dùng', 'Người dùng'],
    ['Ảnh đã tải lên', 'Ảnh đã tải lên'],
    ['Phiên đăng nhập', 'Phiên đăng nhập'],
    ['Cây trồng', 'Quản lý cây trồng'],
    ['Tổng quan', 'Tổng quan vận hành'],
  ]) {
    await adminNav(page).getByRole('button', { name: navLabel, exact: true }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: expectedHeading, exact: true }),
    ).toBeVisible();
    expect(await scrollWidth(page)).toBeLessThanOrEqual(1280);
  }

  // Mobile / tablet drawer navigation
  for (const width of [768, 375]) {
    const mobile = await newContext({ viewport: { width, height: 812 } });
    await injectSession(mobile.context, admin, 'admin-jwt');
    await stub.mount(mobile.page);
    await mobile.page.goto('/admin', { waitUntil: 'networkidle' });
    await mobile.page.getByRole('button', { name: 'Mở menu quản trị', exact: true }).click();
    await mobile.page
      .getByRole('dialog')
      .getByRole('button', { name: 'Người dùng', exact: true })
      .click();
    await expect(
      mobile.page.getByRole('heading', { level: 1, name: 'Người dùng', exact: true }),
    ).toBeVisible();
    expect(await scrollWidth(mobile.page)).toBeLessThanOrEqual(width);
  }
});

test('test_admin_users_search_pagination_and_moderation_actions', {
  tag: ['@E2E-ADM-04', '@P1'],
}, async ({ page, context }) => {
  const admin = makeAdmin();
  const users = Array.from({ length: 12 }, (_, index) => makeAdminUserRow(index + 1));
  const stub = new ApiStub({ user: admin, adminUsers: users });
  await injectSession(context, admin, 'admin-jwt');
  await stub.mount(page);

  await page.goto('/admin', { waitUntil: 'networkidle' });
  await adminNav(page).getByRole('button', { name: 'Người dùng', exact: true }).click();

  const listing = page.getByRole('region', { name: 'Danh sách người dùng', exact: true });
  await expect(listing.getByText('Trang 1 / 2', { exact: true })).toBeVisible();
  await listing.getByRole('button', { name: 'Trang sau', exact: true }).click();
  await expect(listing.getByText('Trang 2 / 2', { exact: true })).toBeVisible();

  await listing
    .getByLabel('Tìm theo tên hoặc email người dùng', { exact: true })
    .fill('an@example.test');
  await listing.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await expect(listing.getByRole('heading', { name: 'Nguyễn Văn An', exact: true })).toBeVisible();
  await expect(listing.getByText('Trang 1 / 1', { exact: true })).toBeVisible();

  const updated = page
    .getByRole('status')
    .filter({ hasText: 'Đã cập nhật tài khoản trên hệ thống.' });

  // Lock user
  await listing.getByRole('button', { name: 'Khóa tài khoản', exact: true }).click();
  const lockDialog = page.getByRole('dialog');
  await lockDialog.getByLabel('Lý do', { exact: true }).fill('Spam ảnh không hợp lệ');
  await lockDialog.getByRole('button', { name: 'Xác nhận khóa', exact: true }).click();
  await expect(updated).toBeVisible();
  await expect(listing.getByText('Đã khóa', { exact: true })).toBeVisible();

  // Restore user
  await listing.getByRole('button', { name: 'Khôi phục tài khoản', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Xác nhận khôi phục', exact: true })
    .click();
  await expect(listing.getByText('Hoạt động', { exact: true })).toBeVisible();

  // Warn user
  await listing.getByRole('button', { name: 'Gửi cảnh báo', exact: true }).click();
  const warnDialog = page.getByRole('dialog');
  await warnDialog
    .getByLabel('Nội dung cảnh báo', { exact: true })
    .fill('Vui lòng tải lên đúng ảnh lá cây.');
  await warnDialog.getByRole('button', { name: 'Gửi cảnh báo', exact: true }).click();
  await expect(updated).toBeVisible();

  // Force logout all
  await listing.getByRole('button', { name: 'Cưỡng chế đăng xuất', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Xác nhận đăng xuất', exact: true })
    .click();
  await expect(updated).toBeVisible();

  // Admin session itself remains active
  await expect(
    page.getByRole('heading', { level: 1, name: 'Người dùng', exact: true }),
  ).toBeVisible();
  const mutations = stub.requests
    .filter((item) => item.path.startsWith('/api/admin/users/adm-u-1/') && item.method !== 'GET')
    .map((item) => [item.method, item.path.split('/').pop()]);
  expect(mutations).toEqual([
    ['PUT', 'status'],
    ['PUT', 'status'],
    ['POST', 'warnings'],
    ['POST', 'logout-all'],
  ]);
});

test('test_admin_sessions_search_and_status_badges', { tag: ['@E2E-ADM-06', '@P1'] }, async ({
  page,
  context,
}) => {
  const admin = makeAdmin();
  const stub = new ApiStub({
    user: admin,
    adminSessions: [
      makeAdminSessionRow(1, 'Active'),
      makeAdminSessionRow(2, 'Expired'),
      makeAdminSessionRow(3, 'Ended'),
    ],
  });
  await injectSession(context, admin, 'admin-jwt');
  await stub.mount(page);

  await page.goto('/admin', { waitUntil: 'networkidle' });
  await adminNav(page).getByRole('button', { name: 'Phiên đăng nhập', exact: true }).click();

  const listing = page.getByRole('region', { name: 'Danh sách phiên đăng nhập', exact: true });
  await expect(listing.getByRole('listitem')).toHaveCount(3);
  await expect(listing.getByText('Còn hiệu lực', { exact: true })).toBeVisible();
  await expect(listing.getByText('Hết hạn', { exact: true })).toBeVisible();
  await expect(listing.getByText('Đã đăng xuất', { exact: true })).toBeVisible();

  await listing
    .getByLabel('Tìm theo tên hoặc email người dùng', { exact: true })
    .fill('an@example.test');
  await listing.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await expect(listing.getByRole('listitem')).toHaveCount(1);
  await expect(listing.getByRole('heading', { name: 'Nguyễn Văn An', exact: true })).toBeVisible();
});

test('test_admin_catalog_plant_crud_and_publication', { tag: ['@E2E-ADM-07', '@P1'] }, async ({
  page,
  context,
}) => {
  const admin = makeAdmin();
  const stub = new ApiStub({ user: admin });
  await injectSession(context, admin, 'admin-jwt');
  await stub.mount(page);

  await page.goto('/admin', { waitUntil: 'networkidle' });
  await adminNav(page).getByRole('button', { name: 'Cây trồng', exact: true }).click();
  await page.getByRole('button', { name: 'Thêm mới', exact: true }).click();
  await page.getByLabel('Tên danh mục', { exact: true }).fill('Durian E2E');
  await page.getByLabel('Tên tiếng Việt', { exact: true }).fill('Sầu riêng E2E');
  await page.getByLabel('Mô tả', { exact: true }).fill('Giống sầu riêng thử nghiệm E2E');
  await page.getByLabel('Tên khoa học', { exact: true }).fill('Durio zibethinus');
  await page.getByRole('button', { name: 'Lưu nội dung', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Sầu riêng E2E', exact: true })).toBeVisible();
  expect(stub.requests.some((item) => item.path === '/api/plants' && item.method === 'POST')).toBe(
    true,
  );

  await page.reload({ waitUntil: 'networkidle' });
  await adminNav(page).getByRole('button', { name: 'Cây trồng', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Tìm trong danh mục', exact: true }).fill('Durian E2E');
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await page.getByRole('button', { name: 'Mở Sầu riêng E2E', exact: true }).first().click();
  await expect(page.getByLabel('Tên danh mục', { exact: true })).toHaveValue('Durian E2E');
});
