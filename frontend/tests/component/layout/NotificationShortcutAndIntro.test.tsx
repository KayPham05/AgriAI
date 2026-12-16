import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotificationShortcut } from '@/components/layout/NotificationShortcut';
import type { FeedbackState } from '@/providers/AppContexts';
import type { NotificationItem } from '@/types';
import { IntroPage } from '@/views/IntroPage';
import { stubMotionTokens } from '../../helpers/motionTokens';

vi.mock('@/features/introduction/LandingPredictionSection', () => ({
  LandingPredictionSection: ({ onRequestLogin }: { onRequestLogin: () => void }) => (
    <section id="try-prediction">
      <button type="button" onClick={onRequestLogin}>
        Mock Save Guest
      </button>
    </section>
  ),
}));

const sampleItems: NotificationItem[] = [
  {
    id: 'n-1',
    title: 'Thông báo thành công',
    description: 'Đã hoàn tất xử lý.',
    timestamp: '5 phút trước',
    read: false,
    type: 'success',
  },
  {
    id: 'n-2',
    title: 'Cảnh báo vườn',
    description: 'Kiểm tra độ ẩm.',
    timestamp: '20 phút trước',
    read: false,
    type: 'warning',
  },
];

function makeFeedback(overrides: Partial<FeedbackState> = {}): FeedbackState {
  return {
    notifications: [],
    unreadCount: 0,
    notificationsLoading: false,
    notificationsError: undefined,
    openNotifications: vi.fn(),
    retryNotifications: vi.fn(),
    markNotificationRead: vi.fn().mockResolvedValue(true),
    toasts: [],
    dismissToast: vi.fn(),
    showToast: vi.fn(),
    ...overrides,
  } as unknown as FeedbackState;
}

describe('NotificationShortcut', () => {
  it('renders unread count badge (including 9+), error/retry, loading, empty, detail, swipe, and manage action', async () => {
    const user = userEvent.setup();
    const retryNotifications = vi.fn();
    const markNotificationRead = vi.fn().mockResolvedValue(true);
    const openNotifications = vi.fn();

    const { rerender } = render(
      <NotificationShortcut
        feedback={makeFeedback({
          notifications: [],
          unreadCount: 0,
          notificationsLoading: true,
          openNotifications,
        })}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Thông báo' }));
    expect(screen.getByText('Đang tải thông báo…')).toBeInTheDocument();

    rerender(
      <NotificationShortcut
        feedback={makeFeedback({
          notifications: [],
          unreadCount: 0,
          notificationsLoading: false,
          openNotifications,
        })}
      />,
    );
    expect(screen.getByText('Bạn đã đọc hết thông báo.')).toBeInTheDocument();

    rerender(
      <NotificationShortcut
        feedback={makeFeedback({
          notifications: sampleItems,
          unreadCount: 12,
          notificationsError: 'Lỗi tải nhanh',
          retryNotifications,
          markNotificationRead,
          openNotifications,
        })}
      />,
    );

    expect(screen.getByRole('button', { name: 'Thông báo, 12 chưa đọc' })).toBeInTheDocument();
    expect(screen.getByText('9+')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Lỗi tải nhanh');

    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(retryNotifications).toHaveBeenCalledTimes(1);

    // Swipe-to-read on first item
    const itemBtn = screen.getByRole('button', { name: /Thông báo thành công/ });
    const startTouch = { clientX: 50, clientY: 10 };
    fireEvent.touchStart(itemBtn, { touches: [startTouch], changedTouches: [startTouch] });
    fireEvent.touchEnd(itemBtn, { changedTouches: [{ clientX: 130, clientY: 12 }] });
    expect(markNotificationRead).toHaveBeenCalledWith('n-1');

    // Cancelled / vertical touch does not trigger swipe
    fireEvent.touchStart(itemBtn, { touches: [startTouch], changedTouches: [startTouch] });
    fireEvent.touchCancel(itemBtn);
    fireEvent.touchEnd(itemBtn, { changedTouches: [{ clientX: 130, clientY: 12 }] });
    fireEvent.touchStart(itemBtn, { touches: [startTouch], changedTouches: [startTouch] });
    fireEvent.touchEnd(itemBtn, { changedTouches: [{ clientX: 60, clientY: 120 }] });
    expect(markNotificationRead).toHaveBeenCalledTimes(1);

    // Click item -> detail view -> back to list
    await user.click(itemBtn);
    expect(screen.getByText('Chi tiết thông báo')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Quay lại/ }));
    expect(screen.getByText('12 chưa đọc')).toBeInTheDocument();

    // Open full notifications modal
    await user.click(screen.getByRole('button', { name: /Quản lý thông báo/ }));
    expect(openNotifications).toHaveBeenCalledTimes(1);
  });
});

describe('IntroPage', () => {
  afterEach(() => {
    window.history.replaceState(null, '', '/');
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('tracks active scroll section, runs reveal observer, and triggers login/register/guest callbacks', async () => {
    const user = userEvent.setup();
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    stubMotionTokens();

    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query.includes('no-preference'),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );

    const ioCallbacks: IntersectionObserverCallback[] = [];
    class FakeIO {
      constructor(cb: IntersectionObserverCallback) {
        ioCallbacks.push(cb);
      }
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
    vi.stubGlobal('IntersectionObserver', FakeIO);
    window.history.replaceState(null, '', '/#how-it-works');

    const onLogin = vi.fn();
    const onRegister = vi.fn();
    const onSaveGuestResult = vi.fn();

    render(
      <IntroPage
        plants={[]}
        onLogin={onLogin}
        onRegister={onRegister}
        onSaveGuestResult={onSaveGuestResult}
      />,
    );

    // Trigger IntersectionObserver for reveal groups
    const revealGroups = Array.from(document.querySelectorAll('[data-intro-reveal-group]'));
    act(() => {
      for (const cb of ioCallbacks) {
        cb(
          revealGroups.map(
            (target) => ({ isIntersecting: true, target }) as IntersectionObserverEntry,
          ),
          {} as IntersectionObserver,
        );
      }
    });

    // Simulate scrolling to bottom so last section becomes active
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 2000 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    Object.defineProperty(document.documentElement, 'scrollHeight', {
      configurable: true,
      value: 2500,
    });
    fireEvent.scroll(window);

    expect(
      screen.getByRole('link', { name: 'Thử dự đoán', current: 'location' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(onLogin).toHaveBeenCalledTimes(1);

    const registerBtn = screen.getAllByRole('button', { name: 'Tạo tài khoản' })[0];
    if (!registerBtn) throw new Error('Expected register button');
    await user.click(registerBtn);
    expect(onRegister).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Mock Save Guest' }));
    expect(onSaveGuestResult).toHaveBeenCalledTimes(1);
  });
});
