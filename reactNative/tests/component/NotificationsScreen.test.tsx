import { fireEvent, render, screen } from '@testing-library/react-native';

import { NotificationsScreen } from '@/features/notifications/NotificationsScreen';
import type { NotificationItem } from '@/features/notifications/notificationApi';

const ITEMS: NotificationItem[] = [
  {
    id: '10000000-0000-4000-8000-000000000001',
    message: 'Cảnh báo bệnh đạo ôn trên lúa OM18.',
    imageId: null,
    createdAt: '2026-12-08T08:00:00Z',
    readAt: null,
    kind: 'Warning',
  },
  {
    id: '10000000-0000-4000-8000-000000000002',
    message: 'Tài khoản của bạn đã được khôi phục.',
    imageId: null,
    createdAt: '2026-12-07T08:00:00Z',
    readAt: '2026-12-07T09:00:00Z',
    kind: 'AccountRestored',
  },
];

describe('NotificationsScreen (AGRI-192)', () => {
  it('supports Photos-style multi-select, select-all, mark read, and confirmed delete', async () => {
    const onUpdateSelected = jest.fn();

    await render(
      <NotificationsScreen
        state={{ kind: 'loaded', items: ITEMS, pageNumber: 1, totalPages: 1 }}
        onRetry={jest.fn()}
        onPage={jest.fn()}
        onUpdateAll={jest.fn()}
        onUpdateSelected={onUpdateSelected}
      />,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Chọn' }));
    expect(screen.getByText('Đã chọn 0')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Chọn tất cả' }));
    expect(screen.getByText('Đã chọn 2')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Xóa (2)' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận xóa' }));
    expect(onUpdateSelected).toHaveBeenCalledWith(
      ['10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002'],
      true,
    );
  });

  it('auto-opens detail modal when initialOpenId is provided and marks notification read', async () => {
    const onMarkRead = jest.fn();

    await render(
      <NotificationsScreen
        state={{ kind: 'loaded', items: ITEMS, pageNumber: 1, totalPages: 1 }}
        initialOpenId="10000000-0000-4000-8000-000000000001"
        onRetry={jest.fn()}
        onPage={jest.fn()}
        onUpdateAll={jest.fn()}
        onMarkRead={onMarkRead}
      />,
    );

    expect(screen.getByText('Chi tiết thông báo')).toBeTruthy();
    expect(onMarkRead).toHaveBeenCalledWith('10000000-0000-4000-8000-000000000001');
  });
});
