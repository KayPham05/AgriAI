import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { saveGuestPrediction } from '../../src/features/diagnosis/saveGuestPrediction.ts';
import { resolvePlantDiseaseInfo, submitPrediction } from '../../src/features/diagnosis/submitPrediction.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = path.resolve(__dirname, '..', 'e2e', 'maestro', 'fixtures');

function requireLoopbackOrigin() {
  const raw = process.env.AGRI_DIAGNOSIS_API_URL;
  if (!raw) {
    throw new Error('Set AGRI_DIAGNOSIS_API_URL to a local loopback backend origin (e.g. http://127.0.0.1:5080).');
  }
  const parsed = new URL(raw);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname), 'AGRI_DIAGNOSIS_API_URL must point to localhost/loopback.');
  return parsed.origin;
}

/**
 * Node's fetch FormData cannot serialize React Native's { uri, name, type } shim directly.
 * This transport adapter materializes the local fixture file bytes into a real File while
 * preserving the exact URL, method, headers, and signal produced by submitPrediction().
 */
function createNodeMultipartRequest(filePath, fileName, mimeType, onStatus) {
  const bytes = readFileSync(filePath);
  return async (url, init) => {
    const form = new FormData();
    form.append('file', new File([bytes], fileName, { type: mimeType }));
    if (init.body instanceof FormData) {
      const profileId = init.body.get('agriculturalProfileId');
      if (typeof profileId === 'string' && profileId) {
        form.append('agriculturalProfileId', profileId);
      }
    }
    const response = await fetch(url, { ...init, body: form });
    onStatus?.(response.status);
    return response;
  };
}

test('live guest tomato leaf diagnosis succeeds with real DINOv2-Base KD inference', async () => {
  const apiOrigin = requireLoopbackOrigin();
  const fixturePath = path.join(FIXTURES_DIR, 'tomato_leaf_sample.jpg');
  let capturedStatus = 0;

  const outcome = await submitPrediction({
    uri: `file://${fixturePath}`,
    fileName: 'tomato_leaf_sample.jpg',
    mimeType: 'image/jpeg',
    isAuthenticated: false,
    readToken: async () => null,
    request: createNodeMultipartRequest(fixturePath, 'tomato_leaf_sample.jpg', 'image/jpeg', (status) => {
      capturedStatus = status;
    }),
    apiOrigin,
    allowHttp: true,
    timeoutMs: 30_000,
  });

  assert.ok(capturedStatus === 200 || capturedStatus === 201, `Expected 200/201, got HTTP ${capturedStatus}`);
  assert.equal(outcome.kind, 'succeeded', JSON.stringify(outcome));
  assert.match(outcome.result.id, /^[0-9a-f-]{36}$/i);
  assert.ok(outcome.result.confidence > 0 && outcome.result.confidence <= 1);
  assert.ok(typeof outcome.result.guestToken === 'string' && outcome.result.guestToken.length > 0);
  const info = resolvePlantDiseaseInfo(outcome.result.predictedPlantDisease);
  assert.match(`${info.plantName} ${info.diseaseName}`, /cà chua|tomato/i);
});

test('live guest diagnosis rejects out-of-scope non-tomato image with HTTP 422', async () => {
  const apiOrigin = requireLoopbackOrigin();
  const fixturePath = path.join(FIXTURES_DIR, 'non_tomato_sample.jpg');
  let capturedStatus = 0;

  const outcome = await submitPrediction({
    uri: `file://${fixturePath}`,
    fileName: 'non_tomato_sample.jpg',
    mimeType: 'image/jpeg',
    isAuthenticated: false,
    readToken: async () => null,
    request: createNodeMultipartRequest(fixturePath, 'non_tomato_sample.jpg', 'image/jpeg', (status) => {
      capturedStatus = status;
    }),
    apiOrigin,
    allowHttp: true,
    timeoutMs: 30_000,
  });

  assert.equal(capturedStatus, 422, `Expected HTTP 422 UNSUPPORTED_SPECIES, got HTTP ${capturedStatus}`);
  assert.deepEqual(outcome, { kind: 'error', reason: 'unsupported-species' });
});

test('saveGuestPrediction enforces Bearer auth against live API', async () => {
  const apiOrigin = requireLoopbackOrigin();

  const noToken = await saveGuestPrediction({
    guestToken: 'non-existent-guest-token',
    readToken: async () => null,
    request: fetch,
    apiOrigin,
    allowHttp: true,
  });
  assert.deepEqual(noToken, { kind: 'unauthorized' });

  const badToken = await saveGuestPrediction({
    guestToken: 'non-existent-guest-token',
    readToken: async () => 'invalid.jwt.token',
    request: fetch,
    apiOrigin,
    allowHttp: true,
  });
  assert.deepEqual(badToken, { kind: 'unauthorized' });
});
