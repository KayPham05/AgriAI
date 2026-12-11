import { readCatalogBookmarks } from '@/features/catalog/catalogBookmarks';
import { loadAccountOverview } from '@/features/account/loadAccountOverview';

jest.mock('@/features/catalog/catalogBookmarks', () => ({ readCatalogBookmarks: jest.fn() }));

const config = { apiOrigin: 'https://api.example.test', readToken: async () => 'fixture-token', clearToken: jest.fn() };
const notification = {
  id: '00000000-0000-0000-0000-000000000001', kind: 'system',
  message: 'Thông báo thử nghiệm', imageId: null, readAt: null, createdAt: '2026-12-07T02:00:00Z',
};
const reply = (body: unknown, status = 200) => ({ status, json: async () => body }) as Response;

it('uses the prediction total, accessible bookmarks, actual profiles and unread items', async () => {
  jest.mocked(readCatalogBookmarks).mockResolvedValue([
    { category: 'plants', id: 'tomato' },
    { category: 'plants', id: 'missing-crop' },
  ]);
  const request = jest.fn(async (url: string) => {
    switch (new URL(url).pathname) {
      case '/api/predictions': return reply({ items: [{ id: 'prediction-1' }], totalCount: 18 });
      case '/api/agricultural-profiles': return reply([{ id: 'profile-1', name: 'Vườn nhà' }, { id: 'profile-2', name: 'Vườn cà chua' }]);
      case '/api/users/notifications':
        return reply({ items: [notification, { ...notification, id: '00000000-0000-0000-0000-000000000002', readAt: notification.createdAt }],
          totalCount: 2, totalPages: 1, pageSize: 10, pageNumber: 1 });
      default: return reply(null, 404);
    }
  });

  await expect(loadAccountOverview({ ...config, request })).resolves.toEqual({ scans: 18, saved: 1, profiles: 2, unread: 1 });
  expect(request).toHaveBeenCalledWith(expect.stringContaining('pageSize=1'),
    expect.objectContaining({ method: 'GET', headers: expect.objectContaining({ Authorization: 'Bearer fixture-token' }) }));
});

it('preserves true zero counts and avoids claiming a total from one notification page', async () => {
  jest.mocked(readCatalogBookmarks).mockRejectedValue(new Error('Storage unavailable'));
  const request = jest.fn(async (url: string) => {
    if (url.includes('/api/users/notifications')) {
      return reply({ items: [notification], totalCount: 11, totalPages: 2, pageSize: 10, pageNumber: 1 });
    }
    if (url.includes('/api/agricultural-profiles')) return reply([]);
    return reply(null, 503);
  });
  await expect(loadAccountOverview({ ...config, request })).resolves.toEqual({ scans: null, saved: null, profiles: 0, unread: 'some' });
});
