import { render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { router as mockRouter } from 'expo-router';

import AnalyzingRoute from '@/app/diagnosis/analyzing';
import ImagePreviewRoute from '@/app/diagnosis/preview';
import { DiagnosisResultFeature } from '@/features/diagnosis/DiagnosisResultFeature';

let mockParams: Record<string, string | undefined> = {};
let mockRedirectHref: string | null = null;

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    dismissTo: jest.fn(),
  },
  useLocalSearchParams: () => mockParams,
  Redirect: ({ href }: { href: string }) => {
    mockRedirectHref = href;
    return null;
  },
}));
jest.mock('expo/fetch', () => ({ fetch: jest.fn() }));
jest.mock('@/lib/storage/sessionToken', () => ({
  sessionToken: { readToken: jest.fn(async () => 'jwt') },
}));

const mockSession = { current: { status: 'user', userId: 'u1', fullName: 'An' } as { status: string; userId?: string; fullName?: string } };
jest.mock('@/features/auth/StartupSession', () => ({
  useStartupSession: () => ({ session: mockSession.current }),
}));

const mockDraftState = {
  draft: { uri: 'file:///leaf.jpg', fileName: 'leaf.jpg', mimeType: 'image/jpeg' } as { uri: string; fileName: string; mimeType: string } | null,
  entry: 'tabs' as 'tabs' | 'trial',
  analysisApproved: true,
  profileId: 'prof-1' as string | null,
  lastResult: { id: 'pred-1', agriculturalProfileId: null } as Record<string, unknown> | null,
  setProfileId: jest.fn(),
  approveAnalysis: jest.fn(),
  setLastResult: jest.fn(),
  clearDraft: jest.fn(),
};
jest.mock('@/features/diagnosis/diagnosisDraft', () => ({
  useDiagnosisDraft: () => mockDraftState,
}));

const mockRequestDiagnosis = jest.fn();
const mockFetchProfiles = jest.fn();
const mockAssignProfile = jest.fn();
const mockSaveGuest = jest.fn();

jest.mock('@/features/diagnosis/requestDiagnosis', () => ({
  requestDiagnosis: (...args: unknown[]) => mockRequestDiagnosis(...args),
}));
jest.mock('@/features/profiles/fetchAgriculturalProfiles', () => ({
  fetchAgriculturalProfiles: (...args: unknown[]) => mockFetchProfiles(...args),
}));
jest.mock('@/features/history/predictionDetailApi', () => ({
  assignPredictionProfile: (...args: unknown[]) => mockAssignProfile(...args),
}));
jest.mock('@/features/diagnosis/saveGuestPrediction', () => ({
  saveGuestPrediction: (...args: unknown[]) => mockSaveGuest(...args),
}));

let mockLatestAnalyzingProps: Record<string, unknown> = {};
let mockLatestPreviewProps: Record<string, unknown> = {};
let mockLatestResultProps: Record<string, unknown> = {};

jest.mock('@/features/diagnosis/screens/AnalyzingScreen', () => ({
  AnalyzingScreen: (props: Record<string, unknown>) => {
    mockLatestAnalyzingProps = props;
    return null;
  },
}));
jest.mock('@/features/diagnosis/screens/ImagePreviewScreen', () => ({
  ImagePreviewScreen: (props: Record<string, unknown>) => {
    mockLatestPreviewProps = props;
    return null;
  },
}));
jest.mock('@/features/diagnosis/screens/DiagnosisResultScreen', () => ({
  DiagnosisResultScreen: (props: Record<string, unknown>) => {
    mockLatestResultProps = props;
    return null;
  },
}));

describe('Diagnosis routes (analyzing, preview) and DiagnosisResultFeature', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = {};
    mockSession.current = { status: 'user', userId: 'u1', fullName: 'An' };
    mockDraftState.draft = { uri: 'file:///leaf.jpg', fileName: 'leaf.jpg', mimeType: 'image/jpeg' };
    mockDraftState.entry = 'tabs';
    mockDraftState.analysisApproved = true;
    mockDraftState.profileId = 'prof-1';
    mockDraftState.lastResult = { id: 'pred-1', agriculturalProfileId: null };
    mockFetchProfiles.mockResolvedValue({ kind: 'loaded', profiles: [{ id: 'prof-1', name: 'Vườn A' }] });
    mockAssignProfile.mockResolvedValue({ kind: 'ok' });
    mockSaveGuest.mockResolvedValue({ kind: 'saved' });
    mockRequestDiagnosis.mockResolvedValue({ kind: 'succeeded', result: { id: 'pred-2' } });
  });

  it('AnalyzingRoute redirects when not approved and wires submit/completed/cancel/history when approved', async () => {
    mockRedirectHref = null;
    mockDraftState.analysisApproved = false;
    const redirectView = await render(<AnalyzingRoute />);
    expect(mockRedirectHref).toBe('/diagnosis/preview');
    await redirectView.unmount();

    mockDraftState.analysisApproved = true;
    const view = await render(<AnalyzingRoute />);
    const submitRes = await (mockLatestAnalyzingProps.onSubmit as (s: AbortSignal) => Promise<unknown>)(new AbortController().signal);
    expect(mockRequestDiagnosis).toHaveBeenCalledWith(mockDraftState.draft, true, 'prof-1', expect.any(Object));
    expect(submitRes).toEqual({ kind: 'succeeded', result: { id: 'pred-2' } });

    (mockLatestAnalyzingProps.onCompleted as (r: unknown) => void)({ id: 'pred-2' });
    expect(mockDraftState.setLastResult).toHaveBeenCalledWith({ id: 'pred-2' });
    expect(mockRouter.replace).toHaveBeenCalledWith('/diagnosis/result');

    (mockLatestAnalyzingProps.onCancel as () => void)();
    (mockLatestAnalyzingProps.onOpenHistory as () => void)();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/history');

    // Missing draft falls back to service error
    mockDraftState.draft = null;
    await view.rerender(<AnalyzingRoute />);
    expect(await (mockLatestAnalyzingProps.onSubmit as (s: AbortSignal) => Promise<unknown>)(new AbortController().signal)).toEqual({
      kind: 'error',
      reason: 'service',
    });
    await view.unmount();
  });

  it('ImagePreviewRoute loads profiles for users, approves analysis, and routes back/replace for trial-camera vs tabs', async () => {
    mockParams = { from: 'trial-camera' };
    mockDraftState.entry = 'trial';
    const view = await render(<ImagePreviewRoute />);
    await waitFor(() => expect((mockLatestPreviewProps.profiles as unknown[]).length).toBe(1));

    (mockLatestPreviewProps.onReplaceImage as () => void)();
    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/diagnosis/trial-camera', params: { entry: 'trial' } });

    (mockLatestPreviewProps.onBack as () => void)();
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/diagnosis/trial');

    (mockLatestPreviewProps.onAnalyze as (arg: { image: unknown }) => void)({ image: mockDraftState.draft });
    expect(mockDraftState.approveAnalysis).toHaveBeenCalledWith(mockDraftState.draft);
    expect(mockRouter.push).toHaveBeenCalledWith('/diagnosis/analyzing');

    // Without trial-camera param in tabs mode
    mockParams = {};
    mockDraftState.entry = 'tabs';
    await view.rerender(<ImagePreviewRoute />);
    (mockLatestPreviewProps.onReplaceImage as () => void)();
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/(tabs)/diagnosis');
    await view.unmount();
  });

  it('DiagnosisResultFeature handles profile assignment, guest save, login redirect, history, and new diagnosis navigation', async () => {
    const view = await render(<DiagnosisResultFeature />);
    await waitFor(() => expect((mockLatestResultProps.profiles as unknown[]).length).toBe(1));

    await (mockLatestResultProps.onAssignProfile as (id: string) => Promise<unknown>)('prof-1');
    expect(mockAssignProfile).toHaveBeenCalledWith('pred-1', 'prof-1', expect.any(Object));
    expect(mockDraftState.setLastResult).toHaveBeenCalledWith({ id: 'pred-1', agriculturalProfileId: 'prof-1' });

    await (mockLatestResultProps.onSaveGuest as (tok: string) => Promise<unknown>)('gtok-1');
    expect(mockSaveGuest).toHaveBeenCalledWith(expect.objectContaining({ guestToken: 'gtok-1' }));

    (mockLatestResultProps.onLoginToSave as () => void)();
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/login', params: { returnTo: '/diagnosis/result' } });

    (mockLatestResultProps.onOpenHistory as () => void)();
    expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/history');

    (mockLatestResultProps.onNewDiagnosis as () => void)();
    expect(mockDraftState.clearDraft).toHaveBeenCalledTimes(1);
    expect(mockRouter.replace).toHaveBeenCalledWith('/(tabs)/diagnosis');

    (mockLatestResultProps.onBack as () => void)();
    expect(mockRouter.back).toHaveBeenCalledTimes(1);

    // Guest trial mode
    mockSession.current = { status: 'guest' };
    mockDraftState.entry = 'trial';
    await view.rerender(<DiagnosisResultFeature />);
    expect(mockLatestResultProps.onAssignProfile).toBeUndefined();
    (mockLatestResultProps.onNewDiagnosis as () => void)();
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/diagnosis/trial');

    await view.unmount();
  });
});
