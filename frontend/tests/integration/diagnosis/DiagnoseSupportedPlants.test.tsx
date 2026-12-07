import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { DiagnoseRoute } from '@/features/diagnosis/DiagnoseRoute';
import {
  AgriculturalProfileContext,
  AuthContext,
  HistoryContext,
} from '@/providers/AppContexts';
import type { PlantDto } from '@/services/catalogApi';
import { createPrediction, PredictionApiError } from '@/services/predictionApi';

vi.mock('@/services/predictionApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/services/predictionApi')>();
  return { ...actual, createPrediction: vi.fn() };
});

const catalog: PlantDto[] = [
  ['tomato', 'Ca_chua', 'Cà chua'],
  ['coffee', 'Ca_phe', 'Cà phê'],
  ['rice', 'Lua', 'Lúa'],
].map(([id, name, vietnameseName]) => ({
  id,
  name,
  vietnameseName,
  scientificName: null,
  description: null,
  isActive: true,
  createdAt: '2026-12-05T00:00:00Z',
}));

function GuestDiagnosis() {
  return (
    <AuthContext
      value={{
        session: null,
        profile: {
          name: 'Khách',
          email: '',
          avatarUrl: '',
          role: 'User',
          location: '',
          joinedDate: '',
        },
        openAuthentication: vi.fn(),
        logout: vi.fn(),
        updateProfile: vi.fn(),
        updateAccount: vi.fn(),
      }}
    >
      <HistoryContext
        value={{
          history: [],
          addPrediction: vi.fn(),
          deleteHistoryItem: vi.fn(),
          viewHistoryItem: vi.fn(),
        }}
      >
        <AgriculturalProfileContext
          value={{
            profiles: [],
            isLoading: false,
            error: null,
            createProfile: vi.fn(),
            updateProfile: vi.fn(),
            deleteProfile: vi.fn(),
          }}
        >
          <DiagnoseRoute />
        </AgriculturalProfileContext>
      </HistoryContext>
    </AuthContext>
  );
}

it('opens the diagnosis support dialog with only tomato after loading a multi-plant catalog', async () => {
  sessionStorage.clear();
  const fetchCatalog = vi.fn().mockResolvedValue(new Response(JSON.stringify(catalog)));
  vi.stubGlobal('fetch', fetchCatalog);
  vi.stubGlobal(
    'Image',
    class {
      onload: (() => void) | null = null;
      naturalWidth = 1200;
      naturalHeight = 800;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    },
  );
  vi.mocked(createPrediction).mockRejectedValue(
    new PredictionApiError('Only tomato leaves are supported.', 'UNSUPPORTED_SPECIES'),
  );
  const user = userEvent.setup();
  render(<GuestDiagnosis />);
  await waitFor(() =>
    expect(fetchCatalog).toHaveBeenCalledWith(
      '/api/plants',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    ),
  );
  await user.upload(
    screen.getByLabelText('Chọn ảnh lá cây'),
    new File(['leaf'], 'leaf.jpg', { type: 'image/jpeg' }),
  );
  await screen.findByRole('img', { name: 'Ảnh xem trước: leaf.jpg' });
  await user.click(screen.getByRole('button', { name: 'Phân tích ngay' }));
  await user.click(await screen.findByRole('button', { name: 'Xem danh sách cây hỗ trợ' }));

  const dialog = await screen.findByRole('dialog', { name: 'Cây trồng đang được hỗ trợ' });
  const plants = within(dialog).getAllByRole('listitem');
  expect(plants).toHaveLength(1);
  expect(plants[0]).toHaveTextContent('Cà chua');
  expect(within(dialog).queryByText('Cà phê')).not.toBeInTheDocument();
  expect(within(dialog).queryByText('Lúa')).not.toBeInTheDocument();
});
