import {
  buildHistoryQueryUrl,
  fetchHistoryList,
  validateDateRange,
} from '@/features/history/fetchHistoryList';
import {
  assignPredictionProfile,
  deletePrediction,
  fetchAuthorizedPredictionImage,
  fetchPredictionDetail,
  removePredictionProfile,
} from '@/features/history/predictionDetailApi';

function mockJsonResponse(status: number, body?: unknown) {
  return {
    status,
    json: jest.fn(async () => body),
  };
}

describe('history query helpers', () => {
  it('builds encoded history query URLs and rejects unsafe origins', () => {
    expect(
      buildHistoryQueryUrl(
        'https://api.agrivision.example',
        false,
        { agriculturalProfileId: ' prof-1 ', plantId: 'p-1', diseaseId: '  ' },
        2,
        10,
      ),
    ).toBe('https://api.agrivision.example/api/predictions?pageNumber=2&pageSize=10&agriculturalProfileId=prof-1&plantId=p-1');

    expect(buildHistoryQueryUrl('http://127.0.0.1:5080', false, {}, 1, 10)).toBeNull();
    expect(buildHistoryQueryUrl('https://user:pass@api.example', false, {}, 1, 10)).toBeNull();
    expect(buildHistoryQueryUrl('https://api.example/extra', false, {}, 1, 10)).toBeNull();
  });

  it('validates date filter ranges accurately', () => {
    expect(validateDateRange(undefined, '2026-12-14')).toBeNull();
    expect(validateDateRange('2026-12-01', '2026-12-14')).toBeNull();
    expect(validateDateRange('bad-date', '2026-12-14')).toBe('Định dạng ngày lọc chưa hợp lệ.');
    expect(validateDateRange('2026-12-15', '2026-12-14')).toBe('Ngày bắt đầu không được lớn hơn ngày kết thúc.');
  });
});

describe('fetchHistoryList', () => {
  const baseDeps = {
    readToken: async () => 'jwt-token',
    apiOrigin: 'https://api.agrivision.example',
  };

  it('parses history items, active vs expired images, and pagination flags', async () => {
    const request = jest.fn(async () =>
      mockJsonResponse(200, {
        totalCount: 12,
        items: [
          {
            id: 'pred-1',
            plantVietnameseName: 'Cà chua',
            diseaseVietnameseName: 'Đốm mục tiêu',
            confidence: 0.938,
            createdAt: '2026-12-14T01:00:00Z',
            agriculturalProfileId: 'prof-1',
            images: [{ id: 'img-1', isExpired: false }],
          },
          {
            id: 'pred-2',
            plantName: 'Tomato',
            diseaseName: 'Healthy',
            confidence: 0.99,
            createdAt: '2026-12-13T01:00:00Z',
            images: [{ id: 'img-2', isExpired: true }],
          },
          { invalid: true },
        ],
      }),
    );

    const result = await fetchHistoryList({ ...baseDeps, pageNumber: 1, pageSize: 10, request });
    expect(result).toEqual({
      kind: 'loaded',
      pageNumber: 1,
      totalCount: 12,
      hasMore: true,
      items: [
        {
          id: 'pred-1',
          plantName: 'Cà chua',
          diseaseName: 'Đốm mục tiêu',
          confidence: 0.938,
          createdAt: '2026-12-14T01:00:00Z',
          isImageExpired: false,
          agriculturalProfileId: 'prof-1',
          imageId: 'img-1',
        },
        {
          id: 'pred-2',
          plantName: 'Tomato',
          diseaseName: 'Healthy',
          confidence: 0.99,
          createdAt: '2026-12-13T01:00:00Z',
          isImageExpired: true,
          agriculturalProfileId: null,
        },
      ],
    });
  });

  it('handles invalid filter, unauthorized, bad body, network, timeout, and cancel', async () => {
    const request = jest.fn();
    expect(
      await fetchHistoryList({
        ...baseDeps,
        filter: { fromDate: '2026-12-20', toDate: '2026-12-10' },
        request,
      }),
    ).toEqual({ kind: 'invalid-filter', message: 'Ngày bắt đầu không được lớn hơn ngày kết thúc.' });
    expect(request).not.toHaveBeenCalled();

    expect(await fetchHistoryList({ ...baseDeps, readToken: async () => null, request: jest.fn() })).toEqual({
      kind: 'unauthorized',
    });
    expect(await fetchHistoryList({ ...baseDeps, request: jest.fn(async () => mockJsonResponse(401, {})) })).toEqual({
      kind: 'unauthorized',
    });
    expect(await fetchHistoryList({ ...baseDeps, request: jest.fn(async () => mockJsonResponse(200, {})) })).toEqual({
      kind: 'error',
      reason: 'service',
    });
    expect(
      await fetchHistoryList({
        ...baseDeps,
        request: jest.fn(async () => {
          throw new Error('offline');
        }),
      }),
    ).toEqual({ kind: 'error', reason: 'network' });

    const preAborted = new AbortController();
    preAborted.abort();
    expect(await fetchHistoryList({ ...baseDeps, signal: preAborted.signal, request: jest.fn() })).toEqual({
      kind: 'cancelled',
    });

    const timedOut = await fetchHistoryList({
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

describe('predictionDetailApi', () => {
  const baseDeps = {
    readToken: async () => 'jwt-token',
    apiOrigin: 'https://api.agrivision.example',
  };

  it('fetches prediction detail and maps 404/401/empty-id states', async () => {
    const detail = { id: 'pred-1', confidence: 0.91 };
    expect(
      await fetchPredictionDetail('pred-1', { ...baseDeps, request: jest.fn(async () => mockJsonResponse(200, detail)) }),
    ).toEqual({ kind: 'loaded', detail });

    expect(await fetchPredictionDetail('   ', { ...baseDeps, request: jest.fn() })).toEqual({ kind: 'not-found' });
    expect(
      await fetchPredictionDetail('missing', { ...baseDeps, request: jest.fn(async () => mockJsonResponse(404)) }),
    ).toEqual({ kind: 'not-found' });
    expect(
      await fetchPredictionDetail('pred-1', { ...baseDeps, request: jest.fn(async () => mockJsonResponse(401)) }),
    ).toEqual({ kind: 'unauthorized' });
  });

  it('assigns, removes profile, and deletes prediction with expected methods and URLs', async () => {
    const assignReq = jest.fn(async (_url: string, _init: RequestInit) => mockJsonResponse(204));
    expect(await assignPredictionProfile('pred-1', 'prof-2', { ...baseDeps, request: assignReq })).toEqual({
      kind: 'ok',
    });
    expect(assignReq.mock.calls[0]?.[0]).toBe('https://api.agrivision.example/api/predictions/pred-1/agricultural-profile');
    expect(assignReq.mock.calls[0]?.[1].method).toBe('PUT');

    const removeReq = jest.fn(async (_url: string, _init: RequestInit) => mockJsonResponse(204));
    expect(await removePredictionProfile('pred-1', 'prof-2', { ...baseDeps, request: removeReq })).toEqual({
      kind: 'ok',
    });
    expect(removeReq.mock.calls[0]?.[0]).toBe(
      'https://api.agrivision.example/api/predictions/pred-1/agricultural-profile/prof-2',
    );
    expect(removeReq.mock.calls[0]?.[1].method).toBe('DELETE');

    const deleteReq = jest.fn(async (_url: string, _init: RequestInit) => mockJsonResponse(204));
    expect(await deletePrediction('pred-1', { ...baseDeps, request: deleteReq })).toEqual({ kind: 'ok' });
    expect(deleteReq.mock.calls[0]?.[0]).toBe('https://api.agrivision.example/api/predictions/pred-1');

    expect(
      await deletePrediction('pred-missing', { ...baseDeps, request: jest.fn(async () => mockJsonResponse(404)) }),
    ).toEqual({ kind: 'not-found' });
    expect(
      await deletePrediction('pred-1', { ...baseDeps, request: jest.fn(async () => mockJsonResponse(500)) }),
    ).toEqual({ kind: 'error', reason: 'service' });
  });

  it('encodes authorized binary prediction image to base64 data URI and handles errors', async () => {
    const bytes = new Uint8Array([72, 105, 33]); // "Hi!" -> "SGkh"
    const request = jest.fn(async () => ({
      status: 200,
      headers: new Headers({ 'content-type': 'image/png; charset=binary' }),
      arrayBuffer: async () => bytes.buffer,
    }));

    const dataUri = await fetchAuthorizedPredictionImage('pred-1', 'img-1', { ...baseDeps, request });
    expect(dataUri).toBe('data:image/png;base64,SGkh');

    expect(
      await fetchAuthorizedPredictionImage('pred-1', 'img-1', {
        ...baseDeps,
        request: jest.fn(async () => ({
          status: 404,
          headers: new Headers(),
          arrayBuffer: async () => new ArrayBuffer(0),
        })),
      }),
    ).toBeNull();

    expect(
      await fetchAuthorizedPredictionImage('pred-1', 'img-1', {
        ...baseDeps,
        readToken: async () => null,
        request: jest.fn(),
      }),
    ).toBeNull();
  });
});
