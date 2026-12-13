import { ApiStub } from './support/api-stub';
import { makeDisease, makePlant, makePredictionDto, makeUser, pngBytes } from './support/factories';
import { expect, injectSession, test } from './support/fixtures';

const UPLOAD_LABEL = 'Chọn ảnh lá cây';

test('test_guest_diagnosis_completes_without_saving_account_history', {
  tag: ['@E2E-DIAG-01', '@P0'],
}, async ({ page }) => {
  const stub = new ApiStub({ user: null });
  await stub.mount(page);
  await page.goto('/diagnose', { waitUntil: 'networkidle' });

  await expect(page.getByText('Bạn đang kiểm tra lá với tư cách khách.')).toBeVisible();
  await page.getByLabel(UPLOAD_LABEL, { exact: true }).setInputFiles({
    name: 'guest-leaf.png',
    mimeType: 'image/png',
    buffer: pngBytes(224, 224),
  });
  await page.getByRole('button', { name: 'Phân tích ngay', exact: true }).click();

  const panel = page.getByRole('region', { name: 'Kết quả phân tích' });
  await expect(panel.getByRole('heading', { name: 'Bệnh cháy lá sớm', exact: true })).toBeVisible();
  await expect(panel.getByText('94.0%', { exact: true }).first()).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Lưu kết quả vào tài khoản', exact: true }),
  ).toBeVisible();

  const posts = stub.requests.filter(
    (item) => item.method === 'POST' && item.path === '/api/predictions',
  );
  expect(posts).toHaveLength(1);
  expect(posts[0].headers).not.toHaveProperty('authorization');
  expect(stub.requests.filter((item) => item.path === '/api/predictions/guest/save')).toEqual([]);
});

test('test_authenticated_diagnosis_saves_prediction_to_history', {
  tag: ['@E2E-DIAG-02', '@P0'],
}, async ({ page, context }) => {
  const user = makeUser();
  const stub = new ApiStub({ user });
  await injectSession(context, user, 'auth-diag-jwt');
  await stub.mount(page);

  await page.goto('/diagnose', { waitUntil: 'networkidle' });
  await page.getByLabel(UPLOAD_LABEL, { exact: true }).setInputFiles({
    name: 'auth-leaf.png',
    mimeType: 'image/png',
    buffer: pngBytes(224, 224),
  });
  await page.getByRole('button', { name: 'Phân tích ngay', exact: true }).click();

  const panel = page.getByRole('region', { name: 'Kết quả phân tích' });
  await expect(panel.getByRole('heading', { name: 'Bệnh cháy lá sớm', exact: true })).toBeVisible();
  const posts = stub.requests.filter(
    (item) => item.method === 'POST' && item.path === '/api/predictions',
  );
  expect(posts).toHaveLength(1);
  expect(posts[0].headers.authorization).toBe('Bearer auth-diag-jwt');
  expect(stub.history).toHaveLength(1);
});

test('test_high_confidence_disease_shows_details_top3_and_treatment', {
  tag: ['@E2E-DIAG-03', '@P0'],
}, async ({ page, context }) => {
  const user = makeUser();
  const stub = new ApiStub({ user });
  await injectSession(context, user);
  await stub.mount(page);

  await page.goto('/diagnose', { waitUntil: 'networkidle' });
  await page.getByLabel(UPLOAD_LABEL, { exact: true }).setInputFiles({
    name: 'blight-leaf.png',
    mimeType: 'image/png',
    buffer: pngBytes(240, 240),
  });
  await page.getByRole('button', { name: 'Phân tích ngay', exact: true }).click();
  const saveDialog = page.getByRole('dialog', {
    name: 'Bạn có muốn lưu kết quả vào hồ sơ nông nghiệp không?',
  });
  await saveDialog.getByRole('button', { name: 'Bỏ qua', exact: true }).click();

  const panel = page.getByRole('region', { name: 'Kết quả phân tích' });
  await expect(panel.getByRole('heading', { name: 'Bệnh cháy lá sớm', exact: true })).toBeVisible();
  await expect(panel.getByText('94.0%', { exact: true }).first()).toBeVisible();
  await expect(
    panel.getByRole('list', { name: 'Dự đoán Top-3' }).getByRole('listitem'),
  ).toHaveCount(3);
  await expect(
    panel.getByText('Đốm nâu có vòng đồng tâm trên lá già.', { exact: true }),
  ).toBeVisible();
  const treatment = panel.getByText('Loại bỏ lá bệnh và phun thuốc theo khuyến cáo.', {
    exact: true,
  });
  await expect(treatment).toBeHidden();
  await panel.getByText('Khuyến nghị xử lý', { exact: true }).click();
  await expect(treatment).toBeVisible();
});

test('test_healthy_leaf_shows_care_fallback_without_medication', {
  tag: ['@E2E-DIAG-05', '@P1'],
}, async ({ page }) => {
  const plant = makePlant();
  const healthy = makeDisease({
    id: '22222222-2222-4222-8222-222222222202',
    name: 'Healthy',
    vietnameseName: 'Lá khỏe mạnh',
    symptoms: 'Lá xanh đều, không thấy đốm bệnh.',
    treatment: null,
    prevention: 'Duy trì tưới tiêu và dinh dưỡng cân đối.',
    conditionType: 'Healthy',
  });
  const healthyDto = makePredictionDto({
    predictionId: 'pred-healthy',
    confidence: 0.97,
    plant,
    disease: healthy,
    guestToken: 'guest-healthy',
  });
  // Even if the API sent a medicine, a healthy leaf must not show it.
  healthyDto.recommendedMedicines = [
    {
      medicineId: '33333333-3333-4333-8333-333333333301',
      plantDiseaseId: 'pair-01',
      productName: 'Healthy Leaf Should Not Show',
      activeIngredient: 'Copper hydroxide',
      targetUse: 'Không dùng cho lá khỏe',
      sourceUrl: 'https://example.test/medicine',
      safetyWarning: 'Đọc kỹ nhãn.',
      labelReference: 'LABEL-1',
      labelDirections: 'Theo nhãn.',
    },
  ];
  const stub = new ApiStub({ user: null, plants: [plant], diseases: [healthy] });
  stub.on('POST', '/api/predictions', async (route) => {
    await route.fulfill({ status: 200, json: healthyDto });
  });
  await stub.mount(page);
  await page.goto('/diagnose', { waitUntil: 'networkidle' });
  await page.getByLabel(UPLOAD_LABEL, { exact: true }).setInputFiles({
    name: 'healthy.png',
    mimeType: 'image/png',
    buffer: pngBytes(224, 224),
  });
  await page.getByRole('button', { name: 'Phân tích ngay', exact: true }).click();

  const panel = page.getByRole('region', { name: 'Kết quả phân tích' });
  await expect(panel.getByRole('heading', { name: 'Lá khỏe mạnh', exact: true })).toBeVisible();
  await expect(panel.getByText('97.0%', { exact: true }).first()).toBeVisible();
  // A healthy leaf gets care guidance from the knowledge base instead of treatment or medicine.
  await expect(
    panel.getByRole('link', { name: 'Xem tài liệu kiến thức về Lá khỏe mạnh', exact: true }),
  ).toBeVisible();
  await expect(panel.getByRole('heading', { name: 'Khuyến nghị xử lý', exact: true })).toHaveCount(
    0,
  );
  await expect(
    panel.getByText('Chưa có khuyến nghị xử lý trong cẩm nang.', { exact: true }),
  ).toHaveCount(0);
  await expect(panel.getByRole('list', { name: 'Thuốc bảo vệ thực vật tham khảo' })).toHaveCount(0);
  await expect(panel.getByText('Healthy Leaf Should Not Show', { exact: true })).toHaveCount(0);
});

test('test_client_validation_rejects_invalid_empty_oversize_and_small_files', {
  tag: ['@E2E-DIAG-07', '@P2'],
}, async ({ page }) => {
  const stub = new ApiStub({ user: null });
  await stub.mount(page);

  const cases = [
    {
      name: 'wrong.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4'),
      title: 'Định dạng không hỗ trợ',
    },
    {
      name: 'empty.png',
      mimeType: 'image/png',
      buffer: Buffer.alloc(0),
      title: 'Ảnh lỗi hoặc độ phân giải quá thấp',
    },
    {
      name: 'huge.png',
      mimeType: 'image/png',
      buffer: Buffer.alloc(15 * 1024 * 1024 + 1),
      title: 'Ảnh vượt quá 15 MB',
    },
    {
      name: 'tiny.png',
      mimeType: 'image/png',
      buffer: pngBytes(223, 224),
      title: 'Ảnh lỗi hoặc độ phân giải quá thấp',
    },
  ];
  for (const { title, ...file } of cases) {
    await page.goto('/diagnose', { waitUntil: 'networkidle' });
    await page.getByLabel(UPLOAD_LABEL, { exact: true }).setInputFiles(file);
    const uploadRegion = page.getByRole('region', { name: 'Tải ảnh lên' });
    await expect(uploadRegion.getByRole('heading', { name: title, exact: true })).toBeVisible();
  }

  expect(
    stub.requests.filter((item) => item.method === 'POST' && item.path === '/api/predictions'),
  ).toEqual([]);
});
