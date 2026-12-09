import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReportModal } from '@/components/modals/ReportModal';
import { AuthContext } from '@/providers/AppContexts';
import type { DiagnosisResult } from '@/types';

const result: DiagnosisResult = {
  id: 'report-test',
  timestamp: '20/10/2026',
  plant: 'Cà chua',
  prediction: 'Khỏe mạnh',
  confidence: 0.95,
  confidenceCategory: 'Độ tin cậy cao',
  top_predictions: [],
  originalImageUrl:
    '/api/predictions/11111111-1111-1111-1111-111111111111/images/22222222-2222-2222-2222-222222222222',
  gradcam_url: '',
  severity: null,
  modelVersion: 'gsmocnn-v8',
};

function ui(isOpen: boolean, report: DiagnosisResult = result) {
  return (
    <AuthContext.Provider
      value={{
        session: {
          token: 'test-token',
          user: { id: 'u', fullName: 'U', email: 'u@test.example', role: 'User', createdAt: '' },
        },
        profile: { name: 'U' } as never,
        logout: vi.fn(),
        updateProfile: vi.fn(),
        updateAccount: vi.fn(),
        openAuthentication: vi.fn(),
      }}
    >
      <ReportModal isOpen={isOpen} onClose={vi.fn()} result={report} />
    </AuthContext.Provider>
  );
}

const printButton = () => screen.getByRole('button', { name: 'In / lưu PDF' });
const okResponse = { ok: true, blob: async () => new Blob(['image'], { type: 'image/png' }) };
// A request that never answers but, like real fetch, rejects once its signal aborts, so an
// unmounted image always gives its queue slot back and later tests start with a free queue.
const pendingUntilAborted = (_url: string, init?: RequestInit) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError')));
  });

describe('report modal printing', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps print disabled until the leaf photo has loaded in the browser', async () => {
    let finish: (value: unknown) => void = () => {};
    const request = vi.fn(() => new Promise((resolve) => (finish = resolve)));
    vi.stubGlobal('fetch', request);
    render(ui(true));
    expect(printButton()).toBeDisabled();
    await waitFor(() => expect(request).toHaveBeenCalled());
    expect(printButton()).toBeDisabled();
    await act(async () => {
      finish(okResponse);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    const photo = await screen.findByAltText('Ảnh lá gốc');
    expect(printButton()).toBeDisabled();
    fireEvent.load(photo);
    await waitFor(() => expect(printButton()).toBeEnabled());
  });

  it('enables print when the leaf photo is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 404 }));
    render(ui(true));
    expect(await screen.findByText('Ảnh không còn khả dụng')).toBeVisible();
    await waitFor(() => expect(printButton()).toBeEnabled());
  });

  it('locks print again when the same report is reopened and its photo reloads', async () => {
    const request = vi.fn().mockResolvedValueOnce(okResponse);
    vi.stubGlobal('fetch', request);
    const view = render(ui(true));
    fireEvent.load(await screen.findByAltText('Ảnh lá gốc'));
    await waitFor(() => expect(printButton()).toBeEnabled());

    view.rerender(ui(false));
    request.mockImplementationOnce(pendingUntilAborted);
    view.rerender(ui(true));
    expect(printButton()).toBeDisabled();
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    expect(printButton()).toBeDisabled();
  });

  it('locks print on the first render when another report replaces the open one', async () => {
    const request = vi.fn().mockResolvedValueOnce(okResponse);
    vi.stubGlobal('fetch', request);
    const view = render(ui(true));
    fireEvent.load(await screen.findByAltText('Ảnh lá gốc'));
    await waitFor(() => expect(printButton()).toBeEnabled());

    request.mockImplementationOnce(pendingUntilAborted);
    view.rerender(
      ui(true, {
        ...result,
        id: 'report-other',
        originalImageUrl: result.originalImageUrl.replace('2222', '3333'),
      }),
    );
    expect(printButton()).toBeDisabled();
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    expect(printButton()).toBeDisabled();
  });

  it('gives up on a stalled photo request so print becomes available', async () => {
    vi.useFakeTimers();
    try {
      vi.stubGlobal(
        'fetch',
        vi.fn(
          (_url: string, init: RequestInit) =>
            new Promise((_resolve, reject) => {
              init.signal?.addEventListener('abort', () =>
                reject(new DOMException('', 'AbortError')),
              );
            }),
        ),
      );
      render(ui(true));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(29_000);
      });
      expect(printButton()).toBeDisabled();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_000);
      });
      expect(screen.getByText('Ảnh không còn khả dụng')).toBeVisible();
      expect(printButton()).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('never starts a request for a photo cancelled right after its slot was granted', async () => {
    const request = vi.fn().mockResolvedValue(okResponse);
    vi.stubGlobal('fetch', request);
    const view = render(ui(true));
    view.unmount();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(request).not.toHaveBeenCalled();
  });
});
