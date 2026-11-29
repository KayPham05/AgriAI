import { render, screen, userEvent } from '@testing-library/react-native';
import { router } from 'expo-router';

import CatalogRoute from '@/app/(tabs)/catalog';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

describe('S26 public catalog entry points', () => {
  it.each([
    [/^Cây trồng\./, '/catalog/plants'],
    [/^Bệnh và tình trạng\./, '/catalog/diseases'],
    [/^Thuốc\./, '/catalog/medicines'],
    [/^Tài liệu\./, '/catalog/documents'],
  ])('opens the correct public list for %s without an auth gate', async (label, pathname) => {
    await render(<CatalogRoute />);
    const entry = screen.getByRole('button', { name: label });
    expect(entry).toBeEnabled();
    await userEvent.setup().press(entry);
    expect(router.push).toHaveBeenCalledWith(pathname);
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});
