import { loadNotifications, markNotificationRead, updateAllNotifications } from '@/features/notifications/notificationApi';
import type { AccountDependencies } from '@/features/account/accountApi';

const item = { id: '10000000-0000-4000-8000-000000000001', message: 'Thông báo từ project', imageId: null, createdAt: '2026-11-29T08:00:00Z', readAt: null, kind: 'AccountRestored' };
const page = { items: [item], pageNumber: 1, pageSize: 10, totalCount: 11, totalPages: 2 };
const reply = (body: unknown, status = 200) => ({ status, json: async () => body }) as Response;
function dependencies(response: Response) {
  const request = jest.fn().mockResolvedValue(response);
  const deps: AccountDependencies = { apiOrigin: 'https://api.example.test', readToken: async () => 'session', clearToken: jest.fn(), request };
  return { deps, request };
}

describe('private notification API contract', () => {
  it('loads the authenticated page and retains server read status without sending cookies', async () => {
    const { deps, request } = dependencies(reply(page));
    expect(await loadNotifications(1, deps)).toEqual({ kind: 'loaded', items: [item], pageNumber: 1, totalPages: 2 });
    expect(request).toHaveBeenCalledWith('https://api.example.test/api/users/notifications?pageNumber=1&pageSize=10', expect.objectContaining({ method: 'GET', credentials: 'omit', redirect: 'error', headers: expect.objectContaining({ Authorization: 'Bearer session' }) }));
  });
  it.each([401, 503])('does not pretend HTTP %s is an empty inbox', async (status) => {
    const { deps } = dependencies(reply({}, status));
    expect(await loadNotifications(1, deps)).toMatchObject(status === 401 ? { kind: 'expired' } : { kind: 'error' });
  });
  it.each([{ ...page, pageNumber: 2 }, { ...page, items: [{ ...item, message: null }] }, { ...page, items: [{ ...item, readAt: 'invalid' }] }])('rejects a malformed or wrong-page response', async body => {
    const { deps } = dependencies(reply(body));
    expect(await loadNotifications(1, deps)).toMatchObject({ kind: 'error' });
  });
  it('rejects invalid pages and a missing session before sending HTTP', async () => {
    const { deps, request } = dependencies(reply(page));
    expect(await loadNotifications(0, deps)).toMatchObject({ kind: 'error' });
    expect(await loadNotifications(1, { ...deps, readToken: async () => null })).toEqual({ kind: 'expired' });
    expect(request).not.toHaveBeenCalled();
  });
  it.each([false, true])('updates all using the actual read/dismiss route (dismiss=%s)', async dismiss => {
    const { deps, request } = dependencies(reply(null, 204));
    expect(await updateAllNotifications(dismiss, deps)).toEqual({ kind: 'updated' });
    expect(request).toHaveBeenCalledWith(`https://api.example.test/api/users/notifications${dismiss ? '' : '/read'}`, expect.objectContaining({ method: dismiss ? 'DELETE' : 'PUT' }));
  });
  it('never reports an update as successful on a server error', async () => {
    const { deps } = dependencies(reply(null, 503));
    expect(await updateAllNotifications(true, deps)).toMatchObject({ kind: 'error' });
  });
  it('marks a single notification as read using PUT /{id}/read and rejects non-GUID ids', async () => {
    const { deps, request } = dependencies(reply(null, 204));
    expect(await markNotificationRead(item.id, deps)).toEqual({ kind: 'updated' });
    expect(request).toHaveBeenCalledWith(
      `https://api.example.test/api/users/notifications/${item.id}/read`,
      expect.objectContaining({ method: 'PUT', credentials: 'omit' }),
    );

    const invalid = dependencies(reply(null, 204));
    expect(await markNotificationRead('not-a-guid', invalid.deps)).toMatchObject({ kind: 'error' });
    expect(invalid.request).not.toHaveBeenCalled();
  });
});
