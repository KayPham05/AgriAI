import { authorized, loadAccount, type AccountDependencies } from '@/features/account/accountApi';
import { restoreSession } from '@/features/auth/restoreSession';
import { submitLogin, verifyLoginOtp, resendLoginOtp, resetPassword } from '@/features/auth/submitLogin';
import { fetchCatalogList } from '@/features/catalog/catalogApi';
import {
  conditionTypes,
  localCatalogDetail,
  localCatalogList,
  localCatalogRelations,
  plantGroups,
  resolveLocalCondition,
} from '@/features/catalog/localCatalog';
import { saveGuestPrediction } from '@/features/diagnosis/saveGuestPrediction';
import { fetchRecentPredictions } from '@/features/home/fetchRecentPredictions';
import { parseSignalRFrames, runSignalRLongPolling } from '@/lib/realtime/signalrLongPolling';

const ORIGIN = 'https://api.example.test';
const USER_ID = '11111111-1111-1111-1111-111111111111';

describe('Targeted branch precision unit tests', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('localCatalog covers plantGroup, plantId, diseaseId, conditionType, search, paging, detail, and relations', () => {
    const allPlants = localCatalogList('plants');
    const firstPlant = allPlants.items[0]!;
    const allDiseases = localCatalogList('diseases');
    const firstDisease = allDiseases.items[0]!;

    expect(localCatalogList('plants', { search: firstPlant.title }).items.length).toBeGreaterThanOrEqual(1);
    expect(localCatalogList('plants', { plantGroup: plantGroups[0] }).items.length).toBeGreaterThanOrEqual(1);
    expect(localCatalogList('plants', { plantGroup: 'NonExistentGroup' }).items).toEqual([]);
    const diseasesByPlant = localCatalogList('diseases', { plantId: firstPlant.id });
    expect(diseasesByPlant).toMatchObject({ pageNumber: 1, hasMore: false });
    expect(diseasesByPlant.items.every((item) => item.local)).toBe(true);
    expect(localCatalogList('diseases', { conditionType: conditionTypes[0] }).items.length).toBeGreaterThanOrEqual(1);
    const medsPage1 = localCatalogList('medicines', { plantId: firstPlant.id, diseaseId: firstDisease.id, pageNumber: 1 });
    expect(medsPage1.pageNumber).toBe(1);
    expect(Array.isArray(medsPage1.items)).toBe(true);
    expect(localCatalogList('medicines', { pageNumber: 999 }).items).toEqual([]);
    expect(localCatalogList('documents', { search: 'zzz-unmatched', pageNumber: 1 }).items).toEqual([]);

    expect(localCatalogDetail('plants', firstPlant.id).kind).toBe('loaded');
    expect(localCatalogDetail('diseases', firstDisease.id).kind).toBe('loaded');
    expect(localCatalogDetail('plants', 'missing-id').kind).toBe('not-found');
    expect(localCatalogDetail('medicines', 'missing-id').kind).toBe('not-found');
    expect(localCatalogDetail('documents', 'missing-id').kind).toBe('not-found');

    const plantDetail = localCatalogDetail('plants', firstPlant.id);
    if (plantDetail.kind !== 'loaded') throw new Error('Expected plant detail to load');
    expect(localCatalogRelations(plantDetail.detail).every((pair) => pair.plantId === firstPlant.id)).toBe(true);

    const diseaseDetail = localCatalogDetail('diseases', firstDisease.id);
    if (diseaseDetail.kind !== 'loaded') throw new Error('Expected disease detail to load');
    expect(localCatalogRelations(diseaseDetail.detail).every((pair) => pair.diseaseId === firstDisease.id)).toBe(true);
    expect(
      localCatalogRelations({
        id: 'doc-1',
        category: 'documents',
        title: 'Doc',
        sections: [],
        approved: true,
        sourceUrl: '',
        pairIds: ['missing'],
        uses: [],
      }),
    ).toEqual([]);
    expect(
      localCatalogRelations({
        id: 'med-1',
        category: 'medicines',
        title: 'Med',
        sections: [],
        approved: true,
        sourceUrl: '',
        pairIds: [],
        uses: [{ plantDiseaseId: 'missing', labelDirections: '', isApproved: false }],
      }),
    ).toEqual([]);
  });

  it('fetchRecentPredictions covers pre-abort, bad origin, unauthorized, 401, 500, malformed body, network, timeout, and partial items', async () => {
    const pre = new AbortController();
    pre.abort();
    const base = { apiOrigin: ORIGIN, readToken: async () => 'jwt', request: async () => ({ status: 200, json: async () => ({ items: [] }) }) };

    expect(await fetchRecentPredictions({ ...base, signal: pre.signal })).toEqual({ kind: 'cancelled' });
    expect(await fetchRecentPredictions({ ...base, readToken: async () => null })).toEqual({ kind: 'unauthorized' });
    expect(await fetchRecentPredictions({ ...base, apiOrigin: 'bad' })).toEqual({ kind: 'error', reason: 'service' });
    expect(await fetchRecentPredictions({ ...base, request: async () => ({ status: 401, json: async () => ({}) }) })).toEqual({ kind: 'unauthorized' });
    expect(await fetchRecentPredictions({ ...base, request: async () => ({ status: 500, json: async () => ({}) }) })).toEqual({ kind: 'error', reason: 'service' });
    expect(await fetchRecentPredictions({ ...base, request: async () => ({ status: 200, json: async () => null }) })).toEqual({ kind: 'error', reason: 'service' });
    expect(
      await fetchRecentPredictions({
        ...base,
        request: async () => {
          throw new Error('offline');
        },
      }),
    ).toEqual({ kind: 'error', reason: 'network' });
    expect(
      await fetchRecentPredictions({
        ...base,
        timeoutMs: 10,
        request: (_u, init) =>
          new Promise((_r, rej) => {
            init.signal?.addEventListener('abort', () => rej(new Error('t')));
          }),
      }),
    ).toEqual({ kind: 'error', reason: 'timeout' });
    expect(
      await fetchRecentPredictions({
        ...base,
        request: async () => ({
          status: 200,
          json: async () => ({
            items: [
              null,
              { id: '', confidence: 0.9 },
              {
                id: 'p1',
                confidence: 0.91,
                createdAt: '2026-06-01T00:00:00Z',
                predictedPlantDisease: { plant: { vietnameseName: 'Cà chua' }, disease: { name: 'Early Blight' } },
                images: [{ id: 'img-exp', isExpired: true }, { id: 'img-ok', isExpired: false }],
              },
            ],
          }),
        }),
      }),
    ).toMatchObject({ kind: 'loaded', items: [{ id: 'p1', imageId: 'img-ok' }] });
  });

  it('submitLogin, catalogApi, accountApi, and signalrLongPolling cover remaining defensive abort/chunk/malformed branches', async () => {
    const saveToken = jest.fn(async () => {});

    // 429 LOGIN_LOCKED with invalid retryAfterSeconds (0 and non-integer) -> rate-limited
    for (const body of [{ code: 'LOGIN_LOCKED', retryAfterSeconds: 0 }, { code: 'LOGIN_LOCKED', retryAfterSeconds: 1.5 }, { code: 'OTHER' }]) {
      expect(
        await submitLogin(
          { email: 'a@b.co', password: 'secret' },
          { apiOrigin: ORIGIN, request: async () => ({ status: 429, json: async () => body }), saveToken },
        ),
      ).toEqual({ kind: 'error', error: 'rate-limited' });
    }

    // Abort during 429 json parse and during 429 json throw
    const ctrl429 = new AbortController();
    expect(
      await submitLogin(
        { email: 'a@b.co', password: 'secret' },
        {
          apiOrigin: ORIGIN,
          signal: ctrl429.signal,
          request: async () => ({
            status: 429,
            json: async () => {
              ctrl429.abort();
              throw new Error('aborted');
            },
          }),
          saveToken,
        },
      ),
    ).toEqual({ kind: 'cancelled' });

    // resendLoginOtp non-record body & verifyLoginOtp/resetPassword network error
    expect(
      await resendLoginOtp('ch-1', { apiOrigin: ORIGIN, request: async () => ({ status: 200, json: async () => null }) }),
    ).toEqual({ kind: 'error', error: 'service' });
    expect(
      await verifyLoginOtp('ch-1', '12345678', {
        apiOrigin: ORIGIN,
        request: async () => {
          throw new Error('net');
        },
        saveToken,
      }),
    ).toEqual({ kind: 'error', error: 'network' });
    expect(
      await resetPassword(
        { code: '12345678', password: 'newPassword1', confirmPassword: 'newPassword1' },
        {
          apiOrigin: ORIGIN,
          request: async () => {
            throw new Error('net');
          },
        },
      ),
    ).toEqual({ kind: 'error', error: 'network' });

    // catalogApi: documents with search/plantId/diseaseId, invalid item rejection, valid load, non-200, network throw
    const requestedUrls: string[] = [];
    expect(
      await fetchCatalogList({
        category: 'documents',
        apiOrigin: 'http://127.0.0.1:5080',
        allowHttp: true,
        search: 'cà chua',
        plantId: 'p1',
        diseaseId: 'd1',
        pageNumber: 1,
        request: async (url) => {
          requestedUrls.push(url);
          return {
            status: 200,
            json: async () => ({ items: [null, { id: 'doc1', title: 'HD' }], pageNumber: 1, pageSize: 20, totalCount: 1 }),
          };
        },
      }),
    ).toEqual({ kind: 'error', reason: 'service' });
    expect(
      await fetchCatalogList({
        category: 'documents',
        apiOrigin: 'http://127.0.0.1:5080',
        allowHttp: true,
        pageNumber: 1,
        request: async () => ({
          status: 200,
          json: async () => ({ items: [{ id: 'doc1', title: 'HD' }], pageNumber: 1, pageSize: 20, totalCount: 1 }),
        }),
      }),
    ).toMatchObject({ kind: 'loaded', items: [{ id: 'doc1', title: 'HD' }] });
    expect(requestedUrls[0]).toContain('plantId=p1');
    expect(
      await fetchCatalogList({
        category: 'plants',
        apiOrigin: ORIGIN,
        request: async () => ({ status: 500, json: async () => [] }),
      }),
    ).toEqual({ kind: 'error', reason: 'service' });
    expect(
      await fetchCatalogList({
        category: 'plants',
        apiOrigin: ORIGIN,
        request: async () => {
          throw new Error('net');
        },
      }),
    ).toEqual({ kind: 'error', reason: 'network' });

    // accountApi: large >8192-char base64 chunk flush + oversized Content-Length + abort after readToken
    const largeBytes = new Uint8Array(7000).fill(0xab);
    const makeRes = (status: number, body?: unknown, headers: Record<string, string> = {}, bytes?: Uint8Array) =>
      ({
        status,
        headers: { get: (k: string) => headers[k] ?? headers[k.toLowerCase()] ?? null },
        json: async () => body,
        arrayBuffer: async () => (bytes ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : new ArrayBuffer(0)),
      }) as unknown as Response;

    const largeRes = await loadAccount(USER_ID, {
      apiOrigin: ORIGIN,
      readToken: async () => 'jwt',
      clearToken: async () => {},
      request: async (url) =>
        url.includes('/avatar/')
          ? makeRes(200, undefined, { 'Content-Type': 'image/jpeg', 'Content-Length': String(largeBytes.length) }, largeBytes)
          : makeRes(200, { id: USER_ID, role: 'User', isActive: true, fullName: 'An', email: 'a@b.c', avatarUrl: '/api/users/avatar/big' }),
    });
    expect(largeRes).toMatchObject({ kind: 'loaded', profile: { avatarUnavailable: false } });

    const abortAfterToken = new AbortController();
    const authDeps: AccountDependencies = {
      apiOrigin: ORIGIN,
      signal: abortAfterToken.signal,
      readToken: async () => {
        abortAfterToken.abort();
        return 'jwt';
      },
      clearToken: async () => {},
      request: async () => makeRes(200, {}),
    };
    expect(await authorized(authDeps, async () => 'ok')).toEqual({ kind: 'cancelled' });

    // signalrLongPolling: handshake 401 persistent stop (same token) + negotiate abort + poll.text() abort
    const h401Ctrl = new AbortController();
    let hCount = 0;
    await runSignalRLongPolling({
      apiOrigin: ORIGIN,
      readToken: async () => 'same-tok',
      request: async (url) => {
        hCount += 1;
        if (url.endsWith('/negotiate?negotiateVersion=1')) {
          return { status: 200, text: async () => JSON.stringify({ connectionToken: `c-${hCount}` }) };
        }
        return { status: 401, text: async () => '' };
      },
      signal: h401Ctrl.signal,
      onDataChanged: jest.fn(),
      delay: async () => {},
    });
    expect(hCount).toBe(6);

    const pollTextAbort = new AbortController();
    let deleteAttempted = false;
    await runSignalRLongPolling({
      apiOrigin: ORIGIN,
      readToken: async () => 'tok-ok',
      request: async (url, init) => {
        if (url.endsWith('/negotiate?negotiateVersion=1')) {
          return { status: 200, text: async () => JSON.stringify({ connectionToken: 'c-abort' }) };
        }
        if (init.method === 'POST') return { status: 200, text: async () => '{}\x1e' };
        if (init.method === 'GET') {
          return {
            status: 200,
            text: async () => {
              pollTextAbort.abort();
              return '';
            },
          };
        }
        deleteAttempted = true;
        throw new Error('delete error ignored');
      },
      signal: pollTextAbort.signal,
      onDataChanged: jest.fn(),
      delay: async () => {},
    });
    expect(pollTextAbort.signal.aborted).toBe(true);
    expect(deleteAttempted).toBe(true);

    // saveGuestPrediction full branch coverage
    const sgBase = {
      guestToken: 'gt-1',
      apiOrigin: ORIGIN,
      readToken: async () => 'jwt',
      request: async () => ({ status: 201, json: async () => ({}) }),
    };
    const sgPre = new AbortController();
    sgPre.abort();
    expect(await saveGuestPrediction({ ...sgBase, signal: sgPre.signal })).toEqual({ kind: 'cancelled' });
    expect(await saveGuestPrediction({ ...sgBase, readToken: async () => null })).toEqual({ kind: 'unauthorized' });
    expect(await saveGuestPrediction({ ...sgBase, apiOrigin: 'http://bad.test', allowHttp: false })).toEqual({ kind: 'error', reason: 'service' });
    expect(await saveGuestPrediction({ ...sgBase, request: async () => ({ status: 401, json: async () => ({}) }) })).toEqual({ kind: 'unauthorized' });
    expect(await saveGuestPrediction({ ...sgBase, request: async () => ({ status: 400, json: async () => ({}) }) })).toEqual({ kind: 'expired' });
    expect(await saveGuestPrediction({ ...sgBase, request: async () => ({ status: 404, json: async () => ({}) }) })).toEqual({ kind: 'expired' });
    expect(await saveGuestPrediction({ ...sgBase, request: async () => ({ status: 500, json: async () => ({}) }) })).toEqual({ kind: 'error', reason: 'service' });
    expect(await saveGuestPrediction({ ...sgBase, request: async () => ({ status: 200, json: async () => ({}) }) })).toEqual({ kind: 'saved' });
    expect(
      await saveGuestPrediction({
        ...sgBase,
        request: async () => {
          throw new Error('net');
        },
      }),
    ).toEqual({ kind: 'error', reason: 'network' });
    expect(
      await saveGuestPrediction({
        ...sgBase,
        timeoutMs: 10,
        request: (_u, init) =>
          new Promise((_r, rej) => {
            init.signal?.addEventListener('abort', () => rej(new Error('t')));
          }),
      }),
    ).toEqual({ kind: 'error', reason: 'timeout' });

    // restoreSession bad json throw & readToken throw
    expect(
      await restoreSession({
        apiOrigin: ORIGIN,
        readToken: async () => 'jwt',
        clearToken: async () => {},
        request: async () => ({
          status: 200,
          json: async () => {
            throw new Error('json');
          },
        }),
      }),
    ).toEqual({ status: 'retry', reason: 'unavailable' });
    expect(
      await restoreSession({
        apiOrigin: ORIGIN,
        readToken: async () => {
          throw new Error('store');
        },
        clearToken: async () => {},
        request: jest.fn(),
      }),
    ).toEqual({ status: 'retry', reason: 'unavailable' });
  });

  it('covers remaining signalrLongPolling reconnect/backoff/401-rotation branches and resolveLocalCondition edges', async () => {
    // parseSignalRFrames edge frames
    expect(parseSignalRFrames('{"type":1,"target":"DataChanged","arguments":[{"scope":123}]}\x1e')).toEqual({
      scopes: [],
      sessionRevoked: false,
      closed: false,
    });
    expect(parseSignalRFrames('{"type":1,"target":"DataChanged","arguments":[]}\x1e{bad\x1e')).toEqual({
      scopes: [],
      sessionRevoked: false,
      closed: false,
    });

    // Multi-stage SignalR lifecycle:
    // 1) negotiate 401 -> token rotated (retry-immediate)
    // 2) negotiate 200 with {} (missing id -> backoff)
    // 3) negotiate 200 with connectionId -> handshake 401 -> token rotated (retry-immediate)
    // 4) negotiate 200 -> handshake 500 (backoff)
    // 5) negotiate 200 -> handshake 200 -> poll 500 (break + backoff)
    // 6) negotiate 200 -> handshake 200 -> poll 401 -> readToken returns null (stop)
    let token: string | null = 'tok-1';
    let step = 0;
    const ctrl = new AbortController();
    await runSignalRLongPolling({
      apiOrigin: ORIGIN,
      readToken: async () => token,
      onUnauthorized: () => {
        if (token === 'tok-1') token = 'tok-2';
        else if (token === 'tok-2') token = 'tok-3';
        else token = null;
      },
      request: async (url, init) => {
        if (url.endsWith('/negotiate?negotiateVersion=1')) {
          step += 1;
          if (step === 1) return { status: 401, text: async () => '' };
          if (step === 2) return { status: 200, text: async () => '{}' };
          if (step === 3) return { status: 200, text: async () => JSON.stringify({ connectionId: 'cid-3' }) };
          return { status: 200, text: async () => JSON.stringify({ connectionToken: `ct-${step}` }) };
        }
        if (init.method === 'POST') {
          if (step === 3) return { status: 401, text: async () => '' };
          if (step === 4) return { status: 500, text: async () => '' };
          return { status: 200, text: async () => '{}\x1e' };
        }
        if (init.method === 'GET') {
          if (step === 5) return { status: 500, text: async () => '' };
          return { status: 401, text: async () => '' };
        }
        return { status: 200, text: async () => '' };
      },
      signal: ctrl.signal,
      onDataChanged: jest.fn(),
      delay: async () => {},
    });
    expect(step).toBe(6);

    // negotiate 401 where onUnauthorized aborts signal
    const abortOnUnauth = new AbortController();
    const unauthReq = jest.fn(async () => ({ status: 401, text: async () => '' }));
    await runSignalRLongPolling({
      apiOrigin: ORIGIN,
      readToken: async () => 'tok-a',
      onUnauthorized: () => {
        abortOnUnauth.abort();
      },
      request: unauthReq,
      signal: abortOnUnauth.signal,
      onDataChanged: jest.fn(),
      delay: async () => {},
    });
    expect(abortOnUnauth.signal.aborted).toBe(true);
    expect(unauthReq).toHaveBeenCalledTimes(1);

    // defaultDelay completes via timer (using fake timers)
    jest.useFakeTimers();
    try {
      const timerCtrl = new AbortController();
      let calls = 0;
      const run = runSignalRLongPolling({
        apiOrigin: ORIGIN,
        readToken: async () => 'tok-t',
        request: async () => {
          calls += 1;
          if (calls === 1) return { status: 503, text: async () => '' };
          timerCtrl.abort();
          return { status: 503, text: async () => '' };
        },
        signal: timerCtrl.signal,
        onDataChanged: jest.fn(),
      });
      await jest.advanceTimersByTimeAsync(1500);
      await run;
      expect(calls).toBe(2);
    } finally {
      jest.useRealTimers();
    }

    // resolveLocalCondition & localCatalogList edges
    const plants = localCatalogList('plants', { pageNumber: 2 });
    expect(plants.pageNumber).toBe(1);
    const diseases = localCatalogList('diseases');
    const firstDisease = diseases.items[0]!;
    const docsPage = localCatalogList('documents', { plantId: plants.items[0]!.id, diseaseId: firstDisease.id });
    expect(docsPage.pageNumber).toBe(1);
    expect(Array.isArray(docsPage.items)).toBe(true);
    expect(resolveLocalCondition('', '', 'Tomato___healthy')).toBe('tomato-healthy');
    expect(resolveLocalCondition('Cà chua', 'Lá khỏe mạnh', 'Tomato___healthy')).toBe('tomato-healthy');
    expect(resolveLocalCondition('Lúa', 'Không khớp', 'Tomato___healthy')).toBeUndefined();
    expect(resolveLocalCondition('Cà chua', 'Không khớp', 'Unknown___Class')).toBeUndefined();
  });
});
