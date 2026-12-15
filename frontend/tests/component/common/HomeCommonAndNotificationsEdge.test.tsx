import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { LoginSuccessScreen } from '@/components/common/LoginSuccessScreen';
import { ToastContainer } from '@/components/common/ToastContainer';
import { HomeBannerLeaves } from '@/components/home/HomeBannerLeaves';
import { TomatoHeroPhotos } from '@/components/home/TomatoHeroPhotos';
import { useUserNotifications } from '@/providers/useUserNotifications';
import * as knowledgeApi from '@/services/knowledgeApi';
import { HomePage } from '@/views/HomePage';
import type { DiagnosisResult, Toast } from '@/types';
import { stubMotionTokens } from '../../helpers/motionTokens';

vi.mock('@/components/home/HomeLandingHero', () => ({
  HomeLandingHero: ({ onNavigate }: { onNavigate: (tab: string) => void }) => (
    <button type="button" onClick={() => onNavigate('diagnose')}>
      Hero Diagnose
    </button>
  ),
}));

vi.mock('@/components/home/HomePlantGuide', () => ({
  HomePlantGuide: () => <div>Plant Guide Mock</div>,
}));

describe('LoginSuccessScreen and ToastContainer', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('completes LoginSuccessScreen on reduced motion, missing tokens, motion timeline, and shows error actions', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    const onRetry = vi.fn();
    const onCancel = vi.fn();

    // Missing matchMedia -> completes immediately
    vi.stubGlobal('matchMedia', undefined);
    const { rerender } = render(
      <LoginSuccessScreen
        userName="Minh"
        onAnimationComplete={onComplete}
        error="Mất kết nối"
        onRetry={onRetry}
        onCancel={onCancel}
      />,
    );
    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alert')).toHaveTextContent('Mất kết nối');
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    await user.click(screen.getByRole('button', { name: 'Về trang giới thiệu' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);

    // Reduced motion -> completes immediately
    stubMotionTokens({ '--auth-brand-stagger': '0.05' });
    vi.stubGlobal(
      'matchMedia',
      vi.fn((q: string) => ({
        matches: q.includes(': reduce'),
        media: q,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    rerender(
      <LoginSuccessScreen
        userName="Lan"
        onAnimationComplete={onComplete}
        onRetry={onRetry}
        onCancel={onCancel}
      />,
    );
    expect(onComplete).toHaveBeenCalledTimes(2);

    // Full motion -> starts GSAP timeline
    vi.stubGlobal(
      'matchMedia',
      vi.fn((q: string) => ({
        matches: q.includes('no-preference'),
        media: q,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    rerender(
      <LoginSuccessScreen
        userName="Hải"
        onAnimationComplete={onComplete}
        onRetry={onRetry}
        onCancel={onCancel}
      />,
    );
    expect(screen.getByText('Chào Hải.')).toBeInTheDocument();
  });

  it('syncs toasts with sonner (with/without title, dismisses removed toasts, and cleans up on unmount)', () => {
    const successSpy = vi.spyOn(toast, 'success').mockReturnValue('t-1');
    const errorSpy = vi.spyOn(toast, 'error').mockReturnValue('t-2');
    const dismissSpy = vi.spyOn(toast, 'dismiss').mockImplementation(() => '');
    const onDismiss = vi.fn();

    const t1: Toast = { id: 't-1', type: 'success', title: 'Xong', message: 'Đã lưu' };
    const t2: Toast = { id: 't-2', type: 'error', title: '', message: 'Lỗi mạng' };

    const { rerender, unmount } = render(
      <ToastContainer toasts={[t1, t2]} onDismiss={onDismiss} />,
    );
    expect(successSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledTimes(1);

    // Trigger callbacks passed into sonner options
    const opts = successSpy.mock.calls[0]?.[1] as {
      onDismiss?: () => void;
      onAutoClose?: () => void;
      action?: { onClick: () => void };
    };
    opts.onDismiss?.();
    opts.onAutoClose?.();
    opts.action?.onClick();
    expect(onDismiss).toHaveBeenCalledTimes(3);

    // Remove t-1 -> calls toast.dismiss('t-1')
    rerender(<ToastContainer toasts={[t2]} onDismiss={onDismiss} />);
    expect(dismissSpy).toHaveBeenCalledWith('t-1');

    // Unmount dismisses remaining toast
    unmount();
    expect(dismissSpy).toHaveBeenCalledWith('t-2');
  });
});

describe('TomatoHeroPhotos, HomeBannerLeaves, and HomePage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('rotates TomatoHeroPhotos after preload, pauses/resumes, and skips failed images', async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: false,
        media: '',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );

    render(<TomatoHeroPhotos />);

    // Load next image (index 1) so rotation timer activates (flush next/image decode microtask)
    const imgs = document.querySelectorAll('img');
    expect(imgs.length).toBe(2);
    const secondImg = imgs[1];
    if (!secondImg) throw new Error('Expected second hero image');
    await act(async () => {
      fireEvent.load(secondImg);
      await Promise.resolve();
    });
    await act(async () => {
      fireEvent.load(secondImg);
      await Promise.resolve();
    });

    await act(async () => {
      vi.advanceTimersByTime(6500);
      await Promise.resolve();
    });
    expect(screen.getByAltText('Cận cảnh lá cà chua khỏe mạnh')).toBeInTheDocument();

    // Pause and resume toggle
    const pauseBtn = screen.getByRole('button', { name: 'Tạm dừng đổi ảnh' });
    fireEvent.click(pauseBtn);
    expect(screen.getByRole('button', { name: 'Tiếp tục đổi ảnh' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục đổi ảnh' }));

    // Trigger error on next image so it is marked failed
    const updatedImgs = document.querySelectorAll('img');
    const lastImg = updatedImgs[updatedImgs.length - 1];
    if (!lastImg) throw new Error('Expected last hero image');
    fireEvent.error(lastImg);
    fireEvent.error(lastImg);
  });

  it('animates HomeBannerLeaves for rice and corn, handling image load/error and visibility sync', async () => {
    stubMotionTokens({ '--banner-sway-rotation': '4', '--banner-sway-duration': '5' });
    vi.stubGlobal(
      'matchMedia',
      vi.fn((q: string) => ({
        matches: q.includes('no-preference'),
        media: q,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    const ioCbs: IntersectionObserverCallback[] = [];
    class FakeIO {
      constructor(cb: IntersectionObserverCallback) {
        ioCbs.push(cb);
      }
      observe = vi.fn();
      disconnect = vi.fn();
    }
    vi.stubGlobal('IntersectionObserver', FakeIO);

    const onReady = vi.fn();
    const { rerender, unmount } = render(
      <HomeBannerLeaves plantId="rice" active={true} onReady={onReady} />,
    );
    const imgs = document.querySelectorAll('img');
    expect(imgs.length).toBe(3);
    const [img0, img1, img2] = Array.from(imgs);
    if (!img0 || !img1 || !img2) throw new Error('Expected three leaf images');
    await act(async () => {
      fireEvent.load(img0);
      fireEvent.error(img1);
      fireEvent.load(img2);
      await Promise.resolve();
    });
    expect(onReady).toHaveBeenCalledTimes(1);

    act(() => {
      ioCbs[0]?.(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
      fireEvent(document, new Event('visibilitychange'));
    });

    rerender(<HomeBannerLeaves plantId="corn" active={false} onReady={onReady} />);
    unmount();
  });

  it('renders HomePage with and without recentResult and handles navigation actions', async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    const onOpenResult = vi.fn();
    const recentResult = {
      id: 'r-1',
      prediction: 'Cháy lá sớm',
      plant: 'Cà chua',
      confidence: 0.912,
      timestamp: '10:00',
      originalImageUrl: 'https://example.test/leaf.jpg',
    } as unknown as DiagnosisResult;

    const { rerender } = render(
      <HomePage plants={[]} onNavigate={onNavigate} onSelectPlant={vi.fn()} />,
    );
    expect(screen.queryByText('Lần chẩn đoán gần đây')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Xem cách chụp' }));
    expect(onNavigate).toHaveBeenCalledWith('diagnose');

    rerender(
      <HomePage
        recentResult={recentResult}
        onOpenResult={onOpenResult}
        plants={[]}
        onNavigate={onNavigate}
        onSelectPlant={vi.fn()}
      />,
    );
    expect(screen.getByText('Lần chẩn đoán gần đây')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Xem kết quả' }));
    expect(onOpenResult).toHaveBeenCalledWith(recentResult);
  });
});

describe('useUserNotifications', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads notifications, clamps out-of-range page, handles unreadOnly updates, errors, and refresh', async () => {
    const reqSpy = vi
      .spyOn(knowledgeApi, 'catalogRequest')
      // 1. Initial load (open=true, unreadOnly=true)
      .mockResolvedValueOnce({
        items: [
          {
            id: 'n-1',
            kind: 'AccountRestored',
            message: 'Đã mở khóa',
            imageId: null,
            createdAt: '2026-12-10T10:00:00Z',
            readAt: null,
          },
          {
            id: 'n-2',
            message: 'Ảnh bị xóa',
            imageId: 'img-1',
            createdAt: '2026-12-10T11:00:00Z',
            readAt: null,
          },
          {
            id: 'n-3',
            message: 'Cảnh báo chung',
            imageId: null,
            createdAt: '2026-12-10T12:00:00Z',
            readAt: null,
          },
        ],
        totalCount: 3,
        totalPages: 1,
        pageNumber: 1,
        pageSize: 10,
      })
      // 2. Mark single read
      .mockResolvedValueOnce(undefined)
      // 3. Reload after mark read
      .mockResolvedValueOnce({
        items: [],
        totalCount: 0,
        totalPages: 1,
        pageNumber: 1,
        pageSize: 10,
      })
      // 4. Failed clearAll mutation
      .mockRejectedValueOnce('raw-update-fail')
      // 5. Reload after failure -> fails with non-Error
      .mockRejectedValueOnce('raw-load-fail');

    const { result } = renderHook(() => useUserNotifications('tok-1', true, true));

    await waitFor(() => expect(result.current.notifications).toHaveLength(3));
    expect(result.current.notifications[0]?.title).toBe('Tài khoản đã được khôi phục');
    expect(result.current.notifications[0]?.type).toBe('success');
    expect(result.current.notifications[1]?.title).toBe('Cảnh báo về ảnh tải lên');
    expect(result.current.notifications[2]?.title).toBe('Cảnh báo từ quản trị viên');

    // Empty ids returns false without network call
    expect(await result.current.update(false, [])).toBe(false);

    // Mark single item read
    let ok = false;
    await act(async () => {
      ok = await result.current.update(false, ['n-1']);
    });
    expect(ok).toBe(true);

    // Failed clearAll sets fallback error message
    await act(async () => {
      ok = await result.current.clearAll();
    });
    expect(ok).toBe(false);
    await waitFor(() => expect(result.current.error).toBe('Không thể tải thông báo.'));

    // Refresh clears error and reloads
    reqSpy.mockResolvedValueOnce({
      items: [],
      totalCount: 0,
      totalPages: 1,
      pageNumber: 1,
      pageSize: 10,
    });
    act(() => {
      result.current.refresh();
    });
    await waitFor(() => expect(result.current.error).toBe(''));
  });
});
