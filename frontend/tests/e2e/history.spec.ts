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
  const disease = makeDisease();
  const item = makeHistoryItem({ predictionId: 'hist-snap-1', confidence: 0.91 });
  const detail = makePredictionDto({
    predictionId: 'hist-snap-1',
    confidence: 0.91,
    plant,
    disease,
  });
  const stub = new ApiStub({
    user,
    plants: [plant],
    diseases: [disease],
    history: [item],
    predictionDetails: { 'hist-snap-1': detail },
  });
  await injectSession(context, user, 'snap-jwt');
  await stub.mount(page);

  await page.goto('/history', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Xem chi tiết', exact: true }).first().click();

  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('heading', { name: 'Chi tiết kết quả phân loại', exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole('heading', { name: 'Bệnh cháy lá sớm', exact: true }),
  ).toBeVisible();
  await expect(dialog.getByRole('paragraph').filter({ hasText: /^91\.0%$/ })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'In / lưu PDF', exact: true })).toBeVisible();

  const detailRequests = stub.requests.filter(
    (request) => request.method === 'GET' && request.path === '/api/predictions/hist-snap-1',
  );
  expect(detailRequests).toHaveLength(1);
  expect(detailRequests[0].headers.authorization).toBe('Bearer snap-jwt');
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
