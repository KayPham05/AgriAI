import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { submitPrediction } from '../../src/features/diagnosis/submitPrediction.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TOMATO_FIXTURE = path.resolve(__dirname, '..', 'e2e', 'maestro', 'fixtures', 'tomato_leaf_sample.jpg');

function requireDiagnosisOrigin() {
  const raw = process.env.AGRI_DIAGNOSIS_API_URL;
  if (!raw) {
    throw new Error('Set AGRI_DIAGNOSIS_API_URL to a loopback backend origin (e.g. http://127.0.0.1:5080).');
  }
  const parsed = new URL(raw);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname), 'AGRI_DIAGNOSIS_API_URL must point to loopback.');
  return parsed.origin;
}

function multipartTransport(bytes, fileName, mimeType, onStatus) {
  return async (url, init) => {
    const form = new FormData();
    form.append('file', new File([bytes], fileName, { type: mimeType }));
    const res = await fetch(url, { ...init, body: form });
    onStatus?.(res.status);
    return res;
  };
}

test('live API rejects 0-byte empty file upload cleanly with HTTP 400', async () => {
  const apiOrigin = requireDiagnosisOrigin();
  let status = 0;
  const outcome = await submitPrediction({
    uri: 'file:///empty.jpg',
    fileName: 'empty.jpg',
    mimeType: 'image/jpeg',
    isAuthenticated: false,
    readToken: async () => null,
    request: multipartTransport(Buffer.alloc(0), 'empty.jpg', 'image/jpeg', (s) => { status = s; }),
    apiOrigin,
    allowHttp: true,
  });
  assert.equal(status, 400, `Expected HTTP 400 for empty upload, got ${status}`);
  assert.deepEqual(outcome, { kind: 'error', reason: 'service' });
});

test('live API rejects corrupted plain-text payload disguised as JPEG without 500 crash', async () => {
  const apiOrigin = requireDiagnosisOrigin();
  let status = 0;
  const outcome = await submitPrediction({
    uri: 'file:///corrupt.jpg',
    fileName: 'corrupt.jpg',
    mimeType: 'image/jpeg',
    isAuthenticated: false,
    readToken: async () => null,
    request: multipartTransport(Buffer.from('not-a-real-jpeg-image'), 'corrupt.jpg', 'image/jpeg', (s) => { status = s; }),
    apiOrigin,
    allowHttp: true,
  });
  assert.ok(status === 400 || status === 422, `Expected HTTP 400/422 for corrupt JPEG, got ${status}`);
  assert.deepEqual(outcome, { kind: 'error', reason: 'service' });
});

test('two sequential live guest tomato predictions return distinct prediction IDs and guest tokens', async () => {
  const apiOrigin = requireDiagnosisOrigin();
  const bytes = readFileSync(TOMATO_FIXTURE);
  const runOnce = () =>
    submitPrediction({
      uri: `file://${TOMATO_FIXTURE}`,
      fileName: 'tomato_leaf_sample.jpg',
      mimeType: 'image/jpeg',
      isAuthenticated: false,
      readToken: async () => null,
      request: multipartTransport(bytes, 'tomato_leaf_sample.jpg', 'image/jpeg'),
      apiOrigin,
      allowHttp: true,
      timeoutMs: 30_000,
    });

  const first = await runOnce();
  const second = await runOnce();
  assert.equal(first.kind, 'succeeded', JSON.stringify(first));
  assert.equal(second.kind, 'succeeded', JSON.stringify(second));
  assert.notEqual(first.result.id, second.result.id);
  assert.notEqual(first.result.guestToken, second.result.guestToken);
});

test('live authenticated prediction rejects forged Bearer token with HTTP 401 unauthorized', async () => {
  const apiOrigin = requireDiagnosisOrigin();
  const bytes = readFileSync(TOMATO_FIXTURE);
  let status = 0;
  const outcome = await submitPrediction({
    uri: `file://${TOMATO_FIXTURE}`,
    fileName: 'tomato_leaf_sample.jpg',
    mimeType: 'image/jpeg',
    isAuthenticated: true,
    readToken: async () => 'forged.invalid.jwt',
    request: multipartTransport(bytes, 'tomato_leaf_sample.jpg', 'image/jpeg', (s) => { status = s; }),
    apiOrigin,
    allowHttp: true,
  });
  assert.equal(status, 401, `Expected HTTP 401 for forged Bearer token, got ${status}`);
  assert.deepEqual(outcome, { kind: 'unauthorized' });
});

test('pre-aborted AbortSignal cancels live diagnosis before sending network request', async () => {
  const apiOrigin = requireDiagnosisOrigin();
  const controller = new AbortController();
  controller.abort();
  let called = false;
  const outcome = await submitPrediction({
    uri: `file://${TOMATO_FIXTURE}`,
    fileName: 'tomato_leaf_sample.jpg',
    mimeType: 'image/jpeg',
    isAuthenticated: false,
    readToken: async () => null,
    request: async () => {
      called = true;
      throw new Error('should not be invoked');
    },
    apiOrigin,
    allowHttp: true,
    signal: controller.signal,
  });
  assert.equal(called, false);
  assert.deepEqual(outcome, { kind: 'cancelled' });
});
