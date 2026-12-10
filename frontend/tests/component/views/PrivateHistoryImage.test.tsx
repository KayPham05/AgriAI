import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '@/providers/AppContexts';
import { HistoryPage } from '@/views/HistoryPage';
import type { DiagnosisResult } from '@/types';

const path =
  '/api/predictions/11111111-1111-1111-1111-111111111111/images/22222222-2222-2222-2222-222222222222';
const result: DiagnosisResult = {
  id: 'history-test',
  timestamp: '20/10/2026',
  plant: 'Lúa',
  prediction: 'Khỏe mạnh',
  confidence: 0.95,
  confidenceCategory: 'Độ tin cậy cao',
  top_predictions: [],
  originalImageUrl: path,
  gradcam_url: '',
  severity: null,
  modelVersion: 'convnext-tiny-v1.4',
};

// StorageTrafficLimits.cs allows 8 concurrent /api/predictions* requests per user.
const SERVER_CONCURRENCY_LIMIT = 8;

function historyItem(index: number): DiagnosisResult {
  const hex = index.toString(16).padStart(8, '0');
  return {
    ...result,
    id: `history-${index}`,
    originalImageUrl: `/api/predictions/${hex}-1111-1111-1111-111111111111/images/${hex}-2222-2222-2222-222222222222`,
  };
}

function show(token: string | null, history: DiagnosisResult[] = [result], userId = 'user') {
  return render(
    <AuthContext.Provider
      value={{
        session: token
          ? {
              token,
              user: {
                id: userId,
                fullName: 'User',
                email: 'user@test.example',
                role: 'User',
                createdAt: '',
              },
            }
          : null,
        profile: { name: 'User' } as never,
        logout: vi.fn(),
        updateProfile: vi.fn(),
        updateAccount: vi.fn(),
        openAuthentication: vi.fn(),
      }}
    >
      <HistoryPage
        history={history}
        onSelectResult={vi.fn()}
        onDeleteResult={vi.fn()}
        onNavigateDiagnose={vi.fn()}
      />
    </AuthContext.Provider>,
  );
}

const authorization = (init?: RequestInit) =>
  (init?.headers as Record<string, string> | undefined)?.Authorization;

type ObserverCallback = IntersectionObserverCallback;

// jsdom has no layout: this observer reports every element as visible as soon as it is observed.
class VisibleObserver {
  constructor(private readonly callback: ObserverCallback) {}
  observe(target: Element) {
    this.callback(
      [{ isIntersecting: true, target } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }
  unobserve() {}
  disconnect() {}
}

describe('private history image', () => {
  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', VisibleObserver);
  });
  afterEach(async () => {
    // Unmount first, then flush fake timers so a pending Retry-After pause (module state)
    // always expires inside the test that created it, even if that test stopped early.
    cleanup();
    if (vi.isFakeTimers()) await vi.runOnlyPendingTimersAsync();
    vi.useRealTimers();
  });

  it('loads owner image with JWT and revokes the blob on unmount', async () => {
    const request = vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob(['image'], { type: 'image/png' }),
    });
    vi.stubGlobal('fetch', request);
    const page = show('test-token');
    await waitFor(() =>
      expect(screen.getByAltText('Khỏe mạnh')).toHaveAttribute('src', 'blob:leaf-preview'),
    );
    expect(request).toHaveBeenCalledWith(
      path,
      expect.objectContaining({
        headers: { Authorization: 'Bearer test-token' },
        cache: 'no-store',
      }),
    );
    page.unmount();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:leaf-preview');
  });

  it('does not request a protected image without a session', () => {
    const request = vi.fn();
    vi.stubGlobal('fetch', request);
    show(null);
    expect(request).not.toHaveBeenCalled();
    expect(screen.queryByAltText('Khỏe mạnh')).not.toBeInTheDocument();
  });

  it('keeps the result readable when the image is expired or unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }));
    show('test-token');
    expect(await screen.findByText('Ảnh không còn khả dụng')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Khỏe mạnh' })).toBeVisible();
  });

  it('caps concurrent private image fetches below the server limit', async () => {
    const releases: Array<() => void> = [];
    let inFlight = 0;
    let peak = 0;
    const request = vi.fn(
      () =>
        new Promise((resolve) => {
          inFlight += 1;
          peak = Math.max(peak, inFlight);
          releases.push(() => {
            inFlight -= 1;
            resolve({ ok: true, blob: async () => new Blob(['image'], { type: 'image/png' }) });
          });
        }),
    );
    vi.stubGlobal('fetch', request);
    const total = 30;
    show(
      'test-token',
      Array.from({ length: total }, (_, index) => historyItem(index)),
    );
    for (let round = 0; round < total * 2 && screen.queryAllByRole('img').length < total; round++) {
      await act(async () => {
        for (const release of releases.splice(0)) release();
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
    }
    expect(peak).toBeLessThan(SERVER_CONCURRENCY_LIMIT);
    expect(screen.queryAllByRole('img')).toHaveLength(total);
  });

  it('fetches thumbnails only when they approach the viewport', async () => {
    const visible: Array<(isIntersecting: boolean) => void> = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(private readonly callback: ObserverCallback) {}
        observe(target: Element) {
          visible.push((isIntersecting) =>
            this.callback(
              [{ isIntersecting, target } as IntersectionObserverEntry],
              this as unknown as IntersectionObserver,
            ),
          );
        }
        unobserve() {}
        disconnect() {}
      },
    );
    const request = vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => new Blob(['image'], { type: 'image/png' }),
    });
    vi.stubGlobal('fetch', request);
    show(
      'test-token',
      Array.from({ length: 30 }, (_, index) => historyItem(index)),
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(request).not.toHaveBeenCalled();
    await act(async () => {
      for (const reveal of visible) reveal(false);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(request).not.toHaveBeenCalled();
    await act(async () => {
      for (const reveal of visible.slice(0, 3)) reveal(true);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(request).toHaveBeenCalledTimes(3);
  });

  it('retries a 429 image response after Retry-After instead of giving up', async () => {
    vi.useFakeTimers();
    const request = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '3' } }))
      .mockResolvedValue({
        ok: true,
        blob: async () => new Blob(['image'], { type: 'image/png' }),
      });
    vi.stubGlobal('fetch', request);
    show('test-token');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(request).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Ảnh không còn khả dụng')).not.toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2999);
    });
    expect(request).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(request).toHaveBeenCalledTimes(2);
    expect(screen.getByAltText('Khỏe mạnh')).toHaveAttribute('src', 'blob:leaf-preview');
  });

  it('holds every queued image until Retry-After once the server answers 429', async () => {
    vi.useFakeTimers();
    const request = vi.fn((_url: string, init?: RequestInit) =>
      request.mock.calls.length === 1
        ? Promise.resolve(new Response(null, { status: 429, headers: { 'Retry-After': '3' } }))
        : new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(new DOMException('', 'AbortError')),
            );
          }),
    );
    vi.stubGlobal('fetch', request);
    show(
      'test-token',
      Array.from({ length: 7 }, (_, index) => historyItem(index)),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    // Six slots were sent; the 429 frees one, but the quota is spent, so the seventh waits.
    expect(request).toHaveBeenCalledTimes(6);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2999);
    });
    expect(request).toHaveBeenCalledTimes(6);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(request).toHaveBeenCalledTimes(7);
  });

  it('keeps loading another account images while the previous account waits for Retry-After', async () => {
    vi.useFakeTimers();
    const request = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 429, headers: { 'Retry-After': '60' } }))
      .mockResolvedValue({
        ok: true,
        blob: async () => new Blob(['image'], { type: 'image/png' }),
      });
    vi.stubGlobal('fetch', request);
    const first = show('token-a', [result], 'account-a');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(request).toHaveBeenCalledTimes(1);
    first.unmount();
    show('token-b', [result], 'account-b');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(request).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenLastCalledWith(
      path,
      expect.objectContaining({ headers: { Authorization: 'Bearer token-b' } }),
    );
  });

  it('grants freed slots in order to other accounts queued behind a paused account', async () => {
    vi.useFakeTimers();
    const releases: Array<() => void> = [];
    const request = vi.fn((_url: string, init?: RequestInit) => {
      const auth = authorization(init);
      if (auth === 'Bearer token-a') {
        return Promise.resolve(
          new Response(null, { status: 429, headers: { 'Retry-After': '60' } }),
        );
      }
      return new Promise((resolve, reject) => {
        releases.push(() =>
          resolve({ ok: true, blob: async () => new Blob(['image'], { type: 'image/png' }) }),
        );
        init?.signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError')));
      });
    });
    vi.stubGlobal('fetch', request);
    show('token-a', [historyItem(100), historyItem(101)], 'account-a');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    // Both account A images got 429 and now wait in the queue for Retry-After.
    expect(request).toHaveBeenCalledTimes(2);
    show(
      'token-b',
      Array.from({ length: 8 }, (_, index) => historyItem(index)),
      'account-b',
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    // Six account B images fill every slot; two more wait behind the paused A requests.
    expect(request).toHaveBeenCalledTimes(8);
    await act(async () => {
      releases[0]();
      releases[1]();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(request).toHaveBeenCalledTimes(10);
    // Both freed slots go to account B, in queue order, while account A keeps waiting.
    expect(request.mock.calls.slice(8).map(([url, init]) => [url, authorization(init)])).toEqual([
      [historyItem(6).originalImageUrl, 'Bearer token-b'],
      [historyItem(7).originalImageUrl, 'Bearer token-b'],
    ]);
  });

  it('does not send an image handed a slot just as the same account received 429', async () => {
    vi.useFakeTimers();
    const pending: Array<(value: unknown) => void> = [];
    const request = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise((resolve, reject) => {
          pending.push(resolve);
          init?.signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError')));
        }),
    );
    vi.stubGlobal('fetch', request);
    const single = show('test-token', [historyItem(200)]);
    show(
      'test-token',
      Array.from({ length: 6 }, (_, index) => historyItem(index)),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    // Six slots are busy and the last image of the list waits for one.
    expect(request).toHaveBeenCalledTimes(6);
    // Cancelling one image hands its slot to the waiting image; in the same tick another image
    // of the account gets 429, so the waiting image must not be sent during the cooldown.
    single.unmount();
    pending[1](new Response(null, { status: 429, headers: { 'Retry-After': '3' } }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2999);
    });
    expect(request).toHaveBeenCalledTimes(6);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    // After the cooldown both the image that got 429 and the image put back in the queue
    // are sent, with the same account token; neither is dropped.
    expect(request.mock.calls.slice(6).map(([url, init]) => [url, authorization(init)])).toEqual(
      expect.arrayContaining([
        [historyItem(0).originalImageUrl, 'Bearer test-token'],
        [historyItem(5).originalImageUrl, 'Bearer test-token'],
      ]),
    );
  });
});
