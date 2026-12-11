'use strict';

// From repository root, with Newman 6.2.3 on the caller's NODE_PATH:
// node --test postman/tests/newman_regression.test.cjs
// This suite executes real collection scripts; it never generates or rewrites the collection.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { runMock, folderRequests, failureText, USER, ADMIN, PROFILE, CHALLENGE, RUN } =
  require('./helpers/newman_harness.cjs');

const WARNING = 'POST /api/admin/users/{{targetUserId}}/warnings';
const DISMISS = 'DELETE /api/users/notifications';
const AVATAR = 'POST /api/users/avatar';
const CLEANUP = 'DELETE /api/agricultural-profiles/{{agriculturalProfileId}}';
const FINAL_PLANT = 'GET /api/plants/{{plantId}} (Verify Permanently Deleted as Admin)';
const MEDICINES = 'GET /api/admin/medicines (Sweep Orphan Medicines)';
const USERS = 'GET /api/admin/users (Sweep Orphan Fixture Users)';
const STATUS = 'PUT /api/admin/users/{{targetUserId}}/status';
const ROLE = 'PUT /api/admin/users/{{targetUserId}}/role';
const page = (items, totalCount = items.length, pageNumber = 1) =>
  ({ items, totalCount, pageNumber, pageSize: 100 });
const trace = requests => requests.map(r => `${r.method} ${r.path}`);

function expectFailure(summary, requestName) {
  assert.ok(summary.run.failures.some(f => f.source?.name === requestName && f.error?.name === 'AssertionError'),
    `Expected collection failure at ${requestName}\n${failureText(summary)}`);
}

test('warning 500: skipped notification boundary never sends avatar when R2 is disabled', async () => {
  const { requests, summary } = await runMock([WARNING, DISMISS, AVATAR, CLEANUP], request => {
    if (request.path.endsWith('/warnings')) return { status: 500 };
    if (request.path === '/api/users/avatar') return { status: 200, body: { avatarUrl: '/api/users/avatar/synthetic' } };
    if (request.method === 'DELETE') return { status: 204 };
  }, { warningMessageMarker: 'Synthetic warning', agriculturalProfileId: PROFILE, agriculturalProfileRunId: RUN });
  assert.deepEqual(trace(requests), [
    `POST /api/admin/users/${USER}/warnings`, `DELETE /api/agricultural-profiles/${PROFILE}`,
  ], 'The skipped boundary must still reach cleanup without touching media');
  expectFailure(summary, WARNING);
});

test('missing last teardown plantId never enters folders 11 or 12', async () => {
  const { requests, summary } = await runMock([
    FINAL_PLANT, ...folderRequests('11 -'), ...folderRequests('12 -'),
  ], () => ({ status: 500 }), { plantId: '' });
  assert.deepEqual(trace(requests), [], 'No recovery login or standalone registration may be sent');
  expectFailure(summary, FINAL_PLANT);
});

function medicineServer(count, failDelete = false) {
  const remaining = new Map(Array.from({ length: count }, (_, index) => {
    const id = `55555555-5555-4555-8555-${String(index + 1).padStart(12, '0')}`;
    return [id, { id, productName: `Postman Medicine ${RUN}` }];
  }));
  const respond = request => {
    if (request.path === '/api/auth/logout') return { status: 204 };
    if (request.path === '/api/auth/me') return { status: 401 };
    if (request.method === 'GET' && request.path.startsWith('/api/admin/medicines/')) {
      const item = remaining.get(request.path.split('/').at(-1));
      return { status: item ? 200 : 404, body: item };
    }
    if (request.method === 'GET' && request.path === '/api/admin/medicines') {
      const number = Number(request.query.get('pageNumber'));
      const size = Number(request.query.get('pageSize'));
      assert.ok(number >= 1 && size === 100, 'Use real offset pagination parameters');
      const items = [...remaining.values()].slice((number - 1) * size, number * size);
      return { status: 200, body: page(items, remaining.size, number) };
    }
    if (request.method === 'DELETE' && request.path.startsWith('/api/admin/catalog/medicines/')) {
      if (failDelete) return { status: 500 };
      const removed = remaining.delete(request.path.split('/').pop());
      return { status: removed ? 204 : 404 };
    }
    if (request.method === 'GET' && request.path === '/api/admin/users') {
      return { status: 200, body: page([]) };
    }
  };
  return { remaining, respond };
}

function fullRecovery(respond) {
  return request => {
    if (request.path === '/api/auth/login') {
      return { status: 200, body: { token: 'synthetic-admin-token', user: { id: ADMIN, role: 'Admin' } } };
    }
    if (['/api/admin/knowledge-documents', '/api/admin/images'].includes(request.path)) {
      return { status: 200, body: page([]) };
    }
    if (['/api/plants', '/api/diseases'].includes(request.path)) return { status: 200, body: [] };
    return respond(request);
  };
}

test('sweep 101 medicines leaves no orphan but partial recovery retains its marker', async () => {
  const mock = medicineServer(101);
  const { summary, requests, environment } = await runMock([MEDICINES, USERS], mock.respond,
    { lastAbortedRunId: RUN });
  assert.equal(mock.remaining.size, 0, 'Deleting page one must not hide the 101st medicine');
  assert.equal(requests.filter(r => r.method === 'DELETE').length, 101);
  assert.ok(requests.some(r => r.query.get('pageNumber') === '2'), 'Must reach the second page');
  assert.equal(summary.run.failures.length, 0, failureText(summary));
  assert.equal(environment.get('lastAbortedRunId'), RUN, 'Two stages cannot certify all six recovery stages');
});

test('full folder 11 clears marker only after all six stages succeed', async () => {
  const mock = medicineServer(101);
  const { summary, requests, environment } = await runMock([
    ...folderRequests('11 -'), ...folderRequests('12 -'),
  ], fullRecovery(mock.respond), { lastAbortedRunId: RUN });
  assert.equal(mock.remaining.size, 0);
  assert.equal(summary.run.failures.length, 0, failureText(summary));
  for (const stage of ['medicines', 'knowledge-docs', 'images', 'diseases', 'plants', 'users']) {
    assert.equal(environment.get(`orphanSweepDone_${stage}`), RUN);
  }
  assert.equal(requests.at(-1).path, '/api/auth/me');
  assert.equal(environment.get('admin_auth_token'), '');
  assert.equal(environment.get('lastAbortedRunId'), '');
});

test('failed medicine delete retains lastAbortedRunId after final user sweep', async () => {
  const mock = medicineServer(1, true);
  const { summary, requests, environment } = await runMock(folderRequests('11 -'), fullRecovery(mock.respond),
    { lastAbortedRunId: RUN });
  assert.equal(requests.filter(r => r.method === 'DELETE').length, 1);
  assert.ok(requests.some(r => r.path === '/api/admin/users'), 'Must exercise the final sweep');
  assert.equal(mock.remaining.size, 1);
  assert.equal(environment.get('lastAbortedRunId'), RUN);
  assert.notEqual(environment.get('orphanSweepDone_medicines'), RUN);
  assert.equal(environment.get('orphanSweepDone_users'), RUN);
  expectFailure(summary, MEDICINES);
});

test('status 500 prevents sending an Admin role payload', async () => {
  const { summary, requests, environment } = await runMock([STATUS, ROLE], request => {
    if (request.path.endsWith('/status')) return { status: 500 };
    if (request.path.endsWith('/role')) return { status: 200, body: { id: USER, role: 'Admin' } };
  });
  assert.deepEqual(trace(requests), [`PUT /api/admin/users/${USER}/status`]);
  assert.equal(requests.some(r => r.body?.role === 'Admin'), false);
  assert.notEqual(environment.get('targetUserDeactivatedRunId'), RUN);
  expectFailure(summary, STATUS);
});

test('folder 12 missing setup OTP halts before login, keeps mailbox, and never immediately resends', async () => {
  const mailbox = 'configured-otp@example.com';
  const { summary, requests, environment } = await runMock(folderRequests('12 -'), request => {
    if (request.path === '/api/auth/register') {
      return { status: 200, body: { token: 'synthetic-user-token', user: { id: USER, email: mailbox, role: 'User' } } };
    }
    if (request.path === '/api/auth/me') return { status: 200, body: { id: USER, email: mailbox } };
    if (request.path === '/api/auth/two-factor/setup') {
      return { status: 200, body: { challengeId: CHALLENGE } };
    }
    return { status: 500 };
  }, { fixtureRunId: '', login_email: mailbox, verificationCode: '' });
  assert.deepEqual(trace(requests), ['POST /api/auth/register', 'GET /api/auth/me', 'POST /api/auth/two-factor/setup']);
  assert.equal(requests[0].body.email, mailbox);
  assert.equal(environment.get('login_email'), mailbox);
  assert.equal(environment.get('userTwoFactorSetupChallengeId'), CHALLENGE);
  expectFailure(summary, 'POST /api/auth/two-factor/setup/verify');
});

test('standalone resumes across exported environments through setup, login, change and reset without resend or re-registration', async () => {
  const mailbox = 'resume-otp@example.com';
  const originalPassword = 'Synthetic!Original123';
  const changedPassword = 'Synthetic!Changed456';
  const resetPassword = 'Synthetic!Reset789';
  const loginChallenge = '66666666-6666-4666-8666-666666666666';
  const changeChallenge = '77777777-7777-4777-8777-777777777777';
  const auth = { token: 'synthetic-resumed-token', user: { id: USER, email: mailbox, role: 'User' } };
  const setupVerify = 'POST /api/auth/two-factor/setup/verify';
  const firstLogin = 'POST /api/auth/two-factor/login (User - Complete 2FA Login)';
  const change = 'POST /api/users/change-password';
  const loginAfterChange = 'POST /api/auth/two-factor/login (User - After Password Change)';
  const resetVerify = 'POST /api/auth/reset-password/verify';
  const reset = 'POST /api/auth/reset-password';
  const loginAfterReset = 'POST /api/auth/two-factor/login (User - After Password Reset)';
  const reply = (path, status, body = {}, sent = {}) => ({ path, status, body, sent });
  const login = password => reply('/api/auth/login', 202, { challengeId: loginChallenge },
    { email: mailbox, password });
  const loginOtp = code => reply('/api/auth/two-factor/login', 200, auth,
    { challengeId: loginChallenge, code });
  const steps = [
    { otp: '', pause: setupVerify, exchanges: [
      reply('/api/auth/register', 200, auth, { email: mailbox, password: originalPassword }),
      reply('/api/auth/two-factor/setup', 200, { challengeId: CHALLENGE }),
    ] },
    // Reopening the folder before entering an OTP must not recreate the account or challenge.
    { otp: '', pause: setupVerify, exchanges: [] },
    { otp: '12345678', pause: firstLogin, exchanges: [
      reply('/api/auth/two-factor/setup/verify', 204, {}, { challengeId: CHALLENGE, code: '12345678' }),
      login(originalPassword),
    ] },
    { otp: '23456789', pause: change, exchanges: [
      loginOtp('23456789'),
      reply('/api/users/change-password/code', 200, { challengeId: changeChallenge }),
    ] },
    { otp: '34567891', pause: loginAfterChange, exchanges: [
      reply('/api/users/change-password', 204, {}, {
        currentPassword: originalPassword, newPassword: changedPassword, confirmPassword: changedPassword,
        verificationChallengeId: changeChallenge, verificationCode: '34567891',
      }),
      login(changedPassword),
    ] },
    { otp: '45678912', pause: resetVerify, exchanges: [
      loginOtp('45678912'), reply('/api/auth/forgot-password', 202, {}, { email: mailbox }),
    ] },
    // Deliberately leave reset_password blank to export a pause at reset itself.
    { otp: '56789123', pause: reset, exchanges: [
      reply('/api/auth/reset-password/verify', 204, {}, { code: '56789123' }),
    ] },
    // Reset consumes the same verified code; this pause needs a password, not another email OTP.
    { otp: '56789123', resetPassword, pause: loginAfterReset, exchanges: [
      reply('/api/auth/reset-password', 204, {}, { code: '56789123', password: resetPassword }),
      login(resetPassword),
    ] },
    { otp: '67891234', pause: null, exchanges: [
      loginOtp('67891234'), reply('/api/auth/logout', 204),
    ] },
  ];
  let snapshot = {
    fixtureRunId: '',
    login_email: mailbox, login_password: originalPassword,
    new_password: changedPassword, reset_password: '',
  };
  const allRequests = [];
  let fixtureRunId;
  // OAuth is an independent scenario after logout, outside this credential-resume journey.
  const names = folderRequests('12 -');
  for (const [index, step] of steps.entries()) {
    let received = 0;
    const { summary, requests, environment } = await runMock(names, request => {
      if (request.path === '/api/auth/me') return { status: 200, body: { id: USER, email: mailbox } };
      const expected = step.exchanges[received++];
      assert.ok(expected, `Unexpected request in resume run ${index + 1}: ${request.path}`);
      assert.equal(request.method, 'POST');
      assert.equal(request.path, expected.path);
      for (const [key, value] of Object.entries(expected.sent)) {
        assert.equal(request.body?.[key], value, `${request.path}: ${key}`);
      }
      return { status: expected.status, body: expected.body };
    }, { ...snapshot, verificationCode: step.otp,
      reset_password: step.resetPassword ?? snapshot.reset_password });
    assert.equal(received, step.exchanges.length, `Missing HTTP request in resume run ${index + 1}`);
    allRequests.push(...requests.filter(request => request.path !== '/api/auth/me'));
    if (step.pause) {
      expectFailure(summary, step.pause);
      assert.ok(summary.run.failures.every(f => f.source?.name === step.pause), failureText(summary));
      assert.equal(environment.get('standaloneResumeTarget'), step.pause);
      assert.equal(environment.get('verificationCode'), step.pause === reset ? '56789123' : '');
    } else assert.equal(summary.run.failures.length, 0, failureText(summary));
    fixtureRunId ??= environment.get('fixtureRunId');
    assert.ok(fixtureRunId);
    assert.equal(environment.get('fixtureRunId'), fixtureRunId, 'Resume keeps the original fixture run');
    assert.equal(environment.get('login_email'), mailbox);
    assert.equal(environment.get('login_password'), originalPassword);
    // Round-trip the actual Newman export, not reconstructed session/challenge state.
    const exported = JSON.parse(JSON.stringify(environment.toJSON()));
    snapshot = Object.fromEntries(exported.values.map(({ key, value }) => [key, value]));
  }
  assert.equal(allRequests.filter(r => r.path === '/api/auth/register').length, 1);
  assert.equal(allRequests.filter(r => r.path.includes('resend')).length, 0);
  assert.equal(allRequests.filter(r => r.path === '/api/auth/reset-password/verify').length, 1);
  assert.equal(allRequests.filter(r => r.path === '/api/auth/reset-password').length, 1);
  assert.equal(snapshot.auth_token, '');
  assert.equal(snapshot.userSessionRunId, '');
});

for (const name of ['GET /api/admin/users', 'GET /api/admin/medicines', 'GET /api/predictions']) {
  for (const raw of ['not-json', 'null', 'false', '0', '{}', '{"items":null}']) {
    test(`${name}: malformed 200 list ${raw} must fail`, async () => {
      const { summary, requests } = await runMock([name], () => ({ status: 200, raw }));
      assert.equal(requests.length, 1, 'The actual list request must reach HTTP');
      expectFailure(summary, name);
    });
  }
  test(`${name}: valid empty list passes`, async () => {
    const { summary, requests } = await runMock([name], () => ({ status: 200, body: page([]) }));
    assert.equal(requests.length, 1);
    assert.equal(summary.run.failures.length, 0, failureText(summary));
  });
}
