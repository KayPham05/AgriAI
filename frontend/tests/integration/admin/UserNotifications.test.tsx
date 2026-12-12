import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useUserNotifications } from '@/providers/useUserNotifications';
import { json } from '../../helpers/knowledge';

it('shows account restoration as a success notice after signing in', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      json({
        items: [
          {
            id: 'restored',
            kind: 'AccountRestored',
            message: 'Tài khoản đã được khôi phục.',
            createdAt: '2026-11-05T00:00:00Z',
            readAt: null,
          },
        ],
        totalPages: 1,
      }),
    ),
  );
  const { result } = renderHook(() => useUserNotifications('restored-owner', true));
  await waitFor(() => expect(result.current.notifications).toHaveLength(1));
  expect(result.current.notifications[0]).toMatchObject({
    title: 'Tài khoản đã được khôi phục',
    type: 'success',
    read: false,
  });
});

it('loads private warnings, persists read/dismiss actions and clears them on account change', async () => {
  let read = false;
  let dismissed = false;
  const fetch = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      read = true;
      return new Response(null, { status: 204 });
    }
    if (init?.method === 'DELETE') {
      dismissed = true;
      return new Response(null, { status: 204 });
    }
    return json({
      items: dismissed
        ? []
        : [
            {
              id: 'notice',
              message: 'Please upload a leaf photo',
              imageId: 'image',
              createdAt: '2026-11-04T00:00:00Z',
              readAt: read ? '2026-11-04T01:00:00Z' : null,
            },
          ],
      pageNumber: 1,
      totalPages: dismissed ? 0 : 1,
    });
  });
  vi.stubGlobal('fetch', fetch);
  const { result, rerender } = renderHook(({ token, open }) => useUserNotifications(token, open), {
    initialProps: { token: 'owner', open: true },
  });
  await waitFor(() => expect(result.current.notifications).toHaveLength(1));
  expect(result.current.notifications[0]).toMatchObject({
    description: 'Please upload a leaf photo',
    read: false,
    type: 'warning',
  });
  await act(() => result.current.markAllRead());
  await waitFor(() => expect(result.current.notifications[0].read).toBe(true));
  await act(() => result.current.clearAll());
  await waitFor(() => expect(result.current.notifications).toHaveLength(0));
  expect(fetch).toHaveBeenCalledWith(
    '/api/users/notifications/read',
    expect.objectContaining({ method: 'PUT', headers: { Authorization: 'Bearer owner' } }),
  );
  rerender({ token: 'another-account', open: false });
  expect(result.current.notifications).toHaveLength(0);
});

it('keeps notifications visible and reports failed dismissals instead of pretending success', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) =>
      init?.method === 'DELETE'
        ? json({ message: 'Cannot dismiss now' }, 500)
        : json({
            items: [{ id: 'notice', message: 'Warning', createdAt: '2026-11-04', readAt: null }],
            totalPages: 1,
          }),
    ),
  );
  const { result, rerender } = renderHook(({ token }) => useUserNotifications(token, true), {
    initialProps: { token: 'owner' },
  });
  await waitFor(() => expect(result.current.notifications).toHaveLength(1));
  await act(() => result.current.clearAll());
  expect(result.current.error).toBe('Cannot dismiss now');
  expect(result.current.notifications).toHaveLength(1);
  rerender({ token: '' });
  expect(result.current.notifications).toHaveLength(0);
});

it('marks a second notice as read while the first read is pending', async () => {
  const firstRead = Promise.withResolvers<void>();
  const unread = new Set(['first', 'second', 'third']);
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') {
      const id = url.split('/').at(-2) ?? '';
      if (id === 'first') await firstRead.promise;
      unread.delete(id);
      return new Response(null, { status: 204 });
    }
    return json({
      items: [...unread].map((id) => ({
        id,
        message: id,
        createdAt: '2026-11-04T00:00:00Z',
        readAt: null,
      })),
      totalPages: 1,
      totalCount: unread.size,
    });
  });
  vi.stubGlobal('fetch', fetch);
  const { result } = renderHook(() => useUserNotifications('owner', true, true));
  await waitFor(() => expect(result.current.totalCount).toBe(3));

  const reads: Promise<boolean>[] = [];
  act(() => {
    reads.push(result.current.update(false, ['first']));
  });
  await waitFor(() =>
    expect(fetch).toHaveBeenCalledWith(
      '/api/users/notifications/first/read',
      expect.objectContaining({ method: 'PUT' }),
    ),
  );
  await act(async () => {
    reads.push(result.current.update(false, ['second']));
    firstRead.resolve();
    expect(await Promise.all(reads)).toEqual([true, true]);
  });
  await waitFor(() => expect(result.current.totalCount).toBe(1));
  expect(result.current.notifications.map(({ id }) => id)).toEqual(['third']);
  expect([...unread]).toEqual(['third']);
});
