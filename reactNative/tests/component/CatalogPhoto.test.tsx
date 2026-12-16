import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { CatalogPhoto } from '@/features/catalog/CatalogPhoto';

const apiOrigin = 'https://api.example.test';

describe('catalog API photos', () => {
  const originalOrigin = process.env.EXPO_PUBLIC_API_URL;
  beforeEach(() => { process.env.EXPO_PUBLIC_API_URL = apiOrigin; });
  afterAll(() => {
    if (originalOrigin === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = originalOrigin;
  });

  it.each(['plants', 'diseases', 'medicines'] as const)('loads the versioned %s image from the API', async (category) => {
    const imageUrl = `/api/catalog/${category}/photo/image?v=photo.jpg`;
    await render(<CatalogPhoto category={category} id="photo" title="Chi tiết" imageUrl={imageUrl} />);
    const photo = screen.getByLabelText('Ảnh Chi tiết');
    const style = StyleSheet.flatten(photo.props.style);
    expect(photo.props.source).toEqual({ uri: apiOrigin + imageUrl });
    expect(photo.props.resizeMode).toBe(category === 'plants' ? 'cover' : 'contain');
    expect(style.width).toBe('100%');
    expect(style.height).toBeGreaterThan(0);
  });

  it('shows the missing state after an error and loads a new version', async () => {
    const imageUrl = '/api/catalog/diseases/photo/image?v=old.jpg';
    const view = await render(<CatalogPhoto category="diseases" id="photo" title="Chi tiết" imageUrl={imageUrl} />);
    await fireEvent(screen.getByLabelText('Ảnh Chi tiết'), 'error');
    expect(screen.getByText('Ảnh chưa có hoặc không thể tải.')).toBeVisible();
    const updatedUrl = '/api/catalog/diseases/photo/image?v=new.jpg';
    await view.rerender(<CatalogPhoto category="diseases" id="photo" title="Chi tiết" imageUrl={updatedUrl} />);
    expect(screen.getByLabelText('Ảnh Chi tiết').props.source).toEqual({ uri: apiOrigin + updatedUrl });
  });

  it.each([undefined, 'https://other.example.test/external.jpg'])('shows the missing state for %s', async (imageUrl) => {
    await render(<CatalogPhoto category="medicines" id="photo" title="Thuốc" imageUrl={imageUrl} />);
    expect(screen.queryByLabelText('Ảnh Thuốc')).toBeNull();
    expect(screen.getByText('Chưa có ảnh bao bì.')).toBeVisible();
  });
});
