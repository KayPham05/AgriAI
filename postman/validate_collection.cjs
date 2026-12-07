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

// Requests that MUST have a prerequest script (register/login resets, conditional 2FA login, ALL authenticated requests, and all write/ID guards).
function requiresPreRequestGuard(method, normalizedRoute, authMode) {
  if (authMode === 'user' || authMode === 'admin') return true;
  if (method === 'POST' && ['/api/auth/register', '/api/auth/login', '/api/auth/two-factor/login'].includes(normalizedRoute)) {
    return true;
  }
  if (['PUT', 'DELETE'].includes(method) && normalizedRoute.includes('{param}')) return true;
  return false;
}

const flatItems = [];
const allRequestNames = new Set();
const coveredRoutes = new Set();
let validBodies = 0;
let validScripts = 0;

for (const folder of collection.item || []) {
  for (const item of folder.item || []) {
    const req = item.request;
    if (!req || !req.method || !req.url || !req.url.raw) {
      fail(`Malformed request entry: ${item.name}`);
    }

    if (allRequestNames.has(item.name)) {
      fail(`Duplicate request name "${item.name}" (breaks pm.execution.setNextRequest targeting)`);
    }
    allRequestNames.add(item.name);

    // Verify URL structure (host, path, query) matches url.raw strictly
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

    // Verify auth policy on EVERY request
    const expectedAuth = expectedAuthMode(method, normalizedFromPath, item.name);
    const gotAuth = actualAuthMode(req.auth);
    if (gotAuth !== expectedAuth) {
      fail(`Auth policy mismatch in "${item.name}": expected "${expectedAuth}", got "${gotAuth}"`);
    }

    const events = item.event || [];
    const testEvent = events.find((e) => e.listen === 'test');
    const testCode = testEvent && testEvent.script && Array.isArray(testEvent.script.exec)
      ? testEvent.script.exec.join('\n').trim()
      : '';
    if (!testCode) {
      fail(`Missing required test script on "${item.name}"`);
    }

    if (requiresPreRequestGuard(method, normalizedFromPath, expectedAuth)) {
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

// Verify every setNextRequest('...') target exists in the collection
for (const entry of flatItems) {
  for (const ev of entry.item.event || []) {
    const code = (ev.script && Array.isArray(ev.script.exec)) ? ev.script.exec.join('\n') : '';
    for (const m of code.matchAll(/setNextRequest\('([^']+)'\)/g)) {
      if (!allRequestNames.has(m[1])) {
        fail(`Broken setNextRequest target "${m[1]}" in "${entry.item.name}"`);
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
  let nextRequest = null;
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
      setNextRequest: (target) => { nextRequest = target; },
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
  return { pm, envStore, wasSkipped: () => skipped, getNextRequest: () => nextRequest };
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

// 1. Medium #1 & #3: Register clears BOTH User & Admin tokens/sessions AND generates unique per-run email & fixture names!
{
  const register = findOne((e) => e.item.name === 'POST /api/auth/register', 'POST /api/auth/register');
  const run1 = runScript(register, 'prerequest', {
    initialVars: {
      fixtureRunId: 'old-run',
      auth_token: 'old-user-tok',
      userId: UUID_9,
      userSessionRunId: 'old-run',
      admin_auth_token: 'old-admin-tok',
      adminUserId: UUID_1,
      adminSessionRunId: 'old-run',
      targetUserId: UUID_9,
      targetUserRunId: 'old-run',
    },
  });
  assert.equal(run1.envStore.get('auth_token'), '', 'Register must clear stale auth_token');
  assert.equal(run1.envStore.get('userSessionRunId'), '', 'Register must clear stale userSessionRunId');
  assert.equal(run1.envStore.get('admin_auth_token'), '', 'Register must clear stale admin_auth_token');
  assert.equal(run1.envStore.get('adminUserId'), '', 'Register must clear stale adminUserId');
  assert.equal(run1.envStore.get('adminSessionRunId'), '', 'Register must clear stale adminSessionRunId');
  assert.equal(run1.envStore.get('targetUserId'), '', 'Register must clear stale targetUserId');
  assert.equal(run1.envStore.get('targetUserRunId'), '', 'Register must clear stale targetUserRunId');

  // Consecutive run generates distinct email & fixture names (Medium #3: repeatability on same DB)
  const run2 = runScript(register, 'prerequest', { initialVars: Object.fromEntries(run1.envStore) });
  assert.notEqual(run2.envStore.get('fixtureRunId'), run1.envStore.get('fixtureRunId'), 'Consecutive runs must produce distinct fixtureRunId');
  assert.notEqual(run2.envStore.get('login_email'), run1.envStore.get('login_email'), 'Consecutive runs must produce distinct login_email');
  assert.notEqual(run2.envStore.get('plantFixtureName'), run1.envStore.get('plantFixtureName'));
  assert.notEqual(run2.envStore.get('diseaseFixtureName'), run1.envStore.get('diseaseFixtureName'));
  assert.notEqual(run2.envStore.get('profileFixtureName'), run1.envStore.get('profileFixtureName'));
  assert.notEqual(run2.envStore.get('medicineFixtureName'), run1.envStore.get('medicineFixtureName'));
  assert.notEqual(run2.envStore.get('knowledgeDocTitle'), run1.envStore.get('knowledgeDocTitle'));

  // Simulate Admin login returning 202 (OTP required): old admin_auth_token MUST be cleared and Admin calls MUST be blocked!
  const adminLogin = findOne((e) => e.item.name === 'POST /api/auth/login (Admin)', 'POST /api/auth/login (Admin)');
  const adminPre = runScript(adminLogin, 'prerequest', {
    initialVars: { fixtureRunId: 'run-A', admin_auth_token: 'stale-admin-tok', adminUserId: UUID_1, adminSessionRunId: 'old-run', plantFixtureName: '', diseaseFixtureName: '', medicineFixtureName: '', knowledgeDocTitle: '' },
  });
  assert.equal(adminPre.envStore.get('admin_auth_token'), '', 'Admin login prerequest must clear old admin_auth_token');
  assert.equal(adminPre.envStore.get('adminSessionRunId'), '', 'Admin login prerequest must clear old adminSessionRunId');
  assert.ok(adminPre.envStore.get('plantFixtureName'), 'Admin login prerequest must lazily initialize plantFixtureName for standalone folder runs');
  assert.ok(adminPre.envStore.get('diseaseFixtureName'), 'Admin login prerequest must lazily initialize diseaseFixtureName for standalone folder runs');
  assert.ok(adminPre.envStore.get('medicineFixtureName'), 'Admin login prerequest must lazily initialize medicineFixtureName for standalone folder runs');
  assert.ok(adminPre.envStore.get('knowledgeDocTitle'), 'Admin login prerequest must lazily initialize knowledgeDocTitle for standalone folder runs');

  const admin202 = runScript(adminLogin, 'test', {
    initialVars: Object.fromEntries(adminPre.envStore),
    statusCode: 202,
    body: { challengeId: UUID_2 },
  });
  assert.equal(admin202.envStore.get('admin_auth_token'), '', 'Admin 202 must NOT leave an admin_auth_token');
  assert.equal(admin202.envStore.get('adminSessionRunId'), '', 'Admin 202 must NOT mark adminSessionRunId active');
  assert.equal(admin202.envStore.get('adminTwoFactorLoginChallengeId'), UUID_2);
  assert.equal(admin202.getNextRequest(), null, 'Admin 202 must flow directly into Admin 2FA completion');

  const createPlant = findOne((e) => e.item.name === 'POST /api/plants', 'POST /api/plants');
  assert.throws(
    () => runScript(createPlant, 'prerequest', { initialVars: Object.fromEntries(admin202.envStore) }),
    /Blocked unsafe request/,
    'Admin endpoints must block when Admin 2FA (202) has not completed',
  );
  // Stale admin token from earlier run must also be blocked!
  assert.throws(
    () => runScript(createPlant, 'prerequest', {
      initialVars: { fixtureRunId: 'run-A', admin_auth_token: 'stale-tok', adminSessionRunId: 'old-run' },
    }),
    /Blocked unsafe request/,
    'Admin endpoints must block stale adminSessionRunId from earlier run',
  );
}

// 2. Medium #2: Explicit 2FA branching on User & Admin login, ordering BEFORE /me, and isolated folder 10 standalone scenarios!
{
  const idx = (name) => findOne((e) => e.item.name === name, name).index;
  assert.ok(idx('POST /api/auth/login (User)') < idx('POST /api/auth/two-factor/login (User)'));
  assert.ok(idx('POST /api/auth/two-factor/login (User)') < idx('GET /api/auth/me'));
  assert.ok(idx('POST /api/auth/login (Admin)') < idx('POST /api/auth/two-factor/login (Admin)'));
  assert.ok(idx('POST /api/auth/two-factor/login (Admin)') < idx('POST /api/plants'));

  // Standalone interactive scenarios must live AFTER 09 - Cleanup & Teardown
  assert.ok(idx('POST /api/auth/logout') < idx('POST /api/auth/register (Standalone Scenario User)'));
  assert.ok(idx('POST /api/auth/register (Standalone Scenario User)') < idx('POST /api/auth/google'));
  assert.ok(idx('POST /api/auth/register (Standalone Scenario User)') < idx('POST /api/auth/two-factor/setup'));
  assert.ok(idx('POST /api/users/change-password') < idx('POST /api/auth/login (User - Re-login after Password Change)'));
  assert.ok(idx('POST /api/auth/login (User - Re-login after Password Change)') < idx('POST /api/auth/two-factor/login (User - After Password Change)'));
  assert.ok(idx('POST /api/auth/reset-password') < idx('POST /api/auth/login (User - Re-login after Password Reset)'));
  assert.ok(idx('POST /api/auth/login (User - Re-login after Password Reset)') < idx('POST /api/auth/two-factor/login (User - After Password Reset)'));
  assert.ok(idx('POST /api/auth/two-factor/login (User - After Password Reset)') < idx('POST /api/auth/logout (Standalone Scenario User)'));

  // Simulate User login 200 -> jumps past 2FA step to Admin login, AND 2FA step auto-skips if entered
  const userLogin = findOne((e) => e.item.name === 'POST /api/auth/login (User)', 'POST /api/auth/login (User)');
  const user200 = runScript(userLogin, 'test', {
    initialVars: { fixtureRunId: 'run-B' },
    statusCode: 200,
    body: { token: 'user-tok-B', user: { id: UUID_2, role: 'User' } },
  });
  assert.equal(user200.getNextRequest(), 'POST /api/auth/login (Admin)', 'User login 200 must branch past 2FA directly to Admin login');
  assert.equal(user200.envStore.get('userSessionRunId'), 'run-B');

  const user2faStep = findOne((e) => e.item.name === 'POST /api/auth/two-factor/login (User)', 'POST /api/auth/two-factor/login (User)');
  const skipCheck = runScript(user2faStep, 'prerequest', { initialVars: Object.fromEntries(user200.envStore) });
  assert.equal(skipCheck.wasSkipped(), true, 'User 2FA step must auto-skip when User login already returned 200');

  // Simulate User login 202 -> clears auth_token, does NOT jump, blocks GET /api/auth/me until 2FA completes
  const userPre = runScript(userLogin, 'prerequest', {
    initialVars: { fixtureRunId: 'run-B', auth_token: 'old-tok', userSessionRunId: 'run-B' },
  });
  const user202 = runScript(userLogin, 'test', {
    initialVars: Object.fromEntries(userPre.envStore),
    statusCode: 202,
    body: { challengeId: UUID_3 },
  });
  assert.equal(user202.getNextRequest(), null, 'User login 202 must flow into User 2FA completion');
  assert.equal(user202.envStore.get('auth_token'), '');
  const getMe = findOne((e) => e.item.name === 'GET /api/auth/me', 'GET /api/auth/me');
  assert.throws(
    () => runScript(getMe, 'prerequest', { initialVars: Object.fromEntries(user202.envStore) }),
    /Blocked unsafe request/,
    'GET /api/auth/me must block if User login returned 202 and OTP was not completed',
  );

  // Admin 200 -> jumps past Admin 2FA directly to GET /api/auth/me
  const adminLogin = findOne((e) => e.item.name === 'POST /api/auth/login (Admin)', 'POST /api/auth/login (Admin)');
  const admin200 = runScript(adminLogin, 'test', {
    initialVars: { fixtureRunId: 'run-B', auth_token: 'user-tok-B', userId: UUID_2, userSessionRunId: 'run-B' },
    statusCode: 200,
    body: { token: 'admin-tok-B', user: { id: UUID_1, role: 'Admin' } },
  });
  assert.equal(admin200.getNextRequest(), 'GET /api/auth/me', 'Admin login 200 must branch past Admin 2FA directly to GET /api/auth/me');
  assert.equal(admin200.envStore.get('auth_token'), 'user-tok-B', 'Admin login must never overwrite User token');
}

// 3. Medium #4: CRUD verification proves Update actually changed data AND Delete actually removed data (404)!
{
  const idx = (name) => findOne((e) => e.item.name === name, name).index;

  // Verify POST and PUT bodies differ for Agricultural Profiles, Plants, Diseases, Medicines, Knowledge Documents
  const bodyDiffPairs = [
    ['POST /api/agricultural-profiles', 'PUT /api/agricultural-profiles/{{agriculturalProfileId}}'],
    ['POST /api/plants', 'PUT /api/plants/{{plantId}}'],
    ['POST /api/diseases', 'PUT /api/diseases/{{diseaseId}}'],
    ['POST /api/admin/medicines', 'PUT /api/admin/medicines/{{medicineId}}'],
    ['POST /api/admin/knowledge-documents', 'PUT /api/admin/knowledge-documents/{{knowledgeDocumentId}}'],
  ];
  for (const [postName, putName] of bodyDiffPairs) {
    const postReq = findOne((e) => e.item.name === postName, postName);
    const putReq = findOne((e) => e.item.name === putName, putName);
    assert.notEqual(postReq.item.request.body.raw, putReq.item.request.body.raw, `${postName} and ${putName} must send distinct payloads`);
  }

  // Agricultural Profile full CRUD order: Create -> Read -> Update -> Verify Updated -> Attach/Detach -> Delete -> Verify Deleted (404)
  assert.ok(idx('POST /api/agricultural-profiles') < idx('GET /api/agricultural-profiles/{{agriculturalProfileId}}'));
  assert.ok(idx('GET /api/agricultural-profiles/{{agriculturalProfileId}}') < idx('PUT /api/agricultural-profiles/{{agriculturalProfileId}}'));
  assert.ok(idx('PUT /api/agricultural-profiles/{{agriculturalProfileId}}') < idx('GET /api/agricultural-profiles/{{agriculturalProfileId}} (Verify Updated)'));
  assert.ok(idx('GET /api/agricultural-profiles/{{agriculturalProfileId}} (Verify Updated)') < idx('PUT /api/predictions/{{predictionId}}/agricultural-profile'));
  assert.ok(idx('DELETE /api/predictions/{{predictionId}}/agricultural-profile/{{agriculturalProfileId}}') < idx('DELETE /api/agricultural-profiles/{{agriculturalProfileId}}'));
  assert.ok(idx('DELETE /api/agricultural-profiles/{{agriculturalProfileId}}') < idx('GET /api/agricultural-profiles/{{agriculturalProfileId}} (Verify Deleted)'));
  assert.ok(idx('GET /api/agricultural-profiles/{{agriculturalProfileId}} (Verify Deleted)') < idx('POST /api/auth/logout'));

  // Mock unchanged 200 response on Profile PUT and Verify-Updated GET MUST FAIL!
  const putProfile = findOne((e) => e.item.name === 'PUT /api/agricultural-profiles/{{agriculturalProfileId}}', 'PUT profile');
  const verifyUpdProfile = findOne((e) => e.item.name === 'GET /api/agricultural-profiles/{{agriculturalProfileId}} (Verify Updated)', 'Verify updated profile');
  const verifyDelProfile = findOne((e) => e.item.name === 'GET /api/agricultural-profiles/{{agriculturalProfileId}} (Verify Deleted)', 'Verify deleted profile');
  const profileVars = {
    fixtureRunId: 'run-C',
    agriculturalProfileId: UUID_1,
    profileFixtureName: 'Vuon Ca Chua run-C',
    profileUpdatedName: 'Vuon Ca Chua Updated run-C',
  };
  assert.throws(
    () => runScript(putProfile, 'test', { initialVars: profileVars, statusCode: 200, body: { id: UUID_1, name: 'Vuon Ca Chua run-C', description: 'Initial profile for run run-C' } }),
    /AssertionError/,
    'PUT agricultural profile must FAIL if response returns unchanged initial name',
  );
  assert.throws(
    () => runScript(verifyUpdProfile, 'test', { initialVars: profileVars, statusCode: 200, body: { id: UUID_1, name: 'Vuon Ca Chua run-C', description: 'Initial profile for run run-C' } }),
    /AssertionError/,
    'Verify Updated GET profile must FAIL if DB did not persist updated values',
  );
  runScript(verifyUpdProfile, 'test', {
    initialVars: profileVars,
    statusCode: 200,
    body: { id: UUID_1, name: 'Vuon Ca Chua Updated run-C', description: 'Updated profile for run run-C' },
  });
  assert.throws(
    () => runScript(verifyDelProfile, 'test', { initialVars: profileVars, statusCode: 200, body: { id: UUID_1 } }),
    /AssertionError/,
    'Verify Deleted GET profile must FAIL if deleted profile still returns 200',
  );
  runScript(verifyDelProfile, 'test', { initialVars: profileVars, statusCode: 404 });

  // Same Verify-Updated & Verify-Deleted (404) checks for Plants, Diseases, Medicines, Knowledge Documents
  const crudEntities = [
    ['POST /api/plants', 'PUT /api/plants/{{plantId}}', 'GET /api/plants/{{plantId}} (Verify Updated)', 'DELETE /api/plants/{{plantId}}', 'GET /api/plants/{{plantId}} (Verify Soft-Deleted)'],
    ['POST /api/diseases', 'PUT /api/diseases/{{diseaseId}}', 'GET /api/diseases/{{diseaseId}} (Verify Updated)', 'DELETE /api/diseases/{{diseaseId}}', 'GET /api/diseases/{{diseaseId}} (Verify Deleted)'],
    ['POST /api/admin/medicines', 'PUT /api/admin/medicines/{{medicineId}}', 'GET /api/admin/medicines/{{medicineId}} (Verify Updated)', 'DELETE /api/admin/medicines/{{medicineId}}', 'GET /api/medicines/{{medicineId}} (Verify Deleted)'],
    ['POST /api/admin/knowledge-documents', 'PUT /api/admin/knowledge-documents/{{knowledgeDocumentId}}', 'GET /api/admin/knowledge-documents/{{knowledgeDocumentId}} (Verify Updated)', 'DELETE /api/admin/knowledge-documents/{{knowledgeDocumentId}}', 'GET /api/knowledge-documents/{{knowledgeDocumentId}} (Verify Deleted)'],
  ];
  for (const [c, u, vu, d, vd] of crudEntities) {
    assert.ok(idx(c) < idx(u), `${c} < ${u}`);
    assert.ok(idx(u) < idx(vu), `${u} < ${vu}`);
    assert.ok(idx(vu) < idx(d), `${vu} < ${d}`);
    assert.ok(idx(d) < idx(vd), `${d} < ${vd}`);
    // Verify Updated & Verify Deleted must guard against empty IDs so they never hit list routes silently
    assert.throws(
      () => runScript(findOne((e) => e.item.name === vd, vd), 'prerequest', { initialVars: { plantId: '', diseaseId: '', medicineId: '', knowledgeDocumentId: '' } }),
      /Blocked unsafe request/,
      `${vd} must block when target ID is empty`,
    );
  }
}

// 4. Existing P1/P2 safety checks: admin user provenance, notifications marker/guards, 2FA challenge isolation, dual prediction cleanup, strict 200 Healthy, empty secrets!
{
  const mutatingAdminUserNames = [
    'PUT /api/admin/users/{{targetUserId}}/status',
    'PUT /api/admin/users/{{targetUserId}}/role',
    'POST /api/admin/users/{{targetUserId}}/warnings',
    'POST /api/admin/users/{{targetUserId}}/logout-all',
  ];
  for (const name of mutatingAdminUserNames) {
    const entry = findOne((e) => e.item.name === name, name);
    assert.throws(
      () => runScript(entry, 'prerequest', {
        initialVars: { fixtureRunId: 'run-2', admin_auth_token: 'adm', adminSessionRunId: 'run-2', targetUserId: UUID_9, targetUserRunId: 'run-1', adminUserId: UUID_1, warningMessageMarker: 'warn' },
      }),
      /Blocked unsafe request/,
      `${name} must block stale targetUserId`,
    );
    runScript(entry, 'prerequest', {
      initialVars: { fixtureRunId: 'run-2', admin_auth_token: 'adm', adminSessionRunId: 'run-2', targetUserId: UUID_2, targetUserRunId: 'run-2', adminUserId: UUID_1, warningMessageMarker: 'Postman fixture warning [run-2]' },
    });
  }

  // Notifications marker matching & bulk guard
  const notifList = findOne((e) => e.item.name === 'GET /api/users/notifications', 'GET /api/users/notifications');
  const noMatch = runScript(notifList, 'test', {
    initialVars: { fixtureRunId: 'run-5', warningMessageMarker: 'Postman fixture warning [run-5]' },
    statusCode: 200,
    body: { items: [{ id: UUID_9, message: 'Pre-existing real user warning' }] },
  });
  assert.equal(noMatch.envStore.get('notificationId'), '');

  const bulkDel = findOne((e) => e.item.name === 'DELETE /api/users/notifications', 'DELETE /api/users/notifications');
  assert.throws(
    () => runScript(bulkDel, 'prerequest', {
      initialVars: { fixtureRunId: 'run-5', auth_token: 'u', userSessionRunId: 'run-5', userId: UUID_9, targetUserId: UUID_2, targetUserRunId: 'run-5', warningSentRunId: 'run-5' },
    }),
    /Blocked unsafe request/,
  );

  // 2FA setup must not overwrite Admin 2FA login challenge
  const userSetup2fa = findOne((e) => e.item.name === 'POST /api/auth/two-factor/setup', 'POST /api/auth/two-factor/setup');
  const setup200 = runScript(userSetup2fa, 'test', {
    initialVars: { adminTwoFactorLoginChallengeId: UUID_1, userTwoFactorLoginChallengeId: UUID_2 },
    statusCode: 200,
    body: { challengeId: UUID_3 },
  });
  assert.equal(setup200.envStore.get('userTwoFactorSetupChallengeId'), UUID_3);
  assert.equal(setup200.envStore.get('adminTwoFactorLoginChallengeId'), UUID_1);

  // Guest-saved prediction & authenticated prediction tracked separately and both cleaned up
  const guestSave = findOne((e) => e.item.name === 'POST /api/predictions/guest/save', 'POST /api/predictions/guest/save');
  const authPredict = findOne((e) => e.item.name === 'POST /api/predictions (Authenticated)', 'POST /api/predictions (Authenticated)');
  const afterGuest = runScript(guestSave, 'test', { initialVars: { fixtureRunId: 'run-7' }, statusCode: 201, body: { id: UUID_1, images: [{ id: UUID_2 }] } });
  const afterAuth = runScript(authPredict, 'test', { initialVars: Object.fromEntries(afterGuest.envStore), statusCode: 201, body: { id: UUID_3, images: [{ id: UUID_4 }] } });
  assert.equal(afterAuth.envStore.get('guestSavedPredictionId'), UUID_1);
  assert.equal(afterAuth.envStore.get('predictionId'), UUID_3);

  // Strict 200 Healthy checks
  const health = findOne((e) => e.item.name === 'GET /api/health', 'GET /api/health');
  runScript(health, 'test', { statusCode: 200, body: { status: 'Healthy', checks: { database: 'Healthy' } } });
  assert.throws(() => runScript(health, 'test', { statusCode: 503, body: { status: 'Degraded', checks: { database: 'Unhealthy' } } }), /AssertionError/);

  const deps = findOne((e) => e.item.name === 'GET /api/health/deps', 'GET /api/health/deps');
  runScript(deps, 'test', { statusCode: 200, body: { status: 'Healthy', checks: { aiService: 'Healthy' } } });
  assert.throws(() => runScript(deps, 'test', { statusCode: 503, body: { status: 'Degraded', checks: { aiService: 'Unreachable' } } }), /AssertionError/);

  // Multipart files & empty committed secrets
  for (const entry of flatItems) {
    const body = entry.item.request.body;
    if (body && body.mode === 'formdata') {
      for (const field of body.formdata || []) {
        if (field.type === 'file') {
          assert.ok(field.src && !field.src.includes('{{'), `Multipart file src in "${entry.item.name}" must be concrete`);
          assert.ok(fs.existsSync(path.join(repoRoot, field.src)), `Multipart fixture file missing: ${field.src}`);
        }
      }
    }
  }
  for (const key of ['login_password', 'new_password', 'admin_password', 'auth_token', 'admin_auth_token']) {
    const colEntry = (collection.variable || []).find((v) => v.key === key);
    const envEntry = (environment.values || []).find((v) => v.key === key);
    assert.equal(colEntry ? colEntry.value : '', '', `Collection variable "${key}" must be empty in Git`);
    assert.equal(envEntry ? envEntry.value : '', '', `Environment variable "${key}" must be empty in Git`);
  }
}

console.log(
  `Postman collection OK: ${flatItems.length} requests covering all ${manifest.length} manifest routes ` +
  `(${validBodies} JSON bodies, ${validScripts} JS scripts, ${usedVars.size} variables, all P1/P2/P3 & Medium repeatability/branching/CRUD checks passed).`
);
