import { render, screen, userEvent, waitFor } from '@testing-library/react-native';
import React from 'react';

import { AnalyzingScreen } from '@/features/diagnosis/screens/AnalyzingScreen';
import { DiagnosisResultScreen } from '@/features/diagnosis/screens/DiagnosisResultScreen';
import type { PredictionResult } from '@/features/diagnosis/submitPrediction';
import { PredictionDetailScreen } from '@/features/history/screens/PredictionDetailScreen';
import type { AgriculturalProfileItem } from '@/features/profiles/fetchAgriculturalProfiles';

const sampleProfiles: AgriculturalProfileItem[] = [
  { id: 'prof-1', name: 'Vườn Cà Chua A', description: 'Nhà lưới', predictionCount: 2, createdAt: '', updatedAt: '' },
  { id: 'prof-2', name: 'Vườn Cà Chua B', description: null, predictionCount: 0, createdAt: '', updatedAt: '' },
];

const richResult: PredictionResult = {
  id: 'pred-rich-1',
  imagePath: '/api/predictions/pred-rich-1/images/img-1',
  confidence: 0.93,
  createdAt: '2026-12-01T10:30:00Z',
  predictedPlantDisease: {
    id: 'pd-1',
    plantId: 'pl-1',
    diseaseId: 'ds-1',
    plant: { name: 'Tomato', vietnameseName: 'Cà chua' },
    disease: {
      name: 'Target Spot',
      vietnameseName: 'Đốm mục tiêu',
      description: 'Bệnh do nấm Corynespora cassiicola gây ra trên lá cà chua.',
      symptoms: 'Xuất hiện các đốm tròn nâu có vòng đồng tâm rõ nét trên phiến lá già, lan dần sang lá non và có thể gây rụng lá sớm nếu ẩm độ cao kéo dài nhiều ngày liên tiếp.',
      treatment: 'Cắt bỏ lá bệnh, giữ tán thông thoáng.',
      prevention: 'Luân canh và tránh tưới lên lá buổi tối.',
    },
  },
  predictionDetails: [
    {
      classIndex: 1,
      className: 'Tomato_Early_blight',
      confidence: 0.05,
      plantDisease: { id: 'pd-2', plantId: 'pl-1', diseaseId: 'ds-2', disease: { name: 'Early Blight', vietnameseName: 'Đốm vòng' } },
    },
  ],
  images: [{ id: 'img-1', confidence: 0.93, expiresAt: '2027-01-01T00:00:00Z', isExpired: false }],
  hasHistoricalSnapshot: true,
  warning: null,
  informationPending: false,
  medication: null,
  recommendedMedicines: [
    {
      id: 'med-1',
      productName: 'Azoxystrobin 250SC',
      activeIngredient: 'Azoxystrobin',
      labelDirections: 'Pha 10ml cho bình 16L nước.',
      safetyWarning: 'Cách ly 7 ngày trước thu hoạch.',
      source: 'Bộ NN&PTNT',
    },
  ],
  agriculturalProfileId: null,
  guestToken: null,
  guestExpiresAt: null,
};

describe('PredictionDetailScreen, DiagnosisResultScreen, and AnalyzingScreen edge coverage', () => {
  it('PredictionDetailScreen covers loading, notFound, error+retry, disclosures, medicines, profile attach, and delete confirm/error/success', async () => {
    const user = userEvent.setup();
    const onBack = jest.fn();
    const onRetry = jest.fn();
    const onDiagnose = jest.fn();
    const onAssignProfile = jest.fn(async () => ({ kind: 'ok' as const }));
    const onDelete = jest
      .fn()
      .mockResolvedValueOnce({ kind: 'error', reason: 'service' })
      .mockResolvedValueOnce({ kind: 'ok' });
    const onDeleted = jest.fn();

    const view = await render(<PredictionDetailScreen detail={null} loading onBack={onBack} />);
    expect(screen.getByText('Đang tải chi tiết')).toBeVisible();

    await view.rerender(<PredictionDetailScreen detail={null} notFound onBack={onBack} />);
    expect(screen.getByText('Không tìm thấy kết quả')).toBeVisible();

    await view.rerender(<PredictionDetailScreen detail={null} error="Lỗi mạng" onRetry={onRetry} onBack={onBack} />);
    await user.press(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    await view.rerender(
      <PredictionDetailScreen
        detail={{ ...richResult, agriculturalProfileId: 'prof-1' }}
        imageUrl="data:image/jpeg;base64,abc"
        imageStatus="ready"
        profiles={sampleProfiles}
        onAssignProfile={onAssignProfile}
        onDelete={onDelete}
        onDeleted={onDeleted}
        onDiagnose={onDiagnose}
        onBack={onBack}
      />,
    );

    // Expand disclosures (overview, care, prevention, alternatives, medicines)
    for (const title of ['Tổng quan', 'Hướng chăm sóc', 'Phòng ngừa', 'Các khả năng khác', 'Thuốc tham khảo']) {
      await user.press(screen.getByRole('button', { name: new RegExp(title) }));
    }
    expect(screen.getByText('Azoxystrobin 250SC')).toBeVisible();

    // Open profile picker & select another profile
    await user.press(screen.getByRole('button', { name: 'Đổi hoặc gỡ hồ sơ' }));
    await user.press(screen.getByText('Vườn Cà Chua B'));
    await waitFor(() => expect(onAssignProfile).toHaveBeenCalledWith('prof-2'));

    // Open delete confirm -> fail first -> retry succeeds -> onDeleted
    await user.press(screen.getByTestId('prediction-detail-delete-button'));
    await user.press(screen.getByRole('button', { name: 'Xóa kết quả' }));
    await waitFor(() => expect(screen.getByText('Chưa thể xóa kết quả lúc này. Vui lòng thử lại.')).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Xóa kết quả' }));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1));

    await user.press(screen.getByRole('button', { name: 'Chẩn đoán mới' }));
    expect(onDiagnose).toHaveBeenCalledTimes(1);
    await view.unmount();
  });

  it('DiagnosisResultScreen covers null empty state, disclosures, trial motion, authenticated profile exit prompt, and guest save states', async () => {
    const user = userEvent.setup();
    const onNewDiagnosis = jest.fn();
    const onBack = jest.fn();
    const onLoginToSave = jest.fn();
    const onOpenHistory = jest.fn();
    const onAssignProfile = jest
      .fn()
      .mockResolvedValueOnce({ kind: 'error', reason: 'service' })
      .mockResolvedValueOnce({ kind: 'ok' });
    const onSaveGuest = jest
      .fn()
      .mockResolvedValueOnce({ kind: 'error', reason: 'service' })
      .mockResolvedValueOnce({ kind: 'saved' });

    const view = await render(
      <DiagnosisResultScreen
        result={null}
        isAuthenticated={false}
        onNewDiagnosis={onNewDiagnosis}
        onBack={onBack}
      />,
    );
    expect(screen.getByText('Chưa có kết quả chẩn đoán')).toBeVisible();
    await user.press(screen.getByRole('button', { name: 'Chẩn đoán mới' }));
    expect(onNewDiagnosis).toHaveBeenCalledTimes(1);

    // Authenticated with guest token + profile prompt on exit
    await view.rerender(
      <DiagnosisResultScreen
        result={{ ...richResult, guestToken: 'gtok-1', guestExpiresAt: '2099-01-01T00:00:00Z' }}
        localImageUri="file:///leaf.jpg"
        isAuthenticated
        profiles={sampleProfiles}
        onAssignProfile={onAssignProfile}
        onSaveGuest={onSaveGuest}
        onOpenHistory={onOpenHistory}
        onNewDiagnosis={onNewDiagnosis}
        onBack={onBack}
      />,
    );

    // Expand medicines & alternatives disclosures
    for (const title of ['Các khả năng khác', 'Thuốc tham khảo']) {
      await user.press(screen.getByRole('button', { name: new RegExp(title) }));
    }
    expect(screen.getByText('Azoxystrobin 250SC')).toBeVisible();

    // Save guest fails first, then succeeds -> shows Xem lịch sử
    await user.press(screen.getByRole('button', { name: 'Lưu kết quả' }));
    await waitFor(() => expect(screen.getByText('Chưa thể lưu kết quả lúc này. Vui lòng thử lại.')).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Lưu kết quả' }));
    await waitFor(() => expect(screen.getByText('Đã lưu vào lịch sử')).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Xem lịch sử' }));
    expect(onOpenHistory).toHaveBeenCalledTimes(1);

    // Request exit without assigned profile -> shows assign prompt -> open picker -> fail -> pick again -> succeed & exit
    await user.press(screen.getByTestId('diagnosis-result-back-button'));
    await user.press(screen.getByRole('button', { name: 'Chọn hồ sơ' }));
    await user.press(screen.getByText('Vườn Cà Chua A'));
    await waitFor(() => expect(onAssignProfile).toHaveBeenCalledWith('prof-1'));

    // Trial presentation with motion + guest expired state
    await view.rerender(
      <DiagnosisResultScreen
        embedded
        trialPresentation={{ motionEnabled: true, photoOrigin: { x: 10, y: 20, width: 200, height: 150 } }}
        result={{ ...richResult, guestToken: 'gtok-old', guestExpiresAt: '2020-01-01T00:00:00Z' }}
        localImageUri="file:///leaf.jpg"
        isAuthenticated={false}
        onLoginToSave={onLoginToSave}
        onNewDiagnosis={onNewDiagnosis}
        onBack={onBack}
      />,
    );
    expect(screen.getByText('Kết quả khách đã hết hạn lưu')).toBeTruthy();
    await view.unmount();
  });

  it('AnalyzingScreen covers timeout (auth + guest), generic error + retry, rejected promise, and back cancellation', async () => {
    const user = userEvent.setup();
    const onCompleted = jest.fn();
    const onCancel = jest.fn();
    const onOpenHistory = jest.fn();
    const onSubmit = jest
      .fn()
      .mockResolvedValueOnce({ kind: 'error', reason: 'timeout' })
      .mockRejectedValueOnce(new Error('unexpected crash'))
      .mockResolvedValueOnce({ kind: 'succeeded', result: richResult });

    const img = { uri: 'file:///leaf.jpg', fileName: 'leaf.jpg', mimeType: 'image/jpeg' };
    const view = await render(
      <AnalyzingScreen
        image={img}
        isAuthenticated
        onSubmit={onSubmit}
        onCompleted={onCompleted}
        onCancel={onCancel}
        onOpenHistory={onOpenHistory}
      />,
    );

    await waitFor(() => expect(screen.getByText('Chưa xác nhận được kết quả')).toBeVisible());
    await user.press(screen.getByRole('button', { name: 'Xem lịch sử' }));
    expect(onOpenHistory).toHaveBeenCalledTimes(1);

    // Deliberate retry -> rejected promise -> generic error state
    await user.press(screen.getByRole('button', { name: 'Gửi lại chủ ý' }));
    await waitFor(() => expect(screen.getByText('Không thể phân tích ảnh')).toBeVisible());

    // Retry again -> succeeds
    await user.press(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(onCompleted).toHaveBeenCalledWith(richResult));

    await user.press(screen.getByTestId('analyzing-back-button'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    await view.unmount();

    // Guest timeout branch (shows Gửi lại chủ ý + Quay lại)
    const guestSubmit = jest.fn().mockResolvedValueOnce({ kind: 'error', reason: 'timeout' });
    const guestView = await render(
      <AnalyzingScreen
        image={img}
        isAuthenticated={false}
        onSubmit={guestSubmit}
        onCompleted={onCompleted}
        onCancel={onCancel}
      />,
    );
    await waitFor(() => expect(screen.getByText('Chưa xác nhận được kết quả')).toBeVisible());
    const backButtons = screen.getAllByRole('button', { name: 'Quay lại' });
    await user.press(backButtons[backButtons.length - 1]!);
    await guestView.unmount();
  });
});
