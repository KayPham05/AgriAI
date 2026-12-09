import { render, screen, userEvent } from '@testing-library/react-native';

import { ShellTabBar, type ShellTabBarProps } from '@/components/ui/ShellTabBar';

function buildProps(activeIndex = 0, useExpoRouter58 = false) {
  const routes = [
    { key: 'home-key', name: 'home', params: undefined },
    { key: 'catalog-key', name: 'catalog', params: undefined },
    { key: 'diagnosis-key', name: 'diagnosis', params: undefined },
    { key: 'history-key', name: 'history', params: undefined },
    { key: 'account-key', name: 'account', params: undefined },
  ];
  const titles = ['Trang chủ', 'Tra cứu', 'Chẩn đoán', 'Lịch sử', 'Tài khoản'];
  const descriptors = Object.fromEntries(
    routes.map((route, i) => [route.key, { options: { title: titles[i] } }]),
  );
  const navigate = jest.fn();
  const navigateToTab = jest.fn();
  const emit = jest.fn(() => ({ defaultPrevented: false }));

  const props = (
    useExpoRouter58
      ? {
          state: { index: activeIndex, routes },
          descriptors,
          emitter: { emit },
          navigateToTab,
        }
      : {
          state: { index: activeIndex, routes },
          descriptors,
          navigation: { navigate, emit },
        }
  ) as unknown as ShellTabBarProps;

  return { props, navigate, navigateToTab, emit };
}

describe('ShellTabBar', () => {
  it('renders five labeled tabs with accessible names and navigates on press', async () => {
    const { props, navigate, emit } = buildProps(0);
    await render(<ShellTabBar {...props} />);

    expect(screen.getByRole('tab', { name: 'Trang chủ', selected: true })).toBeVisible();
    expect(screen.getByText('Trang chủ')).toBeVisible();
    for (const label of ['Tra cứu', 'Chẩn đoán', 'Lịch sử', 'Tài khoản']) {
      expect(screen.getByRole('tab', { name: label, selected: false })).toBeVisible();
      expect(screen.getByText(label)).toBeVisible();
    }

    const user = userEvent.setup();
    await user.press(screen.getByRole('tab', { name: 'Trang chủ' }));
    expect(navigate).not.toHaveBeenCalled();

    await user.press(screen.getByRole('tab', { name: 'Tra cứu' }));
    expect(emit).toHaveBeenCalledWith(expect.objectContaining({ type: 'tabPress', target: 'catalog-key' }));
    expect(navigate).toHaveBeenCalledWith('catalog', undefined);
  });

  it('supports Expo Router 58 emitter and navigateToTab props across all tabs', async () => {
    const { props, navigateToTab, emit } = buildProps(2, true);
    await render(<ShellTabBar {...props} />);

    expect(screen.getByRole('tab', { name: 'Chẩn đoán', selected: true })).toBeVisible();

    const user = userEvent.setup();
    await user.press(screen.getByRole('tab', { name: 'Lịch sử' }));
    expect(emit).toHaveBeenCalledWith(expect.objectContaining({ type: 'tabPress', target: 'history-key' }));
    expect(navigateToTab).toHaveBeenCalledWith('history-key');
  });
});
