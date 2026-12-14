import { act, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { router as mockRouter } from 'expo-router';

import PredictionDetailRoute from '@/app/prediction/[id]';
import AgriculturalProfileDetailRoute from '@/app/profiles/[id]';
import ProfileEditorRoute from '@/app/profiles/editor';

let mockParams: Record<string, string | undefined> = {};

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    dismissTo: jest.fn(),
  },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('expo/fetch', () => ({
  fetch: jest.fn(),
}));
jest.mock('@/lib/storage/sessionToken', () => ({
  sessionToken: { readToken: jest.fn(async () => 'jwt') },
}));

const mockFetchPredictionDetail = jest.fn();
const mockAssignPredictionProfile = jest.fn();
const mockRemovePredictionProfile = jest.fn();
const mockDeletePrediction = jest.fn();
const mockFetchAuthorizedImage = jest.fn();
const mockFetchProfiles = jest.fn();
const mockFetchProfileById = jest.fn();
const mockCreateProfile = jest.fn();
const mockUpdateProfile = jest.fn();
const mockDeleteProfile = jest.fn();
const mockFetchHistoryList = jest.fn();
const mockScheduleDelete = jest.fn();

jest.mock('@/features/history/predictionDetailApi', () => ({
  fetchPredictionDetail: (...args: unknown[]) => mockFetchPredictionDetail(...args),
  assignPredictionProfile: (...args: unknown[]) => mockAssignPredictionProfile(...args),
  removePredictionProfile: (...args: unknown[]) => mockRemovePredictionProfile(...args),
  deletePrediction: (...args: unknown[]) => mockDeletePrediction(...args),
  fetchAuthorizedPredictionImage: (...args: unknown[]) => mockFetchAuthorizedImage(...args),
}));
jest.mock('@/features/history/PredictionDeletion', () => ({
  usePredictionDeletion: () => ({ schedule: mockScheduleDelete }),
}));
jest.mock('@/features/profiles/fetchAgriculturalProfiles', () => ({
  fetchAgriculturalProfiles: (...args: unknown[]) => mockFetchProfiles(...args),
}));
jest.mock('@/features/profiles/profileMutations', () => ({
  fetchAgriculturalProfileById: (...args: unknown[]) => mockFetchProfileById(...args),
  createAgriculturalProfile: (...args: unknown[]) => mockCreateProfile(...args),
  updateAgriculturalProfile: (...args: unknown[]) => mockUpdateProfile(...args),
  deleteAgriculturalProfile: (...args: unknown[]) => mockDeleteProfile(...args),
}));
jest.mock('@/features/history/fetchHistoryList', () => ({
  fetchHistoryList: (...args: unknown[]) => mockFetchHistoryList(...args),
}));

let mockLatestPredictionProps: Record<string, unknown> = {};
let mockLatestProfileDetailProps: Record<string, unknown> = {};
let mockLatestProfileEditorProps: Record<string, unknown> = {};

jest.mock('@/features/history/screens/PredictionDetailScreen', () => ({
  PredictionDetailScreen: (props: Record<string, unknown>) => {
    mockLatestPredictionProps = props;
    return null;
  },
}));
jest.mock('@/features/profiles/screens/AgriculturalProfileDetailScreen', () => ({
  AgriculturalProfileDetailScreen: (props: Record<string, unknown>) => {
    mockLatestProfileDetailProps = props;
    return null;
  },
}));
jest.mock('@/features/profiles/screens/ProfileEditorScreen', () => ({
  ProfileEditorScreen: (props: Record<string, unknown>) => {
    mockLatestProfileEditorProps = props;
    return null;
  },
}));

describe('PredictionDetailRoute, ProfileEditorRoute, and AgriculturalProfileDetailRoute', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
    mockLatestPredictionProps = {};
    mockLatestProfileDetailProps = {};
    mockLatestProfileEditorProps = {};
  });

  it('PredictionDetailRoute loads detail, hydrates authorized image, handles assign/remove/delete, not-found, and error/retry', async () => {
    mockParams = { id: 'pred-1' };
    const sampleDetail = {
      id: 'pred-1',
      agriculturalProfileId: 'prof-1',
      images: [{ id: 'img-1', isExpired: false, confidence: 0.9, expiresAt: '' }],
    };
    mockFetchPredictionDetail
      .mockResolvedValueOnce({ kind: 'loaded', detail: sampleDetail })
      .mockResolvedValueOnce({ kind: 'not-found' })
      .mockResolvedValue({ kind: 'error', reason: 'network' });
    mockFetchProfiles.mockResolvedValue({ kind: 'loaded', profiles: [{ id: 'prof-1', name: 'Vườn A' }] });
    mockFetchAuthorizedImage.mockResolvedValue('data:image/jpeg;base64,abc');
    mockAssignPredictionProfile.mockResolvedValue({ kind: 'ok' });
    mockRemovePredictionProfile.mockResolvedValue({ kind: 'ok' });
    mockDeletePrediction.mockResolvedValue({ kind: 'ok' });

    const view = await render(<PredictionDetailRoute />);
    await waitFor(() => expect(mockLatestPredictionProps.imageStatus).toBe('ready'));
    expect(mockLatestPredictionProps.imageUrl).toBe('data:image/jpeg;base64,abc');

    // Assign new profile -> triggers reload (2nd fetch returns not-found)
    const onAssign = mockLatestPredictionProps.onAssignProfile as (id: string | null) => Promise<unknown>;
    await act(async () => {
      await onAssign('prof-2');
    });
    expect(mockAssignPredictionProfile).toHaveBeenCalledWith('pred-1', 'prof-2', expect.any(Object));
    await waitFor(() => expect(mockLatestPredictionProps.notFound).toBe(true));

    // Remove profile
    await act(async () => {
      await onAssign(null);
    });
    expect(mockRemovePredictionProfile).toHaveBeenCalledWith('pred-1', 'prof-1', expect.any(Object));

    // Retry -> 3rd fetch returns error
    await act(async () => {
      (mockLatestPredictionProps.onRetry as () => void)();
    });
    await waitFor(() => expect(mockLatestPredictionProps.error).toBe('Không thể tải chi tiết kết quả.'));

    // Delete schedules undoable deletion and runs callback
    await act(async () => {
      await (mockLatestPredictionProps.onDelete as () => Promise<unknown>)();
    });
    expect(mockScheduleDelete).toHaveBeenCalledWith('pred-1', expect.any(Function));
    const deleteRunner = mockScheduleDelete.mock.calls[0]?.[1] as (signal: AbortSignal) => Promise<unknown>;
    await deleteRunner(new AbortController().signal);
    expect(mockDeletePrediction).toHaveBeenCalledWith('pred-1', expect.any(Object));

    // Navigation callbacks
    (mockLatestPredictionProps.onDeleted as () => void)();
    (mockLatestPredictionProps.onDiagnose as () => void)();
    (mockLatestPredictionProps.onBack as () => void)();
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/history');
    expect(mockRouter.push).toHaveBeenCalledWith('/(tabs)/diagnosis');
    expect(mockRouter.back).toHaveBeenCalledTimes(1);

    await view.unmount();
  });

  it('ProfileEditorRoute handles both create mode and edit mode (loading, loaded, save, back)', async () => {
    // Create mode (no id)
    mockParams = {};
    mockCreateProfile.mockResolvedValue({ kind: 'saved', profile: { id: 'p-new', name: 'New' } });
    const createView = await render(<ProfileEditorRoute />);
    expect(mockLatestProfileEditorProps.mode).toBe('create');
    await (mockLatestProfileEditorProps.onSave as (p: { name: string; description: string | null }) => Promise<unknown>)({
      name: 'New',
      description: null,
    });
    expect(mockCreateProfile).toHaveBeenCalledTimes(1);
    (mockLatestProfileEditorProps.onSaved as () => void)();
    (mockLatestProfileEditorProps.onBack as () => void)();
    expect(mockRouter.replace).toHaveBeenCalledWith('/profiles');
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    await createView.unmount();

    // Edit mode (with id)
    mockParams = { id: 'p-1' };
    mockFetchProfileById.mockResolvedValue({
      kind: 'loaded',
      profile: { id: 'p-1', name: 'Vườn 1', description: 'Mô tả', predictionCount: 0, createdAt: '', updatedAt: '' },
    });
    mockUpdateProfile.mockResolvedValue({ kind: 'saved', profile: { id: 'p-1', name: 'Vườn 2' } });
    const editView = await render(<ProfileEditorRoute />);
    await waitFor(() => expect(mockLatestProfileEditorProps.mode).toBe('edit'));
    expect(mockLatestProfileEditorProps.initialProfile).toMatchObject({ id: 'p-1', name: 'Vườn 1' });
    await (mockLatestProfileEditorProps.onSave as (p: { name: string; description: string | null }) => Promise<unknown>)({
      name: 'Vườn 2',
      description: null,
    });
    expect(mockUpdateProfile).toHaveBeenCalledWith('p-1', { name: 'Vườn 2', description: null }, expect.any(Object));
    await editView.unmount();
  });

  it('AgriculturalProfileDetailRoute loads profile, hydrates history thumbnails, paginates, retries, and deletes', async () => {
    mockParams = { id: 'prof-9' };
    mockFetchProfileById
      .mockResolvedValueOnce({
        kind: 'loaded',
        profile: { id: 'prof-9', name: 'Vườn 9', description: null, predictionCount: 2, createdAt: '', updatedAt: '' },
      })
      .mockResolvedValueOnce({ kind: 'not-found' })
      .mockResolvedValueOnce({ kind: 'error', reason: 'service' });
    mockFetchHistoryList
      .mockResolvedValueOnce({
        kind: 'loaded',
        pageNumber: 1,
        hasMore: true,
        items: [{ id: 'pred-a', imageId: 'img-a', isImageExpired: false }],
      })
      .mockResolvedValueOnce({
        kind: 'loaded',
        pageNumber: 2,
        hasMore: false,
        items: [{ id: 'pred-b', imageId: null, isImageExpired: true }],
      })
      .mockResolvedValue({ kind: 'loaded', pageNumber: 2, hasMore: false, items: [] });
    mockFetchAuthorizedImage.mockResolvedValue('data:image/png;base64,xyz');
    mockDeleteProfile.mockResolvedValue({ kind: 'deleted' });

    const view = await render(<AgriculturalProfileDetailRoute />);
    await waitFor(() => expect(mockLatestProfileDetailProps.loading).toBe(false));
    await waitFor(() => {
      const items = mockLatestProfileDetailProps.historyItems as { id: string; imageUri?: string }[];
      expect(items[0]?.imageUri).toBe('data:image/png;base64,xyz');
    });

    // Load more history
    await act(async () => {
      (mockLatestProfileDetailProps.onLoadMoreHistory as () => void)();
    });
    await waitFor(() => {
      const items = mockLatestProfileDetailProps.historyItems as { id: string }[];
      expect(items.map((i) => i.id)).toEqual(['pred-a', 'pred-b']);
    });

    // Retry -> not-found, then retry -> error
    await act(async () => {
      (mockLatestProfileDetailProps.onRetry as () => void)();
    });
    await waitFor(() => expect(mockLatestProfileDetailProps.notFound).toBe(true));
    await act(async () => {
      (mockLatestProfileDetailProps.onRetry as () => void)();
    });
    await waitFor(() => expect(mockLatestProfileDetailProps.error).toBe('Không thể tải thông tin hồ sơ.'));

    // Edit, select prediction, delete, deleted, back
    (mockLatestProfileDetailProps.onEdit as () => void)();
    (mockLatestProfileDetailProps.onSelectPrediction as (id: string) => void)('pred-a');
    await (mockLatestProfileDetailProps.onDelete as () => Promise<unknown>)();
    (mockLatestProfileDetailProps.onDeleted as () => void)();
    (mockLatestProfileDetailProps.onBack as () => void)();

    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/profiles/editor', params: { id: 'prof-9' } });
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/prediction/[id]', params: { id: 'pred-a' } });
    expect(mockDeleteProfile).toHaveBeenCalledWith('prof-9', expect.any(Object));
    expect(mockRouter.replace).toHaveBeenCalledWith('/profiles');
    expect(mockRouter.back).toHaveBeenCalled();

    await view.unmount();
  });
});
