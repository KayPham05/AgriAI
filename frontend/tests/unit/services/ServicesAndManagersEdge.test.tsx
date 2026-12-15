import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlantDiseaseManager } from '@/features/knowledge/PlantDiseaseManager';
import * as authApi from '@/services/authApi';
import * as knowledgeApi from '@/services/knowledgeApi';
import * as predictionApi from '@/services/predictionApi';
import * as sessionFetchMod from '@/services/sessionFetch';

describe('authApi edge branches', () => {
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('maps error arrays, non-object bodies, and non-string messages to fallback errors', async () => {
    vi.spyOn(sessionFetchMod, 'sessionFetch')
      .mockResolvedValueOnce(new Response('not-json', { status: 400 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ errors: [{ error: 'Email không hợp lệ' }] }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 12345 }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    await expect(authApi.login({ email: 'a@b.c', password: '123' })).rejects.toThrow(
      'Yêu cầu chưa thể hoàn tất. Vui lòng thử lại.',
    );
    await expect(authApi.login({ email: 'a@b.c', password: '123' })).rejects.toThrow(
      'Email không hợp lệ',
    );
    await expect(authApi.login({ email: 'a@b.c', password: '123' })).rejects.toThrow(
      'Yêu cầu chưa thể hoàn tất. Vui lòng thử lại.',
    );
  });

  it('updates stored user safely, ignores mismatched/corrupt cache, restores session, and revokes session', async () => {
    const userA: authApi.AuthUser = {
      id: 'u-1',
      fullName: 'A',
      email: 'a@example.com',
      role: 'User',
      createdAt: '2026-01-01T00:00:00Z',
    };
    authApi.saveAuthSession({ token: 'tok', user: userA }, true);
    sessionStorage.setItem('leafai_auth_session', '{bad-json');

    // Mismatched user id does not overwrite
    authApi.updateStoredAuthUser({ ...userA, id: 'u-other', fullName: 'Other' });
    expect(JSON.parse(localStorage.getItem('leafai_auth_session') ?? '{}').user.fullName).toBe('A');

    // Matching user id updates
    authApi.updateStoredAuthUser({ ...userA, fullName: 'Updated A' });
    expect(JSON.parse(localStorage.getItem('leafai_auth_session') ?? '{}').user.fullName).toBe(
      'Updated A',
    );

    // Missing token clears storage
    localStorage.setItem('leafai_auth_session', JSON.stringify({ token: '', user: userA }));
    expect(await authApi.restoreAuthSession()).toBeNull();
    expect(localStorage.getItem('leafai_auth_session')).toBeNull();

    // Preserves storage when getSessionIssue() is active
    authApi.saveAuthSession({ token: 'tok-revoked', user: userA }, true);
    vi.spyOn(sessionFetchMod, 'getSessionIssue').mockReturnValue({
      token: 'tok-revoked',
      code: 'admin_logout',
      message: 'Revoked',
    });
    vi.spyOn(sessionFetchMod, 'sessionFetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 }),
    );
    expect(await authApi.restoreAuthSession()).toBeNull();
    expect(localStorage.getItem('leafai_auth_session')).not.toBeNull();

    // revokeSession allows 401 and throws on 500
    vi.spyOn(sessionFetchMod, 'sessionFetch')
      .mockResolvedValueOnce(new Response('', { status: 401 }))
      .mockResolvedValueOnce(new Response('', { status: 500 }));
    await expect(authApi.revokeSession('tok')).resolves.toBeUndefined();
    await expect(authApi.revokeSession('tok')).rejects.toThrow('Chưa thể thu hồi phiên đăng nhập.');
  });
});

describe('predictionApi edge branches', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('maps medium/low confidence, name fallbacks, detail error codes, and upload progress', async () => {
    const baseDto = {
      id: 'p-1',
      imagePath: '/img.jpg',
      imagePublicId: null,
      predictedPlantDisease: {
        id: 'pd-1',
        plantId: 'pl-1',
        diseaseId: 'd-1',
        className: 'Ca_chua___Chay_la_som',
        classIndex: 0,
        isActive: true,
        plant: {
          id: 'pl-1',
          name: 'Tomato',
          vietnameseName: null,
          scientificName: null,
          description: null,
          isActive: true,
          createdAt: '2026-01-01T00:00:00Z',
          category: 'Vegetable',
        },
        disease: {
          id: 'd-1',
          name: 'Early Blight',
          vietnameseName: null,
          description: null,
          symptoms: null,
          treatment: null,
          prevention: null,
          isActive: true,
          createdAt: '2026-01-01T00:00:00Z',
        },
      },
      confidence: 0.72,
      predictionDetails: [],
      createdAt: '2026-12-10T10:00:00Z',
    };

    const med = predictionApi.mapPredictionResult(baseDto);
    expect(med.confidenceCategory).toBe('Độ tin cậy trung bình');
    expect(med.plant).toBe('Tomato');
    expect(med.prediction).toBe('Early Blight');

    const low = predictionApi.mapPredictionResult({ ...baseDto, confidence: 0.4 });
    expect(low.confidenceCategory).toBe('Độ tin cậy thấp');

    // History fallback to plantName / diseaseName and detail error fallback
    vi.spyOn(sessionFetchMod, 'sessionFetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                id: 'h-1',
                imagePath: '/h.jpg',
                plantName: 'Tomato',
                plantVietnameseName: '',
                diseaseName: 'Healthy',
                diseaseVietnameseName: '',
                confidence: 0.9,
                createdAt: '2026-12-10T10:00:00Z',
              },
            ],
            pageNumber: 1,
            pageSize: 10,
            totalCount: 1,
            totalPages: 1,
            hasPreviousPage: false,
            hasNextPage: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ detail: 'Chi tiết lỗi', errorCode: 'UNSUPPORTED_SPECIES' }), {
          status: 422,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(new Response('plain-error', { status: 502 }));

    const hist = await predictionApi.getProfilePredictionHistory('prof-1', 'tok');
    expect(hist.items[0]?.plant).toBe('Tomato');
    expect(hist.items[0]?.prediction).toBe('Healthy');

    await expect(predictionApi.getProfilePredictionHistory('prof-1', 'tok')).rejects.toThrow(
      'Chi tiết lỗi',
    );
    await expect(predictionApi.getProfilePredictionHistory('prof-1', 'tok')).rejects.toThrow(
      'Backend trả về lỗi 502.',
    );

    // XHR upload.onprogress (lengthComputable true/false) + onload
    class FakeXHR {
      upload: { onprogress?: (e: ProgressEvent) => void; onload?: () => void } = {};
      onload?: () => void;
      onerror?: () => void;
      ontimeout?: () => void;
      onabort?: () => void;
      status = 200;
      response: unknown = baseDto;
      responseType = '';
      timeout = 0;
      open = vi.fn();
      setRequestHeader = vi.fn();
      abort = vi.fn();
      send = vi.fn(() => {
        this.upload.onprogress?.({
          lengthComputable: false,
          loaded: 10,
          total: 0,
        } as ProgressEvent);
        this.upload.onprogress?.({
          lengthComputable: true,
          loaded: 50,
          total: 100,
        } as ProgressEvent);
        this.upload.onload?.();
        this.onload?.();
        // Second onload hits settled guard
        this.onload?.();
      });
    }
    vi.stubGlobal('XMLHttpRequest', FakeXHR);

    const progress = vi.fn();
    const complete = vi.fn();
    const res = await predictionApi.createPrediction(
      new File(['img'], 'leaf.jpg', { type: 'image/jpeg' }),
      { onUploadProgress: progress, onUploadComplete: complete },
    );
    expect(progress).toHaveBeenCalledWith(50);
    expect(complete).toHaveBeenCalledTimes(1);
    expect(res.dto.id).toBe('p-1');
  });
});

describe('PlantDiseaseManager edge branches', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('handles load error, linking new disease (error + success), toggling availability (error + success), and inactive plant', async () => {
    const user = userEvent.setup();
    const onBusyChange = vi.fn();
    const onChange = vi.fn();

    const loadPairsSpy = vi
      .spyOn(knowledgeApi, 'loadAllPairs')
      .mockRejectedValueOnce(new Error('Lỗi tải liên kết'))
      .mockResolvedValueOnce([
        {
          id: 'pd-1',
          plantId: 'p-1',
          diseaseId: 'd-1',
          plantName: 'Cà chua',
          diseaseName: 'Cháy lá sớm',
          className: 'Ca_chua___Chay_la_som',
          isActive: true,
        } as unknown as knowledgeApi.PlantDiseasePair,
      ]);

    const reqSpy = vi
      .spyOn(knowledgeApi, 'catalogRequest')
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { id: 'd-1', name: 'Chay_la_som', vietnameseName: 'Cháy lá sớm', isActive: true },
        { id: 'd-2', name: 'Moc_suong', vietnameseName: 'Mốc sương', isActive: true },
      ]);

    const { rerender } = render(
      <PlantDiseaseManager
        token="jwt"
        plantId="p-1"
        onBusyChange={onBusyChange}
        onChange={onChange}
      />,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Lỗi tải liên kết');
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(loadPairsSpy).toHaveBeenCalledTimes(2));

    // Link new disease d-2: fail then succeed
    await user.click(screen.getByRole('button', { name: 'Bệnh hoặc tình trạng mới' }));
    await user.click(screen.getByRole('option', { name: 'Mốc sương' }));

    reqSpy.mockRejectedValueOnce(new Error('Không thể liên kết')).mockResolvedValueOnce({
      id: 'pd-2',
      plantId: 'p-1',
      diseaseId: 'd-2',
      plantName: 'Cà chua',
      diseaseName: 'Mốc sương',
      isActive: true,
    });

    await user.click(screen.getByRole('button', { name: /Thêm liên kết/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể liên kết');

    await user.click(screen.getByRole('button', { name: /Thêm liên kết/ }));
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));

    // Toggle availability on existing pair: open confirm -> fail then succeed
    reqSpy.mockRejectedValueOnce(new Error('Không thể đổi trạng thái')).mockResolvedValueOnce({
      id: 'pd-1',
      plantId: 'p-1',
      diseaseId: 'd-1',
      plantName: 'Cà chua',
      diseaseName: 'Cháy lá sớm',
      isActive: false,
    });

    const stopButtons = screen.getAllByRole('button', { name: /Ngừng liên kết/ });
    const firstStopBtn = stopButtons[0];
    if (!firstStopBtn) throw new Error('Expected unlink button');
    await user.click(firstStopBtn);
    await user.click(screen.getByRole('button', { name: /Xác nhận|Ngừng/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Không thể đổi trạng thái');

    const nextStopBtn = screen.getAllByRole('button', { name: /Ngừng liên kết/ })[0];
    if (!nextStopBtn) throw new Error('Expected unlink button');
    await user.click(nextStopBtn);
    await user.click(screen.getByRole('button', { name: /Xác nhận|Ngừng/ }));
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(2));

    // Inactive plant disables fieldset
    rerender(<PlantDiseaseManager token="jwt" plantId="p-1" plantActive={false} />);
    expect(screen.getByRole('button', { name: /Thêm liên kết/ })).toBeDisabled();
  });
});
