import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { WelcomeScreen } from '@/features/onboarding/screens/WelcomeScreen';

describe('web-aligned mobile introduction', () => {
  it('ends the introduction at the map without the old sections', async () => {
    await render(<WelcomeScreen />);
    expect(screen.queryByRole('header', { name: /Nhìn kỹ chiếc lá/ })).toBeNull();
    for (const title of ['Dự đoán ngay', 'Từ ảnh lá đến thông tin có thể đối chiếu.', 'Chọn một ảnh lá rõ nét',
      'Phân loại bệnh lá cây', 'Đọc kết quả có ngữ cảnh', 'AI hỗ trợ quan sát. Con người đưa ra quyết định.',
      'Bắt đầu với một chiếc lá rõ nét.']) {
      expect(screen.queryByRole('header', { name: title })).toBeNull();
    }
    expect(screen.getByLabelText('Sơ đồ Việt Nam với Hoàng Sa, Trường Sa và Côn Đảo')).toBeVisible();
    expect(screen.queryByText('AgriAI · Vì cây trồng Việt')).toBeNull();
  });

  it('opens the same regional crop context as the web and closes it without an API request', async () => {
    const request = jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected network'));
    try {
      await render(<WelcomeScreen />);
      const user = userEvent.setup();
      await user.press(screen.getByRole('button', { name: 'Vùng Lâm Đồng' }));
      await user.press(screen.getByRole('button', { name: 'Đắk Lắk' }));
      expect(screen.getByText('Đắk Lắk là vùng trồng cà phê trọng điểm của Tây Nguyên.')).toBeVisible();
      expect(screen.getByRole('link', { name: 'Nguồn: baochinhphu.vn' })).toBeVisible();
      await userEvent.setup().press(screen.getByRole('button', { name: 'Đắk Lắk' }));
      expect(screen.queryByText('Đắk Lắk là vùng trồng cà phê trọng điểm của Tây Nguyên.')).toBeNull();
      expect(request).not.toHaveBeenCalled();
    } finally { request.mockRestore(); }
  });

  it('keeps regional content accessible when the map image fails and handles a failed source handoff', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('No browser'));
    try {
      await render(<WelcomeScreen />);
      await fireEvent(screen.getByLabelText('Sơ đồ Việt Nam với Hoàng Sa, Trường Sa và Côn Đảo'), 'error');
      await userEvent.setup().press(screen.getByRole('button', { name: 'Xem danh sách vùng trồng' }));
      await userEvent.setup().press(screen.getByRole('button', { name: 'Đắk Lắk' }));
      await userEvent.setup().press(screen.getByRole('link', { name: 'Nguồn: baochinhphu.vn' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(/Không thể mở nguồn/);
      expect(screen.getByText('Đắk Lắk là vùng trồng cà phê trọng điểm của Tây Nguyên.')).toBeVisible();
    } finally { open.mockRestore(); }
  });
});
