import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { CatalogPhoto } from '@/features/catalog/CatalogPhoto';
import { diseaseReferencePhoto, plantReferencePhoto, LEAF_PHOTO_NOTE } from '@/features/catalog/catalogPhotos';

describe('catalog backend and web-reference photo selection', () => {
  it.each(['plants', 'diseases'] as const)('bounds the %s detail photo independently of the source image dimensions', async (category) => {
    await render(<CatalogPhoto category={category} id="photo" title="Chi tiết" imageUrl={`/api/catalog/${category}/photo/image`} />);
    const photo = screen.getByLabelText('Ảnh Chi tiết');
    const style = StyleSheet.flatten(photo.props.style);
    expect(photo.props.resizeMode).toBe('contain');
    expect(style.width).toBe('100%');
    expect(typeof style.height).toBe('number');
    expect(style.height).toBeGreaterThan(0);
    expect(style.height).toBeLessThanOrEqual(240);
  });
  const originalOrigin = process.env.EXPO_PUBLIC_API_URL;
  beforeEach(() => { process.env.EXPO_PUBLIC_API_URL = 'https://api.example.test'; });
  afterAll(() => { if (originalOrigin === undefined) delete process.env.EXPO_PUBLIC_API_URL; else process.env.EXPO_PUBLIC_API_URL = originalOrigin; });

  it('prefers the uploaded backend image, falls back to the web photo, then handles both failing', async () => {
    const reference = plantReferencePhoto('Lúa');
    expect(reference).toBeDefined();
    await render(<CatalogPhoto category="plants" id="id" title="Lúa" imageUrl="/api/catalog/plants/id/image" reference={reference} />);
    expect(screen.getByLabelText('Ảnh Lúa').props.source).toEqual({ uri: 'https://api.example.test/api/catalog/plants/id/image' });
    await fireEvent(screen.getByLabelText('Ảnh Lúa'), 'error');
    expect(screen.getByLabelText('Ảnh Lúa').props.source).toEqual(reference?.source);
    await fireEvent(screen.getByLabelText('Ảnh Lúa'), 'error');
    expect(screen.getByText('Ảnh chưa có hoặc không thể tải.')).toBeVisible();
  });

  it('shows the correct bundled leaf and its web illustration note without requiring a backend image', async () => {
    const reference = diseaseReferencePhoto('d', [{ id: 'p', plantId: 'crop', diseaseId: 'd', plantName: 'Rice', diseaseName: 'Brown spot', className: 'Lua___Dom_nau', isActive: true }]);
    await render(<CatalogPhoto category="diseases" id="d" title="Đốm nâu" reference={reference} />);
    expect(screen.getByLabelText('Ảnh Đốm nâu').props.source).toEqual(reference?.source);
    expect(screen.getByText(LEAF_PHOTO_NOTE)).toBeVisible();
  });

  it('does not disguise an unresolved disease as a general crop photo', async () => {
    await render(<CatalogPhoto category="diseases" id="unknown" title="Không có ảnh" />);
    expect(screen.queryByLabelText('Ảnh Không có ảnh')).toBeNull();
    expect(screen.getByText('Ảnh chưa có hoặc không thể tải.')).toBeVisible();
  });
});
