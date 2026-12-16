import { fetchRecentPredictions } from '@/features/home/fetchRecentPredictions';

function mockJsonResponse(status: number, body?: unknown) {
  return {
    status,
    json: jest.fn(async () => body),
  };
}

describe('fetchRecentPredictions', () => {
  const baseDeps = {
    readToken: async () => 'jwt-token',
    apiOrigin: 'https://api.agrivision.example',
  };

  it('loads and caps recent predictions to 3 items with active image selection', async () => {
    const request = jest.fn(async (_url: string, _init: RequestInit) =>
      mockJsonResponse(200, {
        items: [
          {
            id: 'p1',
            plantVietnameseName: 'Cà chua',
            diseaseVietnameseName: 'Đốm mục tiêu',
            confidence: 0.94,
            createdAt: '2026-12-14T01:00:00Z',
            images: [{ id: 'old', isExpired: true }, { id: 'live-1', isExpired: false }],
          },
          { id: 'p2', plantName: 'Tomato', diseaseName: 'Healthy', confidence: 0.98, createdAt: '2026-12-13T01:00:00Z' },
          { id: 'p3', confidence: NaN, createdAt: '2026-12-12T01:00:00Z' },
          { id: 'p4', plantName: 'Tomato', diseaseName: 'Extra', confidence: 0.8, createdAt: '2026-12-11T01:00:00Z' },
        ],
      }),
    );

    const result = await fetchRecentPredictions({ ...baseDeps, request });
    expect(request.mock.calls[0]?.[0]).toBe('https://api.agrivision.example/api/predictions?pageNumber=1&pageSize=3');
    expect(result).toEqual({
      kind: 'loaded',
      items: [
        {
          id: 'p1',
          plantName: 'Cà chua',
          diseaseName: 'Đốm mục tiêu',
          confidence: 0.94,
          createdAt: '2026-12-14T01:00:00Z',
          imageId: 'live-1',
        },
        {
          id: 'p2',
          plantName: 'Tomato',
          diseaseName: 'Healthy',
          confidence: 0.98,
          createdAt: '2026-12-13T01:00:00Z',
        },
        {
          id: 'p3',
          plantName: '',
          diseaseName: 'Kết quả chẩn đoán',
          confidence: 0,
          createdAt: '2026-12-12T01:00:00Z',
        },
      ],
    });
  });

  it('handles missing token, 401, invalid origin, service/network/timeout errors, and cancellation', async () => {
    expect(await fetchRecentPredictions({ ...baseDeps, readToken: async () => null, request: jest.fn() })).toEqual({
      kind: 'unauthorized',
    });
    expect(
      await fetchRecentPredictions({ ...baseDeps, request: jest.fn(async () => mockJsonResponse(401)) }),
    ).toEqual({ kind: 'unauthorized' });
    expect(
      await fetchRecentPredictions({ ...baseDeps, apiOrigin: 'http://unsafe.example', allowHttp: false, request: jest.fn() }),
    ).toEqual({ kind: 'error', reason: 'service' });
    expect(
      await fetchRecentPredictions({ ...baseDeps, request: jest.fn(async () => mockJsonResponse(500)) }),
    ).toEqual({ kind: 'error', reason: 'service' });
    expect(
      await fetchRecentPredictions({ ...baseDeps, request: jest.fn(async () => mockJsonResponse(200, { items: 'bad' })) }),
    ).toEqual({ kind: 'error', reason: 'service' });
    expect(
      await fetchRecentPredictions({
        ...baseDeps,
        request: jest.fn(async () => {
          throw new Error('offline');
        }),
      }),
    ).toEqual({ kind: 'error', reason: 'network' });

    const preAborted = new AbortController();
    preAborted.abort();
    expect(await fetchRecentPredictions({ ...baseDeps, signal: preAborted.signal, request: jest.fn() })).toEqual({
      kind: 'cancelled',
    });

    const timedOut = await fetchRecentPredictions({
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
