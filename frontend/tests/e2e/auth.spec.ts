import type { Page } from '@playwright/test';
import { ApiStub, type RecordedRequest } from './support/api-stub';
import { makeUser } from './support/factories';
import { AUTH_STORAGE_KEY, expect, injectSession, test } from './support/fixtures';
import { readDialogCaptcha } from './support/page-helpers';

function requestsTo(stub: ApiStub, method: string, path: string): RecordedRequest[] {
  return stub.requests.filter((item) => item.method === method && item.path === path);
}

function bannerButton(page: Page, name: string) {
  return page.getByRole('banner').getByRole('button', { name, exact: true });
}

test('test_register_account_submits_payload_and_enters_home', {
  tag: ['@E2E-AUTH-01', '@P0'],
}, async ({ page }) => {
  const user = makeUser({ fullName: 'Nguyễn Văn Đăng Ký', email: 'newuser@example.test' });
  const stub = new ApiStub({ user: null });
  stub.on('POST', '/api/auth/register', async (route, request) => {
    const body = (request.jsonBody ?? {}) as Record<string, unknown>;
    stub.user = {
      ...user,
      fullName: body.fullName ?? user.fullName,
      email: body.email ?? user.email,
    };
    await route.fulfill({ status: 201, json: { token: 'reg-jwt-token', user: stub.user } });
  });
  await stub.mount(page);
  await page.goto('/', { waitUntil: 'networkidle' });

  await bannerButton(page, 'Tạo tài khoản').click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('heading', { name: 'Tạo tài khoản Tomari', exact: true }),
  ).toBeVisible();

  await dialog.getByLabel('Họ và tên', { exact: true }).fill('Nguyễn Văn Đăng Ký');
  await dialog.getByLabel('Email', { exact: true }).fill('NewUser@Example.test');
  await dialog.getByLabel('Mật khẩu', { exact: true }).fill('secret123');
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();

  await expect(page).toHaveURL(/\/home$/, { timeout: 12000 });
  await expect(page.getByRole('link', { name: /Mở hồ sơ của/ })).toBeVisible();

  const registrations = requestsTo(stub, 'POST', '/api/auth/register');
  expect(registrations).toHaveLength(1);
  expect(registrations[0].jsonBody).toEqual({
    email: 'newuser@example.test',
    password: 'secret123',
    fullName: 'Nguyễn Văn Đăng Ký',
  });
  const stored = JSON.parse(
    (await page.evaluate((key) => localStorage.getItem(key), AUTH_STORAGE_KEY)) as string,
  );
  expect(stored.token).toBe('reg-jwt-token');
  expect(stored.user.email).toBe('newuser@example.test');
});

test('test_login_with_valid_credentials_and_captcha_enters_home', {
  tag: ['@E2E-AUTH-02', '@P0'],
}, async ({ page }) => {
  const user = makeUser();
  const stub = new ApiStub({ user: null });
  stub.on('POST', '/api/auth/login', async (route) => {
    stub.user = user;
    await route.fulfill({ status: 200, json: { token: 'login-jwt-token', user } });
  });
  await stub.mount(page);
  await page.goto('/', { waitUntil: 'networkidle' });

  await bannerButton(page, 'Đăng nhập').click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('heading', { name: 'Chào mừng bạn trở lại', exact: true }),
  ).toBeVisible();

  const captcha = await readDialogCaptcha(page);
  await dialog.getByLabel('Email', { exact: true }).fill(String(user.email));
  await dialog.getByLabel('Mật khẩu', { exact: true }).fill('Pass123!');
  await dialog.getByLabel('Mã xác nhận', { exact: true }).fill(captcha);
  await dialog.getByRole('button', { name: 'Đăng nhập', exact: true }).click();

  await expect(page).toHaveURL(/\/home$/, { timeout: 12000 });
  await expect(page.getByRole('link', { name: `Mở hồ sơ của ${user.fullName}` })).toBeVisible();

  const logins = requestsTo(stub, 'POST', '/api/auth/login');
  expect(logins).toHaveLength(1);
  expect(logins[0].jsonBody).toEqual({ email: user.email, password: 'Pass123!' });
});

test('test_logout_revokes_session_clears_storage_and_returns_intro', {
  tag: ['@E2E-AUTH-03', '@P0'],
}, async ({ page, context }) => {
  const user = makeUser();
  const stub = new ApiStub({ user });
  await injectSession(context, user, 'active-session-jwt');
  await stub.mount(page);

  await page.goto('/home', { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: `Mở hồ sơ của ${user.fullName}` }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByRole('heading', { name: 'Hồ sơ của bạn', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: /Nhìn kỹ chiếc lá/ })).toBeVisible({
    timeout: 10000,
  });

  expect(await page.evaluate((key) => localStorage.getItem(key), AUTH_STORAGE_KEY)).toBeNull();
  expect(await page.evaluate((key) => sessionStorage.getItem(key), AUTH_STORAGE_KEY)).toBeNull();
  const logouts = requestsTo(stub, 'POST', '/api/auth/logout');
  expect(logouts).toHaveLength(1);
  expect(logouts[0].headers.authorization).toBe('Bearer active-session-jwt');
});

test('test_login_rejects_wrong_captcha_and_invalid_credentials', {
  tag: ['@E2E-AUTH-04', '@P1'],
}, async ({ page }) => {
  const stub = new ApiStub({ user: null });
  stub.on('POST', '/api/auth/login', async (route) => {
    await route.fulfill({ status: 401, json: { message: 'Invalid email or password.' } });
  });
  await stub.mount(page);
  await page.goto('/', { waitUntil: 'networkidle' });

  await bannerButton(page, 'Đăng nhập').click();
  const dialog = page.getByRole('dialog');

  await dialog.getByLabel('Email', { exact: true }).fill('wrong@example.test');
  await dialog.getByLabel('Mật khẩu', { exact: true }).fill('wrongpass');
  await dialog.getByLabel('Mã xác nhận', { exact: true }).fill('00000');
  await dialog.getByRole('button', { name: 'Đăng nhập', exact: true }).click();

  await expect(
    dialog.getByRole('alert').filter({ hasText: 'Mã CAPTCHA chưa chính xác.' }),
  ).toBeVisible();
  expect(stub.requests.filter((item) => item.path === '/api/auth/login')).toEqual([]);

  const captcha = await readDialogCaptcha(page);
  await dialog.getByLabel('Mã xác nhận', { exact: true }).fill(captcha);
  await dialog.getByRole('button', { name: 'Đăng nhập', exact: true }).click();

  await expect(
    dialog.getByRole('alert').filter({ hasText: 'Email hoặc mật khẩu không chính xác.' }),
  ).toBeVisible();
  await expect(dialog.getByLabel('Email', { exact: true })).toHaveValue('wrong@example.test');
  await expect(dialog.getByLabel('Mã xác nhận', { exact: true })).toHaveValue('');
  expect(stub.requests.filter((item) => item.path === '/api/auth/login')).toHaveLength(1);
});

test('test_forgot_password_requests_recovery_code', { tag: ['@E2E-AUTH-05', '@P1'] }, async ({
  page,
}) => {
  const stub = new ApiStub({ user: null });
  await stub.mount(page);
  await page.goto('/', { waitUntil: 'networkidle' });

  await bannerButton(page, 'Đăng nhập').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Quên mật khẩu?', exact: true }).click();
  await dialog.getByLabel('Email', { exact: true }).fill('recover@example.test');
  await dialog.getByRole('button', { name: 'Gửi mã', exact: true }).click();

  await expect(dialog.getByLabel('Mã trong email', { exact: true })).toBeVisible();
  const requests = requestsTo(stub, 'POST', '/api/auth/forgot-password');
  expect(requests).toHaveLength(1);
  expect(requests[0].jsonBody).toEqual({ email: 'recover@example.test' });
});

test('test_guest_is_redirected_from_protected_routes', { tag: ['@E2E-AUTH-06', '@P2'] }, async ({
  page,
}) => {
  const stub = new ApiStub({ user: null });
  await stub.mount(page);

  for (const route of ['/history', '/profile', '/agricultural-profiles']) {
    await page.goto(route, { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: /Nhìn kỹ chiếc lá/ })).toBeVisible();
    await expect(bannerButton(page, 'Đăng nhập')).toBeVisible();
  }
});

test('test_password_recovery_completes_reset_and_logs_in', {
  tag: ['@E2E-AUTH-07', '@P1'],
}, async ({ page }) => {
  const user = makeUser({ email: 'recover@example.test', fullName: 'Khôi Phục Mật Khẩu' });
  const stub = new ApiStub({ user: null });
  stub.on('POST', '/api/auth/login', async (route) => {
    stub.user = user;
    await route.fulfill({ status: 200, json: { token: 'reset-jwt', user } });
  });
  await stub.mount(page);
  await page.goto('/', { waitUntil: 'networkidle' });

  await bannerButton(page, 'Đăng nhập').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Quên mật khẩu?', exact: true }).click();
  await dialog.getByLabel('Email', { exact: true }).fill('recover@example.test');
  await dialog.getByRole('button', { name: 'Gửi mã', exact: true }).click();
  await dialog.getByLabel('Mã trong email', { exact: true }).fill('12345678');
  await dialog.getByRole('button', { name: 'Tiếp theo', exact: true }).click();
  await dialog.getByLabel('Mật khẩu mới', { exact: true }).fill('NewPass!234');
  await dialog.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill('NewPass!234');
  await dialog.getByRole('button', { name: 'Đổi mật khẩu', exact: true }).click();

  await expect(
    dialog.getByText('Mật khẩu đã được cập nhật. Bạn có thể đăng nhập bằng mật khẩu mới.', {
      exact: true,
    }),
  ).toBeVisible();
  expect(requestsTo(stub, 'POST', '/api/auth/reset-password').length).toBeGreaterThan(0);

  await dialog.getByRole('button', { name: 'Quay lại đăng nhập', exact: true }).click();
  const captcha = await readDialogCaptcha(page);
  await dialog.getByLabel('Email', { exact: true }).fill('recover@example.test');
  await dialog.getByLabel('Mật khẩu', { exact: true }).fill('NewPass!234');
  await dialog.getByLabel('Mã xác nhận', { exact: true }).fill(captcha);
  await dialog.getByRole('button', { name: 'Đăng nhập', exact: true }).click();

  await expect(page).toHaveURL(/\/home$/, { timeout: 12000 });
  await expect(page.getByRole('link', { name: `Mở hồ sơ của ${user.fullName}` })).toBeVisible();
  expect(requestsTo(stub, 'POST', '/api/auth/login').length).toBeGreaterThan(0);
});
