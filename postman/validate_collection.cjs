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

// Parse real ASP.NET Core [Route], [Http*], [Authorize], [AllowAnonymous] attributes directly from backend controllers.
function loadBackendAuthContract() {
  const backendSrcDir = path.join(repoRoot, 'backend', 'src');
  const expectedApiDir = 'AgriVision.API';
  if (!fs.readdirSync(backendSrcDir).includes(expectedApiDir)) {
    fail(`Exact case-sensitive directory "${expectedApiDir}" not found in ${backendSrcDir}`);
  }
  const controllersDir = path.join(backendSrcDir, expectedApiDir, 'Controllers');
  const files = fs.readdirSync(controllersDir).filter((f) => f.endsWith('.cs'));
  const routes = [];

  const parseAuthAttr = (attrText, fallback) => {
    if (/AllowAnonymous\b/.test(attrText)) return 'noauth';
    if (/Authorize\s*\(\s*Roles\s*=\s*(?:UserRole\.Admin|"Admin")\s*\)/.test(attrText)) return 'admin';
    if (/Authorize\b/.test(attrText)) return 'user';
    return fallback;
  };

  for (const file of files) {
    const src = fs.readFileSync(path.join(controllersDir, file), 'utf8');
    const classMatch = src.match(/((?:\s*\[(?:[^\]"]|"[^"]*")*\]\s*)*)\bpublic\s+(?:sealed\s+)?class\s+(\w+)Controller\b/);
    if (!classMatch) continue;

    const classAttrs = classMatch[1] || '';
    const controllerName = classMatch[2].toLowerCase();
    const classRouteMatch = classAttrs.match(/Route\s*\(\s*"([^"]+)"\s*\)/);
    const classPrefix = classRouteMatch
      ? '/' + classRouteMatch[1].replace(/\[controller\]/gi, controllerName).replace(/^\/+|\/+$/g, '')
      : '';
    const classAuth = parseAuthAttr(classAttrs, 'noauth');

    const bodyStart = classMatch.index + classMatch[0].length;
    const body = src.slice(bodyStart);
    const actionRe = /((?:\s*\[(?:[^\]"]|"[^"]*")*\]\s*)+)\s*public\s+(?:async\s+)?Task\b/g;
    let m;
    while ((m = actionRe.exec(body)) !== null) {
      const attrs = m[1];
      const methodAuth = parseAuthAttr(attrs, classAuth);
      const httpRe = /Http(Get|Post|Put|Delete)(?:\s*\(\s*"([^"]*)"\s*\))?/g;
      let hm;
      while ((hm = httpRe.exec(attrs)) !== null) {
        const verb = hm[1].toUpperCase();
        const tmpl = hm[2] || '';
        let fullRoute;
        if (tmpl.startsWith('~/')) {
          fullRoute = tmpl.slice(1);
        } else if (tmpl.startsWith('/')) {
          fullRoute = tmpl;
        } else if (tmpl) {
          fullRoute = `${classPrefix}/${tmpl}`.replace(/\/+/g, '/');
        } else {
          fullRoute = classPrefix;
        }
        const normalized = normalizeRoute(fullRoute);
        const regex = new RegExp('^' + normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{param\\\}/g, '[^/]+') + '$');
        routes.push({ verb, normalized, regex, auth: methodAuth, controller: file });
      }
    }
  }
  return routes;
}

const backendAuthContract = loadBackendAuthContract();

// Verify every route in api_manifest.json exists in backend controllers.
for (const entry of manifest) {
  const verb = String(entry.method).toUpperCase();
  const norm = normalizeRoute(String(entry.route));
  const hit = backendAuthContract.find((r) => r.verb === verb && (r.normalized === norm || r.regex.test(norm)));
  if (!hit) {
    fail(`Manifest route ${verb} ${entry.route} not found in backend/src/AgriVision.Api/Controllers/*.cs`);
  }
}

function expectedAuthMode(method, normalizedRoute, name) {
  const match = backendAuthContract.find((r) => r.verb === method && r.normalized === normalizedRoute)
    || backendAuthContract.find((r) => r.verb === method && r.regex.test(normalizedRoute));
  if (!match) {
    fail(`Collection request "${name}" (${method} ${normalizedRoute}) does not match any backend controller route`);
  }
  if (method === 'POST' && match.normalized === '/api/predictions') {
    return name === 'POST /api/predictions (Guest - No Auth)' ? 'noauth' : 'user';
  }
  if (match.auth === 'noauth' && method === 'GET' && (
    /^\/api\/(plants|diseases)(\/\{param\})?$/.test(match.normalized) ||
    match.normalized === '/api/catalog/{param}/{param}/image'
  )) {
    if (name.includes('(Verify Inactive as Admin)') || name.includes('(Verify Permanently Deleted as Admin)') || name.includes('(Sweep Orphan ')) {
      return 'admin';
    }
  }
  return match.auth;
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
  if (['GET', 'PUT', 'DELETE'].includes(method) && normalizedRoute.includes('{param}')) return true;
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

const NEXT_REQUEST_UNSET = Symbol('nextRequestUnset');
class SkipRequestSignal extends Error {
  constructor() { super('__SKIP_REQUEST__'); }
}

function makePmMock({ initialVars = {}, statusCode = 200, body = null, collectTestFailures = false, sendRequestHandler = null } = {}) {
  const envStore = new Map(Object.entries(initialVars));
  const colStore = new Map();
  let skipped = false;
  let nextRequest = NEXT_REQUEST_UNSET;
  const testFailures = [];
  const sentRequests = [];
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
  expect.fail = (msg) => assert.fail(msg);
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
      // Real Newman v6 terminates the pre-request script immediately when skipRequest() is called.
      skipRequest: () => { skipped = true; throw new SkipRequestSignal(); },
      setNextRequest: (target) => { nextRequest = target; },
    },
    sendRequest: (req, cb) => {
      sentRequests.push(req);
      if (typeof sendRequestHandler === 'function') {
        sendRequestHandler(req, cb);
      }
    },
    response: {
      code: statusCode,
      json: () => {
        if (body === null) throw new Error('No JSON body');
        return body;
      },
    },
    test: (name, fn) => {
      if (!collectTestFailures) {
        fn();
        return;
      }
      try {
        fn();
      } catch (e) {
        testFailures.push({ name, message: e.message });
      }
    },
    expect,
  };
  return {
    pm,
    envStore,
    testFailures,
    sentRequests,
    wasSkipped: () => skipped,
    wasNextRequestSet: () => nextRequest !== NEXT_REQUEST_UNSET,
    getNextRequest: () => (nextRequest === NEXT_REQUEST_UNSET ? null : nextRequest),
  };
}

function getScript(entry, listen) {
  const ev = (entry.item.event || []).find((e) => e.listen === listen);
  return ev && ev.script && Array.isArray(ev.script.exec) ? ev.script.exec.join('\n') : null;
}

function runScript(entry, listen, mockOpts) {
  const code = getScript(entry, listen);
  assert.ok(code !== null, `Missing ${listen} script on "${entry.item.name}"`);
  const mock = makePmMock(mockOpts);
  try {
    new Function('pm', code)(mock.pm);
  } catch (e) {
    if (!(e instanceof SkipRequestSignal)) throw e;
  }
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

// 1. P2 #2 & Repeatability: Admin Login initializes the run (clears BOTH User & Admin sessions, generates unique email & fixture names) BEFORE Register creates any fixture user!
{
  const adminLogin = findOne((e) => e.item.name === 'POST /api/auth/login (Admin)', 'POST /api/auth/login (Admin)');
  const run1 = runScript(adminLogin, 'prerequest', {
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
      predictionCleanupDoneRunId: 'old-run',
    },
  });
  assert.equal(run1.envStore.get('auth_token'), '', 'Admin login init must clear stale auth_token');
  assert.equal(run1.envStore.get('userSessionRunId'), '', 'Admin login init must clear stale userSessionRunId');
  assert.equal(run1.envStore.get('admin_auth_token'), '', 'Admin login init must clear stale admin_auth_token');
  assert.equal(run1.envStore.get('adminUserId'), '', 'Admin login init must clear stale adminUserId');
  assert.equal(run1.envStore.get('adminSessionRunId'), '', 'Admin login init must clear stale adminSessionRunId');
  assert.equal(run1.envStore.get('targetUserId'), '', 'Admin login init must clear stale targetUserId');
  assert.equal(run1.envStore.get('targetUserRunId'), '', 'Admin login init must clear stale targetUserRunId');
  assert.equal(run1.envStore.get('predictionCleanupDoneRunId'), '', 'Admin login init must clear stale cleanup flags');

  // Consecutive run generates distinct email & fixture names (repeatability on same DB)
  const run2 = runScript(adminLogin, 'prerequest', { initialVars: Object.fromEntries(run1.envStore) });
  assert.notEqual(run2.envStore.get('fixtureRunId'), run1.envStore.get('fixtureRunId'), 'Consecutive runs must produce distinct fixtureRunId');
  assert.notEqual(run2.envStore.get('login_email'), run1.envStore.get('login_email'), 'Consecutive runs must produce distinct login_email');
  assert.notEqual(run2.envStore.get('plantFixtureName'), run1.envStore.get('plantFixtureName'));
  assert.notEqual(run2.envStore.get('diseaseFixtureName'), run1.envStore.get('diseaseFixtureName'));
  assert.notEqual(run2.envStore.get('profileFixtureName'), run1.envStore.get('profileFixtureName'));
  assert.notEqual(run2.envStore.get('medicineFixtureName'), run1.envStore.get('medicineFixtureName'));
  assert.notEqual(run2.envStore.get('knowledgeDocTitle'), run1.envStore.get('knowledgeDocTitle'));

  // Simulate Admin login returning 202 (OTP required): old admin_auth_token MUST be cleared, POST /api/auth/register MUST be blocked (0 orphan users), and Admin calls MUST be blocked!
  const admin202 = runScript(adminLogin, 'test', {
    initialVars: Object.fromEntries(run1.envStore),
    statusCode: 202,
    body: { challengeId: UUID_2 },
  });
  assert.equal(admin202.envStore.get('admin_auth_token'), '', 'Admin 202 must NOT leave an admin_auth_token');
  assert.equal(admin202.envStore.get('adminSessionRunId'), '', 'Admin 202 must NOT mark adminSessionRunId active');
  assert.equal(admin202.envStore.get('adminTwoFactorLoginChallengeId'), UUID_2);
  assert.equal(admin202.getNextRequest(), null, 'Admin 202 must flow directly into Admin 2FA completion');

  const register = findOne((e) => e.item.name === 'POST /api/auth/register', 'POST /api/auth/register');
  assert.throws(
    () => runScript(register, 'prerequest', { initialVars: Object.fromEntries(admin202.envStore) }),
    /Blocked unsafe request/,
    'POST /api/auth/register must block when Admin login/2FA has not completed (prevents orphan fixture users)',
  );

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

// 2. Explicit 2FA branching on Admin & User login, Admin-before-Register ordering, and isolated folder 10 standalone scenarios!
{
  const idx = (name) => findOne((e) => e.item.name === name, name).index;
  assert.ok(idx('POST /api/auth/login (Admin)') < idx('POST /api/auth/two-factor/login (Admin)'));
  assert.ok(idx('POST /api/auth/two-factor/login (Admin)') < idx('POST /api/auth/register'));
  assert.ok(idx('POST /api/auth/register') < idx('POST /api/auth/login (User)'));
  assert.ok(idx('POST /api/auth/login (User)') < idx('POST /api/auth/two-factor/login (User)'));
  assert.ok(idx('POST /api/auth/two-factor/login (User)') < idx('GET /api/auth/me'));

  // Standalone interactive scenarios must live AFTER 09 - Cleanup & Teardown, and Google OAuth must be AFTER standalone logout!
  assert.ok(idx('POST /api/auth/logout') < idx('POST /api/auth/register (Standalone Scenario User)'));
  assert.ok(idx('POST /api/auth/register (Standalone Scenario User)') < idx('POST /api/auth/two-factor/setup'));
  assert.ok(idx('POST /api/users/change-password') < idx('POST /api/auth/login (User - Re-login after Password Change)'));
  assert.ok(idx('POST /api/auth/login (User - Re-login after Password Change)') < idx('POST /api/auth/two-factor/login (User - After Password Change)'));
  assert.ok(idx('POST /api/auth/reset-password') < idx('POST /api/auth/login (User - Re-login after Password Reset)'));
  assert.ok(idx('POST /api/auth/login (User - Re-login after Password Reset)') < idx('POST /api/auth/two-factor/login (User - After Password Reset)'));
  assert.ok(idx('POST /api/auth/two-factor/login (User - After Password Reset)') < idx('POST /api/auth/logout (Standalone Scenario User)'));
  assert.ok(idx('POST /api/auth/logout (Standalone Scenario User)') < idx('POST /api/auth/google'));

  // Admin 200 -> jumps past Admin 2FA directly to POST /api/auth/register
  const adminLogin = findOne((e) => e.item.name === 'POST /api/auth/login (Admin)', 'POST /api/auth/login (Admin)');
  const admin200 = runScript(adminLogin, 'test', {
    initialVars: { fixtureRunId: 'run-B', auth_token: 'user-tok-B', userId: UUID_2, userSessionRunId: 'run-B' },
    statusCode: 200,
    body: { token: 'admin-tok-B', user: { id: UUID_1, role: 'Admin' } },
  });
  assert.equal(admin200.getNextRequest(), 'POST /api/auth/register', 'Admin login 200 must branch past Admin 2FA directly to Register');
  assert.equal(admin200.envStore.get('auth_token'), 'user-tok-B', 'Admin login must never overwrite User token');

  // Simulate User login 200 -> jumps past 2FA step to GET /api/auth/me, AND 2FA step auto-skips if entered
  const userLogin = findOne((e) => e.item.name === 'POST /api/auth/login (User)', 'POST /api/auth/login (User)');
  const user200 = runScript(userLogin, 'test', {
    initialVars: { fixtureRunId: 'run-B' },
    statusCode: 200,
    body: { token: 'user-tok-B', user: { id: UUID_2, role: 'User' } },
  });
  assert.equal(user200.getNextRequest(), 'GET /api/auth/me', 'User login 200 must branch past 2FA directly to GET /api/auth/me');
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

  // Verify-Updated, Verify-Hidden-Public, Verify-Inactive/Deactivated-Admin, Permanent-Delete, and Admin-404 checks!
  const crudEntities = [
    ['POST /api/plants', 'PUT /api/plants/{{plantId}}', 'GET /api/plants/{{plantId}} (Verify Updated)', 'DELETE /api/plants/{{plantId}}', 'GET /api/plants/{{plantId}} (Verify Hidden from Public)'],
    ['POST /api/diseases', 'PUT /api/diseases/{{diseaseId}}', 'GET /api/diseases/{{diseaseId}} (Verify Updated)', 'DELETE /api/diseases/{{diseaseId}}', 'GET /api/diseases/{{diseaseId}} (Verify Hidden from Public)'],
    ['POST /api/admin/medicines', 'PUT /api/admin/medicines/{{medicineId}}', 'GET /api/admin/medicines/{{medicineId}} (Verify Updated)', 'DELETE /api/admin/medicines/{{medicineId}}', 'GET /api/medicines/{{medicineId}} (Verify Hidden from Public)'],
    ['POST /api/admin/knowledge-documents', 'PUT /api/admin/knowledge-documents/{{knowledgeDocumentId}}', 'GET /api/admin/knowledge-documents/{{knowledgeDocumentId}} (Verify Updated)', 'DELETE /api/admin/knowledge-documents/{{knowledgeDocumentId}}', 'GET /api/knowledge-documents/{{knowledgeDocumentId}} (Verify Hidden from Public)'],
  ];
  for (const [c, u, vu, d, vd] of crudEntities) {
    assert.ok(idx(c) < idx(u), `${c} < ${u}`);
    assert.ok(idx(u) < idx(vu), `${u} < ${vu}`);
    assert.ok(idx(vu) < idx(d), `${vu} < ${d}`);
    assert.ok(idx(d) < idx(vd), `${d} < ${vd}`);
    assert.throws(
      () => runScript(findOne((e) => e.item.name === vd, vd), 'prerequest', { initialVars: { plantId: '', diseaseId: '', medicineId: '', knowledgeDocumentId: '' } }),
      /Blocked unsafe request/,
      `${vd} must block when target ID is empty`,
    );
  }

  // All regular GET /{id} read endpoints must also block when their target ID is empty (prevents trailing-slash fallback to 200 list endpoints!)
  const guardedGetReads = [
    ['GET /api/admin/medicines/{{medicineId}}', { fixtureRunId: 'run-G', admin_auth_token: 'adm', adminSessionRunId: 'run-G', medicineId: '' }],
    ['GET /api/medicines/{{medicineId}}', { fixtureRunId: 'run-G', medicineId: '' }],
    ['GET /api/admin/knowledge-documents/{{knowledgeDocumentId}}', { fixtureRunId: 'run-G', admin_auth_token: 'adm', adminSessionRunId: 'run-G', knowledgeDocumentId: '' }],
    ['GET /api/knowledge-documents/{{knowledgeDocumentId}}', { fixtureRunId: 'run-G', knowledgeDocumentId: '' }],
    ['GET /api/predictions/{{predictionId}}', { fixtureRunId: 'run-G', auth_token: 'usr', userSessionRunId: 'run-G', predictionId: '', predictionRunId: '' }],
    ['GET /api/admin/users/{{targetUserId}}', { fixtureRunId: 'run-G', admin_auth_token: 'adm', adminSessionRunId: 'run-G', targetUserId: '', targetUserRunId: '' }],
    ['GET /api/plants/{{plantId}}', { fixtureRunId: 'run-G', plantId: '' }],
    ['GET /api/diseases/{{diseaseId}}', { fixtureRunId: 'run-G', diseaseId: '' }],
    ['GET /api/agricultural-profiles/{{agriculturalProfileId}}', { fixtureRunId: 'run-G', auth_token: 'usr', userSessionRunId: 'run-G', agriculturalProfileId: '', agriculturalProfileRunId: '' }],
    ['GET /api/catalog/{{catalogKind}}/{{catalogItemId}}/image', { fixtureRunId: 'run-G', catalogKind: 'plants', catalogItemId: '' }],
    ['GET /api/users/avatar/{{avatarKey}}', { fixtureRunId: 'run-G', auth_token: 'usr', userSessionRunId: 'run-G', avatarKey: '' }],
    ['GET /api/predictions/{{predictionId}}/images/{{predictionImageId}}', { fixtureRunId: 'run-G', auth_token: 'usr', userSessionRunId: 'run-G', predictionId: '', predictionImageId: '', predictionRunId: '' }],
    ['GET /api/admin/images/{{adminImageId}}/content', { fixtureRunId: 'run-G', admin_auth_token: 'adm', adminSessionRunId: 'run-G', adminImageId: '', predictionRunId: '' }],
  ];
  for (const [reqName, vars] of guardedGetReads) {
    const entry = findOne((e) => e.item.name === reqName, reqName);
    const res = runScript(entry, 'prerequest', { initialVars: vars, collectTestFailures: true });
    assert.equal(res.wasSkipped(), true, `${reqName} must skipRequest when target ID/key is empty`);
    assert.ok(
      res.testFailures.some((f) => /Blocked unsafe request/.test(f.message)),
      `${reqName} must record explicit "Blocked unsafe request" failure when target ID/key is empty`,
    );
  }

  // Finding #1 [High]: Distinguish soft-delete from permanent-delete using Admin GET across Plants, Diseases, AND Medicines (plus honest Admin deactivated check for Knowledge Documents)!
  for (const [softDel, softAdminName, permDel, permAdminName, idVar, extraInactive] of [
    ['DELETE /api/plants/{{plantId}}', 'GET /api/plants/{{plantId}} (Verify Inactive as Admin)', 'DELETE /api/admin/catalog/{{catalogKind}}/{{catalogItemId}}', 'GET /api/plants/{{plantId}} (Verify Permanently Deleted as Admin)', 'plantId', {}],
    ['DELETE /api/diseases/{{diseaseId}}', 'GET /api/diseases/{{diseaseId}} (Verify Inactive as Admin)', 'DELETE /api/admin/catalog/diseases/{{diseaseId}} (Permanent Delete Disease)', 'GET /api/diseases/{{diseaseId}} (Verify Permanently Deleted as Admin)', 'diseaseId', {}],
    ['DELETE /api/admin/medicines/{{medicineId}}', 'GET /api/admin/medicines/{{medicineId}} (Verify Inactive as Admin)', 'DELETE /api/admin/catalog/medicines/{{medicineId}} (Permanent Delete Medicine)', 'GET /api/admin/medicines/{{medicineId}} (Verify Permanently Deleted as Admin)', 'medicineId', { isPublic: false }],
  ]) {
    assert.ok(idx(softDel) < idx(softAdminName), `${softDel} < ${softAdminName}`);
    assert.ok(idx(softAdminName) < idx(permDel), `${softAdminName} < ${permDel}`);
    assert.ok(idx(permDel) < idx(permAdminName), `${permDel} < ${permAdminName}`);

    const softAdmin = findOne((e) => e.item.name === softAdminName, softAdminName);
    const permAdmin = findOne((e) => e.item.name === permAdminName, permAdminName);
    assert.equal(actualAuthMode(softAdmin.item.request.auth), 'admin', `${softAdminName} must use Admin auth`);
    assert.equal(actualAuthMode(permAdmin.item.request.auth), 'admin', `${permAdminName} must use Admin auth`);
    runScript(softAdmin, 'test', { initialVars: { [idVar]: UUID_1 }, statusCode: 200, body: { id: UUID_1, isActive: false, ...extraInactive } });
    assert.throws(
      () => runScript(softAdmin, 'test', { initialVars: { [idVar]: UUID_1 }, statusCode: 200, body: { id: UUID_1, isActive: true, ...extraInactive } }),
      /AssertionError/,
      `${softAdminName} must fail if resource is still active`,
    );
    const afterPerm = runScript(permAdmin, 'test', { initialVars: { fixtureRunId: 'run-P', [idVar]: UUID_1 }, statusCode: 404 });
    assert.equal(afterPerm.envStore.get(idVar), '', `${permAdminName} must clear ${idVar} on 404`);
    assert.throws(
      () => runScript(permAdmin, 'test', { initialVars: { [idVar]: UUID_1 }, statusCode: 200, body: { id: UUID_1, isActive: false } }),
      /AssertionError/,
      `${permAdminName} must fail if resource still exists (200 to Admin)`,
    );
  }
  const kdocDeact = findOne((e) => e.item.name === 'GET /api/admin/knowledge-documents/{{knowledgeDocumentId}} (Verify Deactivated as Admin)', 'Verify Deactivated Knowledge Doc');
  runScript(kdocDeact, 'test', { initialVars: { knowledgeDocumentId: UUID_1 }, statusCode: 200, body: { id: UUID_1, isActive: false, isPublic: false } });
  assert.throws(
    () => runScript(kdocDeact, 'test', { initialVars: { knowledgeDocumentId: UUID_1 }, statusCode: 200, body: { id: UUID_1, isActive: true, isPublic: true } }),
    /AssertionError/,
  );

  // Finding 1 [Medium] (cadec94): Login/register returning 200 without non-empty token MUST FAIL, must NOT mark session active, and must NOT jump!
  for (const [reqName, sessionVar, role] of [
    ['POST /api/auth/login (Admin)', 'adminSessionRunId', 'Admin'],
    ['POST /api/auth/login (User)', 'userSessionRunId', 'User'],
    ['POST /api/auth/register', 'userSessionRunId', 'User'],
  ]) {
    const entry = findOne((e) => e.item.name === reqName, reqName);
    assert.throws(
      () => runScript(entry, 'test', { initialVars: { fixtureRunId: 'run-M1' }, statusCode: 200, body: { user: { id: UUID_1, role } } }),
      /AssertionError/,
      `${reqName} 200 without token must fail`,
    );
    assert.throws(
      () => runScript(entry, 'test', { initialVars: { fixtureRunId: 'run-M1' }, statusCode: 200, body: { token: '   ', user: { id: UUID_1, role } } }),
      /AssertionError/,
      `${reqName} 200 with whitespace token must fail`,
    );
    const collected = runScript(entry, 'test', {
      initialVars: { fixtureRunId: 'run-M1', [sessionVar]: '' },
      statusCode: 200,
      body: { user: { id: UUID_1, role } },
      collectTestFailures: true,
    });
    assert.ok(collected.testFailures.length > 0, `${reqName} missing token must record test failure`);
    assert.equal(collected.envStore.get(sessionVar), '', `${reqName} missing token must not mark ${sessionVar} active`);
    assert.equal(collected.wasNextRequestSet(), false, `${reqName} missing token must not call setNextRequest`);
  }

  // Finding #4 [Medium]: 2FA login step distinguishes login failure (401/429) from 202 OTP, AND supports Resume-from-2FA without looping!
  for (const [loginName, otpName, chVar, statusVar] of [
    ['POST /api/auth/login (Admin)', 'POST /api/auth/two-factor/login (Admin)', 'adminTwoFactorLoginChallengeId', 'adminLoginLastStatus'],
    ['POST /api/auth/login (User)', 'POST /api/auth/two-factor/login (User)', 'userTwoFactorLoginChallengeId', 'userLoginLastStatus'],
  ]) {
    const lEntry = findOne((e) => e.item.name === loginName, loginName);
    const otpEntry = findOne((e) => e.item.name === otpName, otpName);
    // Login 202 clears any stale verificationCode and records status '202'
    const after202 = runScript(lEntry, 'test', {
      initialVars: { fixtureRunId: 'run-M2', verificationCode: '12345678' },
      statusCode: 202,
      body: { challengeId: UUID_3 },
    });
    assert.equal(after202.envStore.get('verificationCode'), '', `${loginName} 202 must clear stale verificationCode`);
    assert.equal(after202.envStore.get(chVar), UUID_3);
    assert.equal(after202.envStore.get(statusVar), '202');

    // Login failure (401/429) must report login failure, NOT mislead with "2FA OTP"!
    const after429 = runScript(lEntry, 'test', {
      initialVars: { fixtureRunId: 'run-M2' },
      statusCode: 429,
      body: { message: 'Too many requests' },
      collectTestFailures: true,
    });
    assert.equal(after429.envStore.get(statusVar), '429');
    const halt429 = runScript(otpEntry, 'prerequest', {
      initialVars: Object.fromEntries(after429.envStore),
      collectTestFailures: true,
    });
    assert.equal(halt429.wasSkipped(), true);
    assert.equal(halt429.getNextRequest(), null);
    assert.ok(
      halt429.testFailures.some((f) => /HTTP 429/.test(f.message) && !/Stopped at 2FA OTP step/.test(f.message)),
      `${otpName} must report HTTP 429 login failure rather than misleading 2FA OTP message`,
    );

    // OTP step halts when login returned 202 and verificationCode is empty OR placeholder 00000000
    for (const badCode of ['', '00000000', '1234']) {
      const res = runScript(otpEntry, 'prerequest', {
        initialVars: { fixtureRunId: 'run-M2', [statusVar]: '202', [chVar]: UUID_3, verificationCode: badCode },
        collectTestFailures: true,
      });
      assert.equal(res.wasSkipped(), true, `${otpName} must skipRequest on missing OTP "${badCode}"`);
      assert.equal(res.wasNextRequestSet(), true, `${otpName} must explicitly call setNextRequest(null) BEFORE skipRequest`);
      assert.equal(res.getNextRequest(), null, `${otpName} must halt runner via setNextRequest(null) on missing OTP "${badCode}"`);
      assert.ok(
        res.testFailures.some((f) => /Stopped at 2FA OTP step/.test(f.message)),
        `${otpName} must record explicit "Stopped at 2FA OTP step" failure BEFORE skipRequest for "${badCode}"`,
      );
    }

    // Resume-from-2FA: when challengeId + real 8-digit OTP are already set, login skips re-login (preserving fixtureRunId & challengeId) and OTP step runs!
    const resumeLogin = runScript(lEntry, 'prerequest', {
      initialVars: { fixtureRunId: 'run-M2', [chVar]: UUID_3, verificationCode: '48291037' },
      collectTestFailures: true,
    });
    assert.equal(resumeLogin.wasSkipped(), true, `${loginName} must skip re-login during Resume-from-2FA`);
    assert.equal(resumeLogin.envStore.get('fixtureRunId'), 'run-M2', `${loginName} Resume-from-2FA must preserve fixtureRunId`);
    assert.equal(resumeLogin.envStore.get(chVar), UUID_3, `${loginName} Resume-from-2FA must preserve ${chVar}`);
    assert.equal(resumeLogin.envStore.get('verificationCode'), '48291037', `${loginName} Resume-from-2FA must preserve OTP`);

    const okRes = runScript(otpEntry, 'prerequest', {
      initialVars: Object.fromEntries(resumeLogin.envStore),
      collectTestFailures: true,
    });
    assert.equal(okRes.wasSkipped(), false, `${otpName} must allow execution when real 8-digit OTP is set`);
    assert.equal(okRes.testFailures.length, 0, `${otpName} must have 0 failures when real 8-digit OTP is set`);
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
  for (const key of ['login_password', 'new_password', 'reset_password', 'standaloneCurrentPassword', 'admin_password', 'auth_token', 'admin_auth_token', 'verificationCode']) {
    const colEntry = (collection.variable || []).find((v) => v.key === key);
    const envEntry = (environment.values || []).find((v) => v.key === key);
    assert.equal(colEntry ? colEntry.value : '', '', `Collection variable "${key}" must be empty in Git`);
    assert.equal(envEntry ? envEntry.value : '', '', `Environment variable "${key}" must be empty in Git`);
  }
}

// 5. P2 #1-#4 Regression & Universal Script Enforcement (every request in collection!)
{
  // P2 #1: Google login 200 must NEVER overwrite auth_token/userId, and 2FA setup / change-password must refuse non-fixture accounts!
  const googleReq = findOne((e) => e.item.name === 'POST /api/auth/google', 'POST /api/auth/google');
  const afterGoogle = runScript(googleReq, 'test', {
    initialVars: { fixtureRunId: 'run-G1', auth_token: 'fixture-tok', userId: UUID_2, targetUserId: UUID_2, userSessionRunId: 'run-G1' },
    statusCode: 200,
    body: { token: 'google-real-tok', user: { id: UUID_9, role: 'User' } },
  });
  assert.equal(afterGoogle.envStore.get('auth_token'), 'fixture-tok', 'Google login must not overwrite fixture auth_token');
  assert.equal(afterGoogle.envStore.get('userId'), UUID_2, 'Google login must not overwrite fixture userId');

  for (const name of ['POST /api/auth/two-factor/setup', 'POST /api/users/change-password/code', 'POST /api/users/change-password']) {
    const entry = findOne((e) => e.item.name === name, name);
    const res = runScript(entry, 'prerequest', {
      initialVars: {
        fixtureRunId: 'run-G1', auth_token: 'google-tok', userSessionRunId: 'run-G1',
        userId: UUID_9, targetUserId: UUID_2, targetUserRunId: 'run-G1',
        passwordChangeChallengeId: UUID_3, verificationCode: '48291037', login_password: 'A', new_password: 'B',
      },
      collectTestFailures: true,
    });
    assert.equal(res.wasSkipped(), true, `${name} must block when userId !== targetUserId`);
    assert.ok(res.testFailures.some((f) => /Blocked unsafe request/.test(f.message)), `${name} must fail when mutating non-fixture account`);
  }

  // P2 #2: Teardown must NOT revoke User session if a prediction created in this run was not verified deleted (404)!
  for (const name of ['POST /api/auth/logout', 'POST /api/admin/users/{{targetUserId}}/logout-all', 'PUT /api/admin/users/{{targetUserId}}/status']) {
    const entry = findOne((e) => e.item.name === name, name);
    const blocked = runScript(entry, 'prerequest', {
      initialVars: {
        fixtureRunId: 'run-T1', auth_token: 'u', userSessionRunId: 'run-T1', admin_auth_token: 'a', adminSessionRunId: 'run-T1',
        adminUserId: UUID_1, targetUserId: UUID_2, targetUserRunId: 'run-T1',
        predictionRunId: 'run-T1', predictionCleanupDoneRunId: '',
      },
      collectTestFailures: true,
    });
    assert.equal(blocked.wasSkipped(), true, `${name} must block while prediction cleanup is incomplete`);
    assert.ok(blocked.testFailures.some((f) => /keeping user session active/.test(f.message)));
  }

  // P2 #3: Role change must transition User -> Admin -> User (fails on no-op), and reset-password must use distinct reset_password!
  const changeRole = findOne((e) => e.item.name === 'PUT /api/admin/users/{{targetUserId}}/role', 'PUT role');
  const revertRole = findOne((e) => e.item.name === 'PUT /api/admin/users/{{targetUserId}}/role (Revert to User)', 'PUT role revert');
  assert.equal(JSON.parse(changeRole.item.request.body.raw).role, 'Admin', 'First role update must change role from User to Admin');
  assert.equal(JSON.parse(revertRole.item.request.body.raw).role, 'User', 'Second role update must revert role back to User');
  assert.throws(
    () => runScript(changeRole, 'test', { statusCode: 200, body: { id: UUID_2, role: 'User' } }),
    /AssertionError/,
    'PUT role must fail if backend returns unchanged role User',
  );
  runScript(changeRole, 'test', { statusCode: 200, body: { id: UUID_2, role: 'Admin' } });
  runScript(revertRole, 'test', { statusCode: 200, body: { id: UUID_2, role: 'User' } });

  const resetPwd = findOne((e) => e.item.name === 'POST /api/auth/reset-password', 'POST reset-password');
  assert.ok(resetPwd.item.request.body.raw.includes('{{reset_password}}'), 'reset-password must use dedicated reset_password variable');
  const samePwdBlock = runScript(resetPwd, 'prerequest', {
    initialVars: { verificationCode: '48291037', login_password: 'SamePassword!1', reset_password: 'SamePassword!1' },
    collectTestFailures: true,
  });
  assert.equal(samePwdBlock.wasSkipped(), true, 'reset-password must block if reset_password === login_password');

  // Finding #6 [Low]: Deactivate fixture user BEFORE promoting/reverting role, AND Folder 12 never overwrites login_password!
  const idx = (name) => findOne((e) => e.item.name === name, name).index;
  assert.ok(idx('PUT /api/admin/users/{{targetUserId}}/status') < idx('PUT /api/admin/users/{{targetUserId}}/role'), 'Fixture user must be deactivated BEFORE role elevation to Admin');
  assert.ok(idx('PUT /api/admin/users/{{targetUserId}}/role') < idx('PUT /api/admin/users/{{targetUserId}}/role (Revert to User)'));

  const chPwd = findOne((e) => e.item.name === 'POST /api/users/change-password', 'POST change-password');
  const afterChPwd = runScript(chPwd, 'test', {
    initialVars: { login_password: 'Original!1', standaloneCurrentPassword: 'Original!1', new_password: 'Changed!2' },
    statusCode: 204,
  });
  assert.equal(afterChPwd.envStore.get('login_password'), 'Original!1', 'Folder 12 change-password must never overwrite login_password');
  assert.equal(afterChPwd.envStore.get('standaloneCurrentPassword'), 'Changed!2');

  const afterRstPwd = runScript(resetPwd, 'test', {
    initialVars: { login_password: 'Original!1', standaloneCurrentPassword: 'Changed!2', reset_password: 'Reset!3' },
    statusCode: 204,
  });
  assert.equal(afterRstPwd.envStore.get('login_password'), 'Original!1', 'Folder 12 reset-password must never overwrite login_password');
  assert.equal(afterRstPwd.envStore.get('standaloneCurrentPassword'), 'Reset!3');

  // Finding #2 [High]: Aborted-run & partial-teardown detection, default Run-Collection branching, cross-request 2FA resume/failure, Folder 11 sweep pagination & sequential user cleanup!
  const adminLogin = findOne((e) => e.item.name === 'POST /api/auth/login (Admin)', 'POST /api/auth/login (Admin)');
  const abortedNext = runScript(adminLogin, 'prerequest', {
    initialVars: { fixtureRunId: 'run-aborted-1', teardownCompletedRunId: '', plantId: UUID_1 },
  });
  assert.equal(abortedNext.envStore.get('lastAbortedRunId'), 'run-aborted-1', 'Admin login must record lastAbortedRunId when previous run stopped before teardown');
  assert.ok(idx('POST /api/auth/login (Admin - Orphan Sweep)') < idx('POST /api/auth/two-factor/login (Admin - Orphan Sweep)'));
  assert.ok(idx('POST /api/auth/two-factor/login (Admin - Orphan Sweep)') < idx('GET /api/admin/medicines (Sweep Orphan Medicines)'));
  assert.ok(idx('GET /api/admin/images (Sweep Orphan Images)') < idx('GET /api/admin/users (Sweep Orphan Fixture Users)'));

  // Cross-request User 2FA resume from top of collection: Admin login skips re-login and jumps directly to User 2FA step!
  const userResumeFromTop = runScript(adminLogin, 'prerequest', {
    initialVars: {
      fixtureRunId: 'run-U2FA',
      admin_auth_token: 'adm-tok',
      adminSessionRunId: 'run-U2FA',
      targetUserId: UUID_2,
      targetUserRunId: 'run-U2FA',
      userTwoFactorLoginChallengeId: UUID_3,
      verificationCode: '48291037',
      userSessionRunId: '',
    },
  });
  assert.equal(userResumeFromTop.wasSkipped(), true, 'Admin login must skip during User 2FA resume');
  assert.equal(userResumeFromTop.getNextRequest(), 'POST /api/auth/two-factor/login (User)', 'Admin login must jump directly to User 2FA step');
  assert.equal(userResumeFromTop.envStore.get('fixtureRunId'), 'run-U2FA');
  assert.equal(userResumeFromTop.envStore.get('userTwoFactorLoginChallengeId'), UUID_3);
  assert.equal(userResumeFromTop.envStore.get('verificationCode'), '48291037');

  // Admin 2FA 400 failure must halt flow AND clear bad challenge/OTP so next run does NOT get stuck in a skip loop!
  const admin2faStep = findOne((e) => e.item.name === 'POST /api/auth/two-factor/login (Admin)', 'Admin 2FA');
  const admin2fa400 = runScript(admin2faStep, 'test', {
    initialVars: { fixtureRunId: 'run-A400', adminTwoFactorLoginChallengeId: UUID_2, verificationCode: '48291037', adminSessionRunId: '' },
    statusCode: 400,
    body: { message: 'expired' },
    collectTestFailures: true,
  });
  assert.equal(admin2fa400.wasNextRequestSet(), true, 'Admin 2FA failure must halt flow via setNextRequest(null)');
  assert.equal(admin2fa400.getNextRequest(), null);
  assert.equal(admin2fa400.envStore.get('adminTwoFactorLoginChallengeId'), '', 'Admin 2FA failure must clear bad challengeId');
  assert.equal(admin2fa400.envStore.get('verificationCode'), '', 'Admin 2FA failure must clear bad OTP');
  const nextAfter400 = runScript(adminLogin, 'prerequest', { initialVars: Object.fromEntries(admin2fa400.envStore) });
  assert.equal(nextAfter400.wasSkipped(), false, 'Next run after Admin 2FA 400 must start fresh login, not skip');

  // Partial teardown failure (e.g., medicineId still set) must NOT mark teardownCompletedRunId, so next run records lastAbortedRunId!
  const permPlantVerify = findOne((e) => e.item.name === 'GET /api/plants/{{plantId}} (Verify Permanently Deleted as Admin)', 'Verify plant deleted');
  const partialTeardown = runScript(permPlantVerify, 'test', {
    initialVars: { fixtureRunId: 'run-partial', plantId: UUID_1, medicineId: UUID_2, targetUserId: '' },
    statusCode: 404,
  });
  assert.equal(partialTeardown.envStore.get('teardownCompletedRunId') || '', '', 'Partial teardown must NOT set teardownCompletedRunId');
  assert.equal(partialTeardown.wasNextRequestSet(), true, 'End of Folder 10 must stop default Run Collection via setNextRequest(null)');
  assert.equal(partialTeardown.getNextRequest(), null);
  const nextAfterPartial = runScript(adminLogin, 'prerequest', { initialVars: Object.fromEntries(partialTeardown.envStore) });
  assert.equal(nextAfterPartial.envStore.get('lastAbortedRunId'), 'run-partial', 'Next run must record lastAbortedRunId after partial teardown');

  // Complete teardown (targetUser deactivated + role reverted -> targetUserId cleared, all other IDs cleared) sets teardownCompletedRunId!
  const putStatus = findOne((e) => e.item.name === 'PUT /api/admin/users/{{targetUserId}}/status', 'PUT status');
  const afterDeact = runScript(putStatus, 'test', { initialVars: { fixtureRunId: 'run-clean', targetUserId: UUID_2, targetUserRunId: 'run-clean' }, statusCode: 200, body: { id: UUID_2, isActive: false } });
  const afterRevert = runScript(revertRole, 'test', { initialVars: Object.fromEntries(afterDeact.envStore), statusCode: 200, body: { id: UUID_2, role: 'User' } });
  assert.equal(afterRevert.envStore.get('targetUserId'), '', 'Revert role after deactivation must clear targetUserId');
  const fullTeardown = runScript(permPlantVerify, 'test', {
    initialVars: { ...Object.fromEntries(afterRevert.envStore), plantId: UUID_1 },
    statusCode: 404,
  });
  assert.equal(fullTeardown.envStore.get('teardownCompletedRunId'), 'run-clean', 'Complete teardown must set teardownCompletedRunId');

  // Default Run Collection (enable_r2_tests=false) jumps past Folder 09 straight to Folder 10; enable_r2_tests=true enters Folder 09!
  const dismissNotifs = findOne((e) => e.item.name === 'DELETE /api/users/notifications', 'DELETE notifications');
  const skipR2 = runScript(dismissNotifs, 'test', { initialVars: { enable_r2_tests: 'false' }, statusCode: 204 });
  assert.equal(skipR2.getNextRequest(), 'DELETE /api/agricultural-profiles/{{agriculturalProfileId}}', 'Default run must jump past Folder 09 to Folder 10');
  const withR2 = runScript(dismissNotifs, 'test', { initialVars: { enable_r2_tests: 'true' }, statusCode: 204 });
  assert.equal(withR2.wasNextRequestSet(), false, 'enable_r2_tests=true must flow into Folder 09');

  // guestToken guards & non-empty guestToken assertion
  const guestPred = findOne((e) => e.item.name === 'POST /api/predictions (Guest - No Auth)', 'Guest predict');
  assert.throws(
    () => runScript(guestPred, 'test', { statusCode: 200, body: { id: UUID_1 } }),
    /AssertionError/,
    'Guest predict must fail when guestToken is missing',
  );
  for (const name of ['GET /api/predictions/guest/image', 'POST /api/predictions/guest/save']) {
    const entry = findOne((e) => e.item.name === name, name);
    const res = runScript(entry, 'prerequest', {
      initialVars: { fixtureRunId: 'run-G', auth_token: 'u', userSessionRunId: 'run-G', guestToken: '' },
      collectTestFailures: true,
    });
    assert.equal(res.wasSkipped(), true, `${name} must skipRequest when guestToken is empty`);
    assert.ok(res.testFailures.some((f) => /guestToken/.test(f.message)), `${name} must fail when guestToken is empty`);
  }

  // Folder 12 standalone ordering & Resume-from-2FA
  assert.ok(idx('POST /api/auth/two-factor/setup/verify') < idx('POST /api/auth/login (User - Trigger 2FA Login)'));
  assert.ok(idx('POST /api/auth/login (User - Trigger 2FA Login)') < idx('POST /api/auth/two-factor/login/resend (User)'));
  assert.ok(idx('POST /api/auth/two-factor/login/resend (User)') < idx('POST /api/auth/two-factor/login (User - Complete 2FA Login)'));
  const standaloneReg = findOne((e) => e.item.name === 'POST /api/auth/register (Standalone Scenario User)', 'Standalone register');
  const standaloneResume = runScript(standaloneReg, 'prerequest', {
    initialVars: {
      fixtureRunId: 'run-S1',
      targetUserRunId: 'run-S1',
      userTwoFactorLoginChallengeId: UUID_3,
      verificationCode: '48291037',
      standaloneResumeTarget: 'POST /api/auth/two-factor/login (User - After Password Change)',
      userSessionRunId: '',
    },
  });
  assert.equal(standaloneResume.wasSkipped(), true, 'Standalone register must skip during Resume-from-2FA');
  assert.equal(standaloneResume.getNextRequest(), 'POST /api/auth/two-factor/login (User - After Password Change)');

  // Folder 11 behavioral tests via mocked pm.sendRequest: pagination (page 1 -> page 2), sequential status->role, failure preserves lastAbortedRunId!
  const sweepMed = findOne((e) => e.item.name === 'GET /api/admin/medicines (Sweep Orphan Medicines)', 'Sweep medicines');
  const medPages = [];
  const medDeleted = [];
  runScript(sweepMed, 'test', {
    initialVars: { base_url: 'http://localhost:5080', admin_auth_token: 'adm-tok' },
    statusCode: 200,
    body: { items: Array.from({ length: 100 }, (_, i) => ({ id: UUID_1, productName: `Real Med ${i}` })), pageNumber: 1, pageSize: 100, totalCount: 101 },
    sendRequestHandler: (req, cb) => {
      if (req.method === 'GET' && req.url.includes('pageNumber=2')) {
        medPages.push(2);
        cb(null, { code: 200, json: () => ({ items: [{ id: UUID_4, productName: 'Postman Medicine page2-orphan' }], pageNumber: 2, pageSize: 100, totalCount: 101 }) });
      } else if (req.method === 'DELETE') {
        medDeleted.push(req.url);
        cb(null, { code: 204 });
      }
    },
  });
  assert.deepStrictEqual(medPages, [2], 'Sweep medicines must fetch page 2 when totalCount > pageSize');
  assert.ok(medDeleted.some((u) => u.endsWith(`/api/admin/catalog/medicines/${UUID_4}`)), 'Sweep medicines must delete page-2 orphan');

  const sweepUsers = findOne((e) => e.item.name === 'GET /api/admin/users (Sweep Orphan Fixture Users)', 'Sweep users');
  const callOrder = [];
  const userSweepOk = runScript(sweepUsers, 'test', {
    initialVars: { base_url: 'http://localhost:5080', admin_auth_token: 'adm-tok', adminUserId: UUID_1, lastAbortedRunId: 'run-old' },
    statusCode: 200,
    body: {
      items: [{ id: UUID_2, email: 'postman_abc@example.com', isActive: true, role: 'Admin' }],
      pageNumber: 1, pageSize: 100, totalCount: 1,
    },
    sendRequestHandler: (req, cb) => {
      callOrder.push(`${req.method} ${req.url}`);
      // Ensure role demotion is NOT sent before status deactivation completes!
      if (req.url.endsWith('/status')) {
        assert.equal(callOrder.length, 1, 'PUT /status must execute before PUT /role');
      }
      cb(null, { code: 200 });
    },
  });
  assert.equal(callOrder.length, 2);
  assert.ok(callOrder[0].endsWith(`/api/admin/users/${UUID_2}/status`));
  assert.ok(callOrder[1].endsWith(`/api/admin/users/${UUID_2}/role`));
  assert.equal(userSweepOk.envStore.get('lastAbortedRunId'), '', 'Successful user sweep must clear lastAbortedRunId after callbacks finish');

  // If a sweep mutation fails, lastAbortedRunId must NOT be cleared!
  const userSweepFail = runScript(sweepUsers, 'test', {
    initialVars: { base_url: 'http://localhost:5080', admin_auth_token: 'adm-tok', adminUserId: UUID_1, lastAbortedRunId: 'run-keep' },
    statusCode: 200,
    body: { items: [{ id: UUID_2, email: 'postman_abc@example.com', isActive: true, role: 'User' }], pageNumber: 1, pageSize: 100, totalCount: 1 },
    collectTestFailures: true,
    sendRequestHandler: (req, cb) => cb(null, { code: 500 }),
  });
  assert.equal(userSweepFail.envStore.get('lastAbortedRunId'), 'run-keep', 'Failed user sweep must preserve lastAbortedRunId');

  // P2 #4: Universal behavioral enforcement across ALL requests (catches `void pm;` in ANY pre-request or test script!)
  for (const entry of flatItems) {
    const expectedAuth = expectedAuthMode(entry.method, entry.normalizedPath, entry.item.name);

    // 4a. Every request's test script MUST fail on HTTP 500
    const on500 = runScript(entry, 'test', {
      initialVars: { fixtureRunId: 'run-U', plantId: UUID_1 },
      statusCode: 500,
      body: { error: 'simulated server error' },
      collectTestFailures: true,
    });
    assert.ok(
      on500.testFailures.length > 0,
      `Test script on "${entry.item.name}" failed to reject HTTP 500 (possible no-op / stripped assertions)`,
    );

    // 4b. Every authenticated request's pre-request guard MUST block & fail when token/session is missing
    if (expectedAuth === 'user' || expectedAuth === 'admin') {
      const noAuth = runScript(entry, 'prerequest', {
        initialVars: { fixtureRunId: 'run-U', auth_token: '', admin_auth_token: '', userSessionRunId: '', adminSessionRunId: '' },
        collectTestFailures: true,
      });
      assert.equal(noAuth.wasSkipped(), true, `Pre-request guard on "${entry.item.name}" must skipRequest when auth token is missing`);
      assert.ok(noAuth.testFailures.length > 0, `Pre-request guard on "${entry.item.name}" must record a failure when auth token is missing`);
    }

    // 4c. Every GET/POST/PUT/DELETE with path {param} MUST block & fail when target ID/key is empty
    if (['GET', 'POST', 'PUT', 'DELETE'].includes(entry.method) && entry.normalizedPath.includes('{param}')) {
      const emptyId = runScript(entry, 'prerequest', {
        initialVars: { fixtureRunId: 'run-U', auth_token: 'u', admin_auth_token: 'a', userSessionRunId: 'run-U', adminSessionRunId: 'run-U' },
        collectTestFailures: true,
      });
      assert.equal(emptyId.wasSkipped(), true, `Pre-request guard on "${entry.item.name}" must skipRequest when path ID/key is empty`);
      assert.ok(emptyId.testFailures.length > 0, `Pre-request guard on "${entry.item.name}" must record a failure when path ID/key is empty`);
    }
  }
}

console.log(
  `Postman collection OK: ${flatItems.length} requests covering all ${manifest.length} manifest routes ` +
  `(${validBodies} JSON bodies, ${validScripts} JS scripts, ${usedVars.size} variables, all P1/P2/P3 & universal script checks passed).`
);
