import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DiagnosisGuideVideo } from '@/components/home/DiagnosisGuideVideo';
import { GoogleSignInButton } from '@/components/modals/GoogleSignInButton';
import { HistoryDetailModal } from '@/components/modals/HistoryDetailModal';
import {
  AdminAccountCard,
  AdminRecentImages,
  AdminRecentSessions,
} from '@/features/admin/AdminOverviewPanels';
import { useAdminRail } from '@/features/admin/useAdminRail';
import * as adminMock from '@/features/admin/AdminMockProvider';
import type { DiagnosisResult } from '@/types';
import { stubMotionTokens } from '../../helpers/motionTokens';

vi.mock('next/script', () => ({
  default: ({ onReady, onError }: { onReady?: () => void; onError?: () => void }) => (
    <div>
      <button type="button" onClick={onReady}>
        Trigger GSI Ready
      </button>
      <button type="button" onClick={onError}>
        Trigger GSI Error
      </button>
    </div>
  ),
}));

vi.mock('@/components/diagnosis/DiagnosisResultDetails', () => ({
  DiagnosisResultDetails: ({
    diagnosis,
    onNavigate,
  }: {
    diagnosis: DiagnosisResult;
    onNavigate: () => void;
  }) => (
    <div>
      <span>Details for {diagnosis.prediction}</span>
      <button type="button" onClick={onNavigate}>
        Navigate Detail
      </button>
    </div>
  ),
}));

function AdminRailHarness() {
  const { rootRef, railOpen, toggleRail } = useAdminRail();
  return (
    <div ref={rootRef}>
      <div className="admin-rail">
        <div data-admin-rail-surface />
        <span className="admin-rail-label" hidden={!railOpen}>
          Menu
        </span>
      </div>
      <main data-admin-content>{railOpen ? 'Expanded' : 'Collapsed'}</main>
      <button type="button" onClick={toggleRail}>
        Toggle Rail
      </button>
    </div>
  );
}

describe('useAdminRail', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('toggles rail state and animates surface, labels, and content when desktop motion is enabled', async () => {
    const user = userEvent.setup();
    stubMotionTokens();
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: true,
        media: '',
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );

    const { container } = render(<AdminRailHarness />);
    const content = container.querySelector('[data-admin-content]') as HTMLElement;
    const rail = container.querySelector('.admin-rail') as HTMLElement;
    const surface = container.querySelector('[data-admin-rail-surface]') as HTMLElement;

    let left = 72;
    let width = 72;
    content.getBoundingClientRect = () =>
      ({ left, width: 600, height: 400, top: 0, right: left + 600, bottom: 400 }) as DOMRect;
    rail.getBoundingClientRect = () =>
      ({
        left: 0,
        width: width + 140,
        height: 400,
        top: 0,
        right: width + 140,
        bottom: 400,
      }) as DOMRect;
    surface.getBoundingClientRect = () =>
      ({ left: 0, width, height: 400, top: 0, right: width, bottom: 400 }) as DOMRect;

    expect(screen.getByText('Collapsed')).toBeInTheDocument();

    // Expand: shift left so distance >= 1
    left = 220;
    await user.click(screen.getByRole('button', { name: 'Toggle Rail' }));
    expect(screen.getByText('Expanded')).toBeInTheDocument();

    // Collapse back
    left = 72;
    width = 220;
    await user.click(screen.getByRole('button', { name: 'Toggle Rail' }));
    expect(screen.getByText('Collapsed')).toBeInTheDocument();
  });
});

describe('AdminOverviewPanels', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders recent images (valid, error fallback, Expired, Deleted, empty), recent sessions, and account card', async () => {
    const user = userEvent.setup();
    const onImages = vi.fn();
    const onSessions = vi.fn();

    vi.spyOn(adminMock, 'useAdminMock').mockReturnValue({
      images: [
        {
          id: 'i-1',
          userName: 'Alice',
          imageUrl: 'https://example.test/leaf.jpg',
          status: 'Active',
          uploadedAt: '2026-12-10T10:00:00Z',
        },
        {
          id: 'i-2',
          userName: 'Bob',
          imageUrl: 'invalid-url',
          status: 'Expired',
          uploadedAt: '2026-12-10T11:00:00Z',
        },
        {
          id: 'i-3',
          userName: 'Carol',
          imageUrl: null,
          status: 'Deleted',
          uploadedAt: '2026-12-10T12:00:00Z',
        },
      ],
      sessions: [
        { id: 's-1', userName: 'Alice', status: 'Active', createdAt: '2026-12-10T10:00:00Z' },
        { id: 's-2', userName: 'Bob', status: 'Ended', createdAt: '2026-12-10T11:00:00Z' },
        { id: 's-3', userName: 'Carol', status: 'Expired', createdAt: '2026-12-10T12:00:00Z' },
      ],
    } as unknown as ReturnType<typeof adminMock.useAdminMock>);

    const { rerender } = render(
      <div>
        <AdminRecentImages onImages={onImages} />
        <AdminRecentSessions onSessions={onSessions} />
        <AdminAccountCard
          user={{
            id: 'a-1',
            fullName: 'Nguyen Admin',
            email: 'admin@example.com',
            role: 'Admin',
            createdAt: '2026-01-01T00:00:00Z',
          }}
        />
      </div>,
    );

    // Valid image triggers onError -> fallback label
    const img = screen.getByAltText('Ảnh tải lên của Alice');
    fireEvent.error(img);
    expect(screen.getByText('Không thể hiển thị ảnh')).toBeInTheDocument();
    expect(screen.getByText('Ảnh đã hết hạn')).toBeInTheDocument();
    expect(screen.getByText('Ảnh đã được xóa')).toBeInTheDocument();

    expect(screen.getByText('Còn hiệu lực')).toBeInTheDocument();
    expect(screen.getByText('Đã đăng xuất')).toBeInTheDocument();
    expect(screen.getByText('Hết hạn')).toBeInTheDocument();
    expect(screen.getByText('NA')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Xem ảnh/ }));
    await user.click(screen.getByRole('button', { name: /Xem các phiên/ }));
    expect(onImages).toHaveBeenCalledTimes(1);
    expect(onSessions).toHaveBeenCalledTimes(1);

    // Empty lists + dateFilter empty state
    vi.spyOn(adminMock, 'useAdminMock').mockReturnValue({
      images: [],
      sessions: [],
    } as unknown as ReturnType<typeof adminMock.useAdminMock>);

    rerender(
      <div>
        <AdminRecentImages onImages={onImages} dateFilter={{ mode: 'day', value: '2026-12-01' }} />
        <AdminRecentSessions onSessions={onSessions} />
      </div>,
    );
    expect(screen.getByText('Không có ảnh trong thời gian đã chọn.')).toBeInTheDocument();
    expect(screen.getByText('Chưa có bản ghi minh họa.')).toBeInTheDocument();

    rerender(<AdminRecentImages onImages={onImages} />);
    expect(screen.getByText('Chưa có bản ghi minh họa.')).toBeInTheDocument();
  });
});

describe('DiagnosisGuideVideo, HistoryDetailModal, and GoogleSignInButton', () => {
  afterEach(() => {
    delete process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    delete (window as Window & { google?: unknown }).google;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('autoplays DiagnosisGuideVideo when 50% visible and respects reduced motion', () => {
    const playSpy = vi.fn().mockRejectedValue(new Error('blocked'));
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(playSpy);

    const callbacks: IntersectionObserverCallback[] = [];
    class FakeIO {
      constructor(cb: IntersectionObserverCallback) {
        callbacks.push(cb);
      }
      observe = vi.fn();
      disconnect = vi.fn();
    }
    vi.stubGlobal('IntersectionObserver', FakeIO);
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: false,
        media: '',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );

    const { unmount } = render(<DiagnosisGuideVideo />);
    // Below threshold -> ignored
    act(() => {
      callbacks[0]?.(
        [{ isIntersecting: true, intersectionRatio: 0.2 } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });
    expect(playSpy).not.toHaveBeenCalled();

    // At/above 0.5 -> triggers play()
    act(() => {
      callbacks[0]?.(
        [{ isIntersecting: true, intersectionRatio: 0.6 } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });
    expect(playSpy).toHaveBeenCalledTimes(1);
    unmount();

    // Reduced motion skips observer
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: true,
        media: '',
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    render(<DiagnosisGuideVideo />);
    expect(callbacks).toHaveLength(1);
  });

  it('renders HistoryDetailModal for null, non-demo, and demo with gradcam, and handles analyzeNew/close', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onAnalyzeNew = vi.fn();
    const baseResult: DiagnosisResult = {
      id: 'res-1',
      prediction: 'Cháy lá sớm',
      plantName: 'Cà chua',
      confidence: 0.91,
      timestamp: '2026-12-10 10:00',
      originalImageUrl: 'https://example.test/leaf.jpg',
      topPredictions: [],
    } as unknown as DiagnosisResult;

    const { container, rerender } = render(
      <HistoryDetailModal
        isOpen={true}
        onClose={onClose}
        result={null}
        onAnalyzeNew={onAnalyzeNew}
      />,
    );
    expect(container).toBeEmptyDOMElement();

    rerender(
      <HistoryDetailModal
        isOpen={true}
        onClose={onClose}
        result={{ ...baseResult, isDemo: false }}
        onAnalyzeNew={onAnalyzeNew}
      />,
    );
    expect(screen.getByText('Lưu trong tài khoản')).toBeInTheDocument();
    expect(screen.getByAltText('Ảnh lá đã phân tích')).toBeInTheDocument();

    rerender(
      <HistoryDetailModal
        isOpen={true}
        onClose={onClose}
        result={{ ...baseResult, isDemo: true, gradcam_url: 'https://example.test/heat.png' }}
        onAnalyzeNew={onAnalyzeNew}
      />,
    );
    expect(screen.getByText(/Dữ liệu này được lưu cục bộ/)).toBeInTheDocument();
    expect(screen.getByText('Lưu trên trình duyệt')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Kiểm tra lá mới' }));
    expect(onClose).toHaveBeenCalled();
    expect(onAnalyzeNew).toHaveBeenCalled();
  });

  it('renders GoogleSignInButton only when configured, initializes GSI, invokes callback, and shows script error', async () => {
    const user = userEvent.setup();
    const onCredential = vi.fn();

    const { container, rerender } = render(<GoogleSignInButton onCredential={onCredential} />);
    expect(container).toBeEmptyDOMElement();

    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID = 'google-client-123';
    let capturedCallback: ((res: { credential: string }) => void) | null = null;
    const renderButton = vi.fn();
    (window as Window & { google?: unknown }).google = {
      accounts: {
        id: {
          initialize: vi.fn(({ callback }: { callback: (res: { credential: string }) => void }) => {
            capturedCallback = callback;
          }),
          renderButton,
        },
      },
    };

    rerender(<GoogleSignInButton onCredential={onCredential} />);
    await user.click(screen.getByRole('button', { name: 'Trigger GSI Ready' }));
    await waitFor(() => expect(renderButton).toHaveBeenCalledTimes(1));

    act(() => {
      capturedCallback?.({ credential: 'cred-abc' });
    });
    expect(onCredential).toHaveBeenCalledWith('cred-abc');

    await user.click(screen.getByRole('button', { name: 'Trigger GSI Error' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Không tải được nút đăng nhập Google.');
  });
});
