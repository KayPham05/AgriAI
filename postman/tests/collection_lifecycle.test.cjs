'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { runMock, folderRequests, failureText, USER, PROFILE, RUN } = require('./helpers/newman_harness.cjs');

const PLANT = '55555555-5555-4555-8555-555555555555';
const DISEASE = '66666666-6666-4666-8666-666666666666';
const MEDICINE = '77777777-7777-4777-8777-777777777777';
const DOCUMENT = '88888888-8888-4888-8888-888888888888';
const LINK = '99999999-9999-4999-8999-999999999999';
const FINAL = 'GET /api/plants/{{plantId}} (Verify Permanently Deleted as Admin)';
const KNOWLEDGE = 'GET /api/admin/knowledge-documents/{{knowledgeDocumentId}} (Verify Deactivated as Admin)';

function assertFailed(summary, name) {
  assert.ok(summary.run.failures.some(f => f.source?.name === name && f.error?.name === 'AssertionError'),
    `Expected assertion failure at ${name}\n${failureText(summary)}`);
}

test('a final 404 alone cannot certify skipped cleanup steps', async () => {
  const { summary, environment } = await runMock([FINAL], () => ({ status: 404 }),
    { plantId: PLANT, targetUserId: '', auth_token: '' });
  assert.notEqual(environment.get('teardownCompletedRunId'), RUN);
  assertFailed(summary, FINAL);
});

test('knowledge cleanup retains its ID when a 200 response is still active/public', async () => {
  const { summary, environment } = await runMock([KNOWLEDGE], () => ({
    status: 200, body: { id: DOCUMENT, isActive: true, isPublic: true },
  }), { knowledgeDocumentId: DOCUMENT });
  assertFailed(summary, KNOWLEDGE);
  assert.equal(environment.get('knowledgeDocumentId'), DOCUMENT);
});

const cleanupVars = {
  plantId: PLANT, catalogItemId: PLANT, diseaseId: DISEASE, medicineId: MEDICINE,
  knowledgeDocumentId: DOCUMENT, plantDiseaseId: LINK,
  agriculturalProfileId: PROFILE, agriculturalProfileRunId: RUN,
  warningSentRunId: RUN,
};

function cleanupServer({ failLogout = false, activeDocument = false } = {}) {
  const deleted = new Set();
  return request => {
    if (request.path === '/api/auth/me') return { status: 401 };
    if (request.path === '/api/auth/logout') return { status: failLogout ? 500 : 204 };
    if (request.path.endsWith('/status')) return { status: 200, body: { id: USER, isActive: false } };
    if (request.path.endsWith('/role')) return { status: 200, body: { id: USER, role: request.body.role, isActive: false } };
    if (request.method === 'DELETE') {
      if (request.path.startsWith('/api/admin/catalog/')) deleted.add(request.path.split('/').at(-1));
      return { status: 204 };
    }
    if (request.method === 'POST' && request.path.endsWith('/logout-all')) return { status: 204 };
    if (request.method === 'GET') {
      const id = request.path.split('/').at(-1);
      if (request.path.startsWith('/api/agricultural-profiles/') || deleted.has(id) ||
          request.path.startsWith('/api/medicines/') || request.path.startsWith('/api/knowledge-documents/')) {
        return { status: 404 };
      }
      if (request.path.startsWith('/api/plants/') || request.path.startsWith('/api/diseases/')) {
        // Public verification has no Authorization header; Admin can still read the inactive row.
        return request.headers.authorization
          ? { status: 200, body: { id, isActive: false } } : { status: 404 };
      }
      return { status: 200, body: { id, uses: [], isActive: activeDocument && id === DOCUMENT,
        isPublic: activeDocument && id === DOCUMENT } };
    }
  };
}

for (const scenario of ['success', 'logout fails', 'document stays active', 'media ID remains']) {
  test(`full cleanup: ${scenario}`, async () => {
    const { summary, environment, requests } = await runMock([
      'DELETE /api/users/notifications', ...folderRequests('10 -'),
    ], cleanupServer({ failLogout: scenario === 'logout fails', activeDocument: scenario === 'document stays active' }),
    { ...cleanupVars, ...(scenario === 'media ID remains' ? { adminImageId: LINK } : {}) });
    assert.ok(requests.some(r => r.path === `/api/plants/${PLANT}`), 'Must reach final verification');
    if (scenario === 'success') {
      assert.equal(summary.run.failures.length, 0, failureText(summary));
      assert.equal(environment.get('teardownCompletedRunId'), RUN);
    } else {
      assert.notEqual(environment.get('teardownCompletedRunId'), RUN);
      assert.equal(environment.get('lastAbortedRunId'), RUN);
      assertFailed(summary, FINAL);
    }
  });
}

for (const failImageDelete of [false, true]) {
  test(`media cleanup requires its own successful steps even after prediction IDs clear: failure=${failImageDelete}`, async () => {
    const core = cleanupServer();
    const mediaCleanup = folderRequests('09 -').filter(name => name.startsWith('DELETE ') ||
      name.includes('(Verify Deleted)') || name.includes('(Verify Guest Saved Deleted)'));
    const { summary, environment } = await runMock([
      'DELETE /api/users/notifications', ...mediaCleanup, ...folderRequests('10 -'),
    ], request => {
      if (request.path === '/api/auth/me' && request.headers.authorization === 'Bearer synthetic-user-token') return { status: 200, body: { id: USER } };
      if (request.method === 'GET' && [`/api/predictions/${PLANT}/images/${LINK}`, `/api/predictions/${DISEASE}/images/${DOCUMENT}`].includes(request.path)) return { status: 200 };
      if (request.path.startsWith('/api/admin/images/') || request.path.startsWith('/api/predictions/') ||
          request.path.startsWith('/api/catalog/')) {
        if (failImageDelete && request.method === 'DELETE' && request.path === `/api/admin/images/${LINK}`) {
          return { status: 500 };
        }
        return { status: request.method === 'GET' ? 404 : 204 };
      }
      return core(request);
    }, { ...cleanupVars, enable_r2_tests: 'true', avatarKey: 'synthetic-avatar',
      predictionId: PLANT, predictionImageId: LINK, adminImageId: LINK, predictionRunId: RUN,
      guestSavedPredictionId: DISEASE, guestSavedPredictionImageId: DOCUMENT,
      guestSavedAdminImageId: DOCUMENT, guestSavedPredictionRunId: RUN });
    assert.equal(environment.get('predictionId'), '');
    assert.equal(environment.get('guestSavedPredictionId'), '');
    if (failImageDelete) {
      assertFailed(summary, FINAL);
      assert.notEqual(environment.get('teardownCompletedRunId'), RUN);
    } else {
      assert.equal(summary.run.failures.length, 0, failureText(summary));
      assert.equal(environment.get('teardownCompletedRunId'), RUN);
    }
  });
}

const creates = [
  ['POST /api/plants', 201, { name: 'Fixture plant' }, { plantFixtureName: 'Fixture plant' }, 'plantId'],
  ['POST /api/diseases', 201, { name: 'Fixture disease' }, { diseaseFixtureName: 'Fixture disease' }, 'diseaseId'],
  ['POST /api/admin/medicines', 201, { productName: 'Fixture medicine' }, { medicineFixtureName: 'Fixture medicine' }, 'medicineId'],
  ['POST /api/admin/knowledge-documents', 201, { title: 'Fixture guide' }, { knowledgeDocTitle: 'Fixture guide', plantDiseaseId: LINK }, 'knowledgeDocumentId'],
  ['POST /api/agricultural-profiles', 201, { name: 'Fixture profile' }, { profileFixtureName: 'Fixture profile' }, 'agriculturalProfileId'],
  ['POST /api/admin/plant-diseases', 200, {}, { plantId: PLANT, diseaseId: DISEASE }, 'plantDiseaseId'],
];
for (const [name, status, body, vars, idVar] of creates) {
  for (const id of [undefined, 'not-a-guid']) {
    test(`${name}: ${id === undefined ? 'missing' : 'malformed'} ID fails and preserves recovery`, async () => {
      const { summary, environment } = await runMock([name], () => ({ status, body: { ...body, id } }), vars);
      assertFailed(summary, name);
      assert.equal(environment.get(idVar) || '', '');
      assert.equal(environment.get('lastAbortedRunId'), RUN);
      if (name === 'POST /api/agricultural-profiles') {
        assert.equal(environment.get('ownerResourceCreationUncertainRunId'), RUN);
      }
    });
  }
}

const semanticCreateGuards = [
  ['POST /api/plants', 'PUT /api/plants/{{plantId}}', 'plantId', 'plantFixtureName', { name: 'Wrong plant' }],
  ['POST /api/diseases', 'PUT /api/diseases/{{diseaseId}}', 'diseaseId', 'diseaseFixtureName', { name: 'Wrong disease' }],
  ['POST /api/admin/medicines', 'PUT /api/admin/medicines/{{medicineId}}', 'medicineId', 'medicineFixtureName', { productName: 'Wrong medicine' }],
  ['POST /api/admin/knowledge-documents', 'PUT /api/admin/knowledge-documents/{{knowledgeDocumentId}}', 'knowledgeDocumentId', 'knowledgeDocTitle', { title: 'Wrong guide' }],
];

for (const [createName, dependentName, idVar, expectedVar, identity] of semanticCreateGuards) {
  test(`${createName}: wrong semantic identity does not persist the ID or run the dependent write`, async () => {
    const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const { summary, requests, environment } = await runMock([createName, dependentName], request => {
      if (request.method === 'POST') {
        return { status: 201, body: { id, ...identity } };
      }
      return { status: 200, body: { id } };
    }, { [expectedVar]: `Expected ${expectedVar}`, plantDiseaseId: LINK });
    assertFailed(summary, createName);
    assert.deepEqual(requests.map(request => `${request.method} ${request.path}`), [
      `POST ${createName.match(/\/api\/.*$/)[0].replace(/ \/.*/, '')}`,
    ]);
    assert.equal(environment.get(idVar) || '', '');
    assert.equal(environment.get('lastAbortedRunId'), RUN);
  });
}

const updateContracts = [
  ['/api/plants/{{plantId}}', { plantId: PLANT, plantUpdatedName: 'Updated plant' }, {
    id: PLANT, name: 'Updated plant', vietnameseName: 'Cà chua mẫu Postman (Updated)',
    scientificName: 'Solanum lycopersicum L.', description: `Updated plant description for run ${RUN}`,
    isActive: true, category: 'Khác',
  }],
  ['/api/diseases/{{diseaseId}}', { diseaseId: DISEASE, diseaseUpdatedName: 'Updated disease' }, {
    id: DISEASE, name: 'Updated disease', vietnameseName: 'Bệnh mẫu Postman (Updated)',
    description: `Updated disease description for run ${RUN}`, symptoms: 'Updated symptoms',
    treatment: 'Updated treatment', prevention: 'Updated prevention', isActive: true, conditionType: 'Disease',
  }],
  ['/api/admin/medicines/{{medicineId}}', { medicineId: MEDICINE, medicineUpdatedName: 'Updated medicine' }, {
    id: MEDICINE, productName: 'Updated medicine', activeIngredient: 'Azoxystrobin 25%',
    targetUse: 'Updated tomato fungal target use', sourceUrl: 'https://example.com/medicine-source-updated',
    safetyWarning: 'Updated safety warning', labelReference: 'Label ref #002',
  }],
  ['/api/admin/knowledge-documents/{{knowledgeDocumentId}}', {
    knowledgeDocumentId: DOCUMENT, knowledgeDocUpdatedTitle: 'Updated guide', plantDiseaseId: LINK,
  }, { id: DOCUMENT, title: 'Updated guide', content: `Updated tomato disease management guide for run ${RUN}.`,
    sourceUrl: 'https://example.com/knowledge-source-updated', plantDiseaseIds: [LINK] }],
];

for (const [route, vars, correct] of updateContracts) {
  for (const method of ['PUT', 'GET']) {
    const name = `${method} ${route}${method === 'GET' ? ' (Verify Updated)' : ''}`;
    test(`${name}: valid contract passes and each stale field fails independently`, async () => {
      const success = await runMock([name], () => ({ status: 200, body: correct }), vars);
      assert.equal(success.summary.run.failures.length, 0, failureText(success.summary));
      for (const field of Object.keys(correct)) {
        const result = await runMock([name], () => ({ status: 200, body: { ...correct, [field]: null } }), vars);
        assertFailed(result.summary, name);
      }
    });
  }
}

test('registration with token but missing user ID cannot establish a fixture session', async () => {
  const name = 'POST /api/auth/register';
  const { summary, environment } = await runMock([name], () => ({ status: 200, body: { token: 'token', user: { role: 'User' } } }),
    { auth_token: '', userSessionRunId: '', targetUserId: '' });
  assertFailed(summary, name);
  assert.equal(environment.get('auth_token') || '', '');
  assert.equal(environment.get('targetUserId') || '', '');
  assert.equal(environment.get('lastAbortedRunId'), RUN);
});

test('registration only persists a fixture session after verifying the returned user identity', async () => {
  const name = 'POST /api/auth/register';
  const { summary, requests, environment } = await runMock([name, 'GET /api/auth/me'], () => ({
    status: 200,
    body: { token: 'foreign-token', user: { id: USER, email: 'wrong@example.com', role: 'User' } },
  }), { login_email: 'fixture@example.com', auth_token: '', userSessionRunId: '', targetUserId: '' });
  assertFailed(summary, name);
  assert.equal(requests.length, 1);
  assert.equal(environment.get('auth_token') || '', '');
  assert.equal(environment.get('userId') || '', '');
  assert.equal(environment.get('targetUserId') || '', '');
  assert.equal(environment.get('lastAbortedRunId'), RUN);
});

test('registration without a token retains the recovery marker and does not persist user identity', async () => {
  const name = 'POST /api/auth/register';
  const { summary, environment } = await runMock([name], () => ({
    status: 200,
    body: { user: { id: USER, email: 'fixture@example.com', role: 'User' } },
  }), { login_email: 'fixture@example.com', auth_token: '', userSessionRunId: '', targetUserId: '' });
  assertFailed(summary, name);
  assert.equal(environment.get('auth_token') || '', '');
  assert.equal(environment.get('targetUserId') || '', '');
  assert.equal(environment.get('lastAbortedRunId'), RUN);
});

test('rerun retains recovery information even when no resource ID was captured', async () => {
  const name = 'POST /api/auth/login (Admin)';
  const { environment } = await runMock([name], () => ({ status: 401 }), {
    fixtureRunId: 'failed-without-id', targetUserId: '', teardownCompletedRunId: '',
  });
  assert.equal(environment.get('lastAbortedRunId'), 'failed-without-id');
});

test('rerun cannot overwrite an older recovery marker with a second unfinished run', async () => {
  const { summary, requests, environment } = await runMock(['POST /api/auth/login (Admin)'],
    () => ({ status: 401 }), { fixtureRunId: 'second-failed-run', lastAbortedRunId: 'first-failed-run',
      plantId: PLANT, teardownCompletedRunId: '' });
  assertFailed(summary, 'POST /api/auth/login (Admin)');
  assert.equal(requests.length, 0);
  assert.equal(environment.get('lastAbortedRunId'), 'first-failed-run');
  assert.equal(environment.get('fixtureRunId'), 'second-failed-run');
  assert.equal(environment.get('plantId'), PLANT);
});

for (const method of ['PUT', 'GET']) {
  const name = `${method} /api/plants/{{plantId}}${method === 'GET' ? ' (Verify Updated)' : ''}`;
  test(`${name}: updated name cannot mask stale description/category`, async () => {
    const { summary } = await runMock([name], () => ({ status: 200, body: {
      id: PLANT, name: 'Updated plant', vietnameseName: 'Cà chua mẫu Postman (Updated)',
      scientificName: 'Solanum lycopersicum L.', description: 'stale description', isActive: true, category: 'Cây ăn trái',
    } }), { plantId: PLANT, plantUpdatedName: 'Updated plant' });
    assertFailed(summary, name);
  });
}

test('orphan user sweep cannot certify a 200 response that leaves the account active', async () => {
  const name = 'GET /api/admin/users (Sweep Orphan Fixture Users)';
  const { summary, environment } = await runMock([name], request => request.method === 'GET'
    ? { status: 200, body: { items: [{ id: USER, email: `postman_${RUN}@example.com`, isActive: true, role: 'User' }],
      totalCount: 1, pageNumber: 1, pageSize: 100 } }
    : { status: 200, body: { id: USER, isActive: true, role: 'User' } }, { lastAbortedRunId: RUN });
  assertFailed(summary, name);
  assert.notEqual(environment.get('orphanSweepDone_users'), RUN);
  assert.equal(environment.get('lastAbortedRunId'), RUN);
});
