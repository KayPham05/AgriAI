import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { NotificationsModal } from '@/components/modals/NotificationsModal';
import type { NotificationItem } from '@/types';

const sampleNotifications: NotificationItem[] = [
  {
    id: 'n-1',
    title: 'Cảnh báo bệnh mới',
    description: 'Phát hiện cháy lá sớm trên vườn cà chua.',
    timestamp: '10 phút trước',
    read: false,
    type: 'warning',
  },
  {
    id: 'n-2',
    title: 'Cập nhật hồ sơ thành công',
    description: 'Hồ sơ canh tác đã được lưu.',
    timestamp: '1 giờ trước',
    read: true,
    type: 'success',
  },
];

describe('NotificationsModal', () => {
  it('renders empty, loading, and error states with retry action', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const { rerender } = render(
      <NotificationsModal
        isOpen={true}
        onClose={vi.fn()}
        notifications={[]}
        onUpdate={vi.fn().mockResolvedValue(true)}
        loading={false}
      />,
    );

    expect(screen.getByText('Bạn chưa có thông báo nào.')).toBeInTheDocument();
    expect(screen.getByText('0 chưa đọc trên trang này')).toBeInTheDocument();

    rerender(
      <NotificationsModal
        isOpen={true}
        onClose={vi.fn()}
        notifications={[]}
        onUpdate={vi.fn().mockResolvedValue(true)}
        loading={true}
        error="Không thể tải thông báo"
        onRetry={onRetry}
      />,
    );

    expect(screen.getByText('Đang tải thông báo…')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Không thể tải thông báo');
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('opens detail view, marks unread item read, and returns to list', async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn().mockResolvedValue(true);

    render(
      <NotificationsModal
        isOpen={true}
        onClose={vi.fn()}
        notifications={sampleNotifications}
        onUpdate={onUpdate}
      />,
    );

    expect(screen.getByText('1 chưa đọc trên trang này')).toBeInTheDocument();
    expect(screen.getByText('Chưa đọc')).toBeInTheDocument();

    // Open unread item -> marks read
    await user.click(screen.getByRole('button', { name: /Cảnh báo bệnh mới/ }));
    expect(screen.getByText('Chi tiết thông báo')).toBeInTheDocument();
    expect(screen.getByText('10 phút trước')).toBeInTheDocument();
    expect(onUpdate).toHaveBeenCalledWith(false, ['n-1']);

    // Return to list and open already-read item -> does NOT call onUpdate again
    await user.click(screen.getByRole('button', { name: /Quay lại danh sách/ }));
    await user.click(screen.getByRole('button', { name: /Cập nhật hồ sơ thành công/ }));
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });

  it('supports selection mode, select all/none, mark selected read, and delete selected/all confirmations', async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn().mockResolvedValue(true);

    render(
      <NotificationsModal
        isOpen={true}
        onClose={vi.fn()}
        notifications={sampleNotifications}
        onUpdate={onUpdate}
      />,
    );

    // Enter selection mode
    await user.click(screen.getByRole('button', { name: /Chọn thông báo/ }));
    expect(screen.getByRole('status')).toHaveTextContent('Đã chọn 0');

    // Toggle individual item via button click and checkbox
    await user.click(screen.getByRole('button', { name: /Cảnh báo bệnh mới/ }));
    expect(screen.getByRole('status')).toHaveTextContent('Đã chọn 1');
    await user.click(screen.getByRole('checkbox', { name: 'Chọn Cảnh báo bệnh mới' }));
    expect(screen.getByRole('status')).toHaveTextContent('Đã chọn 0');

    // Select all and deselect all
    await user.click(screen.getByRole('button', { name: 'Chọn tất cả' }));
    expect(screen.getByRole('status')).toHaveTextContent('Đã chọn 2');
    await user.click(screen.getByRole('button', { name: 'Bỏ chọn tất cả' }));
    expect(screen.getByRole('status')).toHaveTextContent('Đã chọn 0');

    // Select all -> mark selected unread as read
    await user.click(screen.getByRole('button', { name: 'Chọn tất cả' }));
    await user.click(screen.getByRole('button', { name: /Đánh dấu đã đọc/ }));
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(false, ['n-1']));

    // Re-enter selection -> delete selected -> cancel -> confirm
    await user.click(screen.getByRole('button', { name: /Chọn thông báo/ }));
    await user.click(screen.getByRole('button', { name: 'Chọn tất cả' }));
    await user.click(screen.getByRole('button', { name: /Xóa \(2\)/ }));
    expect(screen.getByText('Xóa 2 thông báo đã chọn?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Giữ thông báo' }));
    expect(screen.queryByText('Xóa 2 thông báo đã chọn?')).not.toBeInTheDocument();

    // Confirm delete selected
    await user.click(screen.getByRole('button', { name: /Xóa \(2\)/ }));
    await user.click(screen.getByRole('button', { name: 'Xác nhận xóa' }));
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(true, ['n-1', 'n-2']));

    // Exit selection via Hủy chọn & test delete all + read all
    await user.click(screen.getByRole('button', { name: /Chọn thông báo/ }));
    await user.click(screen.getByRole('button', { name: 'Hủy chọn' }));
    await user.click(screen.getByRole('button', { name: /Đọc tất cả/ }));
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(false, undefined));

    await user.click(screen.getByRole('button', { name: /Xóa tất cả/ }));
    expect(screen.getByText('Xóa tất cả thông báo?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Xác nhận xóa' }));
    await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(true, undefined));
  });

  it('handles swipe-to-read touch gestures, pagination, and close callback', async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn().mockResolvedValue(false);
    const onPageChange = vi.fn();
    const onClose = vi.fn();

    render(
      <NotificationsModal
        isOpen={true}
        onClose={onClose}
        notifications={sampleNotifications}
        onUpdate={onUpdate}
        page={2}
        totalPages={3}
        onPageChange={onPageChange}
      />,
    );

    // Pagination buttons
    expect(screen.getByText('2 / 3')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Trang trước' }));
    expect(onPageChange).toHaveBeenCalledWith(1);
    await user.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(onPageChange).toHaveBeenCalledWith(3);

    // Swipe gesture on unread notification marks read
    const unreadBtn = screen.getByRole('button', { name: /Cảnh báo bệnh mới/ });
    const startTouch = { clientX: 100, clientY: 10 };
    fireEvent.touchStart(unreadBtn, { touches: [startTouch], changedTouches: [startTouch] });
    fireEvent.touchEnd(unreadBtn, { changedTouches: [{ clientX: 180, clientY: 15 }] });
    expect(onUpdate).toHaveBeenCalledWith(false, ['n-1']);

    // Vertical scroll or cancelled touch does not trigger swipe
    fireEvent.touchStart(unreadBtn, { touches: [startTouch], changedTouches: [startTouch] });
    fireEvent.touchCancel(unreadBtn);
    fireEvent.touchEnd(unreadBtn, { changedTouches: [{ clientX: 180, clientY: 15 }] });
    expect(onUpdate).toHaveBeenCalledTimes(1);

    fireEvent.touchStart(unreadBtn, { touches: [startTouch], changedTouches: [startTouch] });
    fireEvent.touchEnd(unreadBtn, { changedTouches: [{ clientX: 120, clientY: 100 }] });
    expect(onUpdate).toHaveBeenCalledTimes(1);

    // Close via Escape
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });
});
