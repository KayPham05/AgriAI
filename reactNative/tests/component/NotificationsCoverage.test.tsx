import { act, render, waitFor } from '@testing-library/react-native';
import React, { useEffect as mockUseEffect } from 'react';
import { router as mockRouter } from 'expo-router';

import { NotificationsFeature } from '@/features/notifications/NotificationsFeature';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  },
  useFocusEffect: (cb: () => void | (() => void)) => {
    mockUseEffect(() => cb(), [cb]);
  },
}));

jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('@/lib/storage/sessionToken', () => ({
  sessionToken: { readToken: jest.fn(async () => 'jwt'), clearToken: jest.fn(async () => {}) },
}));

const mockSessionState = {
  session: { status: 'user', userId: 'u-1', fullName: 'An' } as
    | { status: 'user'; userId: string; fullName: string }
    | { status: 'guest' }
    | { status: 'loading' },
  clearSession: jest.fn(async () => true),
};
jest.mock('@/features/auth/StartupSession', () => ({
  useStartupSession: () => mockSessionState,
}));
jest.mock('@/features/realtime/RealtimeEventsProvider', () => ({
  useRealtimeVersion: () => 0,
}));

const mockLoadNotifs = jest.fn();
const mockUpdateAll = jest.fn();
const mockMarkRead = jest.fn();
const mockDismiss = jest.fn();

jest.mock('@/features/notifications/notificationApi', () => ({
  loadNotifications: (...args: unknown[]) => mockLoadNotifs(...args),
  updateAllNotifications: (...args: unknown[]) => mockUpdateAll(...args),
  markNotificationRead: (...args: unknown[]) => mockMarkRead(...args),
  dismissNotification: (...args: unknown[]) => mockDismiss(...args),
}));

let mockScreenProps: Record<string, unknown> = {};
jest.mock('@/features/notifications/NotificationsScreen', () => ({
  NotificationsScreen: (props: Record<string, unknown>) => {
    mockScreenProps = props;
    return null;
  },
}));

describe('NotificationsFeature comprehensive branch coverage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockScreenProps = {};
    mockSessionState.session = { status: 'user', userId: 'u-1', fullName: 'An' };
    mockSessionState.clearSession.mockResolvedValue(true);
  });

  it('covers page clamp, updateAll (read/dismiss/error/expired), markOneRead (ok/error), updateSelected (read/dismiss/failure), and storage failure on expire', async () => {
    const item = { id: 'n-1', message: 'Thông báo 1', imageId: null, createdAt: '2026-01-01T00:00:00Z', readAt: null, kind: 'info' };
    mockLoadNotifs.mockResolvedValue({ kind: 'loaded', items: [item], pageNumber: 1, totalPages: 1 });
    mockUpdateAll
      .mockResolvedValueOnce({ kind: 'updated' })
      .mockResolvedValueOnce({ kind: 'error', error: 'service' });
    mockMarkRead
      .mockResolvedValueOnce({ kind: 'error', error: 'service' })
      .mockResolvedValueOnce({ kind: 'updated' });
    mockDismiss
      .mockResolvedValueOnce({ kind: 'updated' })
      .mockResolvedValueOnce({ kind: 'error', error: 'network' });

    const view = await render(<NotificationsFeature initialOpenId="n-1" />);
    await waitFor(() => expect((mockScreenProps.state as { kind: string }).kind).toBe('loaded'));

    // Navigate to page 3 while totalPages=1 -> clamps back to page 1
    await act(async () => {
      (mockScreenProps.onPage as (p: number) => void)(3);
    });
    await waitFor(() => expect(mockLoadNotifs).toHaveBeenCalledWith(1, expect.any(Object)));

    // updateAll(false) -> success notice
    await act(async () => {
      (mockScreenProps.onUpdateAll as (d: boolean) => void)(false);
    });
    await waitFor(() => expect(mockScreenProps.notice).toBe('Đã đánh dấu tất cả thông báo là đã đọc.'));

    // updateAll(true) -> error sets mutationError
    await act(async () => {
      (mockScreenProps.onUpdateAll as (d: boolean) => void)(true);
    });
    await waitFor(() => expect(mockScreenProps.mutationError).toBe(true));

    // markOneRead -> optimistic update, then service error sets mutationError
    await act(async () => {
      (mockScreenProps.onMarkRead as (id: string) => void)('n-1');
    });
    await waitFor(() => expect(mockScreenProps.mutationError).toBe(true));

    // updateSelected read -> success notice
    await act(async () => {
      (mockScreenProps.onUpdateSelected as (ids: string[], d: boolean) => void)(['n-1'], false);
    });
    await waitFor(() => expect(mockScreenProps.notice).toBe('Đã đánh dấu 1 thông báo là đã đọc.'));

    // updateSelected dismiss -> success notice, then failure -> mutationError
    await act(async () => {
      (mockScreenProps.onUpdateSelected as (ids: string[], d: boolean) => void)(['n-1'], true);
    });
    await waitFor(() => expect(mockScreenProps.notice).toBe('Đã xóa 1 thông báo.'));

    await act(async () => {
      (mockScreenProps.onUpdateSelected as (ids: string[], d: boolean) => void)(['n-1'], true);
    });
    await waitFor(() => expect(mockScreenProps.mutationError).toBe(true));

    // Retry + expired with clearSession returning false -> storage error state
    mockSessionState.clearSession.mockResolvedValueOnce(false);
    mockLoadNotifs.mockResolvedValueOnce({ kind: 'expired' });
    await act(async () => {
      (mockScreenProps.onRetry as () => void)();
    });
    await waitFor(() => expect(mockScreenProps.state).toEqual({ kind: 'error', error: 'storage' }));

    // Back callback
    (mockScreenProps.onBack as () => void)();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);

    // Guest state renders login prompt; loading state renders loading panel
    mockSessionState.session = { status: 'guest' };
    await view.rerender(<NotificationsFeature />);
    mockSessionState.session = { status: 'loading' };
    await view.rerender(<NotificationsFeature />);

    await view.unmount();
  });
});
