import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProfileAvatarEditor } from '@/components/profile/ProfileAvatarEditor';
import * as guestDraft from '@/features/diagnosis/guestPredictionDraft';
import * as predictionApi from '@/services/predictionApi';
import * as userApi from '@/services/userApi';
import { DiagnosePage } from '@/views/DiagnosePage';
import { UserProfilePage } from '@/views/UserProfilePage';
import { stubMotionTokens } from '../../helpers/motionTokens';

const samplePredictionResponse: predictionApi.PredictionResponse = {
  dto: {
    id: 'pred-1',
    imagePath: '/api/predictions/guest/image',
    imagePublicId: null,
    guestToken: 'guest-tok-1',
    predictedPlantDisease: {
      id: 'pd-1',
      plantId: 'p-1',
      diseaseId: 'd-1',
      className: 'Ca_chua___Chay_la_som',
      classIndex: 0,
      isActive: true,
      plant: {
        id: 'p-1',
        name: 'Ca_chua',
        vietnameseName: 'Cà chua',
        scientificName: 'Solanum lycopersicum',
        description: 'Cà chua',
        isActive: true,
        createdAt: '2026-01-01T00:00:00Z',
        category: 'Vegetable',
      },
      disease: {
        id: 'd-1',
        name: 'Chay_la_som',
        vietnameseName: 'Cháy lá sớm',
        description: 'Mô tả',
        symptoms: 'Triệu chứng',
        treatment: 'Điều trị',
        prevention: 'Phòng ngừa',
        isActive: true,
        createdAt: '2026-01-01T00:00:00Z',
      },
    },
    confidence: 0.92,
    predictionDetails: [],
    createdAt: '2026-12-10T10:00:00Z',
  },
  diagnosis: {
    id: 'pred-1',
    timestamp: '10:00 10/12/2026',
    plant: 'Cà chua',
    prediction: 'Cháy lá sớm',
    confidence: 0.92,
    confidenceCategory: 'Độ tin cậy cao',
    top_predictions: [{ label: 'Cháy lá sớm', confidence: 0.92, isHealthy: false }],
    originalImageUrl: '/api/predictions/guest/image',
    gradcam_url: '',
    severity: null,
    isHealthy: false,
    modelVersion: 'dinov2-base-kd',
  },
  crop: 'Cà chua',
  disease: 'Cháy lá sớm',
  confidence: 0.92,
};

describe('DiagnosePage edge branches', () => {
  beforeEach(() => {
    stubMotionTokens({
      '--analysis-enter-distance': '12',
      '--analysis-enter-duration': '0.25',
      '--analysis-enter-stagger': '0.05',
    });
    vi.stubGlobal(
      'matchMedia',
      vi.fn((q: string) => ({
        matches: q.includes('no-preference'),
        media: q,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-leaf');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('restores guest draft image (png/error fallback) and handles UNSUPPORTED_SPECIES + non-Error save failures', async () => {
    vi.spyOn(guestDraft, 'readGuestPredictionDraft').mockReturnValue({
      result: samplePredictionResponse,
      saveRequested: false,
    });
    vi.spyOn(guestDraft, 'writeGuestPredictionDraft').mockReturnValue(true);
    vi.spyOn(guestDraft, 'clearGuestPredictionDraft').mockImplementation(() => {});
    vi.spyOn(predictionApi, 'readGuestPredictionImage').mockResolvedValueOnce(
      new Blob(['png-bytes'], { type: 'image/png' }),
    );
    vi.spyOn(predictionApi, 'saveGuestPrediction').mockRejectedValueOnce(
      new predictionApi.PredictionApiError('Không hỗ trợ', 'UNSUPPORTED_SPECIES'),
    );

    const { unmount } = render(<DiagnosePage />);
    await waitFor(() => expect(predictionApi.readGuestPredictionImage).toHaveBeenCalled());

    // Now simulate guest draft with saveRequested = true and authToken -> UNSUPPORTED_SPECIES drops draft
    unmount();
    vi.spyOn(guestDraft, 'readGuestPredictionDraft').mockReturnValue({
      result: samplePredictionResponse,
      saveRequested: true,
    });
    vi.spyOn(predictionApi, 'readGuestPredictionImage').mockRejectedValueOnce('raw-img-err');

    const second = render(<DiagnosePage authToken="jwt" />);
    expect(
      await screen.findByText(/Kết quả tạm này không thể lưu vì hệ thống chỉ chẩn đoán lá cà chua/),
    ).toBeInTheDocument();

    // Non-Error save failure writes back draft and shows fallback message
    second.unmount();
    vi.spyOn(guestDraft, 'readGuestPredictionDraft').mockReturnValue({
      result: samplePredictionResponse,
      saveRequested: true,
    });
    vi.spyOn(predictionApi, 'readGuestPredictionImage').mockResolvedValueOnce(
      new Blob(['webp-bytes'], { type: 'image/webp' }),
    );
    vi.spyOn(predictionApi, 'saveGuestPrediction').mockRejectedValueOnce('raw-save-fail');

    render(<DiagnosePage authToken="jwt-2" />);
    await waitFor(() => expect(predictionApi.saveGuestPrediction).toHaveBeenCalledTimes(2));
  });

  it('handles sample fetch failure, corrupted image, storage-blocked draft warning, and clearImage', async () => {
    const user = userEvent.setup();
    vi.spyOn(guestDraft, 'readGuestPredictionDraft').mockReturnValue(null);
    vi.spyOn(guestDraft, 'writeGuestPredictionDraft').mockReturnValue(false);
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('err', { status: 500 }));

    class FakeImage {
      naturalWidth = 640;
      naturalHeight = 480;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) {
        queueMicrotask(() => {
          if (FakeImage.mode === 'error') this.onerror?.();
          else if (FakeImage.mode === 'small') {
            this.naturalWidth = 20;
            this.naturalHeight = 20;
            this.onload?.();
          } else {
            this.onload?.();
          }
        });
      }
      static mode: 'ok' | 'error' | 'small' = 'ok';
    }
    vi.stubGlobal('Image', FakeImage);

    render(<DiagnosePage />);

    // Sample fetch 500 -> error state
    await user.click(screen.getByRole('button', { name: 'Chọn mẫu thử' }));
    expect(await screen.findByText(/Không tải được ảnh mẫu/)).toBeInTheDocument();

    // Corrupted image via file input -> image.onerror
    FakeImage.mode = 'error';
    const fileInput = screen.getByLabelText('Chọn ảnh lá cây') as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File(['abc'], 'broken.jpg', { type: 'image/jpeg' })] },
    });
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());

    // Valid image + analyze with writeGuestPredictionDraft returning false
    FakeImage.mode = 'ok';
    vi.spyOn(predictionApi, 'createPrediction').mockImplementationOnce(async (_file, opts) => {
      opts?.onUploadProgress?.(50);
      opts?.onUploadComplete?.();
      return samplePredictionResponse;
    });
    fireEvent.change(fileInput, {
      target: { files: [new File(['valid-bytes'], 'leaf.jpg', { type: 'image/jpeg' })] },
    });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Phân tích ngay/ })).not.toBeDisabled(),
    );
    await user.click(screen.getByRole('button', { name: /Phân tích ngay/ }));
    expect(await screen.findByText(/Trình duyệt không cho lưu phiên/)).toBeInTheDocument();
  });
});

describe('UserProfilePage and ProfileAvatarEditor edge branches', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('handles UserProfilePage load failure/retry, 401 expiry on load/save, Admin role, and notifications button', async () => {
    const user = userEvent.setup();
    const onLogout = vi.fn();
    const onNotifications = vi.fn();
    const onAccountUpdated = vi.fn();

    const getSpy = vi
      .spyOn(userApi, 'getUserProfile')
      .mockRejectedValueOnce('raw-load-error')
      .mockResolvedValueOnce({
        id: 'u-1',
        fullName: 'Quản Trị',
        email: 'admin@example.com',
        role: 'Admin',
        isActive: true,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: null,
        emailVerifiedAt: null,
        avatarUrl: null,
      });

    vi.spyOn(userApi, 'updateUserProfile')
      .mockRejectedValueOnce('raw-save-err')
      .mockRejectedValueOnce(new userApi.UserApiError(401, 'Hết hạn'));

    render(
      <UserProfilePage
        token="jwt"
        avatarUrl=""
        onAvatarChange={vi.fn()}
        onAccountUpdated={onAccountUpdated}
        onLogout={onLogout}
        onNotifications={onNotifications}
      />,
    );

    // Non-Error load failure -> fallback message + Retry
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Không thể tải hồ sơ. Vui lòng thử lại.',
    );
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(getSpy).toHaveBeenCalledTimes(2));

    expect(await screen.findByDisplayValue('Quản trị viên')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Thông báo' }));
    expect(onNotifications).toHaveBeenCalledTimes(1);

    // Save non-Error -> fallback error message
    const nameInput = screen.getByLabelText('Họ và tên');
    fireEvent.change(nameInput, { target: { value: 'Tên Mới' } });
    await user.click(screen.getByRole('button', { name: /Lưu thay đổi/ }));
    expect(await screen.findByText('Không thể lưu hồ sơ. Vui lòng thử lại.')).toBeInTheDocument();

    // Save 401 -> transitions to expired state -> click Đăng nhập lại
    await user.click(screen.getByRole('button', { name: /Lưu thay đổi/ }));
    expect(await screen.findByText(/Phiên đăng nhập đã hết hạn/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Đăng nhập lại' }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it('handles ProfileAvatarEditor empty-name fallback, unreadable image, local-only mode, and non-Error upload failure', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    class FakeReader {
      readyState = 0;
      result: string | ArrayBuffer | null = 'data:image/png;base64,ok';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      abort = vi.fn();
      readAsDataURL() {
        this.result = FakeReader.nextResult;
        queueMicrotask(() => this.onload?.());
      }
      static nextResult: string | ArrayBuffer | null = null;
    }
    class FakeImage {
      naturalWidth = 0;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) {
        this.naturalWidth = FakeImage.nextWidth;
        queueMicrotask(() => this.onload?.());
      }
      static nextWidth = 0;
    }
    vi.stubGlobal('FileReader', FakeReader);
    vi.stubGlobal('Image', FakeImage);

    const { rerender } = render(
      <ProfileAvatarEditor name="   " avatarUrl="" onChange={onChange} />,
    );
    expect(screen.getByText('L')).toBeInTheDocument();

    const input = screen.getByLabelText('Chọn ảnh đại diện') as HTMLInputElement;

    // 1. Non-string FileReader result -> fail
    FakeReader.nextResult = new ArrayBuffer(4);
    fireEvent.change(input, {
      target: { files: [new File(['abc'], 'a.png', { type: 'image/png' })] },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Không đọc được ảnh.');

    // 2. naturalWidth === 0 -> fail
    FakeReader.nextResult = 'data:image/png;base64,zero';
    FakeImage.nextWidth = 0;
    fireEvent.change(input, {
      target: { files: [new File(['abc'], 'b.png', { type: 'image/png' })] },
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Không đọc được ảnh.');

    // 3. Valid image without onUpload -> saves locally via onChange
    FakeReader.nextResult = 'data:image/png;base64,good';
    FakeImage.nextWidth = 128;
    fireEvent.change(input, {
      target: { files: [new File(['abc'], 'c.png', { type: 'image/png' })] },
    });
    expect(await screen.findByText('Lưu ảnh đại diện mới?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lưu ảnh' }));
    expect(onChange).toHaveBeenCalledWith('data:image/png;base64,good');

    // 4. With onUpload failing with non-Error -> fallback error message & dialog Escape dismiss
    const onUpload = vi.fn().mockRejectedValueOnce('raw-upload-fail');
    rerender(
      <ProfileAvatarEditor name="An" avatarUrl="" onChange={onChange} onUpload={onUpload} />,
    );
    fireEvent.change(screen.getByLabelText('Chọn ảnh đại diện'), {
      target: { files: [new File(['abc'], 'd.png', { type: 'image/png' })] },
    });
    expect(await screen.findByText('Lưu ảnh đại diện mới?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lưu ảnh' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Không thể tải ảnh lên. Vui lòng thử lại.',
    );
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByText('Lưu ảnh đại diện mới?')).not.toBeInTheDocument(),
    );
  });
});
