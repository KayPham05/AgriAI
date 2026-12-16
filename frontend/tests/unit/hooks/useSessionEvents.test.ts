import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSessionEvents } from '@/hooks/useSessionEvents';
import * as sessionFetchMod from '@/services/sessionFetch';

type EventHandler = (...args: unknown[]) => void;

const hubState = {
  state: 'Disconnected',
  startImpl: vi.fn<() => Promise<void>>(),
  stopImpl: vi.fn<() => Promise<void>>(),
  handlers: new Map<string, EventHandler>(),
  reconnectingCb: null as (() => void) | null,
  reconnectedCb: null as (() => void) | null,
  closeCb: null as (() => void) | null,
};

vi.mock('@microsoft/signalr', () => {
  class FakeBuilder {
    withUrl() {
      return this;
    }
    withAutomaticReconnect() {
      return this;
    }
    configureLogging() {
      return this;
    }
    build() {
      return {
        get state() {
          return hubState.state;
        },
        on: (event: string, cb: EventHandler) => {
          hubState.handlers.set(event, cb);
        },
        onreconnecting: (cb: () => void) => {
          hubState.reconnectingCb = cb;
        },
        onreconnected: (cb: () => void) => {
          hubState.reconnectedCb = cb;
        },
        onclose: (cb: () => void) => {
          hubState.closeCb = cb;
        },
        start: () => hubState.startImpl(),
        stop: () => hubState.stopImpl(),
      };
    }
  }
  return {
    HubConnectionBuilder: FakeBuilder,
    HttpTransportType: { WebSockets: 1, LongPolling: 4 },
    LogLevel: { None: 6 },
  };
});

describe('useSessionEvents', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    hubState.state = 'Disconnected';
    hubState.handlers.clear();
    hubState.reconnectingCb = null;
    hubState.reconnectedCb = null;
    hubState.closeCb = null;
    hubState.startImpl = vi.fn().mockResolvedValue(undefined);
    hubState.stopImpl = vi.fn().mockResolvedValue(undefined);
    vi.spyOn(sessionFetchMod, 'getSessionIssue').mockReturnValue(null);
    vi.spyOn(sessionFetchMod, 'reportSessionIssue').mockImplementation(() => {});
    vi.spyOn(sessionFetchMod, 'sessionFetch').mockResolvedValue(
      new Response('{}', { status: 200 }),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('does nothing when token is missing or blocked', () => {
    renderHook(() => useSessionEvents(undefined, false));
    renderHook(() => useSessionEvents('tok', true));
    expect(hubState.startImpl).not.toHaveBeenCalled();
  });

  it('handles SessionRevoked, DataChanged, reconnecting/reconnected, focus/online resume, and 401 stop', async () => {
    const onNotificationsChanged = vi.fn();
    const { unmount } = renderHook(() => useSessionEvents('tok-1', false, onNotificationsChanged));

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(hubState.startImpl).toHaveBeenCalledTimes(1);
    expect(onNotificationsChanged).toHaveBeenCalledTimes(1);

    // DataChanged for notifications triggers callback; other scope ignored
    act(() => {
      hubState.handlers.get('DataChanged')?.({ scope: 'notifications' });
      hubState.handlers.get('DataChanged')?.({ scope: 'other' });
    });
    expect(onNotificationsChanged).toHaveBeenCalledTimes(2);

    // SessionRevoked forwards notice to reportSessionIssue
    act(() => {
      hubState.handlers.get('SessionRevoked')?.({ code: 'admin_logout' });
    });
    expect(sessionFetchMod.reportSessionIssue).toHaveBeenCalledWith(
      401,
      { code: 'admin_logout' },
      'tok-1',
    );

    // onreconnecting & onreconnected probe /api/auth/me and refresh notifications
    await act(async () => {
      hubState.reconnectingCb?.();
      hubState.reconnectedCb?.();
      await Promise.resolve();
    });
    expect(sessionFetchMod.sessionFetch).toHaveBeenCalled();
    expect(onNotificationsChanged).toHaveBeenCalledTimes(3);

    // Focus/online event triggers resume probe
    await act(async () => {
      window.dispatchEvent(new Event('online'));
      await Promise.resolve();
    });

    // onclose checks session and schedules exponential retry
    await act(async () => {
      hubState.closeCb?.();
      await Promise.resolve();
      await Promise.resolve();
      vi.advanceTimersByTime(1000);
      await Promise.resolve();
    });
    expect(hubState.startImpl.mock.calls.length).toBeGreaterThanOrEqual(2);

    // 401 from /api/auth/me marks denied and stops connection
    vi.spyOn(sessionFetchMod, 'sessionFetch').mockResolvedValueOnce(
      new Response('{}', { status: 401 }),
    );
    await act(async () => {
      hubState.reconnectingCb?.();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(hubState.stopImpl).toHaveBeenCalled();

    unmount();
  });

  it('retries with backoff when start() throws and handles network probe error gracefully', async () => {
    hubState.startImpl
      .mockRejectedValueOnce(new Error('connect failed'))
      .mockResolvedValueOnce(undefined);
    vi.spyOn(sessionFetchMod, 'sessionFetch').mockRejectedValueOnce(new Error('offline'));

    const onNotificationsChanged = vi.fn();
    const { unmount } = renderHook(() => useSessionEvents('tok-2', false, onNotificationsChanged));

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(hubState.startImpl).toHaveBeenCalledTimes(1);

    await act(async () => {
      vi.advanceTimersByTime(1000);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(hubState.startImpl).toHaveBeenCalledTimes(2);
    unmount();
  });
});
