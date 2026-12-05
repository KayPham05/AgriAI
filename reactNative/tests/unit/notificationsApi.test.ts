import {
  dismissAllNotifications,
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/features/notifications/notificationsApi';

describe('notificationsApi (AGRI-192)', () => {
  it('fetches and parses user_notifications DTO items', async () => {
    const request = jest.fn().mockResolvedValue({
      status: 200,
      json: async () => ({
        items: [
          {
            id: 'n1',
            message: 'Cảnh báo sâu bệnh',
            imageId: null,
            createdAt: '2026-12-05T10:00:00Z',
            readAt: null,
            kind: 'Warning',
          },
        ],
      }),
    });

    const result = await fetchNotifications({
      readToken: async () => 'jwt-token',
      request,
      apiOrigin: 'http://192.168.1.27:5080',
      allowHttp: true,
    });

    expect(result).toEqual({
      kind: 'loaded',
      items: [
        {
          id: 'n1',
          message: 'Cảnh báo sâu bệnh',
          imageId: null,
          createdAt: '2026-12-05T10:00:00Z',
          readAt: null,
          kind: 'Warning',
        },
      ],
    });
    expect(request).toHaveBeenCalledWith(
      'http://192.168.1.27:5080/api/users/notifications?pageNumber=1&pageSize=10',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('returns unauthorized when token is missing or 401 is returned', async () => {
    const unauth = await fetchNotifications({
      readToken: async () => null,
      request: jest.fn(),
      apiOrigin: 'https://api.example.com',
    });
    expect(unauth).toEqual({ kind: 'unauthorized' });

    const expired = await fetchNotifications({
      readToken: async () => 'jwt',
      request: jest.fn().mockResolvedValue({ status: 401, json: async () => ({}) }),
      apiOrigin: 'https://api.example.com',
    });
    expect(expired).toEqual({ kind: 'unauthorized' });
  });

  it('calls PUT/DELETE endpoints for read and dismiss actions', async () => {
    const request = jest.fn().mockResolvedValue({ status: 204, json: async () => ({}) });
    const deps = {
      readToken: async () => 'jwt',
      request,
      apiOrigin: 'https://api.example.com',
    };

    expect(await markNotificationRead('n1', deps)).toEqual({ kind: 'ok' });
    expect(await markAllNotificationsRead(deps)).toEqual({ kind: 'ok' });
    expect(await dismissAllNotifications(deps)).toEqual({ kind: 'ok' });
    expect(request).toHaveBeenCalledTimes(3);
  });
});
