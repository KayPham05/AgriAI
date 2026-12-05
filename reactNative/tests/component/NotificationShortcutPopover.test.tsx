import { fireEvent, render, screen } from '@testing-library/react-native';

import { NotificationShortcutPopover } from '@/features/notifications/components/NotificationShortcutPopover';
import type { UserNotificationItem } from '@/features/notifications/notificationsApi';

const SAMPLE_ITEMS: UserNotificationItem[] = [
  {
    id: 'n-1',
    message: 'Đạo ôn lá trên Ruộng lúa OM18 có độ tin cậy thấp.',
    imageId: 'img-1',
    createdAt: '2026-12-05T08:00:00Z',
    readAt: null,
    kind: 'Warning',
  },
  {
    id: 'n-2',
    message: 'Hồ sơ nông nghiệp Vườn cà chua đã được đồng bộ.',
    imageId: null,
    createdAt: '2026-12-04T08:00:00Z',
    readAt: '2026-12-04T09:00:00Z',
    kind: 'System',
  },
];

describe('NotificationShortcutPopover (AGRI-192)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  });

  it('renders unread count, items, and wires mark-read / dismiss / close actions', async () => {
    const onClose = jest.fn();
    const onSelectItem = jest.fn();
    const onMarkAllRead = jest.fn();
    const onDismissAll = jest.fn();

    await render(
      <NotificationShortcutPopover
        visible
        status="loaded"
        items={SAMPLE_ITEMS}
        unreadCount={1}
        onClose={onClose}
        onSelectItem={onSelectItem}
        onMarkAllRead={onMarkAllRead}
        onDismissAll={onDismissAll}
      />,
    );

    expect(screen.getByText('Thông báo')).toBeTruthy();
    expect(screen.getByText('1 mới')).toBeTruthy();
    expect(screen.getByText('Đạo ôn lá trên Ruộng lúa OM18 có độ tin cậy thấp.')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: /Đạo ôn lá/ }));
    expect(onSelectItem).toHaveBeenCalledWith(SAMPLE_ITEMS[0]);

    await fireEvent.press(screen.getByRole('button', { name: 'Đọc tất cả' }));
    expect(onMarkAllRead).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('button', { name: 'Xóa tất cả' }));
    expect(onDismissAll).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders empty state when there are no notifications', async () => {
    await render(
      <NotificationShortcutPopover
        visible
        status="loaded"
        items={[]}
        unreadCount={0}
        onClose={jest.fn()}
      />,
    );

    expect(screen.getByText('Chưa có thông báo mới')).toBeTruthy();
  });

  it('renders error state with retry callback', async () => {
    const onRetry = jest.fn();
    await render(
      <NotificationShortcutPopover
        visible
        status="error"
        items={[]}
        unreadCount={0}
        onClose={jest.fn()}
        onRetry={onRetry}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Không tải được thông báo.');
    await fireEvent.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
