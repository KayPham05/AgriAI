import { fireEvent, render, screen, userEvent } from '@testing-library/react-native';

import { AccountScreen } from '@/features/account/screens/AccountScreen';
import { CatalogScreen } from '@/features/catalog/screens/CatalogScreen';
import { DiagnosisScreen } from '@/features/diagnosis/screens/DiagnosisScreen';
import { HistoryScreen } from '@/features/history/screens/HistoryScreen';

describe('App shell screens', () => {
  it('shows the grouped member menu without Settings and opens the edit and Help actions', async () => {
    const onHelp = jest.fn();
    const onOpenDestination = jest.fn();
    await render(<AccountScreen guest={false} state={{
      kind: 'loaded',
      profile: { id: 'member', fullName: 'Mai Anh', email: 'mai@example.test', avatarUri: null, avatarUnavailable: false },
    }} overview={{ scans: 18, saved: 12, profiles: 2, unread: 2 }}
      onOpenDestination={onOpenDestination} onHelp={onHelp} />);
    expect(screen.queryByRole('button', { name: 'Cài đặt' })).toBeNull();
    expect(screen.getByRole('header', { name: 'Tài khoản & nông nghiệp' })).toBeVisible();
    expect(screen.getByRole('header', { name: 'Ứng dụng & hỗ trợ' })).toBeVisible();
    expect(screen.getByText('18')).toBeVisible();
    expect(screen.getByText('12')).toBeVisible();
    expect(screen.getByText('2 mới')).toBeVisible();
    const user = userEvent.setup();
    await user.press(screen.getByRole('button', { name: 'Sửa thông tin cá nhân' }));
    expect(onOpenDestination).toHaveBeenCalledWith('edit-account');
    await user.press(screen.getByRole('button', { name: 'Trợ giúp' }));
    expect(onHelp).toHaveBeenCalledTimes(1);
  });
  it('renders the four catalog categories and hands selection to the navigation boundary', async () => {
    const onSelectCategory = jest.fn();
    await render(<CatalogScreen onSelectCategory={onSelectCategory} onOpenItem={jest.fn()} />);

    expect(screen.getByRole('header', { name: 'Tra cứu' })).toBeVisible();
    await userEvent.setup().press(screen.getByRole('button', { name: /Thuốc/ }));
    expect(onSelectCategory).toHaveBeenCalledWith('medicines');
  });

  it('opens a featured crop and saved items from the catalog home', async () => {
    const onOpenItem = jest.fn();
    const onOpenSaved = jest.fn();
    await render(<CatalogScreen onSelectCategory={jest.fn()} onOpenItem={onOpenItem} savedCount={2}
      onOpenSaved={onOpenSaved} />);

    const user = userEvent.setup();
    await user.press(screen.getByRole('button', { name: 'Cà chua' }));
    expect(onOpenItem).toHaveBeenCalledWith('plants', 'tomato');
    await user.press(screen.getByRole('button', { name: 'Đã lưu 2 mục' }));
    expect(onOpenSaved).toHaveBeenCalledTimes(1);
  });

  it('searches local crop and condition names together and restores the home when cleared', async () => {
    const onOpenItem = jest.fn();
    await render(<CatalogScreen onSelectCategory={jest.fn()} onOpenItem={onOpenItem} />);

    await fireEvent.changeText(screen.getByLabelText('Tìm cây trồng, sâu bệnh'), 'ca chua');
    expect(await screen.findByRole('header', { name: 'Cây trồng' })).toBeVisible();
    expect(screen.getByRole('header', { name: 'Bệnh và tình trạng' })).toBeVisible();
    await userEvent.setup().press(screen.getByRole('button', { name: /^Cà chua\./ }));
    expect(onOpenItem).toHaveBeenCalledWith('plants', 'tomato');

    await fireEvent.changeText(screen.getByLabelText('Tìm cây trồng, sâu bệnh'), 'khong-co-ket-qua-999');
    expect(await screen.findByText('Không có kết quả phù hợp')).toBeVisible();
    await userEvent.setup().press(screen.getByRole('button', { name: 'Xóa tìm kiếm' }));
    expect(await screen.findByRole('button', { name: /Thuốc tham khảo/ })).toBeVisible();
  });

  it('disables diagnosis actions until camera/library handlers are supplied', async () => {
    await render(<DiagnosisScreen />);

    expect(screen.getByRole('header', { name: 'Chẩn đoán' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Chụp ảnh' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Chọn thư viện' })).toBeDisabled();
  });

  it('prompts guest users to sign in on History and shows an empty state when authenticated', async () => {
    const onLogin = jest.fn();
    const view = await render(<HistoryScreen onLogin={onLogin} />);

    await userEvent.setup().press(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(onLogin).toHaveBeenCalledTimes(1);

    await view.rerender(<HistoryScreen isAuthenticated />);
    expect(screen.getByRole('header', { name: 'Chưa có lịch sử chẩn đoán' })).toBeVisible();
  });

  it('renders Account guest actions without exposing the member menu', async () => {
    const onLogin = jest.fn();
    await render(<AccountScreen onLogin={onLogin} />);

    await userEvent.setup().press(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(onLogin).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Đăng ký' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /Cài đặt/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Trợ giúp/ })).toBeNull();
  });
});
