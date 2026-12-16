import { useState } from 'react';
import { act, render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { AgriculturalProfilesRoute } from '@/features/agricultural-profiles/AgriculturalProfilesRoute';
import { DiagnoseRoute } from '@/features/diagnosis/DiagnoseRoute';
import { HistoryRoute } from '@/features/history/HistoryRoute';
import { AppProvider } from '@/providers/AppProvider';
import { useHistory, useAgriculturalProfiles } from '@/providers/AppContexts';
import { restoreAuthSession } from '@/services/authApi';
import { getPlants, getDiseases } from '@/services/catalogApi';
import {
  createAgriculturalProfile,
  deleteAgriculturalProfile,
  getAgriculturalProfiles,
  updateAgriculturalProfile,
} from '@/services/agriculturalProfileApi';
import {
  assignPredictionProfile,
  createPrediction,
  deletePrediction,
  getPredictionHistory,
  getProfilePredictionHistory,
  removePredictionProfile,
} from '@/services/predictionApi';
import { successfulPrediction } from '../../helpers/prediction';

let pathname = '/history';

vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ replace: vi.fn() }),
}));
vi.mock('@/services/authApi', () => ({ restoreAuthSession: vi.fn(), clearAuthSession: vi.fn() }));
vi.mock('@/services/catalogApi', () => ({
  getPlants: vi.fn().mockResolvedValue([]),
  getDiseases: vi.fn().mockResolvedValue([]),
}));
vi.mock('@/services/agriculturalProfileApi', () => ({
  createAgriculturalProfile: vi.fn(),
  deleteAgriculturalProfile: vi.fn(),
  getAgriculturalProfiles: vi.fn(),
  updateAgriculturalProfile: vi.fn(),
}));
vi.mock('@/services/predictionApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/predictionApi')>()),
  assignPredictionProfile: vi.fn(),
  createPrediction: vi.fn(),
  deletePrediction: vi.fn(),
  getPredictionHistory: vi.fn(),
  getProfilePredictionHistory: vi.fn(),
  removePredictionProfile: vi.fn(),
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
  const { profiles, error, isLoading } = useAgriculturalProfiles();
  return (
    <>
      <p>History {history.length}</p>
      <p>Profiles loading: {isLoading ? 'yes' : 'no'}</p>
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
const initialProfiles = [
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
];

beforeEach(() => {
  pathname = '/history';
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
  vi.mocked(getAgriculturalProfiles).mockResolvedValue(initialProfiles);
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

function ProfilesToHistory() {
  const [showHistory, setShowHistory] = useState(false);
  return showHistory ? (
    <HistoryRoute />
  ) : (
    <>
      <AgriculturalProfilesRoute />
      <button type="button" onClick={() => setShowHistory(true)}>
        Mở lịch sử
      </button>
    </>
  );
}

it.each(['unlink', 'delete'] as const)(
  'regroups cached history after profile %s without reloading',
  async (action) => {
    const target = {
      ...successfulPrediction.diagnosis,
      id: 'target',
      agriculturalProfileId: 'one',
    };
    const sibling = { ...target, id: 'sibling' };
    const other = { ...target, id: 'other', agriculturalProfileId: 'two' };
    vi.mocked(getPredictionHistory).mockResolvedValue([target, sibling, other]);
    vi.mocked(getProfilePredictionHistory).mockResolvedValue({
      items: [target],
      pageNumber: 1,
      pageSize: 10,
      totalCount: 1,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    });
    vi.mocked(removePredictionProfile).mockResolvedValue(undefined);
    vi.mocked(deleteAgriculturalProfile).mockResolvedValue(undefined);

    const user = userEvent.setup();
    render(
      <AppProvider>
        <ProfilesToHistory />
      </AppProvider>,
    );
    const gardenCard = (await screen.findByRole('heading', { name: 'Garden' })).closest('article');
    if (!gardenCard) throw new Error('Missing Garden profile card');
    await user.click(within(gardenCard).getByRole('button', { name: 'Xem chi tiết' }));

    if (action === 'unlink') {
      await user.click(await screen.findByRole('button', { name: 'Xóa khỏi hồ sơ' }));
      await user.click(screen.getByRole('button', { name: 'Xác nhận xóa' }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(removePredictionProfile).toHaveBeenCalledWith('target', 'one', 'owner');
    } else {
      await user.click(screen.getByRole('button', { name: 'Xóa hồ sơ' }));
      await user.click(screen.getByRole('button', { name: 'Xóa hồ sơ' }));
      await screen.findByText('Đã xóa hồ sơ. Lịch sử chẩn đoán vẫn được giữ.');
      expect(deleteAgriculturalProfile).toHaveBeenCalledWith('one', 'owner');
    }

    await user.click(screen.getByRole('button', { name: 'Mở lịch sử' }));
    const groupIds = (name: string) => {
      const heading = screen.queryByRole('heading', { name });
      const section = heading?.closest('section');
      return section
        ? within(section)
            .getAllByRole('article')
            .map((item) => item.getAttribute('data-prediction-id'))
        : [];
    };
    expect(groupIds('Chẩn đoán đơn')).toEqual(
      action === 'unlink' ? ['target'] : ['target', 'sibling'],
    );
    expect(groupIds('Đã gắn hồ sơ')).toEqual(
      action === 'unlink' ? ['sibling', 'other'] : ['other'],
    );

    await user.click(screen.getByRole('button', { name: 'Bộ lọc hồ sơ' }));
    if (action === 'unlink') {
      await user.click(screen.getByRole('checkbox', { name: 'Garden' }));
      await user.click(screen.getByRole('button', { name: 'Áp dụng' }));
      expect(screen.getByRole('article')).toHaveAttribute('data-prediction-id', 'sibling');
      await user.click(screen.getByRole('button', { name: 'Bỏ lọc Garden' }));
      await user.click(screen.getByRole('button', { name: 'Bộ lọc hồ sơ' }));
    } else {
      expect(screen.queryByRole('checkbox', { name: 'Garden' })).not.toBeInTheDocument();
    }
    await user.click(screen.getByRole('checkbox', { name: 'Field' }));
    await user.click(screen.getByRole('button', { name: 'Áp dụng' }));
    expect(screen.getByRole('article')).toHaveAttribute('data-prediction-id', 'other');
    expect(getPredictionHistory).toHaveBeenCalledOnce();
  },
);

it.each(['standalone', 'linked'] as const)(
  'keeps a deleted profile out of the list and history filter after a stale refresh of a %s result',
  async (kind) => {
    const standalone = successfulPrediction.diagnosis;
    const deletedResult =
      kind === 'linked' ? { ...standalone, agriculturalProfileId: 'two' } : standalone;
    const remainingCount = kind === 'linked' ? 3 : 4;
    const gardenResult = { ...standalone, id: 'garden-result', agriculturalProfileId: 'one' };
    const fieldResult = { ...standalone, id: 'field-result', agriculturalProfileId: 'two' };
    vi.mocked(getPredictionHistory).mockResolvedValue([deletedResult, gardenResult, fieldResult]);
    vi.mocked(getProfilePredictionHistory).mockResolvedValue({
      items: [gardenResult],
      pageNumber: 1,
      pageSize: 10,
      totalCount: 1,
      totalPages: 1,
      hasPreviousPage: false,
      hasNextPage: false,
    });
    vi.mocked(deleteAgriculturalProfile).mockResolvedValue(undefined);
    const staleRefresh = Promise.withResolvers<typeof initialProfiles>();
    const user = userEvent.setup();

    render(
      <AppProvider>
        <Probe />
        <ProfilesToHistory />
      </AppProvider>,
    );
    const gardenCard = (await screen.findByRole('heading', { name: 'Garden' })).closest('article');
    if (!gardenCard) throw new Error('Missing Garden profile card');
    const refreshedProfiles = initialProfiles
      .filter((profile) => profile.id === 'two')
      .map((profile) => ({ ...profile, predictionCount: remainingCount }));
    vi.mocked(getAgriculturalProfiles)
      .mockReturnValueOnce(staleRefresh.promise)
      .mockResolvedValueOnce(refreshedProfiles);
    await user.click(screen.getByRole('button', { name: 'Delete result' }));
    await waitFor(() => expect(getAgriculturalProfiles).toHaveBeenCalledTimes(2));

    await user.click(within(gardenCard).getByRole('button', { name: 'Xem chi tiết' }));
    await user.click(screen.getByRole('button', { name: 'Xóa hồ sơ' }));
    await user.click(screen.getByRole('button', { name: 'Xóa hồ sơ' }));
    await screen.findByText('Đã xóa hồ sơ. Lịch sử chẩn đoán vẫn được giữ.');
    expect(screen.queryByRole('heading', { name: 'Garden' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Field' })).toBeVisible();

    await screen.findByText(`Field ${remainingCount}`);
    await act(async () => staleRefresh.resolve(initialProfiles));
    expect(screen.queryByRole('heading', { name: 'Garden' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Field' })).toBeVisible();
    expect(screen.getByText(`Field ${remainingCount}`)).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Mở lịch sử' }));
    expect(screen.getAllByRole('article')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Bộ lọc hồ sơ' }));
    expect(screen.queryByRole('checkbox', { name: 'Garden' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Field' }));
    await user.click(screen.getByRole('button', { name: 'Áp dụng' }));
    expect(screen.getByRole('article')).toHaveAttribute('data-prediction-id', 'field-result');
  },
);

type ProfileChange = 'create' | 'rename' | 'unlink' | 'link';

function ProfileChangeProbe({ change }: { change: ProfileChange }) {
  const { createProfile, deleteProfile, updateProfile, removePrediction, recordPrediction } =
    useAgriculturalProfiles();
  const applyChange = () => {
    switch (change) {
      case 'create':
        void createProfile({ name: 'Orchard', description: null });
        break;
      case 'rename':
        void updateProfile('two', { name: 'New Field', description: null });
        break;
      case 'unlink':
        removePrediction?.('two', 'field-result');
        break;
      case 'link':
        recordPrediction?.('two', 'field-result');
        break;
    }
  };
  return (
    <>
      <Probe />
      <button type="button" onClick={() => void deleteProfile('one')}>
        Delete Garden
      </button>
      <button type="button" onClick={applyChange}>
        Change profiles
      </button>
    </>
  );
}

it.each([
  { change: 'create', after: ['Orchard 0', 'Field 4'] },
  { change: 'rename', after: ['New Field 4'] },
  { change: 'unlink', after: ['Field 3'] },
  { change: 'link', after: ['Field 5'] },
] as const)(
  'keeps the successful $change when both earlier profile reads resolve late',
  async ({ change, after }) => {
    const [, field] = initialProfiles;
    const orchard = { ...field, id: 'three', name: 'Orchard', predictionCount: 0 };
    const renamedField = { ...field, name: 'New Field' };
    const profilesAfterChange = {
      create: [orchard, field],
      rename: [renamedField],
      unlink: [{ ...field, predictionCount: 3 }],
      link: [{ ...field, predictionCount: 5 }],
    }[change];
    vi.mocked(createAgriculturalProfile).mockResolvedValue(orchard);
    vi.mocked(updateAgriculturalProfile).mockResolvedValue(renamedField);
    vi.mocked(deleteAgriculturalProfile).mockResolvedValue(undefined);

    const historyRefresh = Promise.withResolvers<typeof initialProfiles>();
    const replacementRefresh = Promise.withResolvers<typeof initialProfiles>();
    const latestRefresh = Promise.withResolvers<typeof initialProfiles>();
    const user = userEvent.setup();
    render(
      <AppProvider>
        <ProfileChangeProbe change={change} />
      </AppProvider>,
    );
    await screen.findByText('Garden 2');
    vi.mocked(getAgriculturalProfiles)
      .mockReturnValueOnce(historyRefresh.promise)
      .mockReturnValueOnce(replacementRefresh.promise)
      .mockReturnValueOnce(latestRefresh.promise);

    await user.click(screen.getByRole('button', { name: 'Delete result' }));
    await waitFor(() => expect(getAgriculturalProfiles).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole('button', { name: 'Delete Garden' }));
    await waitFor(() => expect(getAgriculturalProfiles).toHaveBeenCalledTimes(3));
    expect(screen.queryByText('Garden 2')).not.toBeInTheDocument();
    expect(screen.getByText('Field 4')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Change profiles' }));
    for (const label of after) await screen.findByText(label);

    await act(async () => {
      replacementRefresh.resolve([field]);
      historyRefresh.resolve(initialProfiles);
    });
    expect(screen.queryByText('Garden 2')).not.toBeInTheDocument();
    for (const label of after) expect(screen.getByText(label)).toBeVisible();

    expect(getAgriculturalProfiles).toHaveBeenCalledTimes(4);
    await act(async () => latestRefresh.resolve(profilesAfterChange));
    expect(screen.queryByText('Garden 2')).not.toBeInTheDocument();
    for (const label of after) expect(screen.getByText(label)).toBeVisible();
  },
);

it('keeps a profile created during diagnosis when an older startup snapshot completes', async () => {
  pathname = '/diagnose';
  const [, field] = initialProfiles;
  const orchard = { ...field, id: 'three', name: 'Orchard', predictionCount: 0 };
  const create = Promise.withResolvers<typeof orchard>();
  const startupRead = Promise.withResolvers<typeof initialProfiles>();
  const latestRead = Promise.withResolvers<typeof initialProfiles>();
  vi.mocked(createAgriculturalProfile).mockReturnValue(create.promise);
  vi.mocked(getAgriculturalProfiles)
    .mockResolvedValueOnce(initialProfiles)
    .mockReturnValueOnce(startupRead.promise)
    .mockReturnValueOnce(latestRead.promise);

  const user = userEvent.setup();
  const workspace = (
    <AppProvider>
      <ProfileChangeProbe change="create" />
    </AppProvider>
  );
  const { rerender } = render(workspace);
  await screen.findByText('Garden 2');
  await user.click(screen.getByRole('button', { name: 'Change profiles' }));

  pathname = '/history';
  rerender(
    <AppProvider>
      <ProfileChangeProbe change="create" />
    </AppProvider>,
  );
  await waitFor(() => expect(getAgriculturalProfiles).toHaveBeenCalledTimes(2));
  await act(async () => create.resolve(orchard));
  await act(async () => startupRead.resolve(initialProfiles));
  expect(await screen.findByText('Orchard 0')).toBeVisible();

  await act(async () => latestRead.resolve([orchard, ...initialProfiles]));
  expect(screen.getByText('Orchard 0')).toBeVisible();
  expect(screen.getByText('Field 4')).toBeVisible();
});

it.each(['history first', 'diagnosis first'] as const)(
  'updates the diagnosis count after leaving diagnosis when %s resolves',
  async (order) => {
    const [, field] = initialProfiles;
    const linkedResult = { ...successfulPrediction.diagnosis, agriculturalProfileId: field.id };
    vi.mocked(getPredictionHistory).mockResolvedValue([linkedResult]);
    const historyRead = Promise.withResolvers<typeof initialProfiles>();
    const diagnosisRead = Promise.withResolvers<typeof initialProfiles>();
    vi.mocked(getAgriculturalProfiles)
      .mockResolvedValueOnce([{ ...field, predictionCount: 1 }])
      .mockReturnValueOnce(historyRead.promise)
      .mockReturnValueOnce(diagnosisRead.promise);
    const workspace = () => (
      <AppProvider>
        <Probe />
      </AppProvider>
    );
    const user = userEvent.setup();
    const { rerender } = render(workspace());

    await screen.findByText('Field 1');
    await user.click(screen.getByRole('button', { name: 'Delete result' }));
    await waitFor(() => expect(getAgriculturalProfiles).toHaveBeenCalledTimes(2));
    pathname = '/diagnose';
    rerender(workspace());
    await waitFor(() => expect(getAgriculturalProfiles).toHaveBeenCalledTimes(3));
    expect(screen.getByText('Profiles loading: yes')).toBeVisible();

    pathname = '/agricultural-profiles';
    rerender(workspace());
    const loadingAfterLeaving = screen.queryByText('Profiles loading: no');
    const refreshed = [{ ...field, predictionCount: 0 }];
    const reads =
      order === 'history first' ? [historyRead, diagnosisRead] : [diagnosisRead, historyRead];
    for (const read of reads) await act(async () => read.resolve(refreshed));

    expect(screen.getByText('Field 0')).toBeVisible();
    expect(loadingAfterLeaving).toBeInTheDocument();
    expect(screen.getByText('Profiles loading: no')).toBeVisible();
  },
);
