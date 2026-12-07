'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const repoRoot = path.resolve(__dirname, '..');
const collectionPath = path.join(__dirname, 'AgriVision-API.postman_collection.json');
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
    const normalized = `${req.method.toUpperCase()} ${normalizeRoute(req.url.raw)}`;
    coveredRoutes.add(normalized);
    flatItems.push({ folder: folder.name, item, normalized, index: flatItems.length });

    if (req.body && req.body.mode === 'raw') {
      try {
        JSON.parse(req.body.raw);
        validBodies += 1;
      } catch (err) {
        fail(`Invalid JSON body in "${item.name}": ${err.message}`);
      }
    }

    for (const ev of item.event || []) {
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

// --- Behavioral & workflow-order regression checks (PR #102 P1/P2 findings) ---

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

// 1. P1: GET /api/admin/users must never overwrite targetUserId with an arbitrary user; mutating admin user requests must block missing/self targets.
{
  const adminUsersList = findOne((e) => e.item.name === 'GET /api/admin/users', 'GET /api/admin/users');
  const fixtureId = '11111111-1111-1111-1111-111111111111';
  const strangerId = '99999999-9999-9999-9999-999999999999';
  const r1 = runScript(adminUsersList, 'test', {
    initialVars: { targetUserId: fixtureId },
    statusCode: 200,
    body: { items: [{ id: strangerId, role: 'User', email: 'real@example.com' }] },
  });
  assert.equal(r1.envStore.get('targetUserId'), fixtureId, 'GET /api/admin/users must preserve fixture targetUserId');

  const r2 = runScript(adminUsersList, 'test', {
    initialVars: { targetUserId: '' },
    statusCode: 200,
    body: { items: [{ id: strangerId, role: 'User', email: 'real@example.com' }] },
  });
  assert.equal(r2.envStore.get('targetUserId'), '', 'GET /api/admin/users must not auto-select stranger into empty targetUserId');

  const mutatingAdminUserNames = [
    'PUT /api/admin/users/{{targetUserId}}/status',
    'PUT /api/admin/users/{{targetUserId}}/role',
    'POST /api/admin/users/{{targetUserId}}/warnings',
    'POST /api/admin/users/{{targetUserId}}/logout-all',
  ];
  for (const name of mutatingAdminUserNames) {
    const entry = findOne((e) => e.item.name === name, name);
    assert.throws(
      () => runScript(entry, 'prerequest', { initialVars: { targetUserId: '', adminUserId: fixtureId } }),
      /Blocked unsafe request/,
      `${name} must block when targetUserId is empty`,
    );
    assert.throws(
      () => runScript(entry, 'prerequest', { initialVars: { targetUserId: fixtureId, adminUserId: fixtureId } }),
      /Blocked unsafe request/,
      `${name} must block when targetUserId matches adminUserId`,
    );
    // Valid distinct fixture GUID passes pre-request guard
    runScript(entry, 'prerequest', { initialVars: { targetUserId: strangerId, adminUserId: fixtureId } });
  }
}

// 2. P1: GET /api/admin/images must never overwrite adminImageId with an arbitrary image; mutating admin image requests must block missing target.
{
  const adminImagesList = findOne((e) => e.item.name === 'GET /api/admin/images', 'GET /api/admin/images');
  const fixtureImgId = '22222222-2222-2222-2222-222222222222';
  const strangerImgId = '88888888-8888-8888-8888-888888888888';
  const r1 = runScript(adminImagesList, 'test', {
    initialVars: { adminImageId: fixtureImgId },
    statusCode: 200,
    body: { items: [{ id: strangerImgId }] },
  });
  assert.equal(r1.envStore.get('adminImageId'), fixtureImgId, 'GET /api/admin/images must preserve fixture adminImageId');

  const r2 = runScript(adminImagesList, 'test', {
    initialVars: { adminImageId: '' },
    statusCode: 200,
    body: { items: [{ id: strangerImgId }] },
  });
  assert.equal(r2.envStore.get('adminImageId'), '', 'GET /api/admin/images must not auto-select existing image into empty adminImageId');

  for (const name of ['POST /api/admin/images/{{adminImageId}}/warnings', 'DELETE /api/admin/images/{{adminImageId}}']) {
    const entry = findOne((e) => e.item.name === name, name);
    assert.throws(
      () => runScript(entry, 'prerequest', { initialVars: { adminImageId: '' } }),
      /Blocked unsafe request/,
      `${name} must block when adminImageId is empty`,
    );
    runScript(entry, 'prerequest', { initialVars: { adminImageId: fixtureImgId } });
  }
}

// 3. P2: Admin login / 2FA login must never overwrite User auth_token/userId, and User login / 2FA login must never overwrite Admin variables.
{
  const loginTargets = [
    'POST /api/auth/login (User)',
    'POST /api/auth/google',
    'POST /api/auth/two-factor/login',
  ];
  for (const name of loginTargets) {
    const entry = findOne((e) => e.item.name === name, name);

    // Admin response must only update admin_auth_token/adminUserId
    const adminRun = runScript(entry, 'test', {
      initialVars: { auth_token: 'user-tok', userId: 'user-1', admin_auth_token: 'old-admin', adminUserId: 'admin-old' },
      statusCode: 200,
      body: { token: 'new-admin-tok', user: { id: 'admin-new', role: 'Admin' } },
    });
    assert.equal(adminRun.envStore.get('admin_auth_token'), 'new-admin-tok', `${name} admin token`);
    assert.equal(adminRun.envStore.get('adminUserId'), 'admin-new', `${name} admin id`);
    assert.equal(adminRun.envStore.get('auth_token'), 'user-tok', `${name} must not overwrite user auth_token on Admin login`);
    assert.equal(adminRun.envStore.get('userId'), 'user-1', `${name} must not overwrite userId on Admin login`);

    // User response must only update auth_token/userId
    const userRun = runScript(entry, 'test', {
      initialVars: { auth_token: 'old-user', userId: 'user-old', admin_auth_token: 'admin-tok', adminUserId: 'admin-1' },
      statusCode: 200,
      body: { token: 'new-user-tok', user: { id: 'user-new', role: 'User' } },
    });
    assert.equal(userRun.envStore.get('auth_token'), 'new-user-tok', `${name} user token`);
    assert.equal(userRun.envStore.get('userId'), 'user-new', `${name} user id`);
    assert.equal(userRun.envStore.get('admin_auth_token'), 'admin-tok', `${name} must not overwrite admin_auth_token on User login`);
    assert.equal(userRun.envStore.get('adminUserId'), 'admin-1', `${name} must not overwrite adminUserId on User login`);
  }

  // Admin Login helper must only update admin_auth_token/adminUserId and never touch auth_token/userId
  const adminLogin = findOne((e) => e.item.name === 'POST /api/auth/login (Admin)', 'POST /api/auth/login (Admin)');
  const adminLoginRun = runScript(adminLogin, 'test', {
    initialVars: { auth_token: 'user-tok', userId: 'user-1', admin_auth_token: '', adminUserId: '' },
    statusCode: 200,
    body: { token: 'admin-tok-2', user: { id: 'admin-2', role: 'Admin' } },
  });
  assert.equal(adminLoginRun.envStore.get('admin_auth_token'), 'admin-tok-2');
  assert.equal(adminLoginRun.envStore.get('adminUserId'), 'admin-2');
  assert.equal(adminLoginRun.envStore.get('auth_token'), 'user-tok');
  assert.equal(adminLoginRun.envStore.get('userId'), 'user-1');

  // GET list endpoints must preserve pre-existing fixture IDs
  const listPreserveChecks = [
    ['GET /api/plants', 'plantId', [{ id: '99999999-9999-9999-9999-999999999991' }]],
    ['GET /api/diseases', 'diseaseId', [{ id: '99999999-9999-9999-9999-999999999992' }]],
    ['GET /api/plant-diseases', 'plantDiseaseId', { items: [{ id: '99999999-9999-9999-9999-999999999993' }] }],
    ['GET /api/admin/plant-diseases', 'plantDiseaseId', { items: [{ id: '99999999-9999-9999-9999-999999999993' }] }],
    ['GET /api/agricultural-profiles', 'agriculturalProfileId', [{ id: '99999999-9999-9999-9999-999999999994' }]],
    ['GET /api/predictions', 'predictionId', { items: [{ id: '99999999-9999-9999-9999-999999999995', images: [{ id: '99999999-9999-9999-9999-999999999996' }] }] }],
    ['GET /api/medicines', 'medicineId', { items: [{ id: '99999999-9999-9999-9999-999999999997' }] }],
    ['GET /api/knowledge-documents', 'knowledgeDocumentId', { items: [{ id: '99999999-9999-9999-9999-999999999998' }] }],
  ];
  for (const [name, varName, body] of listPreserveChecks) {
    const entry = findOne((e) => e.item.name === name, name);
    const keepId = '11111111-1111-1111-1111-111111111111';
    const res = runScript(entry, 'test', { initialVars: { [varName]: keepId }, statusCode: 200, body });
    assert.equal(res.envStore.get(varName), keepId, `${name} must not overwrite fixture ${varName}`);
  }
}

// 4. P2: Logout must run AFTER every other authenticated User ({{auth_token}}) request and clear revoked auth_token.
{
  const logout = findOne((e) => e.item.name === 'POST /api/auth/logout', 'POST /api/auth/logout');
  const userAuthRequests = flatItems.filter((e) => {
    const auth = e.item.request.auth;
    return auth && auth.type === 'bearer' && auth.bearer.some((b) => b.value === '{{auth_token}}');
  });
  for (const req of userAuthRequests) {
    assert.ok(
      req.index <= logout.index,
      `User-authenticated request "${req.item.name}" (idx ${req.index}) must not run after POST /api/auth/logout (idx ${logout.index})`,
    );
  }
  const logoutRun = runScript(logout, 'test', {
    initialVars: { auth_token: 'revoked-user-tok', admin_auth_token: 'admin-tok' },
    statusCode: 204,
  });
  assert.equal(logoutRun.envStore.get('auth_token'), '', 'POST /api/auth/logout must clear revoked auth_token on 204');
  assert.equal(logoutRun.envStore.get('admin_auth_token'), 'admin-tok', 'POST /api/auth/logout must not clear admin_auth_token');
}

// 5. P2: Fixtures must remain active until all dependent requests finish (cleanup happens last), and multipart files must exist.
{
  const idx = (name) => findOne((e) => e.item.name === name, name).index;

  // Profile lifecycle: create -> attach/detach prediction -> delete profile
  assert.ok(idx('POST /api/agricultural-profiles') < idx('PUT /api/predictions/{{predictionId}}/agricultural-profile'));
  assert.ok(idx('PUT /api/predictions/{{predictionId}}/agricultural-profile') < idx('DELETE /api/predictions/{{predictionId}}/agricultural-profile/{{agriculturalProfileId}}'));
  assert.ok(idx('DELETE /api/predictions/{{predictionId}}/agricultural-profile/{{agriculturalProfileId}}') < idx('DELETE /api/agricultural-profiles/{{agriculturalProfileId}}'));

  // Plant & Disease lifecycle: create -> link -> medicine uses / knowledge docs -> soft-delete & permanent delete
  assert.ok(idx('POST /api/plants') < idx('POST /api/admin/plant-diseases'));
  assert.ok(idx('POST /api/diseases') < idx('POST /api/admin/plant-diseases'));
  assert.ok(idx('POST /api/admin/plant-diseases') < idx('PUT /api/admin/medicines/{{medicineId}}/uses/{{plantDiseaseId}}'));
  assert.ok(idx('POST /api/admin/plant-diseases') < idx('POST /api/admin/knowledge-documents'));
  assert.ok(idx('PUT /api/admin/medicines/{{medicineId}}/uses/{{plantDiseaseId}}') < idx('DELETE /api/diseases/{{diseaseId}}'));
  assert.ok(idx('PUT /api/admin/medicines/{{medicineId}}/uses/{{plantDiseaseId}}') < idx('DELETE /api/plants/{{plantId}}'));
  assert.ok(idx('DELETE /api/catalog/{{catalogKind}}/{{catalogItemId}}/image') < idx('DELETE /api/plants/{{plantId}}'));
  assert.ok(idx('DELETE /api/plants/{{plantId}}') < idx('DELETE /api/admin/catalog/{{catalogKind}}/{{catalogItemId}}'));

  // Prediction & Admin image lifecycle: create prediction -> admin inspect/warn image -> delete admin image -> delete prediction
  assert.ok(idx('POST /api/predictions (Authenticated)') < idx('GET /api/admin/images/{{adminImageId}}/content'));
  assert.ok(idx('POST /api/predictions (Authenticated)') < idx('POST /api/admin/images/{{adminImageId}}/warnings'));
  assert.ok(idx('POST /api/admin/images/{{adminImageId}}/warnings') < idx('DELETE /api/admin/images/{{adminImageId}}'));
  assert.ok(idx('DELETE /api/admin/images/{{adminImageId}}') < idx('DELETE /api/predictions/{{predictionId}}'));

  // Knowledge document create/update must guard plantDiseaseId
  const kdCreate = findOne((e) => e.item.name === 'POST /api/admin/knowledge-documents', 'POST /api/admin/knowledge-documents');
  assert.throws(
    () => runScript(kdCreate, 'prerequest', { initialVars: { plantDiseaseId: '' } }),
    /Blocked unsafe request/,
    'POST /api/admin/knowledge-documents must block when plantDiseaseId is empty',
  );

  // Multipart formdata file src must be a real repo file path (Postman/Newman do not interpolate {{vars}} in formdata.src)
  for (const entry of flatItems) {
    const body = entry.item.request.body;
    if (body && body.mode === 'formdata') {
      for (const field of body.formdata || []) {
        if (field.type === 'file') {
          assert.ok(field.src && !field.src.includes('{{'), `Multipart file src in "${entry.item.name}" must be a concrete file path`);
          assert.ok(fs.existsSync(path.join(repoRoot, field.src)), `Multipart fixture file does not exist: ${field.src}`);
        }
      }
    }
  }
}

// 6. Medium (PR #102): 00 - Health smoke assertions must require HTTP 200 and Healthy checks (reject 503 / Degraded).
{
  const health = findOne((e) => e.item.name === 'GET /api/health', 'GET /api/health');
  runScript(health, 'test', { statusCode: 200, body: { status: 'Healthy', checks: { database: 'Healthy' } } });
  assert.throws(
    () => runScript(health, 'test', { statusCode: 503, body: { status: 'Degraded', checks: { database: 'Unhealthy' } } }),
    /AssertionError/,
    'GET /api/health must fail on 503 Degraded',
  );
  assert.throws(
    () => runScript(health, 'test', { statusCode: 200, body: { status: 'Degraded', checks: { database: 'Unhealthy' } } }),
    /AssertionError/,
    'GET /api/health must fail when database is not Healthy',
  );

  const deps = findOne((e) => e.item.name === 'GET /api/health/deps', 'GET /api/health/deps');
  runScript(deps, 'test', { statusCode: 200, body: { status: 'Healthy', checks: { aiService: 'Healthy' } } });
  assert.throws(
    () => runScript(deps, 'test', { statusCode: 503, body: { status: 'Degraded', checks: { aiService: 'Unreachable' } } }),
    /AssertionError/,
    'GET /api/health/deps must fail on 503 Unreachable',
  );
  assert.throws(
    () => runScript(deps, 'test', { statusCode: 200, body: { status: 'Degraded', checks: { aiService: 'Unreachable' } } }),
    /AssertionError/,
    'GET /api/health/deps must fail when aiService is not Healthy',
  );
}

// 7. Low (PR #102): Committed Postman collection & environment must not contain hardcoded passwords or tokens.
{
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
  `(${validBodies} JSON bodies, ${validScripts} JS scripts, ${usedVars.size} variables, all P1/P2 safety & order checks passed).`
);
