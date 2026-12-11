import { render, screen, userEvent } from '@testing-library/react-native';

import { WelcomeScreen, type WelcomeIntent } from '@/features/onboarding/screens/WelcomeScreen';

describe('tomato-only mobile introduction', () => {
  it('shows the Tomato Glass landing hero without the old multi-crop sections', async () => {
    await render(<WelcomeScreen />);
    expect(screen.queryByRole('header', { name: /Nhìn kỹ chiếc lá/ })).toBeNull();
    for (const title of [
      'Dự đoán ngay',
      'Từ ảnh lá đến thông tin có thể đối chiếu.',
      'Chọn một ảnh lá rõ nét',
      'Phân loại bệnh lá cây',
      'Đọc kết quả có ngữ cảnh',
      'AI hỗ trợ quan sát. Con người đưa ra quyết định.',
      'Bắt đầu với một chiếc lá rõ nét.',
    ]) {
      expect(screen.queryByRole('header', { name: title })).toBeNull();
    }
    expect(screen.getByTestId('welcome-tomato-photo')).toBeVisible();
    expect(screen.getByRole('header', { name: 'Lá cà chua có\ndấu hiệu gì?' })).toBeVisible();
    expect(screen.queryByText('AgriAI · Vì cây trồng Việt')).toBeNull();
  });

  it('routes primary and header intents without making network requests', async () => {
    const request = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected network'));
    const intents: WelcomeIntent[] = [];
    try {
      await render(<WelcomeScreen onNavigate={(intent) => intents.push(intent)} />);
      const user = userEvent.setup();
      await user.press(screen.getByRole('button', { name: 'Dùng thử quét AI' }));
      await user.press(screen.getByRole('button', { name: 'Tra cứu' }));
      await user.press(screen.getByRole('button', { name: 'Đăng nhập' }));
      await user.press(screen.getByRole('button', { name: 'Cài đặt' }));
      expect(intents).toEqual(['guest-diagnosis', 'catalog', 'login', 'settings']);
      expect(request).not.toHaveBeenCalled();
    } finally {
      request.mockRestore();
    }
  });

  it('disables unavailable intents cleanly when filtered by availableIntents', async () => {
    const onNavigate = jest.fn();
    await render(<WelcomeScreen onNavigate={onNavigate} availableIntents={['guest-diagnosis']} />);
    expect(screen.getByRole('button', { name: 'Dùng thử quét AI' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Tra cứu' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Đăng nhập' })).toBeDisabled();
  });
});
