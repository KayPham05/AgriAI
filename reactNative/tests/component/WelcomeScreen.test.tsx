import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';

import { WelcomeScreen } from '@/features/onboarding/screens/WelcomeScreen';

describe('S02 welcome', () => {
  it('replaces the Account shortcut with a single Login action', async () => {
    const onNavigate=jest.fn();
    await render(<WelcomeScreen onNavigate={onNavigate} availableIntents={['login','account']} />);
    expect(screen.queryByRole('button', { name: 'Tài khoản' })).toBeNull();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(onNavigate).toHaveBeenCalledWith('login');
  });
  it.each([
    ['Đăng nhập', 'login'],
    ['Tra cứu', 'catalog'],
    ['Dùng thử quét AI', 'guest-diagnosis'],
  ])('hands %s to the navigation boundary with the right intent', async (label, intent) => {
    const onNavigate = jest.fn();
    await render(<WelcomeScreen onNavigate={onNavigate} />);

    await userEvent.setup().press(screen.getByRole('button', { name: label }));

    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenCalledWith(intent);
  });

  it('does not offer a dead route before navigation foundations are supplied', async () => {
    await render(<WelcomeScreen />);

    for (const label of ['Đăng nhập', 'Tra cứu', 'Dùng thử quét AI']) {
      expect(screen.getByRole('button', { name: label })).toBeDisabled();
    }
  });

  it('enables only Sign In when it is the only installed destination', async () => {
    const onNavigate = jest.fn();
    await render(<WelcomeScreen onNavigate={onNavigate} availableIntents={['login']} />);
    expect(screen.getByRole('button', { name: 'Tra cứu' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Dùng thử quét AI' })).toBeDisabled();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(onNavigate).toHaveBeenCalledWith('login');
  });

  it('keeps the introduction and actions usable when the map image fails', async () => {
    const onNavigate = jest.fn();
    await render(<WelcomeScreen onNavigate={onNavigate} />);

    await fireEvent(screen.getByLabelText('Sơ đồ Việt Nam với Hoàng Sa, Trường Sa và Côn Đảo'), 'error');

    expect(screen.queryByLabelText('Sơ đồ Việt Nam với Hoàng Sa, Trường Sa và Côn Đảo')).toBeNull();
    expect(screen.getByRole('button', { name: 'Xem danh sách vùng trồng' })).toBeVisible();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Tra cứu' }));
    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenCalledWith('catalog');
  });

  it('opens and hands off navigation without starting a network request', async () => {
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected API call'));
    try {
      await render(<WelcomeScreen onNavigate={jest.fn()} />);
      await userEvent.setup().press(screen.getByRole('button', { name: 'Đăng nhập' }));
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
