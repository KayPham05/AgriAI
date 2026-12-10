import { ApiStub } from './support/api-stub';
import { makeAgriculturalProfile, makeUser, pngBytes } from './support/factories';
import { expect, injectSession, test } from './support/fixtures';

test('test_update_user_full_name_and_reload_from_api_stub', {
  tag: ['@E2E-PROF-01', '@P0'],
}, async ({ page, context }) => {
  const user = makeUser({ fullName: 'Nguyễn Văn A' });
  const stub = new ApiStub({ user });
  await injectSession(context, user, 'prof-jwt');
  await stub.mount(page);

  await page.goto('/profile', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'Hồ sơ của bạn', exact: true })).toBeVisible();

  const nameInput = page.getByLabel('Họ và tên', { exact: true });
  await expect(nameInput).toHaveValue('Nguyễn Văn A');
  await nameInput.fill('Trần Minh Khôi');
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();

  await expect(
    page.getByRole('status').filter({ hasText: 'Đã cập nhật hồ sơ tài khoản.' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Trần Minh Khôi', exact: true })).toBeVisible();

  const puts = stub.requests.filter(
    (item) => item.method === 'PUT' && item.path === '/api/users/profile',
  );
  expect(puts).toHaveLength(1);
  expect(puts[0].jsonBody).toEqual({ fullName: 'Trần Minh Khôi' });

  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.getByLabel('Họ và tên', { exact: true })).toHaveValue('Trần Minh Khôi');
});

test('test_upload_avatar_via_editor_modal', { tag: ['@E2E-PROF-02', '@P1'] }, async ({
  page,
  context,
}) => {
  const user = makeUser();
  const stub = new ApiStub({ user });
  await injectSession(context, user, 'avatar-jwt');
  await stub.mount(page);

  await page.goto('/profile', { waitUntil: 'networkidle' });
  await page.getByLabel('Chọn ảnh đại diện', { exact: true }).setInputFiles({
    name: 'avatar.png',
    mimeType: 'image/png',
    buffer: pngBytes(96, 96),
  });
  await expect(page.getByRole('dialog', { name: 'Lưu ảnh đại diện mới?' })).toBeVisible();
  await page.getByRole('button', { name: 'Lưu ảnh', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Đã lưu ảnh đại diện vào tài khoản.' }),
  ).toBeVisible();
  expect(
    stub.requests.some((item) => item.path === '/api/users/avatar' && item.method === 'POST'),
  ).toBe(true);
});

test('test_change_password_from_profile_security_settings', {
  tag: ['@E2E-PROF-03', '@P1'],
}, async ({ page, context }) => {
  const user = makeUser({ fullName: 'Người Dùng Bảo Mật' });
  const stub = new ApiStub({ user });
  await injectSession(context, user, 'pw-jwt');
  await stub.mount(page);

  await page.goto('/profile', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Đổi mật khẩu', exact: true }).click();
  await page.getByLabel('Mật khẩu hiện tại', { exact: true }).fill('OldPass!123');
  await page.getByLabel('Mật khẩu mới', { exact: true }).fill('NewPass!456');
  await page.getByLabel('Xác nhận mật khẩu mới', { exact: true }).fill('NewPass!456');
  await page.getByRole('button', { name: 'Gửi mã xác nhận', exact: true }).click();
  await page.getByLabel('Mã xác nhận email', { exact: true }).fill('12345678');
  await page.getByRole('button', { name: 'Cập nhật mật khẩu', exact: true }).click();

  await expect
    .poll(() =>
      stub.requests.some(
        (item) => item.path === '/api/users/change-password' && item.method === 'POST',
      ),
    )
    .toBe(true);
});

test('test_enable_email_two_factor_in_profile', { tag: ['@E2E-PROF-04', '@P2'] }, async ({
  page,
  context,
}) => {
  const user = makeUser();
  const stub = new ApiStub({ user });
  await injectSession(context, user, '2fa-jwt');
  await stub.mount(page);

  await page.goto('/profile', { waitUntil: 'networkidle' });
  const factor = page.getByLabel('Xác thực hai lớp qua email', { exact: true });
  await factor.click();
  await expect(page.getByLabel('Mã xác minh', { exact: true })).toBeVisible();
  await page.getByLabel('Mã xác minh', { exact: true }).fill('12345678');
  await page.getByRole('button', { name: 'Xác minh mã', exact: true }).click();
  await expect(factor).toBeChecked();
  expect(
    stub.requests.some(
      (item) => item.path === '/api/auth/two-factor/setup/verify' && item.method === 'POST',
    ),
  ).toBe(true);
});

test('test_create_agricultural_profile_submits_and_opens_detail', {
  tag: ['@E2E-PROF-AGRI-01', '@P0'],
}, async ({ page, context }) => {
  const user = makeUser();
  const stub = new ApiStub({ user, agriculturalProfiles: [] });
  await injectSession(context, user, 'agri-jwt');
  await stub.mount(page);

  await page.goto('/agricultural-profiles', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'Chưa có hồ sơ', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Tạo hồ sơ đầu tiên', exact: true }).click();
  await page.getByLabel('Tên hồ sơ *', { exact: true }).fill('Vườn sầu riêng Cái Bè');
  await page.getByLabel('Mô tả và thông tin canh tác', { exact: true }).fill('2.5 ha, đất phù sa.');
  await page.getByRole('button', { name: 'Tạo hồ sơ', exact: true }).click();

  await expect(page.getByRole('status').filter({ hasText: 'Đã tạo hồ sơ.' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Vườn sầu riêng Cái Bè', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('2.5 ha, đất phù sa.', { exact: true })).toBeVisible();

  const posts = stub.requests.filter(
    (item) => item.method === 'POST' && item.path === '/api/agricultural-profiles',
  );
  expect(posts).toHaveLength(1);
  expect(posts[0].jsonBody).toEqual({
    name: 'Vườn sầu riêng Cái Bè',
    description: '2.5 ha, đất phù sa.',
  });
});

test('test_edit_agricultural_profile_updates_ui_via_put', {
  tag: ['@E2E-PROF-AGRI-02', '@P1'],
}, async ({ page, context }) => {
  const user = makeUser();
  const profile = makeAgriculturalProfile({
    profileId: 'agri-edit-1',
    name: 'Vườn cũ',
    description: 'Ghi chú cũ',
  });
  const stub = new ApiStub({ user, agriculturalProfiles: [profile] });
  await injectSession(context, user, 'agri-edit-jwt');
  await stub.mount(page);

  await page.goto('/agricultural-profiles', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Xem chi tiết', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Vườn cũ', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Chỉnh sửa', exact: true }).click();
  await page.getByLabel('Tên hồ sơ *', { exact: true }).fill('Vườn mới nâng cấp');
  await page
    .getByLabel('Mô tả và thông tin canh tác', { exact: true })
    .fill('Đã lắp hệ thống tưới tự động.');
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();

  await expect(page.getByRole('status').filter({ hasText: 'Đã cập nhật hồ sơ.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Vườn mới nâng cấp', exact: true })).toBeVisible();
  await expect(page.getByText('Đã lắp hệ thống tưới tự động.', { exact: true })).toBeVisible();

  const puts = stub.requests.filter(
    (item) => item.method === 'PUT' && item.path === '/api/agricultural-profiles/agri-edit-1',
  );
  expect(puts).toHaveLength(1);
  expect(puts[0].jsonBody).toEqual({
    name: 'Vườn mới nâng cấp',
    description: 'Đã lắp hệ thống tưới tự động.',
  });
});

test('test_link_diagnosis_prediction_to_agricultural_profile', {
  tag: ['@E2E-PROF-AGRI-03', '@P1'],
}, async ({ page, context }) => {
  const user = makeUser();
  const profile = makeAgriculturalProfile({
    profileId: 'agri-link-1',
    name: 'Vườn cà chua Liên Kết',
  });
  const stub = new ApiStub({ user, agriculturalProfiles: [profile] });
  await injectSession(context, user, 'agri-link-jwt');
  await stub.mount(page);

  await page.goto('/diagnose', { waitUntil: 'networkidle' });
  await page.getByLabel('Chọn ảnh lá cây', { exact: true }).setInputFiles({
    name: 'link-leaf.png',
    mimeType: 'image/png',
    buffer: pngBytes(224, 224),
  });
  await page.getByRole('button', { name: 'Phân tích ngay', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Chọn hồ sơ để lưu', { exact: true })).toBeVisible();
  await dialog.getByRole('combobox').click();
  await page.getByRole('option', { name: 'Vườn cà chua Liên Kết', exact: true }).click();
  await dialog.getByRole('button', { name: 'Lưu vào hồ sơ', exact: true }).click();

  await expect(page.getByText('Đã lưu kết quả vào hồ sơ')).toBeVisible();
  expect(
    stub.requests.some(
      (item) => item.method === 'PUT' && item.path.endsWith('/agricultural-profile'),
    ),
  ).toBe(true);
});
