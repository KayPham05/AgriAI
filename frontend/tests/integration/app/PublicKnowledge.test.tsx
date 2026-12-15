import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LEAF_PHOTO_NOTE } from '@/data/leafPhotos';
import { PublicCatalog } from '@/features/knowledge/PublicCatalog';
import { medicine, pair, page, json } from '../../helpers/knowledge';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

describe('public knowledge catalog', () => {
  it('shows the disease photo, article sections, and only matching public medicine uses inline', async () => {
    const diseaseId = '448a4b34-d509-4770-9670-609b04aecd70';
    const matchingPair = { ...pair, diseaseId };
    const disease = {
      id: diseaseId,
      name: 'Cháy lá sớm',
      description: 'Tổng quan đã công khai.',
      symptoms: 'Triệu chứng đã công khai.',
      prevention: 'Phòng ngừa đã công khai.',
      treatment: 'Xử lý đã công khai.',
      conditionType: 'Disease',
      imageUrl: '/api/catalog/diseases/reference.jpg',
      isActive: true,
    };
    const fetch = vi.fn(async (url: string) => {
      const { pathname, searchParams } = new URL(url, 'http://localhost');
      if (pathname.includes('plant-diseases')) return json(page([matchingPair]));
      if (pathname === `/api/diseases/${diseaseId}`) return json(disease);
      if (pathname !== '/api/medicines') return json({}, 404);
      if (searchParams.get('pageNumber') === '2')
        return json(page([{ ...medicine, id: 'second', productName: 'Sản phẩm trang hai' }]));
      return json(
        page(
          [
            {
              ...medicine,
              productName: 'Amistar 250 SC',
              imageUrl: '/api/catalog/medicines/amistar/image?v=reference.jpg',
              imageSourceUrl: 'https://example.com/amistar-label',
              uses: [
                ...(medicine.uses ?? []),
                { plantDiseaseId: 'different-pair', labelDirections: 'Hướng dẫn khác bệnh' },
              ],
            },
            { ...medicine, id: 'private', productName: 'Sản phẩm chưa công khai', isPublic: false },
            {
              ...medicine,
              id: 'other',
              productName: 'Sản phẩm khác bệnh',
              uses: [{ plantDiseaseId: 'different-pair', labelDirections: 'Hướng dẫn khác bệnh' }],
            },
          ],
          21,
        ),
      );
    });
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    render(<PublicCatalog kind="diseases" id={diseaseId} />);

    expect(await screen.findByRole('heading', { level: 1, name: disease.name })).toBeVisible();
    const imageSrc = screen.getByRole('img', { name: /Ảnh đối chiếu/ }).getAttribute('src');
    expect(new URL(imageSrc ?? '', 'http://localhost').pathname).toBe(disease.imageUrl);
    expect(screen.getByText(disease.description)).toBeVisible();
    expect(screen.getByText(disease.symptoms)).not.toBeVisible();
    const contents = screen.getByRole('navigation', { name: 'Mục lục bài viết' });
    await user.click(within(contents).getByRole('link', { name: 'Triệu chứng' }));
    expect(screen.getByText(disease.symptoms)).toBeVisible();
    await user.click(
      within(contents).getByRole('link', { name: 'Thuốc bảo vệ thực vật tham khảo' }),
    );
    const list = within(await screen.findByRole('list', { name: 'Thuốc tương ứng' }));
    const items = list.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(list.getByText('Sản phẩm trang hai')).toBeVisible();
    const matchingMedicine = within(items[0]);
    await user.click(matchingMedicine.getByText('Amistar 250 SC'));
    expect(
      matchingMedicine.getByRole('img', { name: 'Ảnh bao bì Amistar 250 SC' }),
    ).toHaveAttribute(
      'src',
      expect.stringContaining('/api/catalog/medicines/amistar/image?v=reference.jpg'),
    );
    expect(matchingMedicine.getByRole('link', { name: 'Nguồn ảnh' })).toHaveAttribute(
      'href',
      'https://example.com/amistar-label',
    );
    const photoButton = matchingMedicine.getByRole('button', {
      name: 'Xem ảnh lớn: Ảnh bao bì Amistar 250 SC',
    });
    await user.click(photoButton);
    const viewer = within(screen.getByRole('dialog', { name: 'Ảnh bao bì Amistar 250 SC' }));
    await user.click(viewer.getByRole('button', { name: 'Phóng to' }));
    expect(viewer.getByRole('img')).toHaveClass('w-[200%]');
    await user.click(viewer.getByRole('button', { name: 'Vừa khung' }));
    expect(viewer.getByRole('img')).not.toHaveClass('w-[200%]');
    await user.click(viewer.getByRole('button', { name: 'Phóng to' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(photoButton).toHaveFocus();
    await user.click(photoButton);
    expect(screen.getByRole('button', { name: 'Phóng to' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(matchingMedicine.getByText('Hướng dẫn kiểm thử')).toBeVisible();
    expect(matchingMedicine.getByText('Cảnh báo kiểm thử')).toBeVisible();
    expect(list.queryByText('Hướng dẫn khác bệnh')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Trích xuất liên quan|Tra cứu thuốc/ })).toBeNull();
    expect(
      fetch.mock.calls
        .map(([url]) => new URL(url, 'http://localhost'))
        .filter(({ pathname }) => pathname === '/api/medicines')
        .map(({ searchParams }) => [searchParams.get('diseaseId'), searchParams.get('pageNumber')]),
    ).toEqual([
      [diseaseId, '1'],
      [diseaseId, '2'],
    ]);
  });

  it.each([
    { version: 'admin-upload.jpg', hasFallback: true },
    { version: 'tomato-early-blight.jpg', hasFallback: false },
  ])(
    'renders the catalog photo and handles an error for $version',
    async ({ version, hasFallback }) => {
      const id = '448a4b34-d509-4770-9670-609b04aecd70';
      const uploadedAlt = 'Ảnh đối chiếu · Cháy lá sớm';
      const illustrationAlt = 'Cháy lá sớm trên lá Cà chua';
      const imageUrl = `/api/catalog/diseases/${id}/image?v=${version}`;
      const fetch = vi.fn(async (url: string) => {
        if (url.includes('plant-diseases')) return json(page([{ ...pair, diseaseId: id }]));
        if (url.includes('/api/medicines')) return json(page([]));
        return json({
          id,
          name: 'Cháy lá sớm',
          conditionType: 'Disease',
          imageUrl,
          isActive: true,
        });
      });
      vi.stubGlobal('fetch', fetch);
      render(<PublicCatalog kind="diseases" id={id} />);

      const primary = await screen.findByRole('img', { name: uploadedAlt });
      expect(primary).toHaveAttribute('src', expect.stringContaining(imageUrl));
      expect(screen.queryByText(LEAF_PHOTO_NOTE)).not.toBeInTheDocument();

      fireEvent.error(primary);
      if (!hasFallback) {
        expect(screen.getByText('Chưa có ảnh đối chiếu')).toBeVisible();
        expect(screen.queryByRole('img', { name: illustrationAlt })).toBeNull();
        return;
      }
      const fallbackAlt = illustrationAlt;
      const fallback = screen.getByRole('img', { name: fallbackAlt });
      expect(fallback).toBeVisible();
      expect(screen.getByText(LEAF_PHOTO_NOTE)).toBeVisible();

      await userEvent.click(screen.getByRole('button', { name: `Xem ảnh lớn: ${fallbackAlt}` }));
      const viewer = within(screen.getByRole('dialog', { name: fallbackAlt }));
      expect(viewer.getByRole('img', { name: fallbackAlt })).toHaveAttribute(
        'src',
        fallback.getAttribute('src'),
      );
      await userEvent.keyboard('{Escape}');
      fireEvent.error(fallback);
      expect(screen.getByText('Chưa có ảnh đối chiếu')).toBeVisible();
      expect(screen.queryByText(LEAF_PHOTO_NOTE)).not.toBeInTheDocument();
    },
  );

  it('does not fetch or display medicines for a healthy condition', async () => {
    const id = '448a4b34-d509-4770-9670-609b04aecd71';
    const fetch = vi.fn(async (url: string) =>
      json(
        url.includes('plant-diseases')
          ? page([])
          : { id, name: 'Lá khỏe', conditionType: 'Healthy', description: 'Lá bình thường.' },
      ),
    );
    vi.stubGlobal('fetch', fetch);
    render(<PublicCatalog kind="diseases" id={id} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Lá khỏe' })).toBeVisible();
    expect(screen.queryByText('Thuốc bảo vệ thực vật tham khảo')).not.toBeInTheDocument();
    expect(fetch.mock.calls.some(([url]) => url.includes('/api/medicines'))).toBe(false);
  });

  it('keeps the disease article available when medicines fail and retries that section', async () => {
    const id = '448a4b34-d509-4770-9670-609b04aecd72';
    let failed = true;
    const fetch = vi.fn(async (url: string) => {
      if (url.includes('plant-diseases')) return json(page([]));
      if (url.includes('/api/medicines')) return failed ? json({}, 500) : json(page([]));
      return json({ id, name: 'Bệnh mẫu', description: 'Nội dung vẫn đọc được.' });
    });
    vi.stubGlobal('fetch', fetch);
    const user = userEvent.setup();
    render(<PublicCatalog kind="diseases" id={id} />);
    expect(await screen.findByText('Nội dung vẫn đọc được.')).toBeVisible();
    await user.click(screen.getByRole('heading', { name: 'Thuốc bảo vệ thực vật tham khảo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được thuốc tham khảo.');
    const detailRequests = () =>
      fetch.mock.calls.filter(([url]) => url.endsWith(`/api/diseases/${id}`));
    const loadedDetails = detailRequests().length;
    failed = false;
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(
      await screen.findByText('Chưa có thuốc tham khảo được công khai cho bệnh này.'),
    ).toBeVisible();
    expect(detailRequests()).toHaveLength(loadedDetails);
  });

  it('ignores an older detail response after navigation', async () => {
    const older: ((value: Response) => void)[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('plant-diseases')) return json(page([pair]));
        if (url.endsWith('/older')) return new Promise<Response>((resolve) => older.push(resolve));
        return json({ ...medicine, productName: 'Nội dung hiện tại' });
      }),
    );
    const view = render(<PublicCatalog kind="medicines" id="older" />);
    await waitFor(() => expect(older.length).toBeGreaterThan(0));
    view.rerender(<PublicCatalog kind="medicines" id="newer" />);
    expect(await screen.findByRole('heading', { name: 'Nội dung hiện tại' })).toBeVisible();
    await act(async () => {
      for (const resolve of older) resolve(json({ ...medicine, productName: 'Nội dung cũ' }));
    });
    expect(screen.queryByText('Nội dung cũ')).not.toBeInTheDocument();
  });

  it('retries network errors and shows the public empty state', async () => {
    let failed = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('plant-diseases')) return json(page([]));
        if (failed) throw new TypeError('offline');
        return json(page([]));
      }),
    );
    render(<PublicCatalog kind="medicines" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể kết nối');
    failed = false;
    await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Chưa có nội dung phù hợp được công khai.')).toBeVisible();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
  it('loads a public medicine without auth, shows source and treats HTML as text', async () => {
    const fetch = vi.fn(async (url: string) =>
      json(
        url.includes('plant-diseases')
          ? page([pair])
          : { ...medicine, safetyWarning: '<script>unsafe()</script>' },
      ),
    );
    vi.stubGlobal('fetch', fetch);
    render(<PublicCatalog kind="medicines" id="medicine-a" />);
    expect(await screen.findByRole('heading', { name: 'Sản phẩm kiểm thử' })).toBeVisible();
    expect(screen.getByText('<script>unsafe()</script>')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Xem nguồn tham khảo' })).toHaveAttribute(
      'href',
      'https://example.test/source',
    );
    expect(document.querySelector('script')).toBeNull();
    for (const [, init] of fetch.mock.calls as unknown as [string, RequestInit][])
      expect(init.headers).not.toHaveProperty('Authorization');
  });
  it('shows not available on 404 without substituting static advice', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url.includes('plant-diseases') ? json(page([])) : new Response('', { status: 404 }),
      ),
    );
    render(<PublicCatalog kind="medicines" id="missing" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('không còn khả dụng');
    expect(screen.queryByText('Sản phẩm kiểm thử')).not.toBeInTheDocument();
  });
  it('searches on server and renders its total rather than a filtered partial-page total', async () => {
    const fetch = vi.fn(async (url: string) =>
      json(url.includes('plant-diseases') ? page([pair]) : page([medicine], 41)),
    );
    vi.stubGlobal('fetch', fetch);
    render(<PublicCatalog kind="medicines" />);
    expect(await screen.findByText(/41 kết quả/)).toBeVisible();
    expect(screen.queryByRole('navigation', { name: 'Tra cứu nông nghiệp' })).toBeNull();
    expect(screen.getByLabelText('Lọc theo cây')).toBeVisible();
    expect(screen.getByLabelText('Lọc theo bệnh')).toBeVisible();
    await userEvent.type(screen.getByLabelText('Tìm kiếm danh mục'), 'chăm sóc');
    await userEvent.click(screen.getByRole('button', { name: 'Tìm kiếm' }));
    await waitFor(() =>
      expect(
        fetch.mock.calls.some(
          ([url]) => new URL(url, 'http://localhost').searchParams.get('search') === 'chăm sóc',
        ),
      ).toBe(true),
    );
  });
  it('shows use directions with the matching crop and safety information', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => json(url.includes('plant-diseases') ? page([pair]) : medicine)),
    );
    render(<PublicCatalog kind="medicines" id="medicine-a" />);
    expect(await screen.findByText('Hướng dẫn kiểm thử')).toBeVisible();
    expect(screen.getByText('Chưa có ảnh bao bì')).toBeVisible();
    expect(screen.queryByRole('button', { name: /Xem ảnh lớn/ })).toBeNull();
    expect(screen.getByText('Đối tượng kiểm thử')).toBeVisible();
    expect(screen.getByText('Cảnh báo kiểm thử')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Cà chua / Cháy lá' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Xem chi tiết bệnh' })).toHaveAttribute(
      'href',
      `/diseases/${pair.diseaseId}`,
    );
  });
});
