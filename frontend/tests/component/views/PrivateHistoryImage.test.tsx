import { act, render, screen, waitFor } from '@testing-library/react';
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

function show(token: string | null, history: DiagnosisResult[] = [result]) {
  return render(
    <AuthContext.Provider
      value={{
        session: token
          ? {
              token,
              user: {
                id: 'user',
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
  afterEach(() => {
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
});
