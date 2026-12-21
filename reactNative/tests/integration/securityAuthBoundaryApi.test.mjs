import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { randomUUID } from 'node:crypto';
import test from 'node:test';

import { deletionStatus } from '../../src/features/account/accountDeletionApi.ts';
import { restoreSession } from '../../src/features/auth/restoreSession.ts';
import { submitLogin } from '../../src/features/auth/submitLogin.ts';
import { fetchHistoryList } from '../../src/features/history/fetchHistoryList.ts';
import {
  deletePrediction,
  fetchAuthorizedPredictionImage,
  fetchPredictionDetail,
} from '../../src/features/history/predictionDetailApi.ts';
import { fetchRecentPredictions } from '../../src/features/home/fetchRecentPredictions.ts';
import { loadNotifications, updateAllNotifications } from '../../src/features/notifications/notificationApi.ts';
import { fetchAgriculturalProfiles } from '../../src/features/profiles/fetchAgriculturalProfiles.ts';
import { createAgriculturalProfile } from '../../src/features/profiles/profileMutations.ts';

function requireLoopbackOrigin() {
  const raw = process.env.AGRI_INTEGRATION_API_URL;
  if (!raw) {
    throw new Error('Set AGRI_INTEGRATION_API_URL to a loopback backend origin (e.g. http://127.0.0.1:5080).');
  }
  const parsed = new URL(raw);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname), 'AGRI_INTEGRATION_API_URL must point to loopback.');
  return parsed.origin;
}

const forgedToken = [
  Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
  Buffer.from(JSON.stringify({ sub: '00000000-0000-0000-0000-000000000000' })).toString('base64url'),
  'forged',
].join('.');

test('live /api/health returns 200 Healthy with database status', async () => {
  const apiOrigin = requireLoopbackOrigin();
  const res = await fetch(`${apiOrigin}/api/health`, { credentials: 'omit', redirect: 'error' });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'Healthy');
  assert.equal(body.checks?.database, 'Healthy');
});

test('restoreSession clears forged JWT token and degrades cleanly to guest state', async () => {
  const apiOrigin = requireLoopbackOrigin();
  let stored = forgedToken;
  const result = await restoreSession({
    apiOrigin,
    allowHttp: true,
    request: fetch,
    readToken: async () => stored,
    clearToken: async () => { stored = null; },
  });
  assert.deepEqual(result, { status: 'guest' });
  assert.equal(stored, null);
});

test('fetchHistoryList rejects unauthenticated and forged Bearer requests with unauthorized', async () => {
  const apiOrigin = requireLoopbackOrigin();
  assert.deepEqual(
    await fetchHistoryList({ apiOrigin, allowHttp: true, request: fetch, readToken: async () => null }),
    { kind: 'unauthorized' },
  );
  assert.deepEqual(
    await fetchHistoryList({ apiOrigin, allowHttp: true, request: fetch, readToken: async () => forgedToken }),
    { kind: 'unauthorized' },
  );
});

test('fetchRecentPredictions rejects forged Bearer token with unauthorized', async () => {
  const apiOrigin = requireLoopbackOrigin();
  assert.deepEqual(
    await fetchRecentPredictions({ apiOrigin, allowHttp: true, request: fetch, readToken: async () => forgedToken }),
    { kind: 'unauthorized' },
  );
});

test('prediction detail and delete endpoints reject forged Bearer token with unauthorized', async () => {
  const apiOrigin = requireLoopbackOrigin();
  const deps = { apiOrigin, allowHttp: true, request: fetch, readToken: async () => forgedToken };
  const fakeId = randomUUID();
  assert.deepEqual(await fetchPredictionDetail(fakeId, deps), { kind: 'unauthorized' });
  assert.deepEqual(await deletePrediction(fakeId, deps), { kind: 'unauthorized' });
});

test('agricultural profiles list and create endpoints reject forged Bearer token with unauthorized', async () => {
  const apiOrigin = requireLoopbackOrigin();
  const deps = { apiOrigin, allowHttp: true, request: fetch, readToken: async () => forgedToken };
  assert.deepEqual(await fetchAgriculturalProfiles(deps), { kind: 'unauthorized' });
  assert.deepEqual(await createAgriculturalProfile({ name: 'Should Not Create', description: null }, deps), {
    kind: 'unauthorized',
  });
});

test('notifications inbox and mark-all-read reject forged Bearer token with expired', async () => {
  const apiOrigin = requireLoopbackOrigin();
  const deps = { apiOrigin, allowHttp: true, request: fetch, readToken: async () => forgedToken, clearToken: async () => {} };
  assert.deepEqual(await loadNotifications(1, deps), { kind: 'expired' });
  assert.deepEqual(await updateAllNotifications(false, deps), { kind: 'expired' });
});

test('fetchAuthorizedPredictionImage returns null when Bearer token is forged against live API', async () => {
  const apiOrigin = requireLoopbackOrigin();
  const uri = await fetchAuthorizedPredictionImage(randomUUID(), randomUUID(), {
    apiOrigin,
    allowHttp: true,
    request: fetch,
    readToken: async () => forgedToken,
  });
  assert.equal(uri, null);
});

test('submitLogin rejects non-existent synthetic credentials without saving any token', async () => {
  const apiOrigin = requireLoopbackOrigin();
  let saved = null;
  const result = await submitLogin(
    { email: `unknown-${randomUUID()}@example.invalid`, password: 'WrongPassword99' },
    {
      apiOrigin,
      allowHttp: true,
      request: fetch,
      saveToken: async (token) => { saved = token; },
    },
  );
  assert.equal(result.kind, 'error');
  assert.equal(saved, null);
});

test('deletionStatus maps unknown receipt ID to expired without requiring session auth', async () => {
  const apiOrigin = requireLoopbackOrigin();
  const receipt = {
    requestId: randomUUID(),
    challengeId: randomUUID(),
    statusToken: 'a'.repeat(64),
    userId: randomUUID(),
    origin: apiOrigin,
  };
  const outcome = await deletionStatus(receipt, {
    apiOrigin,
    allowHttp: true,
    request: fetch,
    readToken: async () => null,
    clearToken: async () => {},
  });
  assert.deepEqual(outcome, { kind: 'expired' });
});
