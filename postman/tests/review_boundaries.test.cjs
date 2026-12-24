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

test('initial password request requires and uses a separate Google test session', async () => {
  const name = 'POST /api/users/set-initial-password';
  const variables = { auth_token: 'fixture-user-session', new_password: 'FirstPassword1!' };
  const blocked = await runMock([name], () => ({ status: 204 }), variables);
  assert.deepEqual(blocked.requests, []);
  failed(blocked.summary);

  const allowed = await runMock([name], () => ({ status: 204 }), {
    ...variables, initial_password_test_token: 'google-test-session',
  });
  assert.equal(allowed.summary.run.failures.length, 0, failureText(allowed.summary));
  assert.equal(allowed.requests.length, 1);
  assert.equal(allowed.requests[0].headers.authorization, 'Bearer google-test-session');
  assert.deepEqual(allowed.requests[0].body, {
    newPassword: variables.new_password, confirmPassword: variables.new_password,
  });
  assert.equal(allowed.environment.get('auth_token'), variables.auth_token);
});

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
    const { requests } = await runMock([name], request => request.path === '/api/auth/me'
      ? { status: 200, body: { id: USER, email: 'fixture@example.com' } } : { status: 400 }, {
      login_email: 'fixture@example.com', login_password: original, standaloneCurrentPassword: original, new_password: changed,
      reset_password: changed, verificationCode: '12345678', ...vars,
    });
    const mutation = requests.filter(request => request.path !== '/api/auth/me');
    assert.equal(mutation.length, 1);
    for (const field of fields) {
      const expected = field === 'currentPassword' || name.includes('/login') || name.includes('/register') ? original : changed;
      assert.equal(mutation[0].body[field], expected);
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
    verificationCode: '12345678', auth_token: '', userSessionRunId: '', login_email: 'fixture@example.com' };
  const first = await runMock(folderRequests('12 -'), () => ({ status: 400 }), vars);
  failed(first.summary);
  assert.equal(first.environment.get('userTwoFactorLoginChallengeId'), CHALLENGE);
  assert.equal(first.environment.get('standaloneResumeTarget'), target);
  const second = await runMock(folderRequests('12 -'), request => {
    if (request.path === '/api/auth/two-factor/login') return { status: 200,
      body: { token: 'resumed-token', user: { id: USER, role: 'User', email: 'fixture@example.com' } } };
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

test('Folder 10 carries owner proof through a catalog failure and Folder 11 recovery', async () => {
  const teardown = folderRequests('10 -').slice(0, 9);
  const first = await runMock(teardown, request => {
    if (request.path === `/api/agricultural-profiles/${PROFILE}` && request.method === 'DELETE') return { status: 204 };
    if (request.path === `/api/agricultural-profiles/${PROFILE}`) return { status: 404 };
    if (request.path === '/api/auth/logout' || request.path.endsWith('/logout-all')) return { status: 204 };
    if (request.path.endsWith('/status')) return { status: 200, body: { id: USER, isActive: false } };
    if (request.path.endsWith('/role')) {
      return { status: 200, body: { id: USER, role: request.body.role } };
    }
    if (request.path.endsWith(`/uses/${LINK}`)) return { status: 204 };
    if (request.path === `/api/admin/medicines/${MED}`) return { status: 500 };
    return { status: 500 };
  }, {
    fixtureRunId: RUN, targetUserId: USER, targetUserRunId: RUN,
    agriculturalProfileRunId: RUN, profileCleanupDoneRunId: RUN,
    predictionRunId: RUN, predictionCleanupDoneRunId: RUN,
    plantDiseaseId: LINK, medicineId: MED,
  });
  failed(first.summary);
  assert.equal(first.environment.get('recoveryOwnerCleaned'), JSON.stringify({ [USER]: RUN }));
  assert.equal(first.requests.filter(request => request.path.endsWith('/status')).length, 1);
  assert.equal(first.requests.filter(request => request.method === 'DELETE' && request.path === `/api/admin/medicines/${MED}`).length, 1);

  const recovery = recoveryServer();
  recovery.state.active = false;
  recovery.state.profile = false;
  recovery.state.prediction = false;
  const second = await runMock(folderRequests('11 -'), request => {
    if (request.path === '/api/admin/users') {
      return { status: 200, body: page([{ id: USER, email: `postman_${RUN}@example.com`, isActive: false, role: 'User' }]) };
    }
    return recovery.respond(request);
  }, { ...snapshot(first.environment), lastAbortedRunId: RUN });
  assert.equal(second.summary.run.failures.length, 0, failureText(second.summary));
  assert.equal(second.environment.get('lastAbortedRunId'), '');
  assert.equal(recovery.state.medicine, false);
  assert.equal(recovery.state.deactivatedWithData, false);

  const third = await runMock(['POST /api/auth/login (Admin)'], request => {
    assert.equal(request.path, '/api/auth/login');
    return { status: 200, body: { token: 'rerun-admin', user: { id: ADMIN, role: 'Admin' } } };
  }, snapshot(second.environment));
  assert.equal(third.summary.run.failures.length, 0, failureText(third.summary));
  assert.deepEqual(third.requests.map(request => request.path), ['/api/auth/login']);
  assert.notEqual(third.environment.get('fixtureRunId'), RUN);
});

test('Folder 10 rejects stale owner-run proof before deactivation', async () => {
  const status = 'PUT /api/admin/users/{{targetUserId}}/status';
  const result = await runMock([status], () => ({ status: 200, body: { id: USER, isActive: false } }), {
    fixtureRunId: RUN, targetUserId: USER, targetUserRunId: 'older-run',
    agriculturalProfileRunId: RUN, profileCleanupDoneRunId: RUN,
    predictionRunId: RUN, predictionCleanupDoneRunId: RUN,
  });
  failed(result.summary);
  assert.equal(result.requests.length, 0);
  assert.equal(result.environment.get('recoveryOwnerCleaned') || '', '');
});

test('Folder 10 does not certify deactivation when the response identifies another user', async () => {
  const status = 'PUT /api/admin/users/{{targetUserId}}/status';
  const result = await runMock([status], () => ({
    status: 200, body: { id: ADMIN, isActive: false },
  }), {
    fixtureRunId: RUN, targetUserId: USER, targetUserRunId: RUN,
    agriculturalProfileRunId: RUN, profileCleanupDoneRunId: RUN,
    predictionRunId: RUN, predictionCleanupDoneRunId: RUN,
  });
  failed(result.summary);
  assert.equal(result.environment.get('targetUserDeactivatedRunId') || '', '');
});

test('wrong relationship identity prevents dependent availability mutations', async () => {
  const names = [
    'POST /api/admin/plant-diseases',
    'PUT /api/admin/plant-diseases/{{plantDiseaseId}}/availability',
    'PUT /api/admin/plant-diseases/{{plantDiseaseId}}/availability (Restore Link)',
  ];
  const writes = [];
  const result = await runMock(names, request => {
    if (request.method === 'POST') {
      return { status: 200, body: { id: LINK, plantId: DISEASE, diseaseId: PLANT, isActive: true } };
    }
    if (request.method === 'PUT') {
      writes.push(request);
      return { status: 200, body: { id: LINK, plantId: PLANT, diseaseId: DISEASE, isActive: request.body.isActive } };
    }
    return { status: 500 };
  }, { plantId: PLANT, diseaseId: DISEASE, plantDiseaseId: '' });
  failed(result.summary);
  assert.equal(writes.length, 0, 'A wrong relationship response must not drive dependent PUTs');
  assert.deepEqual(result.requests.map(request => request.method + ' ' + request.path), [
    'POST /api/admin/plant-diseases',
  ]);
  assert.equal(result.environment.get('plantDiseaseId') || '', '');
});

test('core Admin login does not revoke an unproven token from an empty environment', async () => {
  const result = await runMock(['POST /api/auth/login (Admin)'], () => ({ status: 401 }), {
    fixtureRunId: '', adminSessionRunId: '', admin_auth_token: 'foreign-admin-token',
  });
  failed(result.summary);
  assert.deepEqual(result.requests.map(request => request.path), ['/api/auth/login']);
});

test('failed initial Admin login clears only its provisional run marker for retry', async () => {
  const first = await runMock(['POST /api/auth/login (Admin)'], () => ({ status: 401 }), {
    fixtureRunId: '', adminSessionRunId: '', targetUserId: '', targetUserRunId: '',
    plantId: '', diseaseId: '', medicineId: '', knowledgeDocumentId: '', agriculturalProfileId: '',
    predictionId: '', guestSavedPredictionId: '', admin_password: 'Old!Pass123',
  });
  failed(first.summary);
  assert.equal(first.requests.length, 1);
  assert.equal(first.environment.get('fixtureRunId') || '', '');
  assert.equal(first.environment.get('lastAbortedRunId') || '', '');

  const second = await runMock(['POST /api/auth/login (Admin)'], () => ({
    status: 200, body: { token: 'retried-admin', user: { id: ADMIN, role: 'Admin' } },
  }), { ...snapshot(first.environment), admin_password: 'Changed!Pass123' });
  assert.equal(second.summary.run.failures.length, 0, failureText(second.summary));
  assert.equal(second.requests.length, 1);
  assert.equal(second.requests[0].body.password, 'Changed!Pass123');
  assert.equal(second.environment.get('admin_auth_token'), 'retried-admin');
});

test('uncertain profile creation blocks owner deactivation and records recovery state', async () => {
  const created = await runMock(['POST /api/agricultural-profiles'], () => ({ status: 500 }), {
    fixtureRunId: RUN, targetUserId: USER, targetUserRunId: RUN,
    profileFixtureName: `Vuon Ca Chua ${RUN}`, agriculturalProfileId: '',
    agriculturalProfileRunId: '', profileCleanupDoneRunId: '',
    recoveryOwnerCleaned: '', lastAbortedRunId: '',
  });
  failed(created.summary);
  assert.equal(created.environment.get('ownerResourceCreationUncertainRunId'), RUN);
  assert.equal(created.environment.get('lastAbortedRunId'), RUN);

  const status = await runMock(['PUT /api/admin/users/{{targetUserId}}/status'], () => ({
    status: 200, body: { id: USER, isActive: false },
  }), snapshot(created.environment));
  failed(status.summary);
  assert.equal(status.requests.length, 0);
  assert.equal(status.environment.get('recoveryOwnerCleaned') || '', '');
});

test('recovery does not trust owner proof while profile creation remains uncertain', async () => {
  const recovery = recoveryServer();
  recovery.state.active = false;
  const result = await runMock(folderRequests('11 -'), recovery.respond, {
    lastAbortedRunId: RUN,
    ownerResourceCreationUncertainRunId: RUN,
    recoveryOwnerCleaned: JSON.stringify({ [USER]: RUN }),
  });
  failed(result.summary);
  assert.equal(result.environment.get('lastAbortedRunId'), RUN);
  assert.equal(recovery.state.profile, true);
});

test('active-owner recovery verifies and clears an uncertain profile before deactivation', async () => {
  const recovery = recoveryServer();
  const result = await runMock(folderRequests('11 -'), recovery.respond, {
    lastAbortedRunId: RUN, ownerResourceCreationUncertainRunId: RUN,
  });
  assert.equal(result.summary.run.failures.length, 0, failureText(result.summary));
  assert.equal(result.environment.get('lastAbortedRunId'), '');
  assert.equal(result.environment.get('ownerResourceCreationUncertainRunId'), '');
  assert.equal(recovery.state.profile, false);
  assert.equal(recovery.state.deactivatedWithData, false);
});

test('failed Admin OTP retry starts a fresh challenge instead of entering recovery', async () => {
  const first = await runMock(['POST /api/auth/login (Admin)'], () => ({
    status: 202, body: { challengeId: CHALLENGE },
  }), {
    fixtureRunId: '', adminSessionRunId: '', admin_auth_token: '', adminUserId: '',
    adminTwoFactorLoginChallengeId: '', verificationCode: '', lastAbortedRunId: '',
    teardownCompletedRunId: '', targetUserId: '', targetUserRunId: '',
  });
  assert.equal(first.summary.run.failures.length, 0, failureText(first.summary));
  const firstRun = first.environment.get('fixtureRunId');
  assert.ok(firstRun);
  assert.equal(first.environment.get('adminTwoFactorLoginChallengeId'), CHALLENGE);

  const second = await runMock(['POST /api/auth/two-factor/login (Admin)'], request => {
    assert.equal(request.body.challengeId, CHALLENGE);
    return { status: 400 };
  }, { ...snapshot(first.environment), verificationCode: '12345678' });
  failed(second.summary);
  assert.equal(second.environment.get('fixtureRunId') || '', '');
  assert.equal(second.environment.get('lastAbortedRunId') || '', '');
  assert.equal(second.environment.get('adminTwoFactorLoginChallengeId') || '', '');

  const third = await runMock(['POST /api/auth/login (Admin)'], request => {
    assert.equal(request.path, '/api/auth/login');
    return { status: 202, body: { challengeId: '55555555-5555-4555-8555-555555555555' } };
  }, snapshot(second.environment));
  assert.equal(third.summary.run.failures.length, 0, failureText(third.summary));
  assert.deepEqual(third.requests.map(request => request.path), ['/api/auth/login']);
  assert.notEqual(third.environment.get('fixtureRunId'), firstRun);
});

test('invalid setup challenge is not persisted and cannot advance to verification', async () => {
  const setup = 'POST /api/auth/two-factor/setup';
  const verify = 'POST /api/auth/two-factor/setup/verify';
  const result = await runMock([setup, verify], request => {
    if (request.path === '/api/auth/me') return { status: 200, body: { id: USER, email: 'fixture@example.com' } };
    if (request.path === '/api/auth/two-factor/setup') {
      return { status: 200, body: { challengeId: 'not-a-guid' } };
    }
    return { status: 204 };
  }, { login_email: 'fixture@example.com', userTwoFactorSetupChallengeId: '', standaloneResumeTarget: '', verificationCode: '12345678' });
  failed(result.summary);
  assert.deepEqual(result.requests.map(request => `${request.method} ${request.path}`), [
    'GET /api/auth/me', 'POST /api/auth/two-factor/setup',
  ]);
  assert.equal(result.environment.get('userTwoFactorSetupChallengeId') || '', '');
  assert.equal(result.environment.get('standaloneResumeTarget') || '', '');
});

test('wrong user login cannot send profile mutation', async () => {
  const other = '99999999-9999-4999-8999-999999999999';
  const result = await runMock(['POST /api/auth/login (User)', 'GET /api/auth/me', 'PUT /api/users/profile'], request => {
    if (request.path === '/api/auth/login') return { status: 200, body: { token: 'wrong', user: { id: other, email: 'other@example.com', role: 'User' } } };
    if (request.path === '/api/auth/me') return { status: 200, body: { id: other, email: 'other@example.com' } };
    return { status: 200, body: { fullName: 'changed' } };
  }, { login_email: 'fixture@example.com' });
  failed(result.summary);
  assert.deepEqual(result.requests.map(r => r.path), ['/api/auth/login']);
});

test('failed guest save preserves owner access and recovery state', async () => {
  const result = await runMock(['POST /api/predictions/guest/save', 'PUT /api/admin/users/{{targetUserId}}/status'],
    request => request.path.endsWith('/guest/save') ? { status: 500 } : { status: 200, body: { id: USER, isActive: false } },
    { guestToken: 'guest', lastAbortedRunId: '' });
  failed(result.summary);
  assert.deepEqual(result.requests.map(r => r.path), ['/api/predictions/guest/save']);
  assert.equal(result.environment.get('ownerResourceCreationUncertainRunId'), RUN);
});

test('deactivation response lost after commit retains owner cleanup proof for recovery', async () => {
  const first = await runMock(['PUT /api/admin/users/{{targetUserId}}/status'], () => ({ status: 500 }), {
    agriculturalProfileRunId: RUN, profileCleanupDoneRunId: RUN,
    predictionRunId: RUN, predictionCleanupDoneRunId: RUN,
  });
  failed(first.summary);
  assert.equal(JSON.parse(first.environment.get('recoveryOwnerCleaned'))[USER], RUN);
  const recovery = recoveryServer();
  recovery.state.active = false;
  recovery.state.profile = false;
  recovery.state.prediction = false;
  const result = await runMock(folderRequests('11 -'), recovery.respond, {
    ...snapshot(first.environment), lastAbortedRunId: RUN,
  });
  assert.equal(result.summary.run.failures.length, 0, failureText(result.summary));
  assert.equal(result.environment.get('lastAbortedRunId'), '');
});

test('wrong 2FA identity cannot send profile mutation', async () => {
  const other = '99999999-9999-4999-8999-999999999999';
  const result = await runMock(['POST /api/auth/two-factor/login (User)', 'GET /api/auth/me', 'PUT /api/users/profile'],
    request => request.path === '/api/auth/two-factor/login'
      ? { status: 200, body: { token: 'wrong', user: { id: other, email: 'other@example.com', role: 'User' } } }
      : { status: 200, body: {} },
    { login_email: 'fixture@example.com', userTwoFactorLoginChallengeId: CHALLENGE, userLoginLastStatus: '202',
      verificationCode: '12345678', auth_token: '', userSessionRunId: '' });
  failed(result.summary);
  assert.deepEqual(result.requests.map(r => r.path), ['/api/auth/two-factor/login']);
});

test('failed me identity check blocks subsequent profile mutation', async () => {
  const result = await runMock(['GET /api/auth/me', 'PUT /api/users/profile'], request =>
    request.path === '/api/auth/me' ? { status: 200, body: { id: USER, email: 'other@example.com' } } : { status: 200 },
    { login_email: 'fixture@example.com' });
  failed(result.summary);
  assert.deepEqual(result.requests.map(r => r.path), ['/api/auth/me']);
});

test('recovery rejects fresh owner token for another user before history deletion', async () => {
  const server = recoveryServer();
  const paths = [];
  let wrongTokenVerified = false;
  const result = await runMock(folderRequests('11 -'), request => {
    paths.push(request.path);
    if (request.path === '/api/auth/login' && request.body.email.startsWith('postman_')) {
      return { status: 200, body: { token: 'wrong-owner', user: { id: USER, role: 'User' } } };
    }
    if (request.path === '/api/auth/me' && request.headers.authorization === 'Bearer wrong-owner') {
      wrongTokenVerified = true;
      return { status: 200, body: { id: '99999999-9999-4999-8999-999999999999', email: 'other@example.com' } };
    }
    return server.respond(request);
  }, { lastAbortedRunId: RUN, auth_token: '' });
  failed(result.summary);
  assert.equal(wrongTokenVerified, true);
  assert.equal(paths.includes('/api/predictions'), false);
  assert.equal(result.environment.get('lastAbortedRunId'), RUN);
});

test('standalone setup rejects token for different principal', async () => {
  const result = await runMock(['POST /api/auth/two-factor/setup'], request => {
    if (request.path === '/api/auth/me') return { status: 200, body: { id: '99999999-9999-4999-8999-999999999999', email: 'other@example.com' } };
    return { status: 200, body: { challengeId: CHALLENGE } };
  }, { login_email: 'fixture@example.com' });
  failed(result.summary);
  assert.deepEqual(result.requests.map(r => r.path), ['/api/auth/me']);
});

test('retrying a profile create cannot replace an existing fixture id', async () => {
  const name = 'Vuon Ca Chua ' + RUN;
  const first = await runMock(['POST /api/agricultural-profiles'], () => ({
    status: 201, body: { id: PROFILE, name }
  }), { profileFixtureName: name });
  assert.equal(first.summary.run.failures.length, 0, failureText(first.summary));
  const second = await runMock(['POST /api/agricultural-profiles'], () => ({
    status: 201, body: { id: '99999999-9999-4999-8999-999999999999', name }
  }), snapshot(first.environment));
  failed(second.summary);
  assert.equal(second.requests.length, 0);
  assert.equal(second.environment.get('agriculturalProfileId'), PROFILE);
});

for (const [name, imageId, predictionId] of [
  ['DELETE /api/admin/images/{{adminImageId}}', 'adminImageId', 'predictionId'],
  ['DELETE /api/admin/images/{{guestSavedAdminImageId}} (Guest Saved)', 'guestSavedAdminImageId', 'guestSavedPredictionId'],
]) {
  test(name + ' refuses an image not readable by the fixture owner', async () => {
    const variables = { [imageId]: LINK, [predictionId]: PROFILE,
      predictionRunId: RUN, guestSavedPredictionRunId: RUN, predictionImageId: LINK,
      guestSavedPredictionImageId: LINK };
    const result = await runMock([name], request => {
      if (request.path === '/api/auth/me') return { status: 200, body: { id: USER } };
      return request.method === 'GET' ? { status: 404 } : { status: 204 };
    }, variables);
    failed(result.summary);
    assert.equal(result.requests.some(request => request.method === 'DELETE'), false);
  });
}

test('Admin login retries on the same environment after malformed success responses', async () => {
  const names = ['POST /api/auth/login (Admin)', 'POST /api/auth/two-factor/login (Admin)', 'POST /api/auth/register'];
  const fresh = { fixtureRunId: '', adminSessionRunId: '', admin_auth_token: '',
    targetUserId: '', targetUserRunId: '', lastAbortedRunId: '' };
  for (const reply of [{ status: 200, body: { user: { id: ADMIN, role: 'Admin' } } },
    { status: 200, body: { token: 'token-without-user-id', user: { role: 'Admin' } } },
    { status: 202, body: { challengeId: 'invalid' } }]) {
    const first = await runMock(names, () => reply, fresh);
    failed(first.summary);
    assert.deepEqual(first.requests.map(request => request.path), ['/api/auth/login']);
    const retry = await runMock(names.slice(0, 2), () => ({
      status: 200, body: { token: 'retry-token', user: { id: ADMIN, role: 'Admin' } },
    }), snapshot(first.environment));
    assert.deepEqual(retry.requests.map(request => request.path), ['/api/auth/login']);
    assert.equal(retry.summary.run.failures.length, 0, failureText(retry.summary));
    assert.equal(retry.environment.get('admin_auth_token'), 'retry-token');
    assert.equal(retry.environment.get('lastAbortedRunId') || '', '');
  }
});

test('reopening Admin login without OTP keeps the challenge until the same environment resumes', async () => {
  const names = ['POST /api/auth/login (Admin)', 'POST /api/auth/two-factor/login (Admin)'];
  const first = await runMock(names, () => ({ status: 202, body: { challengeId: CHALLENGE } }), {
    fixtureRunId: '', adminSessionRunId: '', admin_auth_token: '', targetUserId: '',
    targetUserRunId: '', lastAbortedRunId: '', verificationCode: '11111111',
  });
  assert.deepEqual(first.requests.map(request => request.path), ['/api/auth/login']);
  assert.equal(first.environment.get('verificationCode'), '');
  const reopened = await runMock(names, () => undefined, snapshot(first.environment));
  assert.deepEqual(reopened.requests, []);
  assert.match(failureText(reopened.summary), /set the 8-digit email OTP/);
  assert.equal(reopened.environment.get('adminTwoFactorLoginChallengeId'), CHALLENGE);
  assert.equal(reopened.environment.get('lastAbortedRunId') || '', '');
  const resumedEnvironment = { ...snapshot(reopened.environment), verificationCode: '87654321' };
  const missingToken = await runMock(names, () => ({
    status: 200, body: { user: { id: ADMIN, role: 'Admin' } },
  }), resumedEnvironment);
  failed(missingToken.summary);
  assert.equal(missingToken.environment.get('fixtureRunId') || '', '');
  const retry = await runMock(names, () => ({
    status: 200, body: { token: 'retry-token', user: { id: ADMIN, role: 'Admin' } },
  }), snapshot(missingToken.environment));
  assert.deepEqual(retry.requests.map(request => request.path), ['/api/auth/login']);
  assert.equal(retry.summary.run.failures.length, 0, failureText(retry.summary));
  const resumed = await runMock(names, request => {
    assert.deepEqual(request.body, { challengeId: CHALLENGE, code: '87654321' });
    return { status: 200, body: { token: 'resumed-admin', user: { id: ADMIN, role: 'Admin' } } };
  }, resumedEnvironment);
  assert.deepEqual(resumed.requests.map(request => request.path), ['/api/auth/two-factor/login']);
  assert.equal(resumed.summary.run.failures.length, 0, failureText(resumed.summary));
});
