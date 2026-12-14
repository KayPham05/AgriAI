import { fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native';
import React from 'react';

import type { AccountDependencies } from '@/features/account/accountApi';
import type { DeletionReceipt } from '@/features/account/accountDeletionApi';
import { AccountDeletionScreen } from '@/features/account/screens/AccountDeletionScreen';
import { AccountSettingsScreen } from '@/features/account/screens/AccountSettingsScreen';
import { DiagnosisResultScreen } from '@/features/diagnosis/screens/DiagnosisResultScreen';
import type { PredictionResult } from '@/features/diagnosis/submitPrediction';
import { PredictionDetailScreen } from '@/features/history/screens/PredictionDetailScreen';

const ORIGIN = 'https://api.example.test';
const USER_ID = '11111111-1111-1111-1111-111111111111';
const REQ_ID = '22222222-2222-2222-2222-222222222222';
const CH_ID = '33333333-3333-3333-3333-333333333333';
const CH_ID_2 = '44444444-4444-4444-4444-444444444444';

function makeRes(status: number, body?: unknown, headers: Record<string, string> = {}, bytes?: Uint8Array): Response {
  return {
    status,
    headers: { get: (k: string) => headers[k] ?? headers[k.toLowerCase()] ?? null },
    json: async () => body,
    arrayBuffer: async () => (bytes ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : new ArrayBuffer(0)),
  } as unknown as Response;
}

function makeDeps(request: AccountDependencies['request']): AccountDependencies {
  return { apiOrigin: ORIGIN, readToken: async () => 'jwt', clearToken: async () => {}, request };
}

const sampleResult: PredictionResult = {
  id: 'pred-1',
  imagePath: '/api/predictions/pred-1/images/img-1',
  confidence: 0.65,
  createdAt: '2026-06-01T10:00:00Z',
  predictedPlantDisease: {
    id: 'pd-1',
    plantId: 'pl-1',
    diseaseId: 'ds-1',
    plant: { name: 'Tomato', vietnameseName: 'Cà chua' },
    disease: { name: 'Early Blight', vietnameseName: 'Đốm vòng' },
  },
  predictionDetails: [],
  images: [{ id: 'img-1', confidence: 0.65, expiresAt: '2020-01-01T00:00:00Z', isExpired: true }],
  hasHistoricalSnapshot: false,
  warning: 'Độ tin cậy thấp',
  informationPending: true,
  medication: null,
  recommendedMedicines: [],
  agriculturalProfileId: null,
  guestToken: 'gtok-1',
  guestExpiresAt: '2099-01-01T00:00:00Z',
};

describe('Screen branch precision tests (Settings, Deletion, PredictionDetail, DiagnosisResult)', () => {
  it('AccountSettingsScreen covers security enabled/retry/nav, delete section, edit avatar onError + saveName success, and 2FA disable', async () => {
    const user = userEvent.setup();
    const onNavigate = jest.fn();
    const onNameSaved = jest.fn();
    const onSessionInvalid = jest.fn();

    // 1. Security section: first load 401 -> onSessionInvalid, then retry -> enabled=true -> press Tắt 2FA, Đổi mật khẩu, Xóa tài khoản
    let secCalls = 0;
    const secDeps = makeDeps(async () => {
      secCalls += 1;
      if (secCalls === 1) return makeRes(401);
      return makeRes(200, { enabled: true });
    });
    const secView = await render(
      <AccountSettingsScreen
        section="security"
        userId={USER_ID}
        dependencies={secDeps}
        selectAvatar={async () => null}
        onBack={jest.fn()}
        onNavigate={onNavigate}
        onNameSaved={onNameSaved}
        onSessionInvalid={onSessionInvalid}
        onPasswordChanged={async () => true}
      />,
    );
    await waitFor(() => expect(onSessionInvalid).toHaveBeenCalledWith('expired'));
    await user.press(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Tắt 2FA' })).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Tắt 2FA' }));
    await user.press(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
    await user.press(screen.getByRole('button', { name: 'Xóa tài khoản' }));
    expect(onNavigate).toHaveBeenCalledWith('two-factor');
    expect(onNavigate).toHaveBeenCalledWith('password');
    expect(onNavigate).toHaveBeenCalledWith('delete');
    await secView.unmount();

    // 2. Delete preview section
    const delView = await render(
      <AccountSettingsScreen
        section="delete"
        userId={USER_ID}
        dependencies={secDeps}
        selectAvatar={async () => null}
        onBack={jest.fn()}
        onNavigate={onNavigate}
        onNameSaved={onNameSaved}
        onSessionInvalid={onSessionInvalid}
        onPasswordChanged={async () => true}
      />,
    );
    expect(screen.getAllByText('Xóa tài khoản').length).toBeGreaterThanOrEqual(1);
    await delView.unmount();

    // 3. Edit section with loaded avatar -> Image onError falls back to initials + saveName succeeds
    const editDeps = makeDeps(async (url, init) => {
      if (url.includes('/avatar/')) {
        return makeRes(200, undefined, { 'Content-Type': 'image/png', 'Content-Length': '4' }, new Uint8Array([1, 2, 3, 4]));
      }
      if (init.method === 'PUT') {
        return makeRes(200, { id: USER_ID, role: 'User', isActive: true, fullName: 'Trần Minh' });
      }
      return makeRes(200, {
        id: USER_ID,
        role: 'User',
        isActive: true,
        fullName: 'Nguyễn An',
        email: 'an@example.test',
        avatarUrl: '/api/users/avatar/img1',
      });
    });
    const editView = await render(
      <AccountSettingsScreen
        section="edit"
        userId={USER_ID}
        dependencies={editDeps}
        selectAvatar={async () => null}
        onBack={jest.fn()}
        onNavigate={onNavigate}
        onNameSaved={onNameSaved}
        onSessionInvalid={onSessionInvalid}
        onPasswordChanged={async () => true}
      />,
    );
    await waitFor(() => expect(screen.getByLabelText('Ảnh đại diện của bạn')).toBeVisible());
    await fireEvent(screen.getByLabelText('Ảnh đại diện của bạn'), 'error');
    expect(screen.getByText('NA')).toBeVisible();

    await user.clear(screen.getByTestId('account-name-input'));
    await user.type(screen.getByTestId('account-name-input'), 'Trần Minh');
    await user.press(screen.getByTestId('account-save-name-button'));
    await waitFor(() => expect(onNameSaved).toHaveBeenCalledWith('Trần Minh'));
    await editView.unmount();

    // 4. Two-factor disable: verified + status reload fails -> warning message
    let tfReload = 0;
    const tfDeps = makeDeps(async (url) => {
      if (url.endsWith('/api/auth/two-factor')) {
        tfReload += 1;
        return tfReload === 1 ? makeRes(200, { enabled: true }) : makeRes(500);
      }
      if (url.includes('/two-factor/setup/verify')) return makeRes(204);
      if (url.includes('/two-factor/setup/resend')) return makeRes(200, { challengeId: CH_ID_2 });
      return makeRes(200, { challengeId: CH_ID });
    });
    const tfView = await render(
      <AccountSettingsScreen
        section="two-factor"
        userId={USER_ID}
        dependencies={tfDeps}
        selectAvatar={async () => null}
        onBack={jest.fn()}
        onNavigate={onNavigate}
        onNameSaved={onNameSaved}
        onSessionInvalid={onSessionInvalid}
        onPasswordChanged={async () => true}
      />,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Gửi mã xác minh' })).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Gửi mã xác minh' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Gửi lại mã' })).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Gửi lại mã' }));
    await user.type(screen.getByLabelText('Mã xác minh 8 số'), '12345678');
    await user.press(screen.getByRole('button', { name: 'Xác nhận tắt 2FA' }));
    await waitFor(() => expect(screen.getByText(/Đã xác minh nhưng chưa tải lại được trạng thái/)).toBeVisible());
    await tfView.unmount();
  });

  it('AccountDeletionScreen covers existing receipt check (pending -> failed -> expired -> completed) and resend success', async () => {
    const user = userEvent.setup();
    const receipt: DeletionReceipt = {
      requestId: REQ_ID,
      challengeId: CH_ID,
      statusToken: 'a'.repeat(64),
      userId: USER_ID,
      origin: ORIGIN,
    };
    let statusCalls = 0;
    const deps = makeDeps(async (url) => {
      if (url.endsWith(`/api/users/account-deletion/${REQ_ID}`)) {
        statusCalls += 1;
        if (statusCalls === 1) return makeRes(200, { retentionPolicy: 'anonymized-history', state: 'pending' });
        if (statusCalls === 2) return makeRes(200, { retentionPolicy: 'anonymized-history', state: 'failed' });
        if (statusCalls === 3) return makeRes(404);
        return makeRes(200, { retentionPolicy: 'anonymized-history', state: 'completed' });
      }
      if (url.endsWith('/api/users/account-deletion')) {
        return makeRes(200, { available: true, retentionPolicy: 'anonymized-history', reauthentication: 'email-otp' });
      }
      if (url.endsWith('/code/resend')) {
        return makeRes(200, { challengeId: CH_ID_2 });
      }
      return makeRes(404);
    });

    const clear = jest.fn(async () => {});
    const view = await render(
      <AccountDeletionScreen
        userId={USER_ID}
        dependencies={deps}
        storage={{ read: async () => receipt, save: async () => {}, clear }}
        onCompleted={async () => true}
        onBack={jest.fn()}
      />,
    );

    await waitFor(() => expect(screen.getByRole('button', { name: 'Kiểm tra biên nhận' })).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Gửi lại mã xóa tài khoản' }));
    await user.press(screen.getByRole('button', { name: 'Kiểm tra biên nhận' }));
    await waitFor(() => expect(screen.getByText(/Chưa xóa tài khoản/)).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Kiểm tra biên nhận' }));
    await waitFor(() => expect(screen.getByText(/Biên nhận không còn khả dụng/)).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Kiểm tra biên nhận' }));
    await waitFor(() => expect(screen.getByText('Tài khoản đã được xóa.')).toBeVisible());
    expect(clear).toHaveBeenCalledTimes(1);
    await view.unmount();
  });

  it('PredictionDetailScreen & DiagnosisResultScreen cover expired image, low-confidence, guest save expired, and exit-without-profile dismissal', async () => {
    const user = userEvent.setup();
    const onBack = jest.fn();

    // PredictionDetailScreen with expired image, low confidence, no attached profile, close picker
    const detailView = await render(
      <PredictionDetailScreen
        detail={sampleResult}
        profiles={[]}
        onAssignProfile={async () => ({ kind: 'ok' })}
        onBack={onBack}
      />,
    );
    expect(screen.getByText('Chưa gắn hồ sơ')).toBeVisible();
    await user.press(screen.getByRole('button', { name: 'Gắn hồ sơ' }));
    await user.press(screen.getByRole('button', { name: 'Đóng' }));
    await detailView.unmount();

    // DiagnosisResultScreen: guest unauthenticated login CTA, authenticated save -> expired, and exit prompt skip/cancel
    const onLoginToSave = jest.fn();
    const onNewDiagnosis = jest.fn();
    const onSaveGuest = jest.fn().mockResolvedValueOnce({ kind: 'expired' });
    const onAssignProfile = jest.fn(async () => ({ kind: 'ok' as const }));

    const resultView = await render(
      <DiagnosisResultScreen
        result={sampleResult}
        isAuthenticated={false}
        onLoginToSave={onLoginToSave}
        onNewDiagnosis={onNewDiagnosis}
        onBack={onBack}
      />,
    );
    await user.press(screen.getByRole('button', { name: 'Đăng nhập để lưu' }));
    expect(onLoginToSave).toHaveBeenCalledTimes(1);

    await resultView.rerender(
      <DiagnosisResultScreen
        result={sampleResult}
        isAuthenticated
        profiles={[{ id: 'p1', name: 'Vườn 1', description: null, predictionCount: 0, createdAt: '', updatedAt: '' }]}
        onSaveGuest={onSaveGuest}
        onAssignProfile={onAssignProfile}
        onNewDiagnosis={onNewDiagnosis}
        onBack={onBack}
      />,
    );
    await user.press(screen.getByRole('button', { name: 'Lưu kết quả' }));
    await waitFor(() => expect(screen.getByText('Kết quả khách đã hết hạn lưu')).toBeVisible());

    // Request exit -> confirm dialog -> dismiss without choosing profile ("Thoát không lưu")
    await user.press(screen.getByTestId('diagnosis-result-new-button'));
    await user.press(screen.getByRole('button', { name: 'Thoát không lưu' }));
    expect(onNewDiagnosis).toHaveBeenCalledTimes(1);
    await resultView.unmount();
  });
});
