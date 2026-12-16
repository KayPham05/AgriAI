import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Navbar } from '@/components/layout/Navbar';
import { NotificationShortcut } from '@/components/layout/NotificationShortcut';
import type { NotificationItem } from '@/types';
import { getAppRoute } from '@/lib/appRoutes';

const profile = {
  name: 'Nguyễn Văn An',
  email: 'an@example.com',
  avatarUrl: '',
  role: 'Thành viên AgriAI',
  location: '',
  joinedDate: '07/10/2026',
};

describe('Navbar', () => {
  it('keeps guest catalog navigation separate from account destinations on desktop and mobile', async () => {
    render(
      <Navbar
        currentTab="plants"
        unreadNotificationsCount={3}
        onOpenNotifications={vi.fn()}
        userProfile={profile}
        isAuthenticated={false}
        onOpenLogin={vi.fn()}
      />,
    );
    expect(screen.getByRole('link', { name: 'Tomari, về trang chủ' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('link', { name: 'Mẫu đã lưu' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Hồ sơ nông nghiệp' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Thông báo/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cây trồng' })).toHaveAttribute('href', '/plants');
    expect(screen.getByRole('link', { name: 'Kiểm tra lá' })).toHaveAttribute('href', '/diagnose');
    await userEvent.click(screen.getByRole('button', { name: 'Mở menu' }));
    const menu = within(screen.getByRole('dialog'));
    expect(menu.getByRole('link', { name: 'Kiểm tra lá' })).toHaveAttribute('href', '/diagnose');
    expect(menu.queryByRole('link', { name: 'Mẫu đã lưu' })).not.toBeInTheDocument();
    expect(menu.queryByRole('link', { name: 'Hồ sơ nông nghiệp' })).not.toBeInTheDocument();
    expect(menu.queryByRole('button', { name: /Thông báo/ })).not.toBeInTheDocument();
    expect(menu.getByRole('button', { name: 'Đăng nhập hoặc đăng ký' })).toBeVisible();
  });
  it('exposes app destinations as real links that can open in another tab', () => {
    render(
      <Navbar
        currentTab="home"
        unreadNotificationsCount={0}
        onOpenNotifications={vi.fn()}
        userProfile={profile}
        isAuthenticated
        onOpenLogin={vi.fn()}
      />,
    );
    const navigation = within(screen.getByRole('navigation', { name: 'Điều hướng chính' }));
    const logo = new URL(
      screen.getByRole('img', { name: 'Logo Tomari' }).getAttribute('src') ?? '',
      window.location.href,
    );
    expect(logo.searchParams.get('url') ?? logo.pathname).toBe('/images/tomari-mark.png');
    expect(navigation.getByRole('link', { name: 'Cây trồng' })).toHaveAttribute('href', '/plants');
    expect(navigation.getByRole('link', { name: 'Hồ sơ nông nghiệp' })).toHaveAttribute(
      'href',
      '/agricultural-profiles',
    );
    expect(navigation.getByRole('link', { name: 'Trang chủ' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
  it('links to medicines on both menus while viewing a medicine detail', async () => {
    const route = getAppRoute('/medicines/abc');
    expect(route.detailId).toBe('abc');
    render(
      <Navbar
        currentTab={route.tab}
        unreadNotificationsCount={0}
        onOpenNotifications={vi.fn()}
        userProfile={profile}
        isAuthenticated
        onOpenLogin={vi.fn()}
      />,
    );
    const link = screen.getByRole('link', { name: 'Thuốc' });
    expect(link).toHaveAttribute('href', '/medicines');
    expect(link).toHaveAttribute('aria-current', 'page');
    await userEvent.click(screen.getByRole('button', { name: 'Mở menu' }));
    const menu = within(screen.getByRole('dialog'));
    expect(menu.getByRole('link', { name: 'Thuốc' })).toHaveAttribute('href', '/medicines');
  });

  it('announces the actual unread count and opens notifications', async () => {
    const onOpenNotifications = vi.fn();
    render(
      <Navbar
        currentTab="home"
        unreadNotificationsCount={3}
        onOpenNotifications={onOpenNotifications}
        userProfile={profile}
        isAuthenticated
        onOpenLogin={vi.fn()}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Thông báo, 3 chưa đọc' }));
    expect(onOpenNotifications).toHaveBeenCalledOnce();
  });

  it('reads a notification in the desktop shortcut and opens management', async () => {
    const openNotifications = vi.fn();
    const onFallback = vi.fn();

    function NavbarWithShortcut() {
      const [notifications, setNotifications] = useState<NotificationItem[]>([
        {
          id: 'first',
          title: 'Kiểm tra lá',
          description: 'Kết quả kiểm tra đã sẵn sàng.',
          timestamp: 'Hôm nay',
          type: 'success',
          read: false,
        },
        {
          id: 'second',
          title: 'Cập nhật hồ sơ',
          description: 'Hồ sơ của bạn đã thay đổi.',
          timestamp: 'Hôm nay',
          type: 'success',
          read: false,
        },
      ]);
      return (
        <Navbar
          currentTab="home"
          unreadNotificationsCount={2}
          onOpenNotifications={onFallback}
          notificationShortcut={
            <NotificationShortcut
              feedback={{
                notifications,
                openNotifications,
                markNotificationRead: async (id) => {
                  setNotifications((current) =>
                    current.map((item) => (item.id === id ? { ...item, read: true } : item)),
                  );
                  return true;
                },
              }}
            />
          }
          userProfile={profile}
          isAuthenticated
          onOpenLogin={vi.fn()}
        />
      );
    }

    const user = userEvent.setup();
    render(<NavbarWithShortcut />);
    await user.click(screen.getByRole('button', { name: 'Thông báo, 2 chưa đọc' }));
    const preview = within(screen.getByRole('dialog', { name: 'Thông báo xem nhanh' }));
    await user.click(preview.getByRole('button', { name: /Kiểm tra lá/ }));
    expect(preview.getByRole('heading', { name: 'Chi tiết thông báo' })).toBeVisible();
    expect(preview.getByText('Kết quả kiểm tra đã sẵn sàng.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Thông báo, 1 chưa đọc' })).toBeVisible();
    await user.click(preview.getByRole('button', { name: 'Quay lại' }));
    expect(preview.queryByRole('button', { name: /Kiểm tra lá/ })).not.toBeInTheDocument();
    expect(preview.getByRole('button', { name: /Cập nhật hồ sơ/ })).toBeVisible();
    await user.click(preview.getByRole('button', { name: 'Quản lý thông báo' }));
    expect(openNotifications).toHaveBeenCalledOnce();
    expect(onFallback).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: 'Thông báo xem nhanh' })).not.toBeInTheDocument();
  });

  it.each([
    { path: '/plants', label: 'Cây trồng' },
    { path: '/agricultural-profiles', label: 'Hồ sơ nông nghiệp' },
  ])(
    'identifies $path in both menus and closes the mobile menu after navigation',
    async ({ path, label }) => {
      render(
        <Navbar
          currentTab={getAppRoute(path).tab}
          unreadNotificationsCount={0}
          onOpenNotifications={vi.fn()}
          userProfile={profile}
          isAuthenticated
          onOpenLogin={vi.fn()}
        />,
      );
      const navigation = within(screen.getByRole('navigation', { name: 'Điều hướng chính' }));
      expect(navigation.getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page');
      await userEvent.click(screen.getByRole('button', { name: 'Mở menu' }));
      const menu = within(screen.getByRole('dialog'));
      const destination = menu.getByRole('link', { name: label });
      expect(destination).toHaveAttribute('aria-current', 'page');
      expect(destination).toHaveAttribute('href', path);
      // jsdom cannot navigate documents; retain the real menu close interaction.
      destination.addEventListener('click', (event) => event.preventDefault(), { once: true });
      await userEvent.click(destination);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    },
  );
});
