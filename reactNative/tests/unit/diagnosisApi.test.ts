import { saveGuestPrediction } from '@/features/diagnosis/saveGuestPrediction';
import {
  formatPredictionTimestamp,
  resolveMedicineInfo,
  resolvePlantDiseaseInfo,
  submitPrediction,
  type PredictionResult,
} from '@/features/diagnosis/submitPrediction';
import { MAX_LEAF_IMAGE_BYTES, validateLeafImage } from '@/features/diagnosis/validateLeafImage';

function mockJsonResponse(status: number, body: unknown) {
  return {
    status,
    json: jest.fn(async () => body),
  };
}

function samplePrediction(): PredictionResult {
  return {
    id: 'pred-123',
    imagePath: '/uploads/leaf.jpg',
    confidence: 0.94,
    createdAt: '2026-12-14T02:00:00.000Z',
    predictedPlantDisease: {
      id: 'pd-1',
      plantId: 'plant-1',
      diseaseId: 'disease-1',
      plant: { vietnameseName: 'Cà chua', name: 'Tomato' },
      disease: {
        vietnameseName: 'Đốm mục tiêu',
        name: 'Target Spot',
        description: 'Bệnh nấm phổ biến trên lá cà chua.',
        symptoms: 'Chấm nâu đồng tâm trên phiến lá.',
        treatment: 'Cắt bỏ lá bệnh và giữ tán thông thoáng.',
        prevention: 'Tưới gốc, tránh làm ướt lá buổi tối.',
      },
    },
    predictionDetails: [],
    images: [],
    hasHistoricalSnapshot: false,
    informationPending: false,
    recommendedMedicines: [],
    guestToken: 'guest-tok-abc',
  };
}

describe('validateLeafImage', () => {
  it('accepts valid JPEG and PNG images and formats KiB/MiB labels', () => {
    expect(
      validateLeafImage({
        uri: 'file:///leaf.jpg',
        fileName: 'leaf.jpg',
        mimeType: 'image/jpeg',
        fileSizeBytes: 512 * 1024,
      }),
    ).toEqual({ valid: true, formatLabel: 'JPEG', sizeLabel: '512 KiB' });

    expect(
      validateLeafImage({
        uri: 'file:///leaf.png',
        fileName: 'leaf.png',
        mimeType: 'image/png',
        fileSizeBytes: 2.5 * 1024 * 1024,
      }),
    ).toEqual({ valid: true, formatLabel: 'PNG', sizeLabel: '2,5 MiB' });
  });

  it('falls back to filename extension when mimeType is empty and handles missing size', () => {
    expect(
      validateLeafImage({
        uri: 'file:///photo.jpeg',
        fileName: 'photo.JPEG',
        mimeType: '',
      }),
    ).toEqual({ valid: true, formatLabel: 'JPEG', sizeLabel: 'Không rõ dung lượng' });
  });

  it('rejects HEIC, unsupported formats, empty files, and files exceeding 15 MiB', () => {
    expect(
      validateLeafImage({ uri: 'file:///a.heic', fileName: 'a.heic', mimeType: 'image/heic', fileSizeBytes: 1000 }),
    ).toMatchObject({ valid: false, error: 'unsupported-heic' });

    expect(
      validateLeafImage({ uri: 'file:///a.webp', fileName: 'a.webp', mimeType: 'image/webp', fileSizeBytes: 1000 }),
    ).toMatchObject({ valid: false, error: 'unsupported-format' });

    expect(
      validateLeafImage({ uri: 'file:///a.jpg', fileName: 'a.jpg', mimeType: 'image/jpeg', fileSizeBytes: 0 }),
    ).toMatchObject({ valid: false, error: 'empty-file' });

    expect(
      validateLeafImage({
        uri: 'file:///big.jpg',
        fileName: 'big.jpg',
        mimeType: 'image/jpeg',
        fileSizeBytes: MAX_LEAF_IMAGE_BYTES + 1,
      }),
    ).toMatchObject({ valid: false, error: 'too-large' });
  });
});

describe('prediction metadata helpers', () => {
  it('resolves Vietnamese names before English fallbacks in resolvePlantDiseaseInfo', () => {
    const info = resolvePlantDiseaseInfo(samplePrediction().predictedPlantDisease);
    expect(info).toEqual({
      plantName: 'Cà chua',
      diseaseName: 'Đốm mục tiêu',
      description: 'Bệnh nấm phổ biến trên lá cà chua.',
      symptoms: 'Chấm nâu đồng tâm trên phiến lá.',
      careInstructions: 'Cắt bỏ lá bệnh và giữ tán thông thoáng.',
      prevention: 'Tưới gốc, tránh làm ướt lá buổi tối.',
    });

    const fallback = resolvePlantDiseaseInfo({
      id: 'pd-2',
      plantId: 'p-2',
      diseaseId: 'd-2',
      plantName: 'Tomato',
      className: 'Tomato_Early_blight',
    });
    expect(fallback.plantName).toBe('Tomato');
    expect(fallback.diseaseName).toBe('Tomato_Early_blight');
  });

  it('normalizes medicine info and timestamps gracefully', () => {
    expect(
      resolveMedicineInfo(
        {
          medicineId: 'med-1',
          productName: 'Thuốc A',
          activeIngredient: 'Mancozeb',
          labelDirections: 'Pha theo nhãn',
          safetyWarning: 'Đeo găng tay',
          sourceUrl: 'https://example.gov.vn/med',
        },
        0,
      ),
    ).toEqual({
      key: 'med-1',
      name: 'Thuốc A',
      activeIngredient: 'Mancozeb',
      usageInstructions: 'Pha theo nhãn',
      warnings: 'Đeo găng tay',
      source: 'https://example.gov.vn/med',
    });

    expect(resolveMedicineInfo({}, 3)).toEqual({
      key: 'med-3',
      name: 'Thuốc tham khảo',
      activeIngredient: undefined,
      usageInstructions: undefined,
      warnings: undefined,
      source: undefined,
    });

    expect(formatPredictionTimestamp('')).toBeUndefined();
    expect(formatPredictionTimestamp('not-a-date')).toBe('not-a-date');
    expect(formatPredictionTimestamp('2026-12-14T02:05:00.000Z')).toMatch(/^\d{2}\/\d{2}\/2026 \d{2}:\d{2}$/);
  });
});

describe('submitPrediction', () => {
  it('uploads guest image without Authorization header and returns parsed prediction', async () => {
    const prediction = samplePrediction();
    const request = jest.fn(async () => mockJsonResponse(201, prediction));

    const result = await submitPrediction({
      uri: 'file:///leaf.jpg',
      fileName: 'leaf.jpg',
      mimeType: 'image/jpeg',
      isAuthenticated: false,
      readToken: async () => 'should-not-be-used',
      request,
      apiOrigin: 'http://127.0.0.1:5080',
      allowHttp: true,
    });

    expect(result).toEqual({ kind: 'succeeded', result: prediction });
    expect(request).toHaveBeenCalledTimes(1);
    const [url, init] = request.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://127.0.0.1:5080/api/predictions');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('attaches Bearer token and agriculturalProfileId for authenticated uploads', async () => {
    const prediction = samplePrediction();
    const request = jest.fn(async () => mockJsonResponse(200, prediction));

    const result = await submitPrediction({
      uri: 'file:///leaf.jpg',
      fileName: 'leaf.jpg',
      mimeType: 'image/jpeg',
      isAuthenticated: true,
      profileId: 'prof-99',
      readToken: async () => 'jwt-token-123',
      request,
      apiOrigin: 'https://api.agrivision.example',
    });

    expect(result.kind).toBe('succeeded');
    const [, init] = request.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer jwt-token-123');
    expect(init.body).toBeInstanceOf(FormData);
  });

  it('handles missing token, 401, 422/500, malformed body, invalid origin, network, timeout, and cancel', async () => {
    const base = {
      uri: 'file:///leaf.jpg',
      fileName: 'leaf.jpg',
      mimeType: 'image/jpeg',
      isAuthenticated: true,
      readToken: async () => 'jwt',
      apiOrigin: 'https://api.agrivision.example',
    };

    expect(await submitPrediction({ ...base, readToken: async () => null, request: jest.fn() })).toEqual({
      kind: 'unauthorized',
    });

    expect(
      await submitPrediction({ ...base, apiOrigin: 'http://insecure.example', allowHttp: false, request: jest.fn() }),
    ).toEqual({ kind: 'error', reason: 'service' });

    expect(
      await submitPrediction({ ...base, request: jest.fn(async () => mockJsonResponse(401, {})) }),
    ).toEqual({ kind: 'unauthorized' });

    expect(
      await submitPrediction({ ...base, request: jest.fn(async () => mockJsonResponse(422, { message: 'unsupported' })) }),
    ).toEqual({ kind: 'error', reason: 'service' });

    expect(
      await submitPrediction({ ...base, request: jest.fn(async () => mockJsonResponse(200, { invalid: true })) }),
    ).toEqual({ kind: 'error', reason: 'service' });

    expect(
      await submitPrediction({
        ...base,
        request: jest.fn(async () => {
          throw new Error('offline');
        }),
      }),
    ).toEqual({ kind: 'error', reason: 'network' });

    const preAborted = new AbortController();
    preAborted.abort();
    expect(await submitPrediction({ ...base, signal: preAborted.signal, request: jest.fn() })).toEqual({
      kind: 'cancelled',
    });

    const timeoutResult = await submitPrediction({
      ...base,
      timeoutMs: 15,
      request: (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    });
    expect(timeoutResult).toEqual({ kind: 'error', reason: 'timeout' });
  });
});

describe('saveGuestPrediction', () => {
  const baseDeps = {
    guestToken: 'guest-token-1',
    readToken: async () => 'bearer-tok',
    apiOrigin: 'https://api.agrivision.example',
  };

  it('returns saved on 200/201 and expired on 400/404/410', async () => {
    const request = jest.fn(async () => mockJsonResponse(201, {}));
    expect(await saveGuestPrediction({ ...baseDeps, request })).toEqual({ kind: 'saved' });
    const [url, init] = request.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.agrivision.example/api/predictions/guest/save');
    expect(init.body).toBe(JSON.stringify({ guestToken: 'guest-token-1' }));

    for (const status of [400, 404, 410]) {
      expect(
        await saveGuestPrediction({ ...baseDeps, request: jest.fn(async () => mockJsonResponse(status, {})) }),
      ).toEqual({ kind: 'expired' });
    }
  });

  it('classifies unauthorized, invalid origin, service, network, timeout, and pre-aborted errors', async () => {
    expect(await saveGuestPrediction({ ...baseDeps, readToken: async () => null, request: jest.fn() })).toEqual({
      kind: 'unauthorized',
    });
    expect(
      await saveGuestPrediction({ ...baseDeps, request: jest.fn(async () => mockJsonResponse(401, {})) }),
    ).toEqual({ kind: 'unauthorized' });
    expect(
      await saveGuestPrediction({ ...baseDeps, apiOrigin: 'ftp://bad.host', request: jest.fn() }),
    ).toEqual({ kind: 'error', reason: 'service' });
    expect(
      await saveGuestPrediction({ ...baseDeps, request: jest.fn(async () => mockJsonResponse(503, {})) }),
    ).toEqual({ kind: 'error', reason: 'service' });
    expect(
      await saveGuestPrediction({
        ...baseDeps,
        request: jest.fn(async () => {
          throw new Error('network down');
        }),
      }),
    ).toEqual({ kind: 'error', reason: 'network' });

    const preAborted = new AbortController();
    preAborted.abort();
    expect(await saveGuestPrediction({ ...baseDeps, signal: preAborted.signal, request: jest.fn() })).toEqual({
      kind: 'cancelled',
    });

    const timedOut = await saveGuestPrediction({
      ...baseDeps,
      timeoutMs: 15,
      request: (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('timeout')));
        }),
    });
    expect(timedOut).toEqual({ kind: 'error', reason: 'timeout' });
  });
});
