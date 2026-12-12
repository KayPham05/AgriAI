import { useState } from 'react';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { DiagnoseRoute } from '@/features/diagnosis/DiagnoseRoute';
import { HistoryRoute } from '@/features/history/HistoryRoute';
import { AppProvider } from '@/providers/AppProvider';
import { useHistory, useAgriculturalProfiles } from '@/providers/AppContexts';
import { restoreAuthSession } from '@/services/authApi';
import { getPlants, getDiseases } from '@/services/catalogApi';
import { getAgriculturalProfiles } from '@/services/agriculturalProfileApi';
import {
  assignPredictionProfile,
  createPrediction,
  deletePrediction,
  getPredictionHistory,
} from '@/services/predictionApi';
import { successfulPrediction } from '../../helpers/prediction';

vi.mock('next/navigation', () => ({
  usePathname: () => '/history',
  useRouter: () => ({ replace: vi.fn() }),
}));
vi.mock('@/services/authApi', () => ({ restoreAuthSession: vi.fn(), clearAuthSession: vi.fn() }));
vi.mock('@/services/catalogApi', () => ({
  getPlants: vi.fn().mockResolvedValue([]),
  getDiseases: vi.fn().mockResolvedValue([]),
}));
vi.mock('@/services/agriculturalProfileApi', () => ({ getAgriculturalProfiles: vi.fn() }));
vi.mock('@/services/predictionApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/predictionApi')>()),
  assignPredictionProfile: vi.fn(),
  createPrediction: vi.fn(),
  deletePrediction: vi.fn(),
  getPredictionHistory: vi.fn(),
}));
const scrollDescriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: vi.fn(),
  });
});
afterAll(() => {
  if (scrollDescriptor)
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', scrollDescriptor);
  else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
});

function Probe() {
  const { history, deleteHistoryItem } = useHistory();
  const { profiles, error } = useAgriculturalProfiles();
  return (
    <>
      <p>History {history.length}</p>
      {profiles.map((p) => (
        <p key={p.id}>
          {p.name} {p.predictionCount}
        </p>
      ))}
      {error && <p>{error}</p>}
      <button
        type="button"
        onClick={() => void deleteHistoryItem(successfulPrediction.diagnosis.id)}
      >
        Delete result
      </button>
    </>
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(getPlants).mockResolvedValue([]);
  vi.mocked(getDiseases).mockResolvedValue([]);
  vi.mocked(restoreAuthSession).mockResolvedValue({
    token: 'owner',
    user: {
      id: 'owner',
      role: 'User',
      fullName: 'Owner',
      email: 'owner@example.test',
      createdAt: '2026-01-01',
    },
  });
  vi.mocked(getPredictionHistory).mockResolvedValue([successfulPrediction.diagnosis]);
  vi.mocked(deletePrediction).mockResolvedValue(undefined);
  vi.mocked(getAgriculturalProfiles).mockResolvedValue([
    {
      id: 'one',
      userId: 'owner',
      name: 'Garden',
      description: null,
      createdAt: '2026-01-01',
      updatedAt: null,
      predictionCount: 2,
    },
    {
      id: 'two',
      userId: 'owner',
      name: 'Field',
      description: null,
      createdAt: '2026-01-01',
      updatedAt: null,
      predictionCount: 4,
    },
  ]);
});
it('refreshes all profile counts after deleting a saved prediction', async () => {
  render(
    <AppProvider>
      <Probe />
    </AppProvider>,
  );
  await screen.findByText('Garden 2');
  vi.mocked(getAgriculturalProfiles).mockResolvedValue([
    {
      id: 'one',
      userId: 'owner',
      name: 'Garden',
      description: null,
      createdAt: '2026-01-01',
      updatedAt: null,
      predictionCount: 1,
    },
    {
      id: 'two',
      userId: 'owner',
      name: 'Field',
      description: null,
      createdAt: '2026-01-01',
      updatedAt: null,
      predictionCount: 4,
    },
  ]);
  fireEvent.click(screen.getByText('Delete result'));
  await screen.findByText('History 0');
  await screen.findByText('Garden 1');
  expect(screen.getByText('Field 4')).toBeVisible();
  expect(deletePrediction).toHaveBeenCalledWith(successfulPrediction.diagnosis.id, 'owner');
});
it('retains history and profile counts when deletion fails', async () => {
  render(
    <AppProvider>
      <Probe />
    </AppProvider>,
  );
  await screen.findByText('Garden 2');
  vi.mocked(deletePrediction).mockRejectedValue(new Error('Delete failed'));
  fireEvent.click(screen.getByText('Delete result'));
  await screen.findByText('Delete failed');
  expect(screen.getByText('History 1')).toBeVisible();
  expect(screen.getByText('Garden 2')).toBeVisible();
  expect(getAgriculturalProfiles).toHaveBeenCalledTimes(1);
});
it('removes deleted history even if refreshing profile counts fails', async () => {
  render(
    <AppProvider>
      <Probe />
    </AppProvider>,
  );
  await screen.findByText('Garden 2');
  vi.mocked(getAgriculturalProfiles).mockRejectedValue(new Error('Profile refresh failed'));
  fireEvent.click(screen.getByText('Delete result'));
  await waitFor(() => expect(screen.getByText('History 0')).toBeVisible());
  await screen.findByText('Profile refresh failed');
});

function DiagnosisToHistory() {
  const [showHistory, setShowHistory] = useState(false);
  return showHistory ? (
    <HistoryRoute />
  ) : (
    <>
      <DiagnoseRoute />
      <button type="button" onClick={() => setShowHistory(true)}>
        Mở lịch sử
      </button>
    </>
  );
}

it('includes a newly assigned result in the history filter without fetching history again', async () => {
  vi.mocked(getPredictionHistory).mockResolvedValue([
    { ...successfulPrediction.diagnosis, id: 'older-result', prediction: 'Kết quả cũ' },
  ]);
  vi.mocked(createPrediction).mockResolvedValue(successfulPrediction);
  vi.mocked(assignPredictionProfile).mockResolvedValue(undefined);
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
  render(
    <AppProvider>
      <DiagnosisToHistory />
    </AppProvider>,
  );
  await waitFor(() => expect(getPredictionHistory).toHaveBeenCalledOnce());
  await userEvent.upload(
    screen.getByLabelText(/Chọn ảnh lá cây/i),
    new File(['leaf'], 'leaf.jpg', { type: 'image/jpeg' }),
  );
  await screen.findByRole('img', { name: 'Ảnh xem trước: leaf.jpg' });
  await userEvent.click(screen.getByRole('button', { name: 'Phân tích ngay' }));
  const saveDialog = await screen.findByRole('dialog', {
    name: 'Bạn có muốn lưu kết quả vào hồ sơ nông nghiệp không?',
  });
  fireEvent.keyDown(within(saveDialog).getByRole('combobox'), { key: 'ArrowDown' });
  fireEvent.keyDown(await screen.findByRole('option', { name: 'Garden' }), { key: 'Enter' });
  await userEvent.click(within(saveDialog).getByRole('button', { name: 'Lưu vào hồ sơ' }));
  expect(assignPredictionProfile).toHaveBeenCalledWith(successfulPrediction.dto.id, 'one', 'owner');
  await userEvent.click(screen.getByRole('button', { name: 'Mở lịch sử' }));
  expect(screen.getAllByRole('article')).toHaveLength(2);
  await userEvent.click(screen.getByRole('button', { name: 'Bộ lọc hồ sơ' }));
  await userEvent.click(screen.getByRole('checkbox', { name: 'Garden' }));
  await userEvent.click(screen.getByRole('button', { name: 'Áp dụng' }));
  expect(screen.getByRole('article')).toHaveAttribute(
    'data-prediction-id',
    successfulPrediction.diagnosis.id,
  );
  expect(getPredictionHistory).toHaveBeenCalledOnce();
});
