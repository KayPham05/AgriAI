import { ApiStub } from './support/api-stub';
import {
  makeDisease,
  makeHistoryItem,
  makePlant,
  makePredictionDto,
  makeUser,
} from './support/factories';
import { expect, injectSession, test } from './support/fixtures';

test('test_history_list_loads_items_and_switches_list_and_card_views', {
  tag: ['@E2E-HIST-01', '@P0'],
}, async ({ page, context }) => {
  const user = makeUser();
  const items = [
    makeHistoryItem({
      predictionId: 'hist-1',
      plantName: 'Tomato',
      plantVi: 'Cà chua',
      diseaseName: 'Early Blight',
      diseaseVi: 'Bệnh cháy lá sớm',
      confidence: 0.94,
    }),
    makeHistoryItem({
      predictionId: 'hist-2',
      plantName: 'Rice',
      plantVi: 'Lúa nước',
      diseaseName: 'Healthy',
      diseaseVi: 'Lá khỏe mạnh',
      confidence: 0.98,
    }),
  ];
  const stub = new ApiStub({ user, history: items });
  await injectSession(context, user, 'hist-jwt');
  await stub.mount(page);

  await page.goto('/history', { waitUntil: 'networkidle' });
  await expect(page.getByRole('heading', { name: 'Lịch sử chẩn đoán', exact: true })).toBeVisible();
  await expect(page.getByText(/^2 lần đã lưu/)).toBeVisible();
  await expect(page.locator('article')).toHaveCount(2);
  await expect(page.getByRole('heading', { name: 'Bệnh cháy lá sớm', exact: true })).toBeVisible();
  await expect(page.getByText('94,0%', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Dạng lưới', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Dạng lưới', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('article')).toHaveCount(2);

  const listRequests = stub.requests.filter(
    (item) => item.method === 'GET' && item.path === '/api/predictions',
  );
  expect(listRequests.length).toBeGreaterThanOrEqual(1);
  expect(listRequests[0].headers.authorization).toBe('Bearer hist-jwt');
});

test('test_history_detail_modal_fetches_snapshot_by_id', { tag: ['@E2E-HIST-02', '@P0'] }, async ({
  page,
  context,
}) => {
  const user = makeUser();
  const plant = makePlant();
  const diseaseId = '22222222-2222-4222-8222-222222222201';
  const disease = {
    ...makeDisease({ id: diseaseId }),
    description: 'Mô tả chi tiết trong bản ghi đã lưu. '.repeat(45).trim(),
  };
  const medicine = {
    id: 'medicine-snapshot',
    productName: 'Thuốc tham khảo A',
    activeIngredient: 'Hoạt chất mẫu',
    targetUse: 'Thông tin đối tượng sử dụng.',
    sourceUrl: 'https://example.test/medicine-label',
    safetyWarning: 'Cảnh báo đầy đủ trên trang thuốc.',
    labelReference: 'Nguồn nhãn sản phẩm mẫu.',
    uses: [{ plantDiseaseId: 'pair-01', labelDirections: 'Hướng dẫn đầy đủ theo nhãn.' }],
    isActive: true,
    isApproved: true,
    isPublic: true,
  };
  const hiddenMedicine = {
    ...medicine,
    medicineId: 'medicine-hidden',
    plantDiseaseId: 'pair-01',
    productName: 'Thuốc đã ẩn khỏi catalog',
    activeIngredient: 'Hoạt chất đã lưu',
    labelDirections: 'Hướng dẫn theo nhãn tại thời điểm chẩn đoán.',
    safetyWarning: 'Cảnh báo an toàn tại thời điểm chẩn đoán.',
    labelReference: 'Nhãn tham chiếu tại thời điểm chẩn đoán.',
  };
  const item = makeHistoryItem({ predictionId: 'hist-snap-1', confidence: 0.91 });
  const detail = makePredictionDto({
    predictionId: 'hist-snap-1',
    confidence: 0.91,
    plant,
    disease,
  });
  detail.recommendedMedicines = [
    {
      ...medicine,
      medicineId: medicine.id,
      plantDiseaseId: 'pair-01',
      labelDirections: 'Hướng dẫn đầy đủ theo nhãn.',
    },
    hiddenMedicine,
  ];
  const stub = new ApiStub({
    user,
    plants: [plant],
    diseases: [disease],
    medicines: [medicine],
    history: [item],
    predictionDetails: { 'hist-snap-1': detail },
  });
  await injectSession(context, user, 'snap-jwt');
  await stub.mount(page);

  await page.goto('/history', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Xem chi tiết', exact: true }).first().click();

  const dialog = page.getByRole('dialog', { name: 'Chi tiết kết quả phân loại' });
  await expect(
    dialog.getByRole('heading', { name: 'Chi tiết kết quả phân loại', exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole('heading', { name: 'Bệnh cháy lá sớm', exact: true }),
  ).toBeVisible();
  await expect(dialog.getByRole('paragraph').filter({ hasText: /^91\.0%$/ })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'In / lưu PDF', exact: true })).toHaveCount(0);
  const image = dialog.getByRole('img', { name: 'Ảnh lá đã phân tích' });
  await expect(image).toHaveJSProperty('complete', true);
  expect(await image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(
    0,
  );
  const body = dialog.getByRole('region', { name: 'Nội dung kết quả' });
  for (const viewport of [
    { width: 1280, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await body.evaluate((element) => {
      element.scrollTop = 180;
    });
    await expect.poll(() => body.evaluate((element) => element.scrollTop)).toBeGreaterThan(100);
    await expect
      .poll(() =>
        image.evaluate((element) => {
          const scrollAreaTop = element.closest('section')?.getBoundingClientRect().top;
          return Math.abs(element.getBoundingClientRect().top - (scrollAreaTop ?? 0));
        }),
      )
      .toBeLessThan(16);
    await expect(image).toBeInViewport();
    await expect(dialog.getByRole('button', { name: 'Kiểm tra lá mới' })).toBeInViewport();
  }

  const detailRequests = stub.requests.filter(
    (request) => request.method === 'GET' && request.path === '/api/predictions/hist-snap-1',
  );
  expect(detailRequests).toHaveLength(1);
  expect(detailRequests[0].headers.authorization).toBe('Bearer snap-jwt');

  await dialog.getByRole('link', { name: 'Xem chi tiết về Bệnh cháy lá sớm' }).click();
  await expect(page).toHaveURL(new RegExp(`/diseases/${diseaseId}$`));
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { level: 1, name: 'Bệnh cháy lá sớm' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/history$/);
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Xem chi tiết', exact: true }).first().click();

  await dialog.getByText('Thuốc bảo vệ thực vật tham khảo', { exact: true }).click();
  await expect(dialog.getByText(medicine.activeIngredient)).toBeVisible();
  const hiddenMedicineCard = dialog
    .getByRole('listitem')
    .filter({ hasText: hiddenMedicine.productName });
  await expect(hiddenMedicineCard.getByText(hiddenMedicine.safetyWarning)).toBeHidden();
  await hiddenMedicineCard.getByText('Thông tin đã lưu', { exact: true }).click();
  await expect(hiddenMedicineCard.getByText(hiddenMedicine.labelDirections)).toBeVisible();
  await expect(hiddenMedicineCard.getByText(hiddenMedicine.safetyWarning)).toBeVisible();
  await expect(hiddenMedicineCard.getByText(hiddenMedicine.labelReference)).toBeVisible();
  await expect(hiddenMedicineCard.getByRole('link', { name: 'Xem nguồn đã lưu' })).toHaveAttribute(
    'href',
    hiddenMedicine.sourceUrl,
  );

  const missingResponse = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/medicines/medicine-hidden',
  );
  await hiddenMedicineCard
    .getByRole('link', { name: `Xem chi tiết ${hiddenMedicine.productName}` })
    .click();
  expect((await missingResponse).status()).toBe(404);
  await expect(dialog).toBeHidden();
  await page.goBack();
  await expect(page).toHaveURL(/\/history$/);
  await page.getByRole('button', { name: 'Xem chi tiết', exact: true }).first().click();
  await dialog.getByText('Thuốc bảo vệ thực vật tham khảo', { exact: true }).click();
  await dialog.getByRole('link', { name: 'Xem chi tiết Thuốc tham khảo A' }).click();
  await expect(page).toHaveURL(/\/medicines\/medicine-snapshot$/);
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: medicine.productName })).toBeVisible();
  await expect(page.getByText(medicine.safetyWarning)).toBeVisible();
});

test('test_delete_history_item_with_confirmation_persists_in_stub_across_reload', {
  tag: ['@E2E-HIST-03', '@P1'],
}, async ({ page, context }) => {
  const user = makeUser();
  const items = [
    makeHistoryItem({ predictionId: 'hist-del-1', diseaseVi: 'Bệnh cháy lá sớm' }),
    makeHistoryItem({
      predictionId: 'hist-keep-2',
      plantName: 'Rice',
      plantVi: 'Lúa nước',
      diseaseName: 'Healthy',
      diseaseVi: 'Lá khỏe mạnh',
    }),
  ];
  const stub = new ApiStub({ user, history: items });
  await injectSession(context, user, 'del-jwt');
  await stub.mount(page);

  await page.goto('/history', { waitUntil: 'networkidle' });
  await expect(page.locator('article')).toHaveCount(2);

  await page.getByRole('button', { name: 'Xóa kết quả Bệnh cháy lá sớm', exact: true }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(
    dialog.getByRole('heading', { name: 'Xác nhận xóa bản ghi chẩn đoán?', exact: true }),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Xác nhận xóa', exact: true }).click();

  await expect(page.locator('article')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Bệnh cháy lá sớm', exact: true })).toHaveCount(0);

  const deletes = stub.requests.filter(
    (request) => request.method === 'DELETE' && request.path === '/api/predictions/hist-del-1',
  );
  expect(deletes).toHaveLength(1);
  expect(deletes[0].headers.authorization).toBe('Bearer del-jwt');

  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('article')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Lá khỏe mạnh', exact: true })).toBeVisible();
});

test('test_history_handles_zero_one_and_multiple_records_empty_states', {
  tag: ['@E2E-HIST-06', '@P2'],
}, async ({ page, context }) => {
  const user = makeUser();
  const stub = new ApiStub({ user, history: [] });
  await injectSession(context, user);
  await stub.mount(page);

  await page.goto('/history', { waitUntil: 'networkidle' });
  await expect(
    page.getByRole('heading', { name: 'Chưa có mẫu nào được lưu', exact: true }),
  ).toBeVisible();

  stub.history = [makeHistoryItem({ predictionId: 'single-1' })];
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('article')).toHaveCount(1);
  await expect(page.getByText(/^1 lần đã lưu/)).toBeVisible();

  stub.history = Array.from({ length: 12 }, (_, index) =>
    makeHistoryItem({ predictionId: `multi-${index + 1}` }),
  );
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('article')).toHaveCount(12);
  await expect(page.getByText(/^12 lần đã lưu/)).toBeVisible();
});
