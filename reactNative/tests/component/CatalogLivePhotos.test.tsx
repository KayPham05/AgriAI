import { render, screen } from '@testing-library/react-native';

import { CatalogDetail } from '@/features/catalog/CatalogDetail';
import { CatalogList } from '@/features/catalog/CatalogList';

jest.mock('expo-router', () => ({ router: { canGoBack: jest.fn(), back: jest.fn(), replace: jest.fn(), push: jest.fn() } }));

const origin = 'https://api.example.test';
const plantId = '035aaa94-7a78-4c59-a2e0-1517067333b4';
const diseaseId = '448a4b34-d509-4770-9670-609b04aecd70';
const medicineId = '6335193f-ea74-493c-bbd0-5701c9db97df';
const plant = { id: plantId, name: 'Ca_chua', vietnameseName: 'Cà chua',
  imageUrl: `/api/catalog/plants/${plantId}/image?v=tomato-plant.jpg` };
const disease = { id: diseaseId, name: 'Cháy lá sớm',
  imageUrl: `/api/catalog/diseases/${diseaseId}/image?v=tomato-early-blight.jpg` };
const medicine = { id: medicineId, productName: 'Amistar 250 SC',
  imageUrl: `/api/catalog/medicines/${medicineId}/image?v=packaging.jpg` };
const pair = { id: '15c2cad4-813b-4065-8fd4-359b1799a992', plantId, diseaseId, plantName: 'Cà chua', diseaseName: 'Cháy lá sớm' };
const page = (items: unknown[]) => ({ items, pageNumber: 1, pageSize: 20, totalCount: items.length });

describe('live catalog image wiring', () => {
  const originalOrigin = process.env.EXPO_PUBLIC_API_URL;
  beforeEach(() => {
    process.env.EXPO_PUBLIC_API_URL = origin;
    const responses: Record<string, unknown> = {
      [`/api/plants/${plantId}`]: plant,
      '/api/diseases': [disease],
      '/api/plant-diseases': page([pair]),
      '/api/medicines': page([medicine]),
      [`/api/medicines/${medicineId}`]: medicine,
    };
    jest.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      const response = responses[new URL(String(input)).pathname];
      return new Response(JSON.stringify(response ?? null), { status: response ? 200 : 404 });
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    if (originalOrigin === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = originalOrigin;
  });

  it('shows both the plant photo and its related disease thumbnail from the public catalog', async () => {
    await render(<CatalogDetail category="plants" id={plantId} />);
    expect(await screen.findByLabelText('Ảnh Cà chua')).toHaveProp('source', { uri: origin + plant.imageUrl });
    expect(await screen.findByLabelText('Ảnh Cháy lá sớm')).toHaveProp('source', { uri: origin + disease.imageUrl });
  });

  it('passes the same medicine image to the list and detail views', async () => {
    const view = await render(<CatalogList category="medicines" />);
    expect(await screen.findByLabelText('Ảnh Amistar 250 SC')).toHaveProp('source', { uri: origin + medicine.imageUrl });
    await view.rerender(<CatalogDetail category="medicines" id={medicineId} />);
    expect(await screen.findByLabelText('Ảnh Amistar 250 SC')).toHaveProp('source', { uri: origin + medicine.imageUrl });
  });
});
