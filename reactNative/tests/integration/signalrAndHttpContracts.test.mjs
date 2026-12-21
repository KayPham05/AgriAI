import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import http from 'node:http';
import test from 'node:test';

import { saveGuestPrediction } from '../../src/features/diagnosis/saveGuestPrediction.ts';
import { submitPrediction } from '../../src/features/diagnosis/submitPrediction.ts';
import { fetchHistoryList } from '../../src/features/history/fetchHistoryList.ts';
import {
  assignPredictionProfile,
  deletePrediction,
  fetchAuthorizedPredictionImage,
  fetchPredictionDetail,
  removePredictionProfile,
} from '../../src/features/history/predictionDetailApi.ts';
import { fetchRecentPredictions } from '../../src/features/home/fetchRecentPredictions.ts';
import { fetchAgriculturalProfiles } from '../../src/features/profiles/fetchAgriculturalProfiles.ts';
import {
  createAgriculturalProfile,
  deleteAgriculturalProfile,
  fetchAgriculturalProfileById,
  updateAgriculturalProfile,
} from '../../src/features/profiles/profileMutations.ts';
import { runSignalRLongPolling } from '../../src/lib/realtime/signalrLongPolling.ts';

const RS = '\x1e';

async function startLoopbackServer(handler) {
  const serverErrors = [];
  const server = http.createServer((req, res) => {
    Promise.resolve(handler(req, res)).catch((err) => {
      serverErrors.push(err);
      if (!res.writableEnded) {
        res.writeHead(500);
        res.end();
      }
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const origin = `http://127.0.0.1:${port}`;
  return {
    origin,
    serverErrors,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

test('SignalR long-polling negotiates, handshakes, and delivers DataChanged scopes over real loopback HTTP', async () => {
  const controller = new AbortController();
  const received = [];
  let pollCount = 0;

  const seenRequests = [];

  const server = await startLoopbackServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    seenRequests.push({ method: req.method, path: url.pathname, auth: req.headers.authorization });

    if (req.method === 'POST' && url.pathname === '/api/session-events/negotiate') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ connectionToken: 'conn-tok-1' }));
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/session-events' && url.searchParams.get('id') === 'conn-tok-1') {
      const body = await readBody(req);
      assert.equal(body, `{"protocol":"json","version":1}${RS}`);
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end(`{}${RS}`);
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/session-events' && url.searchParams.get('id') === 'conn-tok-1') {
      pollCount += 1;
      if (pollCount === 1) {
        const frame = [
          JSON.stringify({ type: 1, target: 'DataChanged', arguments: [{ scope: 'predictions' }] }),
          JSON.stringify({ type: 1, target: 'DataChanged', arguments: [{ scope: 'notifications' }] }),
        ].join(RS) + RS;
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end(frame);
        return;
      }
      controller.abort();
      res.writeHead(204);
      res.end();
      return;
    }
    res.writeHead(404);
    res.end();
  });

  try {
    await runSignalRLongPolling({
      apiOrigin: server.origin,
      allowHttp: true,
      readToken: async () => 'test-jwt-1',
      request: fetch,
      signal: controller.signal,
      onDataChanged: (scope) => received.push(scope),
      delay: async () => {},
    });
    assert.deepEqual(server.serverErrors, []);
    assert.deepEqual(received, ['predictions', 'notifications']);
    assert.ok(seenRequests.length >= 3);
    assert.ok(seenRequests.every((entry) => entry.auth === 'Bearer test-jwt-1'));
  } finally {
    await server.close();
  }
});

test('SignalR long-polling invokes onSessionRevoked when server sends SessionRevoked over real HTTP', async () => {
  const controller = new AbortController();
  let revoked = false;

  const server = await startLoopbackServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'POST' && url.pathname.endsWith('/negotiate')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ connectionToken: 'conn-revoked' }));
      return;
    }
    if (req.method === 'POST') {
      await readBody(req);
      res.writeHead(200);
      res.end(`{}${RS}`);
      return;
    }
    if (req.method === 'GET') {
      res.writeHead(200);
      res.end(`${JSON.stringify({ type: 1, target: 'SessionRevoked', arguments: [{ kind: 'revoked' }] })}${RS}`);
      return;
    }
    res.writeHead(404);
    res.end();
  });

  try {
    await runSignalRLongPolling({
      apiOrigin: server.origin,
      allowHttp: true,
      readToken: async () => 'test-jwt-2',
      request: fetch,
      signal: controller.signal,
      onDataChanged: () => {},
      onSessionRevoked: () => {
        revoked = true;
        controller.abort();
      },
      delay: async () => {},
    });
    assert.equal(revoked, true);
  } finally {
    await server.close();
  }
});

test('SignalR long-polling stops cleanly after repeated HTTP 401 responses with unchanged token', async () => {
  const controller = new AbortController();
  let unauthorizedCount = 0;
  let serverHits = 0;

  const server = await startLoopbackServer((req, res) => {
    serverHits += 1;
    assert.equal(req.headers.authorization, 'Bearer expired-jwt');
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: 'Unauthorized' }));
  });

  try {
    await runSignalRLongPolling({
      apiOrigin: server.origin,
      allowHttp: true,
      readToken: async () => 'expired-jwt',
      request: fetch,
      signal: controller.signal,
      onDataChanged: () => {},
      onUnauthorized: () => {
        unauthorizedCount += 1;
      },
      delay: async () => {},
    });
    assert.deepEqual(server.serverErrors, []);
    assert.equal(unauthorizedCount, 3);
    assert.equal(serverHits, 3);
  } finally {
    await server.close();
  }
});

test('fetchAuthorizedPredictionImage downloads binary PNG with Bearer auth and encodes data URI over real HTTP', async () => {
  const samplePngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02]);
  const server = await startLoopbackServer((req, res) => {
    if (req.headers.authorization !== 'Bearer valid-token') {
      res.writeHead(401);
      res.end();
      return;
    }
    if (req.url === '/api/predictions/pred-1/images/img-1') {
      res.writeHead(200, { 'Content-Type': 'image/png; charset=binary' });
      res.end(samplePngBytes);
      return;
    }
    res.writeHead(404);
    res.end();
  });

  try {
    const uri = await fetchAuthorizedPredictionImage('pred-1', 'img-1', {
      apiOrigin: server.origin,
      allowHttp: true,
      readToken: async () => 'valid-token',
      request: fetch,
    });
    assert.equal(uri, `data:image/png;base64,${samplePngBytes.toString('base64')}`);

    const missing = await fetchAuthorizedPredictionImage('pred-1', 'missing', {
      apiOrigin: server.origin,
      allowHttp: true,
      readToken: async () => 'valid-token',
      request: fetch,
    });
    assert.equal(missing, null);

    const unauthorized = await fetchAuthorizedPredictionImage('pred-1', 'img-1', {
      apiOrigin: server.origin,
      allowHttp: true,
      readToken: async () => 'bad-token',
      request: fetch,
    });
    assert.equal(unauthorized, null);
  } finally {
    await server.close();
  }
});

test('history list and recent predictions adapters parse query filters and pagination over real HTTP', async () => {
  const seenUrls = [];
  const server = await startLoopbackServer((req, res) => {
    seenUrls.push(req.url);
    assert.equal(req.headers.authorization, 'Bearer tok-hist');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        totalCount: 15,
        items: [
          {
            id: 'pred-a',
            plantVietnameseName: 'Cà chua',
            diseaseVietnameseName: 'Đốm mục tiêu',
            confidence: 0.93,
            createdAt: '2026-12-14T01:00:00Z',
            agriculturalProfileId: 'prof-7',
            images: [{ id: 'img-a', isExpired: false }],
          },
        ],
      }),
    );
  });

  try {
    const deps = { apiOrigin: server.origin, allowHttp: true, readToken: async () => 'tok-hist', request: fetch };
    const list = await fetchHistoryList({ ...deps, pageNumber: 1, pageSize: 10, filter: { agriculturalProfileId: 'prof-7' } });
    assert.equal(list.kind, 'loaded');
    assert.equal(list.hasMore, true);
    assert.equal(list.items.length, 1);
    assert.equal(list.items[0].id, 'pred-a');
    assert.equal(list.items[0].plantName, 'Cà chua');
    assert.equal(list.items[0].diseaseName, 'Đốm mục tiêu');
    assert.equal(list.items[0].confidence, 0.93);
    assert.equal(list.items[0].imageId, 'img-a');
    assert.match(seenUrls[0], /pageNumber=1/);
    assert.match(seenUrls[0], /pageSize=10/);
    assert.match(seenUrls[0], /agriculturalProfileId=prof-7/);

    const recent = await fetchRecentPredictions(deps);
    assert.equal(recent.kind, 'loaded');
    assert.equal(recent.items.length, 1);
    assert.equal(recent.items[0].id, 'pred-a');
    assert.match(seenUrls[1], /pageSize=3/);
    assert.deepEqual(server.serverErrors, []);
  } finally {
    await server.close();
  }
});

test('agricultural profiles and prediction detail mutations send exact HTTP methods and JSON bodies over real TCP', async () => {
  const recorded = [];
  const server = await startLoopbackServer(async (req, res) => {
    const rawBody = await readBody(req);
    recorded.push({
      method: req.method,
      url: req.url,
      auth: req.headers.authorization,
      body: rawBody ? JSON.parse(rawBody) : null,
    });

    if (req.method === 'GET' && req.url === '/api/agricultural-profiles') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify([{ id: 'p-1', name: 'Vườn 1', description: null, predictionCount: 1 }]));
      return;
    }
    if (req.method === 'POST' && req.url === '/api/agricultural-profiles') {
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: 'p-2', name: 'Vườn 2', description: 'Nhà lưới', predictionCount: 0 }));
      return;
    }
    if ((req.method === 'GET' || req.method === 'PUT') && req.url === '/api/agricultural-profiles/p-2') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: 'p-2', name: 'Vườn 2 sửa', description: 'Mới', predictionCount: 0 }));
      return;
    }
    if (req.method === 'GET' && req.url === '/api/predictions/pred-9') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: 'pred-9', confidence: 0.92, predictionDetails: [], images: [], recommendedMedicines: [] }));
      return;
    }
    if (req.method === 'PUT' || req.method === 'DELETE') {
      res.writeHead(204);
      res.end();
      return;
    }
    res.writeHead(404);
    res.end();
  });

  try {
    const deps = { apiOrigin: server.origin, allowHttp: true, readToken: async () => 'tok-crud', request: fetch };
    assert.equal((await fetchAgriculturalProfiles(deps)).kind, 'loaded');
    assert.equal((await createAgriculturalProfile({ name: 'Vườn 2', description: 'Nhà lưới' }, deps)).kind, 'saved');
    assert.equal((await fetchAgriculturalProfileById('p-2', deps)).kind, 'loaded');
    assert.equal((await updateAgriculturalProfile('p-2', { name: 'Vườn 2 sửa', description: 'Mới' }, deps)).kind, 'saved');
    assert.equal((await fetchPredictionDetail('pred-9', deps)).kind, 'loaded');
    assert.deepEqual(await assignPredictionProfile('pred-9', 'p-2', deps), { kind: 'ok' });
    assert.deepEqual(await removePredictionProfile('pred-9', 'p-2', deps), { kind: 'ok' });
    assert.deepEqual(await deletePrediction('pred-9', deps), { kind: 'ok' });
    assert.deepEqual(await deleteAgriculturalProfile('p-2', deps), { kind: 'deleted' });

    assert.deepEqual(server.serverErrors, []);
    assert.ok(recorded.every((entry) => entry.auth === 'Bearer tok-crud'));
    assert.deepEqual(
      recorded.map((entry) => `${entry.method} ${entry.url}`),
      [
        'GET /api/agricultural-profiles',
        'POST /api/agricultural-profiles',
        'GET /api/agricultural-profiles/p-2',
        'PUT /api/agricultural-profiles/p-2',
        'GET /api/predictions/pred-9',
        'PUT /api/predictions/pred-9/agricultural-profile',
        'DELETE /api/predictions/pred-9/agricultural-profile/p-2',
        'DELETE /api/predictions/pred-9',
        'DELETE /api/agricultural-profiles/p-2',
      ],
    );
    assert.deepEqual(recorded[1].body, { name: 'Vườn 2', description: 'Nhà lưới' });
    assert.deepEqual(recorded[3].body, { name: 'Vườn 2 sửa', description: 'Mới' });
    assert.deepEqual(recorded[5].body, { agriculturalProfileId: 'p-2' });
  } finally {
    await server.close();
  }
});

test('saveGuestPrediction classifies 201 saved, 410 expired, and 401 unauthorized over real HTTP', async () => {
  const seen = [];
  const server = await startLoopbackServer(async (req, res) => {
    const body = JSON.parse(await readBody(req));
    seen.push({ method: req.method, url: req.url, auth: req.headers.authorization, body });
    if (req.headers.authorization !== 'Bearer tok-save') {
      res.writeHead(401);
      res.end();
      return;
    }
    if (body.guestToken === 'fresh-tok') {
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: 'pred-saved' }));
      return;
    }
    res.writeHead(410, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: 'Expired' }));
  });

  try {
    assert.deepEqual(
      await saveGuestPrediction({ guestToken: 'fresh-tok', apiOrigin: server.origin, allowHttp: true, readToken: async () => 'tok-save', request: fetch }),
      { kind: 'saved' },
    );
    assert.deepEqual(
      await saveGuestPrediction({ guestToken: 'old-tok', apiOrigin: server.origin, allowHttp: true, readToken: async () => 'tok-save', request: fetch }),
      { kind: 'expired' },
    );
    assert.deepEqual(
      await saveGuestPrediction({ guestToken: 'fresh-tok', apiOrigin: server.origin, allowHttp: true, readToken: async () => 'wrong', request: fetch }),
      { kind: 'unauthorized' },
    );
    assert.deepEqual(server.serverErrors, []);
    assert.deepEqual(
      seen.map((entry) => ({ method: entry.method, url: entry.url, body: entry.body })),
      [
        { method: 'POST', url: '/api/predictions/guest/save', body: { guestToken: 'fresh-tok' } },
        { method: 'POST', url: '/api/predictions/guest/save', body: { guestToken: 'old-tok' } },
        { method: 'POST', url: '/api/predictions/guest/save', body: { guestToken: 'fresh-tok' } },
      ],
    );
  } finally {
    await server.close();
  }
});

test('submitPrediction aborts cleanly on real slow HTTP server timeout without hanging', async () => {
  let pendingRes = null;
  const server = await startLoopbackServer((_req, res) => {
    pendingRes = res;
  });

  try {
    const outcome = await submitPrediction({
      uri: 'file:///leaf.jpg',
      fileName: 'leaf.jpg',
      mimeType: 'image/jpeg',
      isAuthenticated: false,
      readToken: async () => null,
      request: (url, init) => {
        const form = new FormData();
        form.append('file', new File([Buffer.from('abc')], 'leaf.jpg', { type: 'image/jpeg' }));
        return fetch(url, { ...init, body: form });
      },
      apiOrigin: server.origin,
      allowHttp: true,
      timeoutMs: 60,
    });
    assert.deepEqual(outcome, { kind: 'error', reason: 'timeout' });
  } finally {
    if (pendingRes && !pendingRes.writableEnded) pendingRes.end();
    await server.close();
  }
});
