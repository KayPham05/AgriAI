import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PublicCatalogKind } from '@/features/knowledge/catalogUi';
import { PublicCatalog } from '@/features/knowledge/PublicCatalog';
import { SUPPORTED_PLANTS } from '@/data/plantData';
import { LEAF_PHOTOS } from '@/data/leafPhotos';
import type { CatalogRecord, PlantDiseasePair } from '@/services/knowledgeApi';
import { medicine, pair, page, json } from '../../helpers/knowledge';

vi.hoisted(() => {
  process.env.NEXT_PUBLIC_API_BASE_URL = '';
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

function show(kind: PublicCatalogKind, record: CatalogRecord, pairs: PlantDiseasePair[] = [pair]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('plant-diseases')) return json(page(pairs));
      return json(kind === 'medicines' ? page([record]) : [record]);
    }),
  );
  render(<PublicCatalog kind={kind} />);
}

function showDetail(
  kind: PublicCatalogKind,
  id: string,
  record: CatalogRecord,
  pairs: PlantDiseasePair[] = [pair],
  diseases: CatalogRecord[] = [],
) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('plant-diseases')) return json(page(pairs));
      if (url === '/api/diseases') return json(diseases);
      if (url === '/api/plants') return json([record]);
      return json(record);
    }),
  );
  render(<PublicCatalog kind={kind} id={id} />);
}

describe('public catalog card content', () => {
  it.each(['Ca_chua', 'Cây mới tự thêm'])(
    'uses the current linked disease image for %s',
    async (name) => {
      const plantId = '00000000-0000-0000-0000-000000000001';
      const imageUrl = '/api/catalog/diseases/disease-a/image?v=replaced.png';
      showDetail(
        'plants',
        plantId,
        { id: plantId, name, isActive: true, createdAt: '' },
        [{ ...pair, plantId }],
        [
          {
            id: pair.diseaseId,
            name: 'Chay_la_som',
            vietnameseName: 'Cháy lá sớm',
            imageUrl,
            description: 'Nội dung mới từ Admin',
            isActive: true,
            createdAt: '',
          },
        ],
      );

      expect(await screen.findByRole('img', { name: 'Cháy lá sớm' })).toHaveAttribute(
        'src',
        expect.stringContaining(imageUrl),
      );
      expect(screen.getByText('Nội dung mới từ Admin')).toBeVisible();
      expect(screen.getByText('1 tình trạng')).toBeVisible();
    },
  );

  it('does not show stale template conditions after their links are removed', async () => {
    const plantId = '00000000-0000-0000-0000-000000000001';
    showDetail(
      'plants',
      plantId,
      { id: plantId, name: 'Ca_chua', isActive: true, createdAt: '' },
      [],
      [],
    );
    await screen.findByRole('heading', { name: 'Dấu hiệu trên lá tham khảo' });
    expect(screen.getByText('0 tình trạng')).toBeVisible();
    expect(screen.getAllByRole('img')).toHaveLength(1);
  });
  it.each(['plants', 'diseases'] as const)(
    'prefers the uploaded photo in the new %s card layout',
    async (kind) => {
      const imageUrl = `/api/catalog/${kind}/uploaded-record/image?v=admin.png`;
      show(kind, {
        id: 'uploaded-record',
        name: kind === 'plants' ? 'Lua' : 'Chay_la',
        vietnameseName: 'Ảnh danh mục',
        imageUrl,
        category: 'Cây ăn trái',
        isActive: true,
        createdAt: '',
      });

      expect(await screen.findByRole('img', { name: 'Ảnh danh mục' })).toHaveAttribute(
        'src',
        expect.stringContaining(imageUrl),
      );
      expect(screen.getByRole('link', { name: 'Xem chi tiết' })).toHaveAttribute(
        'href',
        `/${kind}/uploaded-record`,
      );
      if (kind === 'plants') expect(screen.getByText('Cây ăn trái')).toBeVisible();
    },
  );

  it('keeps an uploaded photo and saved category in the expanded plant detail', async () => {
    const imageUrl = '/api/catalog/plants/rice/image?v=admin.jpg';
    showDetail('plants', 'rice', {
      id: 'rice',
      name: 'Lua',
      vietnameseName: 'Lúa',
      imageUrl,
      category: 'Khác',
      isActive: true,
      createdAt: '',
    });

    expect(await screen.findByRole('img', { name: 'Lúa' })).toHaveAttribute(
      'src',
      expect.stringContaining(imageUrl),
    );
    expect(screen.getByText('Khác')).toBeVisible();
  });

  it('allows a catalog-only disease link without an AI class name', async () => {
    show('diseases', { id: pair.diseaseId, name: 'Bệnh mới', isActive: true, createdAt: '' }, [
      { ...pair, className: null, classIndex: null },
    ]);

    expect(await screen.findByRole('heading', { name: 'Bệnh mới' })).toBeVisible();
    expect(screen.getByText('Chưa có ảnh đối chiếu')).toBeVisible();
  });

  it('presents a plant detail with clear crop information and related actions', async () => {
    showDetail(
      'plants',
      '00000000-0000-0000-0000-000000000001',
      {
        id: '00000000-0000-0000-0000-000000000001',
        name: 'Ca_chua',
        vietnameseName: 'Cà chua',
        scientificName: 'Solanum lycopersicum',
        description: 'Cây hoa màu ngắn ngày.',
        isActive: true,
        createdAt: '',
      },
      [{ ...pair, plantId: '00000000-0000-0000-0000-000000000001' }],
    );

    expect(await screen.findByRole('heading', { name: 'Cà chua', level: 1 })).toBeVisible();
    expect(screen.getByRole('img', { name: 'Cà chua' })).toBeVisible();
    expect(screen.getByText('Cây lương thực')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Dấu hiệu trên lá tham khảo' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Kiểm tra lá' })).toHaveAttribute('href', '/diagnose');
    expect(screen.getByRole('link', { name: 'Xem chi tiết bệnh' })).toHaveAttribute(
      'href',
      `/diseases/${pair.diseaseId}`,
    );
  });

  it('uses the matching home crop photograph and preserves the API detail identity', async () => {
    show('plants', {
      id: 'backend-rice',
      name: 'Lua',
      scientificName: 'Oryza sativa',
      isActive: true,
      createdAt: '',
    });
    const image = await screen.findByRole('img', { name: 'Lúa nước' });
    const source = SUPPORTED_PLANTS.find((plant) => plant.id === 'rice')?.imageUrl;
    expect(source).toBeTruthy();
    expect(decodeURIComponent(image.getAttribute('src') ?? '')).toContain(source);
    expect(screen.getByText('Oryza sativa')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Xem chi tiết' })).toHaveAttribute(
      'href',
      '/plants/backend-rice',
    );
  });

  it('uses a leaf illustration only for the matching crop-condition pair', async () => {
    show('diseases', { id: pair.diseaseId, name: 'Chay_la', isActive: true, createdAt: '' }, [
      { ...pair, plantName: 'Lúa', className: 'Lua___Chay_la' },
    ]);
    const image = await screen.findByRole('img', { name: 'Chay_la trên lá Lúa' });
    const source = LEAF_PHOTOS.find((photo) => photo.id === 'rice-leaf-scorch')?.imageUrl;
    expect(source).toBeTruthy();
    expect(decodeURIComponent(image.getAttribute('src') ?? '')).toContain(source);
    expect(screen.getByText(/chưa được xác minh chuyên môn/)).toBeVisible();
  });

  it('does not borrow a similarly named leaf from a different crop', async () => {
    show('diseases', { id: pair.diseaseId, name: 'Chay_la', isActive: true, createdAt: '' }, [
      { ...pair, plantName: 'Cây mới', className: 'Unknown___Chay_la' },
    ]);
    expect(await screen.findByText('Chưa có ảnh đối chiếu')).toBeVisible();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });

  it('keeps an unknown crop accessible without assigning another crop photo', async () => {
    show('plants', { id: 'new-crop', name: 'Cây mới', isActive: true, createdAt: '' });
    expect(await screen.findByText('Chưa có ảnh cây trồng')).toBeVisible();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem chi tiết' })).toHaveAttribute(
      'href',
      '/plants/new-crop',
    );
  });

  it('replaces a broken photograph without losing the detail link', async () => {
    show('plants', { id: 'tomato', name: 'Ca_chua', isActive: true, createdAt: '' });
    fireEvent.error(await screen.findByRole('img', { name: 'Cà chua' }));
    expect(screen.getByText('Chưa có ảnh cây trồng')).toBeVisible();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem chi tiết' })).toHaveAttribute(
      'href',
      '/plants/tomato',
    );
  });

  it('shows medicine identity and active ingredient with an honest missing product image', async () => {
    show('medicines', { ...medicine, productName: 'Amistar 250 SC' });
    const table = await screen.findByRole('table', { name: 'Danh sách thuốc' });
    expect(within(table).getByRole('columnheader', { name: 'Ảnh bao bì' })).toBeVisible();
    expect(within(table).getByRole('cell', { name: 'Chưa có ảnh bao bì' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Amistar 250 SC' })).toBeVisible();
    expect(screen.getByText('Hoạt chất kiểm thử')).toBeVisible();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem chi tiết' })).toHaveAttribute(
      'href',
      '/medicines/medicine-a',
    );
  });

  it('shows the photo returned by the medicine catalog and falls back if it fails to load', async () => {
    const imageUrl = '/api/catalog/medicines/medicine-a/image?v=packaging.png';
    show('medicines', {
      ...medicine,
      imageUrl,
      imageSourceUrl: 'https://example.com/original-packaging',
    });

    const table = await screen.findByRole('table', { name: 'Danh sách thuốc' });
    const image = within(table).getByRole('img', { name: `Ảnh bao bì ${medicine.productName}` });
    expect(image).toHaveAttribute('src', expect.stringContaining(imageUrl));
    expect(within(table).getByRole('link', { name: 'Nguồn ảnh' })).toHaveAttribute(
      'href',
      'https://example.com/original-packaging',
    );

    fireEvent.error(image);
    expect(within(table).getByText('Chưa có ảnh bao bì')).toBeVisible();
  });
});
