import { ApiStub } from './support/api-stub';
import { CREATED_AT, type Json, makeDisease, makePair, makePlant } from './support/factories';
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
  const stub = new ApiStub({
    plants: [tomato],
    diseases: [blight, blast],
    pairs: [makePair(tomato, blight)],
  });
  await stub.mount(page);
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
  await expect(
    page.getByText('Đốm nâu có vòng đồng tâm trên lá già.', { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Loại bỏ lá bệnh và phun thuốc theo khuyến cáo.', { exact: true }),
  ).toBeVisible();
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

  const medicineCard = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: 'Thuốc Mẫu 01', exact: true }) });
  await medicineCard.getByRole('link', { name: 'Xem chi tiết', exact: true }).click();
  await expect(page).toHaveURL(/\/medicines\/33333333-3333-4333-8333-000000000001$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Thuốc Mẫu 01', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Mang đồ bảo hộ khi pha và phun.', { exact: true })).toBeVisible();
  await expect(page.getByText('Pha 10 ml / 16 lít nước.', { exact: true })).toBeVisible();
});

test('test_knowledge_catalog_search_and_article_detail', { tag: ['@E2E-CAT-04', '@P1'] }, async ({
  page,
}) => {
  const tomato = makePlant();
  const blight = makeDisease();
  const firstDocument = makeKnowledgeDoc(
    '44444444-4444-4444-8444-444444444401',
    'Phòng trừ bệnh cháy lá sớm trên cà chua',
    'Cắt tỉa lá gốc và phun phòng định kỳ sau mưa.',
    String(tomato.id),
    String(blight.id),
  );
  const secondDocument = makeKnowledgeDoc(
    '44444444-4444-4444-8444-444444444402',
    'Kỹ thuật bón phân cân đối cho lúa',
    'Bón thúc đúng giai đoạn đẻ nhánh.',
  );
  const stub = new ApiStub({
    plants: [tomato],
    diseases: [blight],
    knowledgeDocuments: [firstDocument, secondDocument],
    pairs: [makePair(tomato, blight)],
  });
  await stub.mount(page);
  await page.goto('/knowledge', { waitUntil: 'networkidle' });

  await page.getByLabel('Tìm kiếm danh mục', { exact: true }).fill('cháy lá sớm');
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Phòng trừ bệnh cháy lá sớm trên cà chua', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Kỹ thuật bón phân cân đối cho lúa', exact: true }),
  ).toHaveCount(0);

  await page.getByRole('link', { name: 'Xem chi tiết', exact: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`/knowledge/${firstDocument.id}$`));
  await expect(
    page.getByRole('heading', {
      level: 1,
      name: 'Phòng trừ bệnh cháy lá sớm trên cà chua',
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByText('Cắt tỉa lá gốc và phun phòng định kỳ sau mưa.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Xem nguồn tham khảo', exact: true })).toBeVisible();
});
