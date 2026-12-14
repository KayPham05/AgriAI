import { fetchCatalogList } from '@/features/catalog/catalogApi';
import { fetchCatalogDetail, fetchCatalogRelations } from '@/features/catalog/catalogDetailApi';
import { submitPrediction } from '@/features/diagnosis/submitPrediction';
import { fetchHistoryList } from '@/features/history/fetchHistoryList';
import {
  assignPredictionProfile,
  deletePrediction,
  fetchAuthorizedPredictionImage,
  fetchPredictionDetail,
  removePredictionProfile,
} from '@/features/history/predictionDetailApi';
import {
  dismissNotification,
  loadNotifications,
  markNotificationRead,
  updateAllNotifications,
} from '@/features/notifications/notificationApi';
import { fetchAgriculturalProfiles } from '@/features/profiles/fetchAgriculturalProfiles';
import {
  createAgriculturalProfile,
  deleteAgriculturalProfile,
  fetchAgriculturalProfileById,
  updateAgriculturalProfile,
} from '@/features/profiles/profileMutations';

const ORIGIN = 'https://api.example.test';
const UUID_1 = '11111111-1111-1111-1111-111111111111';
const UUID_2 = '22222222-2222-2222-2222-222222222222';
const UUID_3 = '33333333-3333-3333-3333-333333333333';

function jsonRes(status: number, body?: unknown) {
  return { status, json: async () => body };
}

function abortedController() {
  const c = new AbortController();
  c.abort();
  return c;
}

describe('API adapter branch edge cases', () => {
  describe('predictionDetailApi edge branches', () => {
    const baseDeps = {
      apiOrigin: ORIGIN,
      readToken: async () => 'jwt',
      request: async () => jsonRes(200, {}),
    };

    it('covers invalid origin, blank id, missing token, pre-abort, network, timeout, json error, 401/404/500 across detail & mutations', async () => {
      expect(await fetchPredictionDetail('', baseDeps)).toEqual({ kind: 'not-found' });
      expect(await fetchPredictionDetail(UUID_1, { ...baseDeps, apiOrigin: 'bad' })).toEqual({ kind: 'not-found' });
      expect(await fetchPredictionDetail(UUID_1, { ...baseDeps, signal: abortedController().signal })).toEqual({ kind: 'cancelled' });
      expect(await fetchPredictionDetail(UUID_1, { ...baseDeps, readToken: async () => null })).toEqual({ kind: 'unauthorized' });
      expect(await fetchPredictionDetail(UUID_1, { ...baseDeps, request: async () => jsonRes(401) })).toEqual({ kind: 'unauthorized' });
      expect(await fetchPredictionDetail(UUID_1, { ...baseDeps, request: async () => jsonRes(404) })).toEqual({ kind: 'not-found' });
      expect(await fetchPredictionDetail(UUID_1, { ...baseDeps, request: async () => jsonRes(200, null) })).toEqual({ kind: 'error', reason: 'service' });
      expect(
        await fetchPredictionDetail(UUID_1, {
          ...baseDeps,
          request: async () => {
            throw new Error('offline');
          },
        }),
      ).toEqual({ kind: 'error', reason: 'network' });
      expect(
        await fetchPredictionDetail(UUID_1, {
          ...baseDeps,
          request: async () => ({
            status: 200,
            json: async () => {
              throw new Error('bad json');
            },
          }),
        }),
      ).toEqual({ kind: 'error', reason: 'service' });
      expect(
        await fetchPredictionDetail(UUID_1, {
          ...baseDeps,
          timeoutMs: 10,
          request: (_u, init) =>
            new Promise((_res, rej) => {
              init.signal?.addEventListener('abort', () => rej(new Error('timeout')));
            }),
        }),
      ).toEqual({ kind: 'error', reason: 'timeout' });

      // Mutation bad origin, cancel, unauthorized, network, 401, 404, 500
      expect(await assignPredictionProfile(UUID_1, UUID_2, { ...baseDeps, apiOrigin: 'bad' })).toEqual({ kind: 'error', reason: 'service' });
      expect(await removePredictionProfile(UUID_1, UUID_2, { ...baseDeps, apiOrigin: 'bad' })).toEqual({ kind: 'error', reason: 'service' });
      expect(await deletePrediction(UUID_1, { ...baseDeps, apiOrigin: 'bad' })).toEqual({ kind: 'error', reason: 'service' });
      expect(await assignPredictionProfile(UUID_1, UUID_2, { ...baseDeps, signal: abortedController().signal })).toEqual({ kind: 'cancelled' });
      expect(await removePredictionProfile(UUID_1, UUID_2, { ...baseDeps, readToken: async () => null })).toEqual({ kind: 'unauthorized' });
      expect(await deletePrediction(UUID_1, { ...baseDeps, request: async () => jsonRes(401) })).toEqual({ kind: 'unauthorized' });
      expect(await deletePrediction(UUID_1, { ...baseDeps, request: async () => jsonRes(404) })).toEqual({ kind: 'not-found' });
      expect(await deletePrediction(UUID_1, { ...baseDeps, request: async () => jsonRes(500) })).toEqual({ kind: 'error', reason: 'service' });
      expect(
        await deletePrediction(UUID_1, {
          ...baseDeps,
          request: async () => {
            throw new Error('net');
          },
        }),
      ).toEqual({ kind: 'error', reason: 'network' });
    });

    it('covers fetchAuthorizedPredictionImage edge cases (bad origin, aborted, no token, non-200, empty buffer, throw, 1-byte and 2-byte base64 padding)', async () => {
      const binDeps = {
        apiOrigin: ORIGIN,
        readToken: async () => 'jwt',
        request: async () => ({
          status: 200,
          headers: new Headers({ 'content-type': 'image/png; charset=utf-8' }),
          arrayBuffer: async () => new Uint8Array([0x41]).buffer,
        }),
      };

      expect(await fetchAuthorizedPredictionImage(UUID_1, UUID_2, { ...binDeps, apiOrigin: 'bad' })).toBeNull();
      expect(await fetchAuthorizedPredictionImage(UUID_1, UUID_2, { ...binDeps, signal: abortedController().signal })).toBeNull();
      expect(await fetchAuthorizedPredictionImage(UUID_1, UUID_2, { ...binDeps, readToken: async () => null })).toBeNull();
      expect(
        await fetchAuthorizedPredictionImage(UUID_1, UUID_2, {
          ...binDeps,
          request: async () => ({ status: 404, headers: new Headers(), arrayBuffer: async () => new ArrayBuffer(0) }),
        }),
      ).toBeNull();
      expect(
        await fetchAuthorizedPredictionImage(UUID_1, UUID_2, {
          ...binDeps,
          request: async () => ({ status: 200, headers: new Headers(), arrayBuffer: async () => new ArrayBuffer(0) }),
        }),
      ).toBeNull();
      expect(
        await fetchAuthorizedPredictionImage(UUID_1, UUID_2, {
          ...binDeps,
          request: async () => {
            throw new Error('net');
          },
        }),
      ).toBeNull();

      // 1-byte padding ==
      expect(await fetchAuthorizedPredictionImage(UUID_1, UUID_2, binDeps)).toBe('data:image/png;base64,QQ==');
      // 2-byte padding = and default image/jpeg content-type
      expect(
        await fetchAuthorizedPredictionImage(UUID_1, UUID_2, {
          ...binDeps,
          request: async () => ({
            status: 200,
            headers: new Headers(),
            arrayBuffer: async () => new Uint8Array([0x41, 0x42]).buffer,
          }),
        }),
      ).toBe('data:image/jpeg;base64,QUI=');
    });
  });

  describe('profiles & history API edge branches', () => {
    const deps = { apiOrigin: ORIGIN, readToken: async () => 'jwt', request: async () => jsonRes(200, {}) };

    it('covers fetchAgriculturalProfiles and profileMutations error/cancel/timeout/401/404/malformed branches', async () => {
      expect(await fetchAgriculturalProfiles({ ...deps, signal: abortedController().signal })).toEqual({ kind: 'cancelled' });
      expect(await fetchAgriculturalProfiles({ ...deps, readToken: async () => null })).toEqual({ kind: 'unauthorized' });
      expect(await fetchAgriculturalProfiles({ ...deps, apiOrigin: 'bad' })).toEqual({ kind: 'error', reason: 'service' });
      expect(await fetchAgriculturalProfiles({ ...deps, request: async () => jsonRes(401) })).toEqual({ kind: 'unauthorized' });
      expect(await fetchAgriculturalProfiles({ ...deps, request: async () => jsonRes(500) })).toEqual({ kind: 'error', reason: 'service' });
      expect(await fetchAgriculturalProfiles({ ...deps, request: async () => jsonRes(200, { notArray: true }) })).toEqual({ kind: 'error', reason: 'service' });
      expect(
        await fetchAgriculturalProfiles({
          ...deps,
          request: async () => {
            throw new Error('net');
          },
        }),
      ).toEqual({ kind: 'error', reason: 'network' });
      expect(
        await fetchAgriculturalProfiles({
          ...deps,
          timeoutMs: 10,
          request: (_u, init) =>
            new Promise((_r, rej) => {
              init.signal?.addEventListener('abort', () => rej(new Error('t')));
            }),
        }),
      ).toEqual({ kind: 'error', reason: 'timeout' });

      // profileMutations: fetchById / create / update / delete edge paths
      expect(await fetchAgriculturalProfileById('', deps)).toEqual({ kind: 'not-found' });
      expect(await fetchAgriculturalProfileById(UUID_1, { ...deps, signal: abortedController().signal })).toEqual({ kind: 'cancelled' });
      expect(await fetchAgriculturalProfileById(UUID_1, { ...deps, readToken: async () => null })).toEqual({ kind: 'unauthorized' });
      expect(await fetchAgriculturalProfileById(UUID_1, { ...deps, request: async () => jsonRes(401) })).toEqual({ kind: 'unauthorized' });
      expect(await fetchAgriculturalProfileById(UUID_1, { ...deps, request: async () => jsonRes(404) })).toEqual({ kind: 'not-found' });
      expect(await fetchAgriculturalProfileById(UUID_1, { ...deps, request: async () => jsonRes(500) })).toEqual({ kind: 'error', reason: 'service' });

      const payload = { name: 'Vườn', description: null };
      expect(await createAgriculturalProfile(payload, { ...deps, apiOrigin: 'bad' })).toEqual({ kind: 'error', reason: 'service' });
      expect(await createAgriculturalProfile(payload, { ...deps, signal: abortedController().signal })).toEqual({ kind: 'cancelled' });
      expect(await createAgriculturalProfile(payload, { ...deps, readToken: async () => null })).toEqual({ kind: 'unauthorized' });
      expect(await createAgriculturalProfile(payload, { ...deps, request: async () => jsonRes(401) })).toEqual({ kind: 'unauthorized' });
      expect(await createAgriculturalProfile(payload, { ...deps, request: async () => jsonRes(201, { invalid: true }) })).toEqual({ kind: 'error', reason: 'service' });
      expect(
        await createAgriculturalProfile(payload, {
          ...deps,
          request: async () => {
            throw new Error('net');
          },
        }),
      ).toEqual({ kind: 'error', reason: 'network' });

      expect(await updateAgriculturalProfile('', payload, deps)).toEqual({ kind: 'not-found' });
      expect(await updateAgriculturalProfile(UUID_1, payload, { ...deps, signal: abortedController().signal })).toEqual({ kind: 'cancelled' });
      expect(await updateAgriculturalProfile(UUID_1, payload, { ...deps, readToken: async () => null })).toEqual({ kind: 'unauthorized' });
      expect(await updateAgriculturalProfile(UUID_1, payload, { ...deps, request: async () => jsonRes(401) })).toEqual({ kind: 'unauthorized' });
      expect(await updateAgriculturalProfile(UUID_1, payload, { ...deps, request: async () => jsonRes(404) })).toEqual({ kind: 'not-found' });
      expect(await updateAgriculturalProfile(UUID_1, payload, { ...deps, request: async () => jsonRes(500) })).toEqual({ kind: 'error', reason: 'service' });

      expect(await deleteAgriculturalProfile('', deps)).toEqual({ kind: 'not-found' });
      expect(await deleteAgriculturalProfile(UUID_1, { ...deps, signal: abortedController().signal })).toEqual({ kind: 'cancelled' });
      expect(await deleteAgriculturalProfile(UUID_1, { ...deps, readToken: async () => null })).toEqual({ kind: 'unauthorized' });
      expect(await deleteAgriculturalProfile(UUID_1, { ...deps, request: async () => jsonRes(401) })).toEqual({ kind: 'unauthorized' });
      expect(await deleteAgriculturalProfile(UUID_1, { ...deps, request: async () => jsonRes(404) })).toEqual({ kind: 'not-found' });
      expect(await deleteAgriculturalProfile(UUID_1, { ...deps, request: async () => jsonRes(500) })).toEqual({ kind: 'error', reason: 'service' });
      expect(
        await deleteAgriculturalProfile(UUID_1, {
          ...deps,
          timeoutMs: 10,
          request: (_u, init) =>
            new Promise((_r, rej) => {
              init.signal?.addEventListener('abort', () => rej(new Error('timeout')));
            }),
        }),
      ).toEqual({ kind: 'error', reason: 'timeout' });
    });

    it('covers fetchHistoryList and submitPrediction remaining error/cancel/timeout branches', async () => {
      expect(await fetchHistoryList({ ...deps, signal: abortedController().signal })).toEqual({ kind: 'cancelled' });
      expect(await fetchHistoryList({ ...deps, apiOrigin: 'bad' })).toEqual({ kind: 'error', reason: 'service' });
      expect(
        await fetchHistoryList({
          ...deps,
          request: async () => ({
            status: 200,
            json: async () => {
              throw new Error('json');
            },
          }),
        }),
      ).toEqual({ kind: 'error', reason: 'service' });
      expect(
        await fetchHistoryList({
          ...deps,
          timeoutMs: 10,
          request: (_u, init) =>
            new Promise((_r, rej) => {
              init.signal?.addEventListener('abort', () => rej(new Error('timeout')));
            }),
        }),
      ).toEqual({ kind: 'error', reason: 'timeout' });

      expect(
        await submitPrediction({
          uri: 'file:///leaf.jpg',
          fileName: 'leaf.jpg',
          mimeType: 'image/jpeg',
          isAuthenticated: false,
          readToken: async () => null,
          request: async () => jsonRes(200, { notId: 1 }),
          apiOrigin: ORIGIN,
        }),
      ).toEqual({ kind: 'error', reason: 'service' });
      expect(
        await submitPrediction({
          uri: 'file:///leaf.jpg',
          fileName: 'leaf.jpg',
          mimeType: 'image/jpeg',
          isAuthenticated: false,
          readToken: async () => null,
          request: async () => ({
            status: 200,
            json: async () => {
              throw new Error('bad');
            },
          }),
          apiOrigin: ORIGIN,
        }),
      ).toEqual({ kind: 'error', reason: 'service' });
    });
  });

  describe('catalogApi, catalogDetailApi, and notificationApi edge branches', () => {
    it('covers catalogDetailApi malformed payloads, uses, pairIds, cancel, timeout, and non-200', async () => {
      const pub = { apiOrigin: ORIGIN, request: async () => jsonRes(200, {}) };
      expect(await fetchCatalogDetail({ ...pub, category: 'plants', id: 'not-a-uuid' })).toEqual({ kind: 'not-found' });
      expect(await fetchCatalogDetail({ ...pub, category: 'plants', id: UUID_1, signal: abortedController().signal })).toEqual({ kind: 'cancelled' });
      expect(await fetchCatalogDetail({ ...pub, category: 'plants', id: UUID_1, apiOrigin: 'bad' })).toEqual({ kind: 'error' });
      expect(await fetchCatalogDetail({ ...pub, category: 'plants', id: UUID_1, request: async () => jsonRes(500) })).toEqual({ kind: 'error' });
      // Mismatched ID
      expect(await fetchCatalogDetail({ ...pub, category: 'plants', id: UUID_1, request: async () => jsonRes(200, { id: UUID_2, name: 'X' }) })).toEqual({ kind: 'error' });
      // Missing title
      expect(await fetchCatalogDetail({ ...pub, category: 'plants', id: UUID_1, request: async () => jsonRes(200, { id: UUID_1, name: '' }) })).toEqual({ kind: 'error' });
      // Invalid uses element
      expect(
        await fetchCatalogDetail({
          ...pub,
          category: 'medicines',
          id: UUID_1,
          request: async () => jsonRes(200, { id: UUID_1, productName: 'Med', uses: [{ plantDiseaseId: 'bad' }] }),
        }),
      ).toEqual({ kind: 'error' });
      // Invalid pairIds in document
      expect(
        await fetchCatalogDetail({
          ...pub,
          category: 'documents',
          id: UUID_1,
          request: async () => jsonRes(200, { id: UUID_1, title: 'Doc', plantDiseaseIds: ['bad'] }),
        }),
      ).toEqual({ kind: 'error' });

      // fetchCatalogRelations invalid page / invalid UUID / malformed body / mismatched pair plantId
      expect(await fetchCatalogRelations({ ...pub, pageNumber: 0 })).toEqual({ kind: 'error' });
      expect(await fetchCatalogRelations({ ...pub, plantId: 'bad' })).toEqual({ kind: 'error' });
      expect(await fetchCatalogRelations({ ...pub, plantId: UUID_1, request: async () => jsonRes(200, { items: 'nope' }) })).toEqual({ kind: 'error' });
      expect(
        await fetchCatalogRelations({
          ...pub,
          plantId: UUID_1,
          request: async () =>
            jsonRes(200, {
              items: [{ id: UUID_3, plantId: UUID_2, diseaseId: UUID_3, plantName: 'A', diseaseName: 'B' }],
              pageNumber: 1,
              pageSize: 20,
              totalCount: 1,
            }),
        }),
      ).toEqual({ kind: 'error' });
      expect(
        await fetchCatalogRelations({
          ...pub,
          diseaseId: UUID_2,
          request: async () =>
            jsonRes(200, {
              items: [{ id: UUID_3, plantId: UUID_1, diseaseId: UUID_2, plantName: 'A', diseaseName: 'B' }],
              pageNumber: 1,
              pageSize: 20,
              totalCount: 25,
            }),
        }),
      ).toMatchObject({ kind: 'loaded', hasMore: true });

      // fetchCatalogList configuration & timeout branches
      expect(await fetchCatalogList({ ...pub, category: 'medicines', pageNumber: 0 })).toEqual({ kind: 'error', reason: 'configuration' });
      expect(await fetchCatalogList({ ...pub, category: 'plants', signal: abortedController().signal })).toEqual({ kind: 'cancelled' });
      expect(
        await fetchCatalogList({
          ...pub,
          category: 'plants',
          timeoutMs: 10,
          request: (_u, init) =>
            new Promise((_r, rej) => {
              init.signal?.addEventListener('abort', () => rej(new Error('timeout')));
            }),
        }),
      ).toEqual({ kind: 'error', reason: 'timeout' });
    });

    it('covers notificationApi invalid page/id, 401, non-204, and malformed pagination', async () => {
      const makeRes = (status: number, body?: unknown) => ({ status, json: async () => body }) as unknown as Response;
      const deps = {
        apiOrigin: ORIGIN,
        readToken: async () => 'jwt',
        clearToken: async () => {},
        request: async () => makeRes(200, {}),
      };

      expect(await loadNotifications(0, deps)).toEqual({ kind: 'error', error: 'service' });
      expect(await loadNotifications(1, { ...deps, request: async () => makeRes(401) })).toEqual({ kind: 'expired' });
      expect(await loadNotifications(1, { ...deps, request: async () => makeRes(500) })).toEqual({ kind: 'error', error: 'service' });
      expect(
        await loadNotifications(1, {
          ...deps,
          request: async () => makeRes(200, { items: [{ id: 'bad' }], pageNumber: 1, pageSize: 10, totalCount: 1, totalPages: 1 }),
        }),
      ).toEqual({ kind: 'error', error: 'service' });

      expect(await updateAllNotifications(true, { ...deps, request: async () => makeRes(401) })).toEqual({ kind: 'expired' });
      expect(await updateAllNotifications(false, { ...deps, request: async () => makeRes(500) })).toEqual({ kind: 'error', error: 'service' });
      expect(await markNotificationRead('not-a-guid', deps)).toEqual({ kind: 'error', error: 'service' });
      expect(await markNotificationRead(UUID_1, { ...deps, request: async () => makeRes(401) })).toEqual({ kind: 'expired' });
      expect(await dismissNotification('not-a-guid', deps)).toEqual({ kind: 'error', error: 'service' });
      expect(await dismissNotification(UUID_1, { ...deps, request: async () => makeRes(401) })).toEqual({ kind: 'expired' });
      expect(await dismissNotification(UUID_1, { ...deps, request: async () => makeRes(204) })).toEqual({ kind: 'updated' });
    });
  });
});
