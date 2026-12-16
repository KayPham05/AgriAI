import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AgriculturalProfileHistory } from '@/components/agricultural-profile/AgriculturalProfileHistory';
import { AgriculturalProfilesRoute } from '@/features/agricultural-profiles/AgriculturalProfilesRoute';
import {
  AgriculturalProfileContext,
  AuthContext,
  HistoryContext,
  useAuth,
} from '@/providers/AppContexts';
import type {
  AgriculturalProfile,
  AgriculturalProfileInput,
} from '@/services/agriculturalProfileApi';
import * as predictionApi from '@/services/predictionApi';
import type { DiagnosisResult, UserProfile } from '@/types';

const sampleUserProfile: UserProfile = {
  name: 'Nông Dân An',
  email: 'an@example.com',
  role: 'User',
  location: 'Đà Lạt',
  joinedDate: '2026-01-01',
  avatarUrl: '',
};

const sampleProfile: AgriculturalProfile = {
  id: 'prof-1',
  userId: 'u-1',
  name: 'Vườn Cà Chua Đông',
  description: '',
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: null,
  predictionCount: 2,
};

const sampleHistoryItem: DiagnosisResult = {
  id: 'pred-1',
  timestamp: '10:00 10/12/2026',
  plant: 'Cà chua',
  prediction: 'Cháy lá sớm',
  confidence: 0.91,
  confidenceCategory: 'Độ tin cậy cao',
  top_predictions: [{ label: 'Cháy lá sớm', confidence: 0.91, isHealthy: false }],
  originalImageUrl: '/img/1.jpg',
  gradcam_url: '',
  severity: null,
  isHealthy: false,
  modelVersion: 'dinov2-base-kd',
};

const sampleHistoryItem2: DiagnosisResult = {
  ...sampleHistoryItem,
  id: 'pred-2',
  plant: 'Khoai tây',
  prediction: 'Khỏe mạnh',
  isHealthy: true,
};

function renderProfilesRoute({
  session = {
    token: 'jwt-1',
    user: {
      id: 'u-1',
      fullName: 'Nông Dân An',
      email: 'an@example.com',
      role: 'User',
      createdAt: '2026-01-01T00:00:00Z',
    },
  },
  profiles = [sampleProfile],
  isLoading = false,
  error = null as string | null,
  openAuthentication = vi.fn<(mode: 'login' | 'register') => void>(),
  createProfile = vi.fn<(input: AgriculturalProfileInput) => Promise<AgriculturalProfile>>(),
  updateProfile = vi.fn<
    (id: string, input: AgriculturalProfileInput) => Promise<AgriculturalProfile>
  >(),
  deleteProfile = vi.fn<(id: string) => Promise<void>>(),
  removePrediction = vi.fn<(profileId: string, predictionId: string) => void>(),
  viewHistoryItem = vi
    .fn<(result: DiagnosisResult) => Promise<void>>()
    .mockResolvedValue(undefined),
}: {
  session?: {
    token: string;
    user: { id: string; fullName: string; email: string; role: string; createdAt: string };
  } | null;
  profiles?: AgriculturalProfile[];
  isLoading?: boolean;
  error?: string | null;
  openAuthentication?: (mode: 'login' | 'register') => void;
  createProfile?: (input: AgriculturalProfileInput) => Promise<AgriculturalProfile>;
  updateProfile?: (id: string, input: AgriculturalProfileInput) => Promise<AgriculturalProfile>;
  deleteProfile?: (id: string) => Promise<void>;
  removePrediction?: (profileId: string, predictionId: string) => void;
  viewHistoryItem?: (result: DiagnosisResult) => Promise<void>;
} = {}) {
  const wrap = (ui: ReactNode) => (
    <AuthContext.Provider
      value={{
        session,
        profile: sampleUserProfile,
        openAuthentication,
        logout: vi.fn(),
        updateProfile: vi.fn(),
        updateAccount: vi.fn(),
      }}
    >
      <AgriculturalProfileContext.Provider
        value={{
          profiles,
          isLoading,
          error,
          createProfile,
          updateProfile,
          deleteProfile,
          removePrediction,
        }}
      >
        <HistoryContext.Provider
          value={{
            history: [],
            addPrediction: vi.fn(),
            deleteHistoryItem: vi.fn().mockResolvedValue(undefined),
            viewHistoryItem,
          }}
        >
          {ui}
        </HistoryContext.Provider>
      </AgriculturalProfileContext.Provider>
    </AuthContext.Provider>
  );

  const utils = render(wrap(<AgriculturalProfilesRoute />));
  return {
    ...utils,
    rerenderWith: (overrides: Parameters<typeof renderProfilesRoute>[0]) => {
      const merged = {
        session,
        profiles,
        isLoading,
        error,
        openAuthentication,
        createProfile,
        updateProfile,
        deleteProfile,
        removePrediction,
        viewHistoryItem,
        ...overrides,
      };
      utils.rerender(
        <AuthContext.Provider
          value={{
            session: merged.session,
            profile: sampleUserProfile,
            openAuthentication: merged.openAuthentication,
            logout: vi.fn(),
            updateProfile: vi.fn(),
            updateAccount: vi.fn(),
          }}
        >
          <AgriculturalProfileContext.Provider
            value={{
              profiles: merged.profiles,
              isLoading: merged.isLoading,
              error: merged.error,
              createProfile: merged.createProfile,
              updateProfile: merged.updateProfile,
              deleteProfile: merged.deleteProfile,
              removePrediction: merged.removePrediction,
            }}
          >
            <HistoryContext.Provider
              value={{
                history: [],
                addPrediction: vi.fn(),
                deleteHistoryItem: vi.fn().mockResolvedValue(undefined),
                viewHistoryItem: merged.viewHistoryItem,
              }}
            >
              <AgriculturalProfilesRoute />
            </HistoryContext.Provider>
          </AgriculturalProfileContext.Provider>
        </AuthContext.Provider>,
      );
    },
  };
}

describe('AppContexts guard', () => {
  it('throws when a context hook is used outside AppProvider', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    function BadConsumer() {
      useAuth();
      return null;
    }
    expect(() => render(<BadConsumer />)).toThrow('App context must be used inside AppProvider.');
    spy.mockRestore();
  });
});

describe('AgriculturalProfilesRoute edge branches', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prompts unauthenticated visitors to sign in and shows loading, error, and empty states', async () => {
    const user = userEvent.setup();
    const openAuthentication = vi.fn();

    // Unauthenticated
    const { rerenderWith } = renderProfilesRoute({ session: null, openAuthentication });
    await user.click(screen.getByRole('button', { name: 'Đăng nhập / Đăng ký' }));
    expect(openAuthentication).toHaveBeenCalledWith('login');

    const authedSession = {
      token: 'jwt',
      user: {
        id: 'u-1',
        fullName: 'An',
        email: 'an@example.com',
        role: 'User',
        createdAt: '2026-01-01T00:00:00Z',
      },
    };

    // Loading with empty list
    rerenderWith({
      session: authedSession,
      profiles: [],
      isLoading: true,
      error: null,
    });
    expect(screen.getByText('Đang tải hồ sơ…')).toBeInTheDocument();

    // Context error shows retry button
    rerenderWith({
      session: authedSession,
      profiles: [],
      isLoading: false,
      error: 'Lỗi tải danh sách hồ sơ',
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Lỗi tải danh sách hồ sơ');
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();

    // Empty state -> open create form -> cancel returns to list
    rerenderWith({ session: authedSession, profiles: [], isLoading: false, error: null });
    expect(screen.getByRole('heading', { name: 'Chưa có hồ sơ' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tạo hồ sơ đầu tiên' }));
    expect(screen.getByRole('heading', { name: 'Tạo hồ sơ' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(screen.getByRole('heading', { name: 'Chưa có hồ sơ' })).toBeInTheDocument();
  });

  it('handles search empty state, create/edit/delete error & non-Error fallbacks, and missing selected profile', async () => {
    const user = userEvent.setup();
    vi.spyOn(predictionApi, 'getProfilePredictionHistory').mockResolvedValue({
      items: [],
      pageNumber: 1,
      pageSize: 10,
      totalCount: 0,
      totalPages: 0,
      hasPreviousPage: false,
      hasNextPage: false,
    });

    const createProfile = vi
      .fn()
      .mockRejectedValueOnce(new Error('Tên bị trùng'))
      .mockRejectedValueOnce('raw-create-fail');
    const updateProfile = vi
      .fn()
      .mockRejectedValueOnce(new Error('Không lưu được'))
      .mockRejectedValueOnce('raw-update-fail')
      .mockResolvedValueOnce({ ...sampleProfile, name: 'Vườn Mới' });
    const deleteProfile = vi
      .fn()
      .mockRejectedValueOnce(new Error('Xóa thất bại'))
      .mockRejectedValueOnce('raw-delete-fail')
      .mockResolvedValueOnce(undefined);

    const { rerenderWith } = renderProfilesRoute({
      profiles: [sampleProfile],
      createProfile,
      updateProfile,
      deleteProfile,
    });

    // Search with no match -> clear search
    const searchInput = screen.getByLabelText('Tìm hồ sơ');
    await user.type(searchInput, 'Không tồn tại');
    expect(screen.getByText('Không có kết quả tìm kiếm')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Xóa tìm kiếm' }));
    expect(screen.getByText('1 hồ sơ của bạn')).toBeInTheDocument();

    // Create errors (Error + non-Error)
    await user.click(screen.getByRole('button', { name: 'Tạo hồ sơ' }));
    await user.type(screen.getByLabelText(/Tên hồ sơ/), 'Vườn Mới');
    await user.click(screen.getByRole('button', { name: 'Tạo hồ sơ' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Tên bị trùng');
    await user.click(screen.getByRole('button', { name: 'Tạo hồ sơ' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tạo hồ sơ.');
    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    await user.click(screen.getByRole('button', { name: 'Bỏ thay đổi' }));

    // Open detail view (empty description fallback + null updatedAt)
    await user.click(screen.getByRole('button', { name: 'Xem chi tiết' }));
    expect(await screen.findByText('Chưa có ghi chú canh tác.')).toBeInTheDocument();

    // Edit errors (Error + non-Error) + cancel + success
    await user.click(screen.getByRole('button', { name: 'Chỉnh sửa' }));
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không lưu được');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể cập nhật hồ sơ.');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByText('Đã cập nhật hồ sơ.')).toBeInTheDocument();

    // Edit cancel returns to detail
    await user.click(screen.getByRole('button', { name: 'Chỉnh sửa' }));
    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(screen.getByRole('heading', { name: 'Vườn Cà Chua Đông' })).toBeInTheDocument();

    // Delete view -> keep profile -> open again -> Error & non-Error -> loading disabled state -> delete success
    await user.click(screen.getByRole('button', { name: 'Xóa hồ sơ' }));
    await user.click(screen.getByRole('button', { name: 'Giữ hồ sơ' }));
    expect(screen.getByRole('heading', { name: 'Vườn Cà Chua Đông' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Xóa hồ sơ' }));
    await user.click(screen.getByRole('button', { name: 'Xóa hồ sơ' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Xóa thất bại');
    await user.click(screen.getByRole('button', { name: 'Xóa hồ sơ' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể xóa hồ sơ.');

    // Missing selected profile state when profiles becomes empty while on detail/delete view
    rerenderWith({ profiles: [] });
    expect(
      screen.getByRole('heading', { name: 'Hồ sơ không tồn tại hoặc không thể truy cập' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Về danh sách hồ sơ' }));
    expect(screen.getByRole('heading', { name: 'Chưa có hồ sơ' })).toBeInTheDocument();
  });
});

describe('AgriculturalProfileHistory edge branches', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('handles load errors/retry, filtering, pagination, and remove error/escape/success flows', async () => {
    const user = userEvent.setup();
    const onView = vi.fn().mockResolvedValue(undefined);
    const onRemoved = vi.fn();

    const getSpy = vi
      .spyOn(predictionApi, 'getProfilePredictionHistory')
      .mockRejectedValueOnce('raw-load-error')
      .mockRejectedValueOnce(new Error('Hết phiên'))
      .mockResolvedValueOnce({
        items: [sampleHistoryItem, sampleHistoryItem2],
        pageNumber: 1,
        pageSize: 10,
        totalCount: 12,
        totalPages: 2,
        hasPreviousPage: false,
        hasNextPage: true,
      })
      .mockResolvedValueOnce({
        items: [sampleHistoryItem2],
        pageNumber: 2,
        pageSize: 10,
        totalCount: 12,
        totalPages: 2,
        hasPreviousPage: true,
        hasNextPage: false,
      })
      .mockResolvedValue({
        items: [sampleHistoryItem, sampleHistoryItem2],
        pageNumber: 1,
        pageSize: 10,
        totalCount: 12,
        totalPages: 2,
        hasPreviousPage: false,
        hasNextPage: true,
      });

    let resolveRemove!: () => void;
    const removeSpy = vi
      .spyOn(predictionApi, 'removePredictionProfile')
      .mockRejectedValueOnce('raw-remove-err')
      .mockRejectedValueOnce(new Error('Không xóa được'))
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            resolveRemove = resolve;
          }),
      );

    render(
      <AgriculturalProfileHistory
        profileId="prof-1"
        token="jwt"
        onView={onView}
        onRemoved={onRemoved}
      />,
    );

    // Non-Error load failure -> fallback message -> Retry -> Error load failure -> Retry -> data
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể tải lịch sử.');
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Hết phiên');
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Cháy lá sớm')).toBeInTheDocument();

    // Filter by plant and search until empty
    await user.selectOptions(screen.getByLabelText('Lọc theo cây'), 'Cà chua');
    expect(screen.queryByText('Khỏe mạnh')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Tìm trong lịch sử'), 'không khớp');
    expect(screen.getByText('Không có kết quả phù hợp với bộ lọc hiện tại.')).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Tìm trong lịch sử'));
    await user.selectOptions(screen.getByLabelText('Lọc theo cây'), '');

    // Pagination next & previous
    await user.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(await screen.findByText('Trang 2')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Trang trước' }));
    expect(await screen.findByText('Trang 1')).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledTimes(5);

    // View saved result
    const firstViewBtn = screen.getAllByRole('button', { name: 'Xem kết quả đã lưu' })[0];
    if (!firstViewBtn) throw new Error('Expected view saved result button');
    await user.click(firstViewBtn);
    expect(onView).toHaveBeenCalledWith(sampleHistoryItem);

    // Open remove dialog -> Escape closes when idle
    const firstRemoveBtn = screen.getAllByRole('button', { name: 'Xóa khỏi hồ sơ' })[0];
    if (!firstRemoveBtn) throw new Error('Expected remove button');
    await user.click(firstRemoveBtn);
    expect(await screen.findByText('Chắc chắn xóa lượt dự đoán khỏi hồ sơ?')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.queryByText('Chắc chắn xóa lượt dự đoán khỏi hồ sơ?')).not.toBeInTheDocument(),
    );

    // Re-open -> non-Error fail -> Error fail -> pending Escape prevented -> success
    const retryRemoveBtn = screen.getAllByRole('button', { name: 'Xóa khỏi hồ sơ' })[0];
    if (!retryRemoveBtn) throw new Error('Expected remove button');
    await user.click(retryRemoveBtn);
    await user.click(screen.getByRole('button', { name: 'Xác nhận xóa' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Không thể xóa lượt dự đoán khỏi hồ sơ.',
    );

    await user.click(screen.getByRole('button', { name: 'Xác nhận xóa' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không xóa được');

    await user.click(screen.getByRole('button', { name: 'Xác nhận xóa' }));
    expect(await screen.findByRole('button', { name: 'Đang xóa...' })).toBeDisabled();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(screen.getByText('Chắc chắn xóa lượt dự đoán khỏi hồ sơ?')).toBeInTheDocument();

    resolveRemove();
    await waitFor(() => expect(onRemoved).toHaveBeenCalledWith('pred-1'));
    expect(removeSpy).toHaveBeenCalledTimes(3);
  });
});
