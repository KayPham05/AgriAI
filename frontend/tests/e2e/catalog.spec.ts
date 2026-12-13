import { ApiStub } from './support/api-stub';
import {
  CREATED_AT,
  type Json,
  makeDisease,
  makePair,
  makePlant,
  pngBytes,
} from './support/factories';
import { expect, test } from './support/fixtures';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function makeMedicine(
  id: string,
  productName: string,
  activeIngredient = 'Azoxystrobin',
  plantId = '',
  diseaseId = '',
): Json {
  const hasPair = plantId !== '' && diseaseId !== '';
  const pairId = `pair-${plantId}-${diseaseId}`;
  return {
    id,
    productName,
    activeIngredient,
    targetUse: 'Phòng trừ bệnh nấm hại lá.',
    sourceUrl: 'https://example.test/medicine-label',
    safetyWarning: 'Mang đồ bảo hộ khi pha và phun.',
    labelReference: 'Nhãn sản phẩm mẫu theo quy chuẩn.',
    plantDiseaseIds: hasPair ? [pairId] : [],
    plantIds: plantId ? [plantId] : [],
    diseaseIds: diseaseId ? [diseaseId] : [],
    uses: hasPair ? [{ plantDiseaseId: pairId, labelDirections: 'Pha 10 ml / 16 lít nước.' }] : [],
    isActive: true,
    isApproved: true,
    isPublic: true,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
  };
}

function makeKnowledgeDoc(
  id: string,
  title: string,
  content = 'Hướng dẫn nhận biết sớm và phòng trừ tổng hợp.',
  plantId = '',
  diseaseId = '',
): Json {
  return {
    id,
    title,
    content,
    sourceUrl: 'https://example.test/knowledge-guide',
    plantDiseaseIds: plantId && diseaseId ? [`pair-${plantId}-${diseaseId}`] : [],
    plantIds: plantId ? [plantId] : [],
    diseaseIds: diseaseId ? [diseaseId] : [],
    isActive: true,
    isApproved: true,
    isPublic: true,
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
  };
}

test('test_plants_catalog_search_and_detail_navigation', { tag: ['@E2E-CAT-01', '@P0'] }, async ({
  page,
}) => {
  const tomato = makePlant({
    id: '11111111-1111-4111-8111-111111111101',
    name: 'Tomato',
    vietnameseName: 'Cà chua',
    scientificName: 'Solanum lycopersicum',
  });
  const rice = makePlant({
    id: '11111111-1111-4111-8111-111111111102',
    name: 'Rice',
    vietnameseName: 'Lúa nước',
    scientificName: 'Oryza sativa',
    category: 'Cây lương thực',
  });
  const blight = makeDisease();
  const stub = new ApiStub({
    plants: [tomato, rice],
    diseases: [blight],
    pairs: [makePair(tomato, blight)],
  });
  await stub.mount(page);
  await page.goto('/plants', { waitUntil: 'networkidle' });

  await expect(page.getByRole('heading', { name: 'Cây trồng', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cà chua', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Lúa nước', exact: true })).toBeVisible();

  await page.getByLabel('Tìm kiếm danh mục', { exact: true }).fill('Cà chua');
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cà chua', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Lúa nước', exact: true })).toHaveCount(0);

  await page.getByRole('link', { name: 'Xem chi tiết', exact: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`/plants/${tomato.id}$`));
  await expect(page.getByRole('heading', { level: 1, name: 'Cà chua', exact: true })).toBeVisible();
  await expect(page.getByText('Solanum lycopersicum', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Bệnh cháy lá sớm', exact: true })).toBeVisible();
});

test('test_diseases_catalog_search_and_detail_navigation', { tag: ['@E2E-CAT-02', '@P1'] }, async ({
  page,
}) => {
  const tomato = makePlant();
  const blight = makeDisease({
    id: '22222222-2222-4222-8222-222222222201',
    name: 'Early Blight',
    vietnameseName: 'Bệnh cháy lá sớm',
  });
  const blast = makeDisease({
    id: '22222222-2222-4222-8222-222222222202',
    name: 'Leaf Blast',
    vietnameseName: 'Bệnh đạo ôn lá',
  });
  const imageUrl = '/api/catalog/diseases/reference.png';
  blight.imageUrl = imageUrl;
  const medicine = makeMedicine(
    '33333333-3333-4333-8333-333333333301',
    'Thuốc mẫu cho cháy lá',
    'Hoạt chất mẫu',
    String(tomato.id),
    String(blight.id),
  );
  const stub = new ApiStub({
    plants: [tomato],
    diseases: [blight, blast],
    pairs: [makePair(tomato, blight)],
    medicines: [medicine],
  });
  await stub.mount(page);
  await page.route(`**${imageUrl}`, (route) =>
    route.fulfill({ contentType: 'image/png', body: pngBytes(240, 240) }),
  );
  await page.goto('/diseases', { waitUntil: 'networkidle' });

  await expect(page.getByRole('heading', { name: 'Bệnh cây', exact: true })).toBeVisible();
  await page.getByLabel('Tìm kiếm danh mục', { exact: true }).fill('cháy lá');
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Bệnh cháy lá sớm', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Bệnh đạo ôn lá', exact: true })).toHaveCount(0);

  await page.getByRole('link', { name: 'Xem chi tiết', exact: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`/diseases/${blight.id}$`));
  await expect(
    page.getByRole('heading', { level: 1, name: 'Bệnh cháy lá sớm', exact: true }),
  ).toBeVisible();
  const photo = page.getByRole('img', { name: /Ảnh đối chiếu.*Bệnh cháy lá sớm/ });
  await expect(photo).toBeVisible();
  await expect
    .poll(() => photo.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBe(240);
  await page.getByRole('heading', { name: 'Triệu chứng', exact: true }).click();
  await expect(
    page.getByText('Đốm nâu có vòng đồng tâm trên lá già.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('heading', { name: 'Xử lý', exact: true }).click();
  await expect(
    page.getByText('Loại bỏ lá bệnh và phun thuốc theo khuyến cáo.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('heading', { name: 'Thuốc bảo vệ thực vật tham khảo' }).click();
  const medicines = page.getByRole('list', { name: 'Thuốc tương ứng' });
  await medicines.getByText('Thuốc mẫu cho cháy lá').click();
  await expect(medicines.getByText('Mang đồ bảo hộ khi pha và phun.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tra cứu liên quan' })).toHaveCount(0);
  const footer = page.getByRole('contentinfo');
  await expect(footer.getByRole('link', { name: /Tra cứu trích xuất|Tra cứu thuốc/ })).toHaveCount(
    0,
  );
});

test('test_medicines_catalog_filter_pagination_and_detail', {
  tag: ['@E2E-CAT-03', '@P1'],
}, async ({ page }) => {
  const tomato = makePlant();
  const blight = makeDisease();
  const medicines = Array.from({ length: 24 }, (_, index) => {
    const number = index + 1;
    return makeMedicine(
      `33333333-3333-4333-8333-${String(number).padStart(12, '0')}`,
      `Thuốc Mẫu ${String(number).padStart(2, '0')}`,
      'Mancozeb',
      String(tomato.id),
      String(blight.id),
    );
  });
  const stub = new ApiStub({
    plants: [tomato],
    diseases: [blight],
    medicines,
    pairs: [makePair(tomato, blight)],
  });
  await stub.mount(page);
  await page.goto('/medicines', { waitUntil: 'networkidle' });

  const medicineTable = page.getByRole('table', { name: 'Danh sách thuốc' });
  await expect(medicineTable.getByRole('columnheader', { name: 'Ảnh bao bì' })).toBeVisible();
  await expect(medicineTable.getByText('Chưa có ảnh bao bì').first()).toBeVisible();

  await expect(page.getByText('24 kết quả · Trang 1/2', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Thuốc Mẫu 01', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Trang sau', exact: true }).click();
  await expect(page).toHaveURL(/[?&]pageNumber=2(?:&|$)/);
  await expect(page.getByText('24 kết quả · Trang 2/2', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Thuốc Mẫu 21', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Trang trước', exact: true }).click();
  await expect(page).toHaveURL(/[?&]pageNumber=1(?:&|$)/);
  await expect(page.getByText('24 kết quả · Trang 1/2', { exact: true })).toBeVisible();

  const cropFilter = page.getByLabel('Lọc theo cây', { exact: true });
  await cropFilter.click();
  await page.getByRole('option', { name: 'Cà chua', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`[?&]plantId=${escapeRegExp(String(tomato.id))}(?:&|$)`));
  await expect(cropFilter).toHaveText('Cà chua');
  await page.getByLabel('Tìm kiếm danh mục', { exact: true }).fill('Thuốc Mẫu 01');
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await page.waitForURL(
    (url) => JSON.stringify(url.searchParams.getAll('search')) === '["Thuốc Mẫu 01"]',
  );
  await expect(page.getByText('1 kết quả · Trang 1/1', { exact: true })).toBeVisible();
  expect(
    stub.requests.some(
      (request) =>
        request.path === '/api/medicines' &&
        JSON.stringify(request.query.plantId) === JSON.stringify([tomato.id]) &&
        JSON.stringify(request.query.search) === '["Thuốc Mẫu 01"]',
    ),
    'The medicine search must retain the selected crop filter',
  ).toBe(true);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(medicineTable.getByRole('columnheader', { name: 'Ảnh bao bì' })).toBeInViewport();
  const medicineRow = medicineTable
    .getByRole('row')
    .filter({ has: page.getByRole('heading', { name: 'Thuốc Mẫu 01', exact: true }) });
  await medicineRow.getByRole('link', { name: 'Xem chi tiết', exact: true }).click();
  await expect(page).toHaveURL(/\/medicines\/33333333-3333-4333-8333-000000000001$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Thuốc Mẫu 01', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Mang đồ bảo hộ khi pha và phun.', { exact: true })).toBeVisible();
  await expect(page.getByText('Pha 10 ml / 16 lít nước.', { exact: true })).toBeVisible();
});

test('test_legacy_knowledge_urls_redirect_to_diseases', { tag: ['@E2E-CAT-04', '@P1'] }, async ({
  page,
}) => {
  const tomato = makePlant();
  const blight = makeDisease();
  const document = makeKnowledgeDoc(
    '44444444-4444-4444-8444-444444444401',
    'Tài liệu cũ đã gắn bệnh',
    'Nội dung cũ',
    String(tomato.id),
    String(blight.id),
  );
  const unlinked = makeKnowledgeDoc(
    '44444444-4444-4444-8444-444444444402',
    'Tài liệu cũ chưa gắn bệnh',
    'Nội dung cũ',
  );
  const stub = new ApiStub({
    diseases: [blight],
    knowledgeDocuments: [document, unlinked],
    pairs: [makePair(tomato, blight)],
  });
  await stub.mount(page);
  const diseasePath = new RegExp(`/diseases/${blight.id}$`);

  await page.goto('/knowledge');
  await expect(page).toHaveURL(/\/diseases$/);
  await expect(
    page
      .getByRole('navigation', { name: 'Điều hướng chính' })
      .getByRole('link', { name: 'Trích xuất', exact: true }),
  ).toHaveCount(0);

  await page.goto(`/knowledge?diseaseId=${blight.id}`);
  await expect(page).toHaveURL(diseasePath);
  await page.goto(`/knowledge/${document.id}`);
  await expect(page).toHaveURL(diseasePath);
  await expect(page.getByRole('heading', { level: 1, name: 'Bệnh cháy lá sớm' })).toBeVisible();

  await page.goto(`/knowledge/${unlinked.id}`);
  await expect(page).toHaveURL(/\/diseases$/);
  await page.goto('/knowledge/missing');
  await expect(page).toHaveURL(/\/diseases$/);
});
