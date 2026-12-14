import { act, render, screen, userEvent } from '@testing-library/react-native';
import React from 'react';
import {
  PanResponder,
  type GestureResponderEvent,
  type PanResponderCallbacks,
  type PanResponderGestureState,
} from 'react-native';

import { NotificationShortcutPopover } from '@/features/notifications/components/NotificationShortcutPopover';
import type { NotificationItem } from '@/features/notifications/notificationApi';
import { NotificationsScreen } from '@/features/notifications/NotificationsScreen';

const items: NotificationItem[] = [
  { id: 'n-1', message: 'Ảnh sắp hết hạn', imageId: null, createdAt: '2026-06-01T10:00:00Z', readAt: null, kind: 'image_expiring' },
  { id: 'n-2', message: 'Bảo mật tài khoản', imageId: null, createdAt: 'not-a-date', readAt: null, kind: 'account_security' },
  { id: 'n-3', message: 'Cập nhật hệ thống', imageId: null, createdAt: '', readAt: null, kind: 'system' },
  { id: 'n-4', message: 'Thông báo chung', imageId: null, createdAt: '2026-06-02T10:00:00Z', readAt: '2026-06-03T10:00:00Z', kind: 'general' },
];

function gesture(overrides: Partial<PanResponderGestureState> = {}): PanResponderGestureState {
  return {
    stateID: 1,
    moveX: 0,
    moveY: 0,
    x0: 0,
    y0: 0,
    dx: 0,
    dy: 0,
    vx: 0,
    vy: 0,
    numberActiveTouches: 1,
    ...overrides,
  };
}
const evt = {} as GestureResponderEvent;

describe('NotificationShortcutPopover & NotificationsScreen full interaction coverage', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('NotificationShortcutPopover covers hidden, loading, error+retry, empty, >9 badge, mutationError, swipe-to-read, and action buttons', async () => {
    const user = userEvent.setup();
    const onClose = jest.fn();
    const onOpenAll = jest.fn();
    const onRetry = jest.fn();
    const onSelectItem = jest.fn();
    const onSwipeMarkRead = jest.fn();
    const onMarkAllRead = jest.fn();

    const capturedPans: PanResponderCallbacks[] = [];
    const panSpy = jest.spyOn(PanResponder, 'create').mockImplementation((cfg) => {
      capturedPans.push(cfg);
      return { panHandlers: {} } as ReturnType<typeof PanResponder.create>;
    });

    const view = await render(
      <NotificationShortcutPopover visible={false} status="loading" items={[]} unreadCount={0} onClose={onClose} />,
    );
    expect(screen.queryByText('Thông báo')).toBeNull();

    await view.rerender(
      <NotificationShortcutPopover visible status="loading" items={[]} unreadCount={0} onClose={onClose} />,
    );
    expect(screen.getByText('Đang tải thông báo...')).toBeTruthy();

    await view.rerender(
      <NotificationShortcutPopover visible status="error" items={[]} unreadCount={0} onClose={onClose} onRetry={onRetry} />,
    );
    await user.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    await view.rerender(
      <NotificationShortcutPopover visible status="loaded" items={[]} unreadCount={0} onClose={onClose} />,
    );
    expect(screen.getByText('Chưa có thông báo mới')).toBeTruthy();

    capturedPans.length = 0;
    await view.rerender(
      <NotificationShortcutPopover
        visible
        status="loaded"
        items={items}
        unreadCount={12}
        mutationError="Lỗi cập nhật"
        onClose={onClose}
        onOpenAll={onOpenAll}
        onSelectItem={onSelectItem}
        onSwipeMarkRead={onSwipeMarkRead}
        onMarkAllRead={onMarkAllRead}
      />,
    );
    expect(screen.getByText('9+', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('12 mới')).toBeTruthy();
    expect(screen.getByText('Lỗi cập nhật')).toBeTruthy();

    await user.press(screen.getByRole('button', { name: 'Đọc tất cả' }));
    expect(onMarkAllRead).toHaveBeenCalledTimes(1);
    await user.press(screen.getByRole('button', { name: 'Xem tất cả' }));
    expect(onOpenAll).toHaveBeenCalledTimes(1);
    await user.press(screen.getByRole('button', { name: 'Cảnh báo: Ảnh sắp hết hạn' }));
    expect(onSelectItem).toHaveBeenCalledWith(items[0]);

    // Trigger swipe-to-read PanResponder on first unread shortcut row
    const firstPan = capturedPans[0];
    expect(firstPan?.onMoveShouldSetPanResponder?.(evt, gesture({ dx: 30, dy: 2 }))).toBe(true);
    await act(async () => {
      firstPan?.onPanResponderMove?.(evt, gesture({ dx: 60 }));
      firstPan?.onPanResponderRelease?.(evt, gesture({ dx: 60, vx: 0.5 }));
      firstPan?.onPanResponderTerminate?.(evt, gesture());
    });
    expect(onSwipeMarkRead).toHaveBeenCalledWith(items[0]);

    await user.press(screen.getByRole('button', { name: 'Đóng' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await view.unmount();
    panSpy.mockRestore();
  });

  it('NotificationsScreen covers selection mode, select-all, mark/delete selected, detail modal, delete-all confirm, swipe-to-read, and pagination', async () => {
    const user = userEvent.setup();
    const onBack = jest.fn();
    const onRetry = jest.fn();
    const onPage = jest.fn();
    const onUpdateAll = jest.fn();
    const onMarkRead = jest.fn();
    const onUpdateSelected = jest.fn();

    const capturedPans: PanResponderCallbacks[] = [];
    const panSpy = jest.spyOn(PanResponder, 'create').mockImplementation((cfg) => {
      capturedPans.push(cfg);
      return { panHandlers: {} } as ReturnType<typeof PanResponder.create>;
    });

    const view = await render(
      <NotificationsScreen
        state={{ kind: 'loaded', items, pageNumber: 2, totalPages: 3 }}
        initialOpenId="n-1"
        notice="Đã cập nhật"
        mutationError
        onBack={onBack}
        onRetry={onRetry}
        onPage={onPage}
        onUpdateAll={onUpdateAll}
        onMarkRead={onMarkRead}
        onUpdateSelected={onUpdateSelected}
      />,
    );

    // Detail modal auto-opened via initialOpenId & marked read
    expect(screen.getByText('Chi tiết thông báo')).toBeVisible();
    expect(onMarkRead).toHaveBeenCalledWith('n-1');
    await user.press(screen.getByRole('button', { name: 'Đóng' }));

    // Swipe-to-read PanResponder on row 1
    const unreadPan = capturedPans[0];
    expect(unreadPan?.onMoveShouldSetPanResponder?.(evt, gesture({ dx: -30, dy: 0 }))).toBe(true);
    await act(async () => {
      unreadPan?.onPanResponderMove?.(evt, gesture({ dx: -60 }));
      unreadPan?.onPanResponderRelease?.(evt, gesture({ dx: -60, vx: -0.5 }));
      unreadPan?.onPanResponderTerminate?.(evt, gesture());
    });

    // Pagination prev/next
    await user.press(screen.getByRole('button', { name: 'Trang trước' }));
    expect(onPage).toHaveBeenCalledWith(1);
    await user.press(screen.getByRole('button', { name: 'Trang sau' }));
    expect(onPage).toHaveBeenCalledWith(3);

    // Enter selection mode -> select all -> deselect all -> select 1 -> mark read
    await user.press(screen.getByTestId('notifications-select-button'));
    await user.press(screen.getByRole('button', { name: 'Chọn tất cả' }));
    await user.press(screen.getByRole('button', { name: 'Bỏ chọn tất cả' }));
    await user.press(screen.getByRole('checkbox', { name: 'Cảnh báo: Ảnh sắp hết hạn' }));
    await user.press(screen.getByRole('button', { name: 'Đánh dấu đã đọc' }));
    expect(onUpdateSelected).toHaveBeenCalledWith(['n-1'], false);

    // Re-enter selection mode -> select 1 -> delete selected -> confirm
    await user.press(screen.getByTestId('notifications-select-button'));
    await user.press(screen.getByRole('checkbox', { name: 'Tài khoản: Bảo mật tài khoản' }));
    await user.press(screen.getByRole('button', { name: 'Xóa (1)' }));
    await user.press(screen.getByRole('button', { name: 'Xác nhận xóa' }));
    expect(onUpdateSelected).toHaveBeenCalledWith(['n-2'], true);

    // Delete all confirm dialog -> cancel then confirm
    await user.press(screen.getByRole('button', { name: 'Xóa tất cả thông báo' }));
    await user.press(screen.getByRole('button', { name: 'Hủy' }));
    await user.press(screen.getByRole('button', { name: 'Xóa tất cả thông báo' }));
    await user.press(screen.getByRole('button', { name: 'Xác nhận xóa' }));
    expect(onUpdateAll).toHaveBeenCalledWith(true);

    // Error & empty states
    await view.rerender(
      <NotificationsScreen
        state={{ kind: 'error', error: 'network' }}
        onRetry={onRetry}
        onPage={onPage}
        onUpdateAll={onUpdateAll}
      />,
    );
    await user.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    await view.unmount();
    panSpy.mockRestore();
  });
});
