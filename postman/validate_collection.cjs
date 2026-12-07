'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const repoRoot = path.resolve(__dirname, '..');
const collectionPath = process.env.POSTMAN_COLLECTION_PATH
  ? path.resolve(process.env.POSTMAN_COLLECTION_PATH)
  : path.join(__dirname, 'AgriVision-API.postman_collection.json');
const environmentPath = path.join(__dirname, 'AgriVision-Local.postman_environment.json');
const manifestPath = path.join(repoRoot, 'backend', 'tests', 'AgriVision.ApiTests', 'Contracts', 'api_manifest.json');

function fail(message) {
  console.error(`ERROR: ${message}`);
  process.exit(1);
}

const rawCollection = fs.readFileSync(collectionPath, 'utf8');
const rawEnvironment = fs.readFileSync(environmentPath, 'utf8');
const collection = JSON.parse(rawCollection);
const environment = JSON.parse(rawEnvironment);
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

const collectionVars = new Set((collection.variable || []).map((v) => v.key));
const envVars = new Set((environment.values || []).map((v) => v.key));

const usedVars = new Set([...rawCollection.matchAll(/\{\{([a-zA-Z0-9_]+)\}\}/g)].map((m) => m[1]));
const missingInCollection = [...usedVars].filter((v) => !collectionVars.has(v));
const missingInEnv = [...usedVars].filter((v) => !envVars.has(v));
const genericIdVars = [...usedVars].filter((v) => v.toLowerCase() === 'id');

if (missingInCollection.length > 0) {
  fail(`Variables used in collection but missing in collection.variable: ${missingInCollection.join(', ')}`);
}
if (missingInEnv.length > 0) {
  fail(`Variables used in collection but missing in AgriVision-Local.postman_environment.json: ${missingInEnv.join(', ')}`);
}
if (genericIdVars.length > 0) {
  fail(`Generic {{id}} variable is forbidden; use explicit semantic ID names: ${genericIdVars.join(', ')}`);
}

// Normalize a route template so manifest routes and Postman routes can be compared 1-to-1.
function normalizeRoute(route) {
  return route
    .split('?')[0]
    .replace(/\{\{base_url\}\}/g, '')
    .replace(/\{\{[a-zA-Z0-9_]+\}\}/g, '{param}')
    .replace(/\{[^}]+\}/g, '{param}')
    .replace(/\/+$/, '')
    .toLowerCase();
}

// Canonical expected auth policy per (method, normalizedRoute, requestName).
function expectedAuthMode(method, normalizedRoute, name) {
  if (name === 'POST /api/predictions (Guest - No Auth)') return 'noauth';
  if (name === 'POST /api/predictions (Authenticated)') return 'user';

  if (normalizedRoute.startsWith('/api/admin/')) return 'admin';
  if (['POST', 'PUT', 'DELETE'].includes(method) && /^\/api\/(plants|diseases)(\/|$)/.test(normalizedRoute)) {
    return 'admin';
  }
  if (['PUT', 'DELETE'].includes(method) && normalizedRoute === '/api/catalog/{param}/{param}/image') {
    return 'admin';
  }

  const publicExact = new Set([
    '/api/health',
    '/api/health/deps',
    '/api/auth/register',
    '/api/auth/login',
    '/api/auth/google',
    '/api/auth/forgot-password',
    '/api/auth/reset-password',
    '/api/auth/reset-password/verify',
    '/api/auth/two-factor/login',
    '/api/auth/two-factor/login/resend',
    '/api/predictions/guest/image',
  ]);
  if (publicExact.has(normalizedRoute)) return 'noauth';

  if (method === 'GET' && (
    /^\/api\/(plants|diseases|plant-diseases|medicines|knowledge-documents)(\/|$)/.test(normalizedRoute) ||
    normalizedRoute === '/api/catalog/{param}/{param}/image'
  )) {
    return 'noauth';
  }

  return 'user';
}

function actualAuthMode(auth) {
  if (!auth || auth.type === 'noauth') return 'noauth';
  if (auth.type === 'bearer' && Array.isArray(auth.bearer)) {
    const tokenEntry = auth.bearer.find((b) => b.key === 'token');
    if (tokenEntry && tokenEntry.value === '{{admin_auth_token}}') return 'admin';
    if (tokenEntry && tokenEntry.value === '{{auth_token}}') return 'user';
  }
  return `invalid(${JSON.stringify(auth)})`;
}

// Requests that MUST have a prerequest guard script (register reset + all mutating ID/bulk write endpoints).
function requiresPreRequestGuard(method, normalizedRoute) {
  if (method === 'POST' && normalizedRoute === '/api/auth/register') return true;
  if (['PUT', 'DELETE'].includes(method) && normalizedRoute.includes('{param}')) return true;
  if (['PUT', 'DELETE'].includes(method) && normalizedRoute.startsWith('/api/users/notifications')) return true;
  if (method === 'POST' && [
    '/api/admin/plant-diseases',
    '/api/admin/knowledge-documents',
    '/api/admin/users/{param}/warnings',
    '/api/admin/users/{param}/logout-all',
    '/api/admin/images/{param}/warnings',
  ].includes(normalizedRoute)) {
    return true;
  }
  return false;
}

const flatItems = [];
const coveredRoutes = new Set();
let validBodies = 0;
let validScripts = 0;

for (const folder of collection.item || []) {
  for (const item of folder.item || []) {
    const req = item.request;
    if (!req || !req.method || !req.url || !req.url.raw) {
      fail(`Malformed request entry: ${item.name}`);
    }

    // Finding 6 [P3]: Verify URL structure (host, path, query) matches url.raw strictly!
    if (!Array.isArray(req.url.host) || req.url.host.length !== 1 || req.url.host[0] !== '{{base_url}}') {
      fail(`Invalid url.host in "${item.name}": expected ["{{base_url}}"]`);
    }
    if (!Array.isArray(req.url.path) || req.url.path.length === 0) {
      fail(`Missing url.path segments in "${item.name}"`);
    }
    const enabledQuery = (req.url.query || []).filter((q) => !q.disabled);
    const reconstructedQuery = enabledQuery.length > 0
      ? `?${enabledQuery.map((q) => `${q.key}=${q.value}`).join('&')}`
      : '';
    const reconstructedRaw = `${req.url.host[0]}/${req.url.path.join('/')}${reconstructedQuery}`;
    if (req.url.raw !== reconstructedRaw) {
      fail(`URL mismatch in "${item.name}": url.raw="${req.url.raw}" !== reconstructed="${reconstructedRaw}"`);
    }

    const method = req.method.toUpperCase();
    const normalizedFromPath = normalizeRoute('/' + req.url.path.join('/'));
    const normalizedFromRaw = normalizeRoute(req.url.raw);
    if (normalizedFromPath !== normalizedFromRaw) {
      fail(`Normalized path mismatch in "${item.name}": path="${normalizedFromPath}" vs raw="${normalizedFromRaw}"`);
    }

    // Finding 6 [P3]: Verify auth policy on EVERY request!
    const expectedAuth = expectedAuthMode(method, normalizedFromPath, item.name);
    const gotAuth = actualAuthMode(req.auth);
    if (gotAuth !== expectedAuth) {
      fail(`Auth policy mismatch in "${item.name}": expected "${expectedAuth}", got "${gotAuth}"`);
    }

    // Finding 6 [P3]: Verify required test script on EVERY request and prerequest guard on every mutating/reset request!
    const events = item.event || [];
    const testEvent = events.find((e) => e.listen === 'test');
    const testCode = testEvent && testEvent.script && Array.isArray(testEvent.script.exec)
      ? testEvent.script.exec.join('\n').trim()
      : '';
    if (!testCode) {
      fail(`Missing required test script on "${item.name}"`);
    }

    if (requiresPreRequestGuard(method, normalizedFromPath)) {
      const preEvent = events.find((e) => e.listen === 'prerequest');
      const preCode = preEvent && preEvent.script && Array.isArray(preEvent.script.exec)
        ? preEvent.script.exec.join('\n').trim()
        : '';
      if (!preCode) {
        fail(`Missing required prerequest safety guard on "${item.name}"`);
      }
    }

    const normalized = `${method} ${normalizedFromPath}`;
    coveredRoutes.add(normalized);
    flatItems.push({ folder: folder.name, item, method, normalizedPath: normalizedFromPath, normalized, index: flatItems.length });

    if (req.body && req.body.mode === 'raw') {
      try {
        JSON.parse(req.body.raw);
        validBodies += 1;
      } catch (err) {
        fail(`Invalid JSON body in "${item.name}": ${err.message}`);
      }
    }

    for (const ev of events) {
      const code = (ev.script && Array.isArray(ev.script.exec)) ? ev.script.exec.join('\n') : '';
      try {
        new Function('pm', code);
        validScripts += 1;
      } catch (err) {
        fail(`Invalid JavaScript in "${item.name}" (${ev.listen}): ${err.message}`);
      }
    }
  }
}

const missingRoutes = [];
for (const entry of manifest) {
  const key = `${String(entry.method).toUpperCase()} ${normalizeRoute(String(entry.route))}`;
  if (!coveredRoutes.has(key)) {
    missingRoutes.push(`${entry.method} ${entry.route}`);
  }
}

if (missingRoutes.length > 0) {
  fail(`Collection is missing ${missingRoutes.length} route(s) from api_manifest.json:\n  - ${missingRoutes.join('\n  - ')}`);
}

if (!rawCollection.includes('Cây ăn trái') || !rawCollection.includes('Khác')) {
  fail('Expected valid Vietnamese PlantCategory values ("Cây ăn trái", "Khác") in collection.');
}

// --- Behavioral & workflow-order regression checks ---

function makePmMock({ initialVars = {}, statusCode = 200, body = null } = {}) {
  const envStore = new Map(Object.entries(initialVars));
  const colStore = new Map();
  let skipped = false;
  const expect = (actual) => ({
    to: {
      eql: (expected) => assert.deepStrictEqual(actual, expected),
      be: {
        oneOf: (arr) => assert.ok(arr.includes(actual), `Expected ${actual} to be in [${arr.join(', ')}]`),
        above: (n) => assert.ok(actual > n, `Expected ${actual} > ${n}`),
      },
      have: {
        property: (prop) => assert.ok(actual && Object.prototype.hasOwnProperty.call(actual, prop), `Missing property ${prop}`),
      },
    },
  });
  const pm = {
    environment: {
      name: 'AgriVision Local',
      get: (k) => envStore.get(k),
      set: (k, v) => envStore.set(k, v),
    },
    collectionVariables: {
      get: (k) => colStore.get(k),
      set: (k, v) => colStore.set(k, v),
    },
    variables: {
      get: (k) => (envStore.has(k) ? envStore.get(k) : colStore.get(k)),
    },
    execution: {
      skipRequest: () => { skipped = true; },
    },
    response: {
      code: statusCode,
      json: () => {
        if (body === null) throw new Error('No JSON body');
        return body;
      },
    },
    test: (_name, fn) => fn(),
    expect,
  };
  return { pm, envStore, wasSkipped: () => skipped };
}

function getScript(entry, listen) {
  const ev = (entry.item.event || []).find((e) => e.listen === listen);
  return ev && ev.script && Array.isArray(ev.script.exec) ? ev.script.exec.join('\n') : null;
}

function runScript(entry, listen, mockOpts) {
  const code = getScript(entry, listen);
  assert.ok(code !== null, `Missing ${listen} script on "${entry.item.name}"`);
  const mock = makePmMock(mockOpts);
  new Function('pm', code)(mock.pm);
  return mock;
}

function findOne(predicate, label) {
  const match = flatItems.find(predicate);
  assert.ok(match, `Could not find request: ${label}`);
  return match;
}

const UUID_1 = '11111111-1111-1111-1111-111111111111';
const UUID_2 = '22222222-2222-2222-2222-222222222222';
const UUID_3 = '33333333-3333-3333-3333-333333333333';
const UUID_4 = '44444444-4444-4444-4444-444444444444';
const UUID_9 = '99999999-9999-9999-9999-999999999999';

// 1. Finding 1 [P2] + P1 #1: Stale targetUserId from earlier run must be cleared on register start AND blocked by admin guards!
{
  const register = findOne((e) => e.item.name === 'POST /api/auth/register', 'POST /api/auth/register');
  const preRes = runScript(register, 'prerequest', {
    initialVars: {
      fixtureRunId: 'old-run',
      targetUserId: UUID_9,
      targetUserRunId: 'old-run',
      notificationId: UUID_3,
      predictionId: UUID_4,
    },
  });
  const newRunId = preRes.envStore.get('fixtureRunId');
  assert.ok(newRunId && newRunId !== 'old-run', 'Register prerequest must generate fresh fixtureRunId');
  assert.equal(preRes.envStore.get('targetUserId'), '', 'Register prerequest must clear stale targetUserId');
  assert.equal(preRes.envStore.get('targetUserRunId'), '', 'Register prerequest must clear stale targetUserRunId');
  assert.equal(preRes.envStore.get('notificationId'), '', 'Register prerequest must clear stale notificationId');
  assert.equal(preRes.envStore.get('predictionId'), '', 'Register prerequest must clear stale predictionId');

  // Even if someone left a stale targetUserId from an older run (or skipped register), mutating admin user guards MUST block!
  const mutatingAdminUserNames = [
    'PUT /api/admin/users/{{targetUserId}}/status',
    'PUT /api/admin/users/{{targetUserId}}/role',
    'POST /api/admin/users/{{targetUserId}}/warnings',
    'POST /api/admin/users/{{targetUserId}}/logout-all',
  ];
  for (const name of mutatingAdminUserNames) {
    const entry = findOne((e) => e.item.name === name, name);
    // Stale run ID must be blocked!
    assert.throws(
      () => runScript(entry, 'prerequest', {
        initialVars: { fixtureRunId: 'run-2', targetUserId: UUID_9, targetUserRunId: 'run-1', adminUserId: UUID_1, warningMessageMarker: 'warn' },
      }),
      /Blocked unsafe request/,
      `${name} must block stale targetUserId from an earlier run`,
    );
    // Missing targetUserRunId must be blocked!
    assert.throws(
      () => runScript(entry, 'prerequest', {
        initialVars: { fixtureRunId: 'run-2', targetUserId: UUID_9, targetUserRunId: '', adminUserId: UUID_1, warningMessageMarker: 'warn' },
      }),
      /Blocked unsafe request/,
      `${name} must block when targetUserRunId is missing`,
    );
    // Self-target must be blocked!
    assert.throws(
      () => runScript(entry, 'prerequest', {
        initialVars: { fixtureRunId: 'run-2', targetUserId: UUID_1, targetUserRunId: 'run-2', adminUserId: UUID_1, warningMessageMarker: 'warn' },
      }),
      /Blocked unsafe request/,
      `${name} must block when targetUserId matches adminUserId`,
    );
    // Current-run dedicated fixture user passes!
    runScript(entry, 'prerequest', {
      initialVars: { fixtureRunId: 'run-2', targetUserId: UUID_2, targetUserRunId: 'run-2', adminUserId: UUID_1, warningMessageMarker: 'Postman fixture warning [run-2]' },
    });
  }

  // GET /api/admin/users must never overwrite targetUserId
  const adminUsersList = findOne((e) => e.item.name === 'GET /api/admin/users', 'GET /api/admin/users');
  const rList = runScript(adminUsersList, 'test', {
    initialVars: { targetUserId: '' },
    statusCode: 200,
    body: { items: [{ id: UUID_9, role: 'User' }] },
  });
  assert.equal(rList.envStore.get('targetUserId'), '', 'GET /api/admin/users must not auto-select any user');
}

// 2. Finding 2 [P2]: Notifications GET must only pick current-run warning marker; single & bulk mutations must guard against existing accounts!
{
  const notifList = findOne((e) => e.item.name === 'GET /api/users/notifications', 'GET /api/users/notifications');
  // Pre-existing notification that does NOT match warningMessageMarker must NOT be selected!
  const noMatch = runScript(notifList, 'test', {
    initialVars: { fixtureRunId: 'run-5', warningMessageMarker: 'Postman fixture warning [run-5]', notificationId: UUID_9, notificationRunId: 'old-run' },
    statusCode: 200,
    body: { items: [{ id: UUID_9, message: 'Pre-existing real user warning' }] },
  });
  assert.equal(noMatch.envStore.get('notificationId'), '', 'GET /api/users/notifications must NOT select pre-existing non-fixture notification');
  assert.equal(noMatch.envStore.get('notificationRunId'), '');

  // Notification matching warningMessageMarker IS selected with current runId!
  const matched = runScript(notifList, 'test', {
    initialVars: { fixtureRunId: 'run-5', warningMessageMarker: 'Postman fixture warning [run-5]' },
    statusCode: 200,
    body: {
      items: [
        { id: UUID_9, message: 'Pre-existing real user warning' },
        { id: UUID_3, message: 'Postman fixture warning [run-5]' },
      ],
    },
  });
  assert.equal(matched.envStore.get('notificationId'), UUID_3);
  assert.equal(matched.envStore.get('notificationRunId'), 'run-5');

  // Bulk notifications PUT /read and DELETE must block if not a fresh fixture user OR warning was not sent in this run!
  for (const name of ['PUT /api/users/notifications/read', 'DELETE /api/users/notifications']) {
    const entry = findOne((e) => e.item.name === name, name);
    assert.throws(
      () => runScript(entry, 'prerequest', {
        initialVars: { fixtureRunId: 'run-5', userId: UUID_9, targetUserId: UUID_2, targetUserRunId: 'run-5', warningSentRunId: 'run-5' },
      }),
      /Blocked unsafe request/,
      `${name} must block when logged-in user is not the fresh fixture user`,
    );
    assert.throws(
      () => runScript(entry, 'prerequest', {
        initialVars: { fixtureRunId: 'run-5', userId: UUID_2, targetUserId: UUID_2, targetUserRunId: 'run-5', warningSentRunId: '' },
      }),
      /Blocked unsafe request/,
      `${name} must block when warning step did not succeed in this run`,
    );
    runScript(entry, 'prerequest', {
      initialVars: { fixtureRunId: 'run-5', userId: UUID_2, targetUserId: UUID_2, targetUserRunId: 'run-5', warningSentRunId: 'run-5' },
    });
  }

  // Single-item notifications PUT/DELETE must block stale notificationRunId
  for (const name of ['PUT /api/users/notifications/{{notificationId}}/read', 'DELETE /api/users/notifications/{{notificationId}}']) {
    const entry = findOne((e) => e.item.name === name, name);
    assert.throws(
      () => runScript(entry, 'prerequest', {
        initialVars: { fixtureRunId: 'run-5', userId: UUID_2, targetUserId: UUID_2, targetUserRunId: 'run-5', notificationId: UUID_3, notificationRunId: 'run-4' },
      }),
      /Blocked unsafe request/,
      `${name} must block stale notificationId from earlier run`,
    );
  }
}

// 3. Finding 3 [P2]: Session-revoking password change & reset must run AFTER all active user work (02-08), clear auth_token + update login_password on 204, and immediately re-login before folder 10 cleanup!
{
  const idx = (name) => findOne((e) => e.item.name === name, name).index;

  // Password change & reset must run AFTER folders 02..08 (e.g., after notifications & predictions)
  assert.ok(idx('DELETE /api/users/notifications') < idx('POST /api/users/change-password'));
  assert.ok(idx('DELETE /api/users/notifications') < idx('POST /api/auth/reset-password'));
  // Immediate re-login after change-password and reset-password before folder 10 cleanup
  assert.ok(idx('POST /api/users/change-password') < idx('POST /api/auth/login (User - Re-login after Password Change)'));
  assert.ok(idx('POST /api/auth/login (User - Re-login after Password Change)') < idx('POST /api/auth/reset-password'));
  assert.ok(idx('POST /api/auth/reset-password') < idx('POST /api/auth/login (User - Re-login after Password Reset)'));
  assert.ok(idx('POST /api/auth/login (User - Re-login after Password Reset)') < idx('DELETE /api/predictions/{{predictionId}}'));

  for (const name of ['POST /api/users/change-password', 'POST /api/auth/reset-password']) {
    const entry = findOne((e) => e.item.name === name, name);
    const res = runScript(entry, 'test', {
      initialVars: { auth_token: 'revoked-tok', login_password: 'OldPassword123!', new_password: 'NewPassword456!' },
      statusCode: 204,
    });
    assert.equal(res.envStore.get('auth_token'), '', `${name} must clear revoked auth_token on 204`);
    assert.equal(res.envStore.get('login_password'), 'NewPassword456!', `${name} must update login_password to new_password on 204 for immediate re-login`);
  }
}

// 4. Finding 4 [P2] + P2 #3: 2FA challenges must be strictly isolated by account role & purpose; login/2FA must strictly branch tokens by role!
{
  const adminLogin = findOne((e) => e.item.name === 'POST /api/auth/login (Admin)', 'POST /api/auth/login (Admin)');
  const userSetup2fa = findOne((e) => e.item.name === 'POST /api/auth/two-factor/setup', 'POST /api/auth/two-factor/setup');
  const userLogin = findOne((e) => e.item.name === 'POST /api/auth/login (User)', 'POST /api/auth/login (User)');

  // Admin login returns 202 -> saves adminTwoFactorLoginChallengeId
  const admin202 = runScript(adminLogin, 'test', {
    initialVars: { adminTwoFactorLoginChallengeId: '', userTwoFactorSetupChallengeId: '', userTwoFactorLoginChallengeId: '' },
    statusCode: 202,
    body: { challengeId: UUID_1 },
  });
  assert.equal(admin202.envStore.get('adminTwoFactorLoginChallengeId'), UUID_1);
  assert.equal(admin202.envStore.get('userTwoFactorSetupChallengeId'), '');
  assert.equal(admin202.envStore.get('userTwoFactorLoginChallengeId'), '');

  // User 2FA setup returns 200 -> saves ONLY userTwoFactorSetupChallengeId, must NOT overwrite adminTwoFactorLoginChallengeId!
  const setup200 = runScript(userSetup2fa, 'test', {
    initialVars: { adminTwoFactorLoginChallengeId: UUID_1, userTwoFactorSetupChallengeId: '', userTwoFactorLoginChallengeId: UUID_2 },
    statusCode: 200,
    body: { challengeId: UUID_3 },
  });
  assert.equal(setup200.envStore.get('userTwoFactorSetupChallengeId'), UUID_3);
  assert.equal(setup200.envStore.get('adminTwoFactorLoginChallengeId'), UUID_1, 'User 2FA setup must NOT overwrite adminTwoFactorLoginChallengeId');
  assert.equal(setup200.envStore.get('userTwoFactorLoginChallengeId'), UUID_2, 'User 2FA setup must NOT overwrite userTwoFactorLoginChallengeId');

  // User login returns 202 -> saves ONLY userTwoFactorLoginChallengeId
  const user202 = runScript(userLogin, 'test', {
    initialVars: { adminTwoFactorLoginChallengeId: UUID_1, userTwoFactorSetupChallengeId: UUID_3, userTwoFactorLoginChallengeId: '' },
    statusCode: 202,
    body: { challengeId: UUID_4 },
  });
  assert.equal(user202.envStore.get('userTwoFactorLoginChallengeId'), UUID_4);
  assert.equal(user202.envStore.get('adminTwoFactorLoginChallengeId'), UUID_1);
  assert.equal(user202.envStore.get('userTwoFactorSetupChallengeId'), UUID_3);

  // Role-branched token isolation across login/google/2FA
  for (const name of ['POST /api/auth/login (User)', 'POST /api/auth/google', 'POST /api/auth/two-factor/login (User)']) {
    const entry = findOne((e) => e.item.name === name, name);
    const adminRun = runScript(entry, 'test', {
      initialVars: { auth_token: 'user-tok', userId: 'user-1', admin_auth_token: 'old-admin', adminUserId: 'admin-old' },
      statusCode: 200,
      body: { token: 'new-admin-tok', user: { id: 'admin-new', role: 'Admin' } },
    });
    assert.equal(adminRun.envStore.get('admin_auth_token'), 'new-admin-tok');
    assert.equal(adminRun.envStore.get('auth_token'), 'user-tok');
    assert.equal(adminRun.envStore.get('userId'), 'user-1');

    const userRun = runScript(entry, 'test', {
      initialVars: { auth_token: 'old-user', userId: 'user-old', admin_auth_token: 'admin-tok', adminUserId: 'admin-1' },
      statusCode: 200,
      body: { token: 'new-user-tok', user: { id: 'user-new', role: 'User' } },
    });
    assert.equal(userRun.envStore.get('auth_token'), 'new-user-tok');
    assert.equal(userRun.envStore.get('admin_auth_token'), 'admin-tok');
    assert.equal(userRun.envStore.get('adminUserId'), 'admin-1');
  }
}

// 5. Finding 5 [P2]: Guest-saved prediction & authenticated prediction must save to distinct variables and BOTH must be cleaned up!
{
  const guestSave = findOne((e) => e.item.name === 'POST /api/predictions/guest/save', 'POST /api/predictions/guest/save');
  const authPredict = findOne((e) => e.item.name === 'POST /api/predictions (Authenticated)', 'POST /api/predictions (Authenticated)');

  const afterGuest = runScript(guestSave, 'test', {
    initialVars: { fixtureRunId: 'run-7' },
    statusCode: 201,
    body: { id: UUID_1, images: [{ id: UUID_2 }] },
  });
  assert.equal(afterGuest.envStore.get('guestSavedPredictionId'), UUID_1);
  assert.equal(afterGuest.envStore.get('guestSavedAdminImageId'), UUID_2);
  assert.equal(afterGuest.envStore.get('guestSavedPredictionRunId'), 'run-7');

  const afterAuth = runScript(authPredict, 'test', {
    initialVars: Object.fromEntries(afterGuest.envStore),
    statusCode: 201,
    body: { id: UUID_3, images: [{ id: UUID_4 }] },
  });
  assert.equal(afterAuth.envStore.get('predictionId'), UUID_3);
  assert.equal(afterAuth.envStore.get('adminImageId'), UUID_4);
  assert.equal(afterAuth.envStore.get('guestSavedPredictionId'), UUID_1, 'Authenticated prediction must NOT overwrite guestSavedPredictionId');
  assert.equal(afterAuth.envStore.get('guestSavedAdminImageId'), UUID_2, 'Authenticated prediction must NOT overwrite guestSavedAdminImageId');

  // Verify BOTH cleanup requests exist in 10 - Cleanup & Teardown and happen after creation & before logout!
  const idx = (name) => findOne((e) => e.item.name === name, name).index;
  assert.ok(idx('POST /api/predictions/guest/save') < idx('DELETE /api/admin/images/{{guestSavedAdminImageId}} (Guest Saved)'));
  assert.ok(idx('DELETE /api/admin/images/{{guestSavedAdminImageId}} (Guest Saved)') < idx('DELETE /api/predictions/{{guestSavedPredictionId}} (Guest Saved)'));
  assert.ok(idx('DELETE /api/predictions/{{guestSavedPredictionId}} (Guest Saved)') < idx('POST /api/auth/logout'));

  // Logout must be the last User-authenticated request and clear auth_token
  const logout = findOne((e) => e.item.name === 'POST /api/auth/logout', 'POST /api/auth/logout');
  const userAuthRequests = flatItems.filter((e) => actualAuthMode(e.item.request.auth) === 'user');
  for (const req of userAuthRequests) {
    assert.ok(req.index <= logout.index, `User request "${req.item.name}" must not run after POST /api/auth/logout`);
  }
  const logoutRes = runScript(logout, 'test', { initialVars: { auth_token: 'tok', admin_auth_token: 'adm' }, statusCode: 204 });
  assert.equal(logoutRes.envStore.get('auth_token'), '');
  assert.equal(logoutRes.envStore.get('admin_auth_token'), 'adm');

  // Profile & Catalog lifecycle order
  assert.ok(idx('POST /api/agricultural-profiles') < idx('PUT /api/predictions/{{predictionId}}/agricultural-profile'));
  assert.ok(idx('DELETE /api/predictions/{{predictionId}}/agricultural-profile/{{agriculturalProfileId}}') < idx('DELETE /api/agricultural-profiles/{{agriculturalProfileId}}'));
  assert.ok(idx('POST /api/plants') < idx('POST /api/admin/plant-diseases'));
  assert.ok(idx('POST /api/diseases') < idx('POST /api/admin/plant-diseases'));
  assert.ok(idx('PUT /api/admin/medicines/{{medicineId}}/uses/{{plantDiseaseId}}') < idx('DELETE /api/diseases/{{diseaseId}}'));
  assert.ok(idx('DELETE /api/catalog/{{catalogKind}}/{{catalogItemId}}/image') < idx('DELETE /api/plants/{{plantId}}'));
  assert.ok(idx('DELETE /api/plants/{{plantId}}') < idx('DELETE /api/admin/catalog/{{catalogKind}}/{{catalogItemId}}'));
}

// 6. Strict 00 - Health 200 Healthy checks, multipart file checks, and empty committed secrets!
{
  const health = findOne((e) => e.item.name === 'GET /api/health', 'GET /api/health');
  runScript(health, 'test', { statusCode: 200, body: { status: 'Healthy', checks: { database: 'Healthy' } } });
  assert.throws(() => runScript(health, 'test', { statusCode: 503, body: { status: 'Degraded', checks: { database: 'Unhealthy' } } }), /AssertionError/);

  const deps = findOne((e) => e.item.name === 'GET /api/health/deps', 'GET /api/health/deps');
  runScript(deps, 'test', { statusCode: 200, body: { status: 'Healthy', checks: { aiService: 'Healthy' } } });
  assert.throws(() => runScript(deps, 'test', { statusCode: 503, body: { status: 'Degraded', checks: { aiService: 'Unreachable' } } }), /AssertionError/);

  for (const entry of flatItems) {
    const body = entry.item.request.body;
    if (body && body.mode === 'formdata') {
      for (const field of body.formdata || []) {
        if (field.type === 'file') {
          assert.ok(field.src && !field.src.includes('{{'), `Multipart file src in "${entry.item.name}" must be a concrete path`);
          assert.ok(fs.existsSync(path.join(repoRoot, field.src)), `Multipart fixture file missing: ${field.src}`);
        }
      }
    }
  }

  const secretKeys = ['login_password', 'new_password', 'admin_password', 'auth_token', 'admin_auth_token'];
  for (const key of secretKeys) {
    const colEntry = (collection.variable || []).find((v) => v.key === key);
    const envEntry = (environment.values || []).find((v) => v.key === key);
    assert.equal(colEntry ? colEntry.value : '', '', `Collection variable "${key}" must be empty in Git`);
    assert.equal(envEntry ? envEntry.value : '', '', `Environment variable "${key}" must be empty in Git`);
  }
}

console.log(
  `Postman collection OK: ${flatItems.length} requests covering all ${manifest.length} manifest routes ` +
  `(${validBodies} JSON bodies, ${validScripts} JS scripts, ${usedVars.size} variables, all P1/P2/P3 contract, safety, auth, URL & order checks passed).`
);
