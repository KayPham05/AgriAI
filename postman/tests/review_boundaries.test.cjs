'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { runMock, folderRequests, failureText, USER, ADMIN, PROFILE, CHALLENGE, RUN } = require('./helpers/newman_harness.cjs');
const PLANT = '55555555-5555-4555-8555-555555555555';
const DISEASE = '66666666-6666-4666-8666-666666666666';
const LINK = '77777777-7777-4777-8777-777777777777';
const MED = '88888888-8888-4888-8888-888888888888';
const page = items => ({ items, pageNumber: 1, pageSize: 100, totalCount: items.length });
const snapshot = environment => Object.fromEntries(environment.toJSON().values.map(v => [v.key, v.value]));
const failed = summary => assert.ok(summary.run.failures.length > 0, 'Collection must reject false success');
const { recoveryServer } = require('./helpers/recovery_server.cjs');

for (const noOp of ['', 'medicine', 'profile', 'prediction', 'user status', 'admin logout', 'final admin logout']) {
  test(`whole recovery with owner data: ${noOp || 'success'}`, async () => {
    const server = recoveryServer(noOp);
    const { summary, environment } = await runMock(folderRequests('11 -'), server.respond,
      { lastAbortedRunId: RUN, auth_token: 'owner' });
    assert.equal(server.state.deactivatedWithData, false, 'Owner access must survive failed data cleanup');
    if (noOp) {
      failed(summary);
      assert.equal(environment.get('lastAbortedRunId'), RUN);
    } else {
      assert.equal(summary.run.failures.length, 0, failureText(summary));
      assert.equal(environment.get('lastAbortedRunId'), '');
      assert.equal(server.state.active, false);
      assert.equal(server.state.profile || server.state.prediction || server.state.medicine, false);
      assert.equal(server.state.adminSessions.size, 0);
    }
  });
}

for (const fault of ['profile', 'prediction', 'user status', 'final admin logout']) {
  test(`recovery retries exported state after ${fault} failure without losing the owner`, async () => {
    const server = recoveryServer(fault);
    const first = await runMock(folderRequests('11 -'), server.respond,
      { lastAbortedRunId: RUN, auth_token: 'owner' });
    failed(first.summary);
    server.clearFault();
    const second = await runMock(folderRequests('11 -'), server.respond, snapshot(first.environment));
    assert.equal(second.summary.run.failures.length, 0, failureText(second.summary));
    assert.equal(second.environment.get('lastAbortedRunId'), '');
    assert.equal(server.state.deactivatedWithData, false);
    assert.equal(server.state.profile || server.state.prediction || server.state.medicine || server.state.active, false);
    assert.equal(server.state.adminSessions.size, 0);
  });
}

test('owner recovery login preserves literal placeholders in the configured password', async () => {
  const server = recoveryServer();
  const password = 'Literal!{{userId}}\\n123';
  let sentPassword;
  const { summary } = await runMock(folderRequests('11 -'), request => {
    if (request.path === '/api/auth/login' && request.body.email.startsWith('postman_')) sentPassword = request.body.password;
    return server.respond(request);
  }, { lastAbortedRunId: RUN, auth_token: '', login_password: password });
  assert.equal(summary.run.failures.length, 0, failureText(summary));
  assert.equal(sentPassword, password);
});

for (const [name, fields, vars] of [
  ['POST /api/auth/register', ['password'], {}],
  ['POST /api/auth/login (User - Re-login after Password Reset)', ['password'], {}],
  ['POST /api/users/change-password', ['currentPassword', 'newPassword', 'confirmPassword'], { passwordChangeChallengeId: CHALLENGE }],
  ['POST /api/auth/reset-password', ['password'], {}],
]) {
  test(`${name}: JSON credentials preserve quotes, backslashes and literal placeholders`, async () => {
    const original = 'Original!\\n"{{userId}}123';
    const changed = 'Changed!\\n"{{userId}}123';
    const { requests } = await runMock([name], () => ({ status: 400 }), {
      login_password: original, standaloneCurrentPassword: original, new_password: changed,
      reset_password: changed, verificationCode: '12345678', ...vars,
    });
    assert.equal(requests.length, 1);
    for (const field of fields) {
      const expected = field === 'currentPassword' || name.includes('/login') || name.includes('/register') ? original : changed;
      assert.equal(requests[0].body[field], expected);
    }
  });
}

test('standalone refuses to overwrite an interrupted core environment', async () => {
  const { summary, requests, environment } = await runMock(folderRequests('12 -'), () => ({ status: 400 }),
    { plantId: PLANT, fixtureRunId: 'interrupted-core', targetUserRunId: 'interrupted-core' });
  failed(summary);
  assert.equal(requests.length, 0);
  assert.equal(environment.get('fixtureRunId'), 'interrupted-core');
  assert.equal(environment.get('plantId'), PLANT);
  assert.equal(environment.get('auth_token'), 'synthetic-user-token');
});

test('core refuses to discard owner credentials and IDs before recovery', async () => {
  const { summary, requests, environment } = await runMock(['POST /api/auth/login (Admin)'], () => ({ status: 401 }),
    { plantId: PLANT, agriculturalProfileId: PROFILE, fixtureRunId: RUN });
  failed(summary);
  assert.equal(requests.length, 0);
  assert.equal(environment.get('fixtureRunId'), RUN);
  assert.equal(environment.get('agriculturalProfileId'), PROFILE);
  assert.equal(environment.get('auth_token'), 'synthetic-user-token');
});

test('core entry never turns a custom-mailbox standalone run into a sweepable core run', async () => {
  const { summary, environment, requests } = await runMock(['POST /api/auth/login (Admin)'], () => ({ status: 400 }),
    { standaloneRunId: RUN, login_email: 'custom-mailbox@example.com' });
  failed(summary);
  assert.equal(requests.length, 0);
  assert.equal(environment.get('lastAbortedRunId') || '', '');
  assert.equal(environment.get('login_email'), 'custom-mailbox@example.com');
});

test('wrong standalone login OTP retains challenge and resumes without registration or Google', async () => {
  const target = 'POST /api/auth/two-factor/login (User - After Password Reset)';
  const vars = { standaloneRunId: RUN, standaloneResumeTarget: target,
    userTwoFactorLoginChallengeId: CHALLENGE, userLoginLastStatus: '202',
    verificationCode: '12345678', auth_token: '', userSessionRunId: '' };
  const first = await runMock(folderRequests('12 -'), () => ({ status: 400 }), vars);
  failed(first.summary);
  assert.equal(first.environment.get('userTwoFactorLoginChallengeId'), CHALLENGE);
  assert.equal(first.environment.get('standaloneResumeTarget'), target);
  const second = await runMock(folderRequests('12 -'), request => {
    if (request.path === '/api/auth/two-factor/login') return { status: 200,
      body: { token: 'resumed-token', user: { id: USER, role: 'User' } } };
    if (request.path === '/api/auth/logout') return { status: 204 };
    return { status: 400 };
  }, { ...snapshot(first.environment), verificationCode: '87654321' });
  assert.equal(second.summary.run.failures.length, 0, failureText(second.summary));
  assert.deepEqual(second.requests.map(r => r.path), ['/api/auth/two-factor/login', '/api/auth/logout']);
});

for (const password of ['Valid!\\nPass123', 'Valid!"\\Pass123', 'Valid!{{userId}}Pass123', 'Unicode!\nMậtKhẩu123']) {
  test(`JSON string interpolation preserves password ${JSON.stringify(password)}`, async () => {
    const { requests } = await runMock(['POST /api/auth/login (User)'], () => ({ status: 401 }),
      { login_email: 'synthetic@example.com', login_password: password });
    assert.equal(requests.length, 1);
    assert.equal(requests[0].body.password, password);
  });
}

test('recovery must read back a medicine DELETE that falsely returns 204', async () => {
  const { summary, environment } = await runMock(['GET /api/admin/medicines (Sweep Orphan Medicines)'], request => {
    if (request.method === 'DELETE') return { status: 204 };
    const body = { id: MED, productName: `Postman Medicine ${RUN}` };
    return { status: 200, body: request.path.endsWith(MED) ? body : page([body]) };
  }, { lastAbortedRunId: RUN });
  failed(summary);
  assert.notEqual(environment.get('orphanSweepDone_medicines'), RUN);
  assert.equal(environment.get('lastAbortedRunId'), RUN);
});

test('fresh medicine use follows backend legacy approval default and persists its endpoints', async () => {
  const use = { plantDiseaseId: LINK, labelDirections: 'Follow label dosage and safety interval', isApproved: false };
  const { summary } = await runMock(['PUT /api/admin/medicines/{{medicineId}}/uses/{{plantDiseaseId}}'], request => {
    if (request.method === 'PUT') {
      assert.deepEqual(request.body, { labelDirections: use.labelDirections });
      return { status: 200, body: use };
    }
    return { status: 200, body: { id: MED, uses: [use] } };
  }, { plantDiseaseId: LINK, medicineId: MED });
  assert.equal(summary.run.failures.length, 0, failureText(summary));
});

for (const bad of ['create endpoints', 'missing list member', 'wrong availability', 'empty use', 'unchanged removed use']) {
  test(`relationship contract rejects ${bad}`, async () => {
    const names = {
      'create endpoints': ['POST /api/admin/plant-diseases'],
      'missing list member': ['GET /api/admin/plant-diseases'],
      'wrong availability': ['PUT /api/admin/plant-diseases/{{plantDiseaseId}}/availability'],
      'empty use': ['PUT /api/admin/medicines/{{medicineId}}/uses/{{plantDiseaseId}}'],
      'unchanged removed use': ['DELETE /api/admin/medicines/{{medicineId}}/uses/{{plantDiseaseId}}'],
    }[bad];
    const { summary } = await runMock(names, request => {
      if (request.method === 'DELETE') return { status: 204 };
      if (request.path === `/api/admin/medicines/${MED}`) return { status: 200,
        body: { id: MED, uses: [{ plantDiseaseId: LINK, labelDirections: 'stale', isApproved: true }] } };
      if (bad === 'missing list member') return { status: 200, body: page([]) };
      if (bad === 'empty use') return { status: 200, body: {} };
      return { status: 200, body: { id: PLANT, plantId: DISEASE, diseaseId: PLANT, isActive: true } };
    }, { plantId: PLANT, diseaseId: DISEASE, plantDiseaseId: LINK, medicineId: MED });
    failed(summary);
  });
}

test('recovery leaves owner active and marker intact when profiles cannot be deleted', async () => {
  let disabled = false;
  const { summary, environment } = await runMock(['GET /api/admin/users (Sweep Orphan Fixture Users)'], request => {
    if (request.path === '/api/admin/users') return { status: 200, body: page([
      { id: USER, email: `postman_${RUN}@example.com`, isActive: true, role: 'User' },
    ]) };
    if (request.path === '/api/auth/login') return { status: 200, body: { token: 'owner', user: { id: USER, role: 'User' } } };
    if (request.path === '/api/agricultural-profiles') return { status: 200, body: [{ id: PROFILE, name: `Vuon Ca Chua ${RUN}` }] };
    if (request.path === `/api/agricultural-profiles/${PROFILE}`) return { status: request.method === 'DELETE' ? 204 : 200, body: { id: PROFILE } };
    if (request.path === '/api/predictions') return { status: 200, body: page([]) };
    if (request.path.endsWith('/status')) { disabled = true; return { status: 200, body: { id: USER, isActive: false } }; }
    if (request.path === '/api/auth/logout') return { status: 204 };
    if (request.path === '/api/auth/me') return { status: 401 };
    return { status: 200, body: { id: USER, isActive: false, role: 'User' } };
  }, { lastAbortedRunId: RUN });
  failed(summary);
  assert.equal(disabled, false);
  assert.equal(environment.get('lastAbortedRunId'), RUN);
});

test('recovery login retires the previous admin token before replacing it', async () => {
  const { requests } = await runMock(['POST /api/auth/login (Admin - Orphan Sweep)'], request => {
    if (request.path === '/api/auth/logout') return { status: 204 };
    if (request.path === '/api/auth/me') return { status: 401 };
    return { status: 200, body: { token: 'new-admin', user: { id: ADMIN, role: 'Admin' } } };
  }, { lastAbortedRunId: RUN });
  assert.equal(requests[0].path, '/api/auth/logout');
  assert.equal(requests[0].headers.authorization, 'Bearer synthetic-admin-token');
});
