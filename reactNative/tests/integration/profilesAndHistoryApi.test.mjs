import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { restoreSession } from '../../src/features/auth/restoreSession.ts';
import { submitRegistration } from '../../src/features/auth/submitLogin.ts';
import { saveGuestPrediction } from '../../src/features/diagnosis/saveGuestPrediction.ts';
import { submitPrediction } from '../../src/features/diagnosis/submitPrediction.ts';
import { fetchHistoryList } from '../../src/features/history/fetchHistoryList.ts';
import {
  assignPredictionProfile,
  deletePrediction,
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

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TOMATO_FIXTURE = path.resolve(__dirname, '..', 'e2e', 'maestro', 'fixtures', 'tomato_leaf_sample.jpg');

function requireDisposableOrigin() {
  const raw = process.env.AGRI_PROFILES_QA_API_URL;
  if (!raw) {
    throw new Error('Set AGRI_PROFILES_QA_API_URL to a disposable loopback backend origin (e.g. http://127.0.0.1:15066).');
  }
  const parsed = new URL(raw);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname), 'Refusing non-loopback API origin for QA integration test.');
  return parsed.origin;
}

test('disposable QA API full lifecycle for agricultural profiles, guest-save prediction, history, and logout', async (t) => {
  const apiOrigin = requireDisposableOrigin();
  let token = null;
  let createdProfileId = null;
  let createdPredictionId = null;

  try {
    const email = `mob-int-${randomUUID()}@example.test`;
    const password = `Qa9${randomUUID()}`;
    const registered = await submitRegistration(
      { email, password, fullName: 'Mobile Profiles QA' },
      {
        apiOrigin,
        allowHttp: true,
        request: fetch,
        saveToken: async (value) => { token = value; },
      },
    );
    assert.equal(registered.kind, 'authenticated', JSON.stringify(registered));
    assert.ok(token, 'Expected access token after registration');

    const authDeps = {
      apiOrigin,
      allowHttp: true,
      request: fetch,
      readToken: async () => token,
    };

    await t.test('initial profile list, history, and recent predictions are empty for a fresh user', async () => {
      const initialProfiles = await fetchAgriculturalProfiles(authDeps);
      assert.equal(initialProfiles.kind, 'loaded');
      assert.equal(initialProfiles.profiles.length, 0);

      const emptyHistory = await fetchHistoryList(authDeps);
      assert.equal(emptyHistory.kind, 'loaded');
      assert.equal(emptyHistory.items.length, 0);

      const emptyRecent = await fetchRecentPredictions(authDeps);
      assert.equal(emptyRecent.kind, 'loaded');
      assert.equal(emptyRecent.items.length, 0);
    });

    await t.test('create, get-by-id, and list agricultural profile persist in PostgreSQL', async () => {
      const created = await createAgriculturalProfile(
        { name: 'QA Vuon Ca Chua', description: 'Integration test plot' },
        authDeps,
      );
      assert.equal(created.kind, 'saved', JSON.stringify(created));
      createdProfileId = created.profile.id;

      const fetched = await fetchAgriculturalProfileById(createdProfileId, authDeps);
      assert.equal(fetched.kind, 'loaded');
      assert.equal(fetched.profile.id, createdProfileId);
      assert.equal(fetched.profile.name, 'QA Vuon Ca Chua');
      assert.equal(fetched.profile.description, 'Integration test plot');

      const listed = await fetchAgriculturalProfiles(authDeps);
      assert.equal(listed.kind, 'loaded');
      assert.equal(listed.profiles.length, 1);
      assert.equal(listed.profiles[0].id, createdProfileId);
    });

    await t.test('update agricultural profile persists changes and unknown profile ID returns not-found', async () => {
      const updated = await updateAgriculturalProfile(
        createdProfileId,
        { name: 'QA Vuon Cap Nhat', description: 'Updated description' },
        authDeps,
      );
      assert.equal(updated.kind, 'saved');
      assert.equal(updated.profile.name, 'QA Vuon Cap Nhat');
      assert.equal(updated.profile.description, 'Updated description');

      const refetched = await fetchAgriculturalProfileById(createdProfileId, authDeps);
      assert.equal(refetched.kind, 'loaded');
      assert.equal(refetched.profile.name, 'QA Vuon Cap Nhat');
      assert.equal(refetched.profile.description, 'Updated description');

      const missing = await fetchAgriculturalProfileById(randomUUID(), authDeps);
      assert.deepEqual(missing, { kind: 'not-found' });
    });

    await t.test('guest tomato prediction saves into user history and appears in recent predictions', async () => {
      const bytes = readFileSync(TOMATO_FIXTURE);
      const guestOutcome = await submitPrediction({
        uri: `file://${TOMATO_FIXTURE}`,
        fileName: 'tomato_leaf_sample.jpg',
        mimeType: 'image/jpeg',
        isAuthenticated: false,
        readToken: async () => null,
        request: async (url, init) => {
          const form = new FormData();
          form.append('file', new File([bytes], 'tomato_leaf_sample.jpg', { type: 'image/jpeg' }));
          return fetch(url, { ...init, body: form });
        },
        apiOrigin,
        allowHttp: true,
        timeoutMs: 30_000,
      });
      assert.equal(guestOutcome.kind, 'succeeded', JSON.stringify(guestOutcome));
      assert.ok(guestOutcome.result.guestToken);
      assert.ok(guestOutcome.result.confidence > 0 && guestOutcome.result.confidence <= 1);

      const savedGuest = await saveGuestPrediction({
        guestToken: guestOutcome.result.guestToken,
        ...authDeps,
      });
      assert.deepEqual(savedGuest, { kind: 'saved' });

      const historyAfterSave = await fetchHistoryList(authDeps);
      assert.equal(historyAfterSave.kind, 'loaded');
      assert.equal(historyAfterSave.items.length, 1);
      createdPredictionId = historyAfterSave.items[0].id;
      assert.ok(historyAfterSave.items[0].diseaseName.trim().length > 0);

      const recentAfterSave = await fetchRecentPredictions(authDeps);
      assert.equal(recentAfterSave.kind, 'loaded');
      assert.equal(recentAfterSave.items.length, 1);
      assert.equal(recentAfterSave.items[0].id, createdPredictionId);
    });

    await t.test('prediction detail loads, attaches to profile, filters by profile, and detaches cleanly', async () => {
      const detail = await fetchPredictionDetail(createdPredictionId, authDeps);
      assert.equal(detail.kind, 'loaded');
      assert.equal(detail.detail.id, createdPredictionId);

      assert.deepEqual(await assignPredictionProfile(createdPredictionId, createdProfileId, authDeps), { kind: 'ok' });

      const filtered = await fetchHistoryList({ ...authDeps, filter: { agriculturalProfileId: createdProfileId } });
      assert.equal(filtered.kind, 'loaded');
      assert.equal(filtered.items.length, 1);
      assert.equal(filtered.items[0].id, createdPredictionId);

      assert.deepEqual(await removePredictionProfile(createdPredictionId, createdProfileId, authDeps), { kind: 'ok' });

      const afterDetachFilter = await fetchHistoryList({ ...authDeps, filter: { agriculturalProfileId: createdProfileId } });
      assert.equal(afterDetachFilter.kind, 'loaded');
      assert.equal(afterDetachFilter.items.length, 0);

      const detailAfterDetach = await fetchPredictionDetail(createdPredictionId, authDeps);
      assert.equal(detailAfterDetach.kind, 'loaded');
      assert.equal(detailAfterDetach.detail.agriculturalProfileId, null);
    });

    await t.test('deleting prediction and profile cleans records and logout revokes the session token', async () => {
      assert.deepEqual(await deletePrediction(createdPredictionId, authDeps), { kind: 'ok' });
      assert.deepEqual(await fetchPredictionDetail(createdPredictionId, authDeps), { kind: 'not-found' });
      const historyAfterDelete = await fetchHistoryList(authDeps);
      assert.equal(historyAfterDelete.kind, 'loaded');
      assert.equal(historyAfterDelete.items.length, 0);
      createdPredictionId = null;

      assert.deepEqual(await deleteAgriculturalProfile(createdProfileId, authDeps), { kind: 'deleted' });
      assert.deepEqual(await fetchAgriculturalProfileById(createdProfileId, authDeps), { kind: 'not-found' });
      createdProfileId = null;

      const logoutRes = await fetch(`${apiOrigin}/api/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(logoutRes.status, 204);

      let localToken = token;
      const afterLogout = await restoreSession({
        apiOrigin,
        allowHttp: true,
        request: fetch,
        readToken: async () => localToken,
        clearToken: async () => { localToken = null; },
      });
      assert.deepEqual(afterLogout, { status: 'guest' });
      assert.equal(localToken, null);
      token = null;
    });
  } finally {
    if (token) {
      const authDeps = { apiOrigin, allowHttp: true, request: fetch, readToken: async () => token };
      if (createdPredictionId) await deletePrediction(createdPredictionId, authDeps).catch(() => {});
      if (createdProfileId) await deleteAgriculturalProfile(createdProfileId, authDeps).catch(() => {});
      await fetch(`${apiOrigin}/api/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
  }
});
