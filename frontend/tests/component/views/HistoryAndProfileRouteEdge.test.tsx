import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProfileRoute } from '@/features/profile/ProfileRoute';
import { useActivePlants } from '@/hooks/useActivePlants';
import { AuthContext, FeedbackContext, HistoryContext } from '@/providers/AppContexts';
import * as agriculturalProfileApi from '@/services/agriculturalProfileApi';
import * as catalogApi from '@/services/catalogApi';
import * as sessionFetchMod from '@/services/sessionFetch';
import * as userApi from '@/services/userApi';
import type { DiagnosisResult } from '@/types';
import { HistoryPage } from '@/views/HistoryPage';

const sampleHistory: DiagnosisResult[] = [
  {
    id: 'h-1',
    agriculturalProfileId: 'prof-1',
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
  },
  {
    id: 'h-2',
    agriculturalProfileId: 'prof-2',
    timestamp: '11:00 10/12/2026',
    plant: 'Cà chua',
    prediction: 'Khỏe mạnh',
    confidence: 0.95,
    confidenceCategory: 'Độ tin cậy cao',
    top_predictions: [{ label: 'Khỏe mạnh', confidence: 0.95, isHealthy: true }],
    originalImageUrl: '/img/2.jpg',
    gradcam_url: '',
    severity: null,
    isHealthy: true,
    modelVersion: 'dinov2-base-kd',
  },
];

describe('HistoryPage filter, sheet, and view mode branches', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('filters by agricultural profile sheet, chips, result status, and toggles list/grid views', async () => {
    const origScroll = HTMLElement.prototype.scrollIntoView;
    const origHasPointer = HTMLElement.prototype.hasPointerCapture;
    HTMLElement.prototype.scrollIntoView = vi.fn();
    HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
    try {
      const user = userEvent.setup();
      render(
        <HistoryPage
          history={sampleHistory}
          profiles={[
            {
              id: 'prof-1',
              userId: 'u-1',
              name: 'Luống Đông',
              description: null,
              createdAt: '2026-01-01T00:00:00Z',
              updatedAt: null,
              predictionCount: 1,
            },
            {
              id: 'prof-2',
              userId: 'u-1',
              name: 'Luống Tây',
              description: null,
              createdAt: '2026-01-01T00:00:00Z',
              updatedAt: null,
              predictionCount: 1,
            },
          ]}
          onDeleteResult={vi.fn()}
          onSelectResult={vi.fn()}
          onNavigateDiagnose={vi.fn()}
        />,
      );

      // Open profile filter sheet -> check both -> uncheck one -> clear -> check both -> apply
      await user.click(screen.getByRole('button', { name: 'Bộ lọc hồ sơ' }));
      const eastCheckbox = await screen.findByLabelText('Luống Đông');
      const westCheckbox = screen.getByLabelText('Luống Tây');
      await user.click(eastCheckbox);
      await user.click(westCheckbox);
      await user.click(westCheckbox);
      await user.click(screen.getByRole('button', { name: 'Xóa lọc' }));
      await user.click(eastCheckbox);
      await user.click(westCheckbox);
      await user.click(screen.getByRole('button', { name: 'Áp dụng' }));

      // Active chips appear -> remove one chip -> clear all
      expect(screen.getByRole('button', { name: 'Bộ lọc hồ sơ (2)' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Bỏ lọc Luống Đông' }));
      expect(screen.getByRole('button', { name: 'Bộ lọc hồ sơ (1)' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Xóa tất cả' }));
      expect(screen.getByRole('button', { name: 'Bộ lọc hồ sơ' })).toBeInTheDocument();

      // Toggle list <-> grid view and result filter
      await user.click(screen.getByRole('button', { name: 'Dạng lưới' }));
      expect(screen.getByRole('button', { name: 'Dạng lưới' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await user.click(screen.getByRole('button', { name: 'Dạng danh sách' }));
      expect(screen.getByRole('button', { name: 'Dạng danh sách' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );

      // Open Radix Select with keyboard (jsdom lacks pointer capture APIs)
      const resultCombo = screen.getByRole('combobox', { name: 'Kết quả' });
      resultCombo.focus();
      await user.keyboard('{Enter}');
      await user.click(await screen.findByRole('option', { name: 'Dự đoán khỏe mạnh' }));
      expect(screen.queryByText('Cháy lá sớm')).not.toBeInTheDocument();
      resultCombo.focus();
      await user.keyboard('{Enter}');
      await user.click(await screen.findByRole('option', { name: 'Dự đoán có bệnh' }));
      expect(screen.getByText('Cháy lá sớm')).toBeInTheDocument();
    } finally {
      HTMLElement.prototype.scrollIntoView = origScroll;
      HTMLElement.prototype.hasPointerCapture = origHasPointer;
    }
  });
});

describe('ProfileRoute guest and authenticated branches', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders guest ProfilePage when signed out and UserProfilePage when signed in', async () => {
    const user = userEvent.setup();
    const openAuthentication = vi.fn();
    vi.spyOn(userApi, 'getUserProfile').mockResolvedValue({
      id: 'u-1',
      fullName: 'Nông Dân An',
      email: 'an@example.com',
      role: 'User',
      isActive: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: null,
      emailVerifiedAt: null,
      avatarUrl: null,
    });

    const wrap = (
      session: {
        token: string;
        user: { id: string; fullName: string; email: string; role: string; createdAt: string };
      } | null,
    ) => (
      <AuthContext.Provider
        value={{
          session,
          profile: {
            name: 'Khách',
            email: '',
            role: 'User',
            location: '',
            joinedDate: '',
            avatarUrl: '',
          },
          openAuthentication,
          logout: vi.fn(),
          updateProfile: vi.fn(),
          updateAccount: vi.fn(),
        }}
      >
        <HistoryContext.Provider
          value={{
            history: [],
            addPrediction: vi.fn(),
            deleteHistoryItem: vi.fn().mockResolvedValue(undefined),
            viewHistoryItem: vi.fn().mockResolvedValue(undefined),
          }}
        >
          <FeedbackContext.Provider
            value={{
              notifications: [],
              openNotifications: vi.fn(),
            }}
          >
            <ProfileRoute />
          </FeedbackContext.Provider>
        </HistoryContext.Provider>
      </AuthContext.Provider>
    );

    const { rerender } = render(wrap(null));
    await user.click(screen.getByRole('button', { name: /Đăng nhập/ }));
    expect(openAuthentication).toHaveBeenCalledWith('login');

    rerender(
      wrap({
        token: 'jwt-1',
        user: {
          id: 'u-1',
          fullName: 'Nông Dân An',
          email: 'an@example.com',
          role: 'User',
          createdAt: '2026-01-01T00:00:00Z',
        },
      }),
    );
    expect(await screen.findByText('Hồ sơ của bạn')).toBeInTheDocument();
  });
});

describe('useActivePlants and agriculturalProfileApi edge branches', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('handles load failure, retry success, and unmount abort in useActivePlants', async () => {
    const user = userEvent.setup();
    let resolvePending!: (items: never[]) => void;
    vi.spyOn(catalogApi, 'getPlants')
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce([
        {
          id: 'tomato',
          name: 'Cà chua',
          scientificName: 'Solanum lycopersicum',
          category: 'Khác',
          description: 'Mô tả',
          imageUrl: '/img/tomato.jpg',
          detectableCount: 10,
          conditions: [],
        },
      ])
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePending = resolve;
          }),
      );

    function Harness() {
      const { plants, error, loading, retry } = useActivePlants();
      return (
        <div>
          <span>{loading ? 'loading' : 'ready'}</span>
          {error && <p role="alert">{error}</p>}
          <span>{plants.map((p) => p.name).join(',')}</span>
          <button type="button" onClick={retry}>
            Thử lại
          </button>
        </div>
      );
    }

    const { unmount } = render(<Harness />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Chưa thể tải danh mục cây trồng.');
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Cà chua')).toBeInTheDocument();

    // Trigger pending request and unmount before resolution to exercise abort guard
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    unmount();
    await act(async () => {
      resolvePending([]);
      await Promise.resolve();
    });
  });

  it('covers getAgriculturalProfile, 204 delete, non-JSON fallback errors, and missing json method', async () => {
    vi.spyOn(sessionFetchMod, 'sessionFetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 'p-1',
            userId: 'u-1',
            name: 'Vườn',
            description: null,
            createdAt: '2026-01-01T00:00:00Z',
            updatedAt: null,
            predictionCount: 0,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: 'Hồ sơ không tồn tại' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(new Response('bad-gateway', { status: 502 }))
      .mockResolvedValueOnce({ ok: false, status: 500 } as unknown as Response);

    const profile = await agriculturalProfileApi.getAgriculturalProfile('p-1', 'jwt');
    expect(profile.name).toBe('Vườn');
    await expect(
      agriculturalProfileApi.deleteAgriculturalProfile('p-1', 'jwt'),
    ).resolves.toBeUndefined();
    await expect(agriculturalProfileApi.getAgriculturalProfile('p-2', 'jwt')).rejects.toThrow(
      'Hồ sơ không tồn tại',
    );
    await expect(agriculturalProfileApi.getAgriculturalProfile('p-3', 'jwt')).rejects.toThrow(
      'Backend trả về lỗi 502.',
    );
    await expect(agriculturalProfileApi.getAgriculturalProfile('p-4', 'jwt')).rejects.toThrow(
      'Backend trả về lỗi 500.',
    );
    await waitFor(() => expect(sessionFetchMod.sessionFetch).toHaveBeenCalledTimes(5));
  });
});
