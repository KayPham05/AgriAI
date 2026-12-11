'use strict';

// Real-provider acceptance for an intentionally interrupted core run, followed by Folder 11.
// The caller owns the disposable API/database and verifies its SQL baseline afterwards.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const newman = require('newman');

async function verifyRecovery({ baseUrl, adminEmail, adminPassword, userPassword, seedPrediction }) {
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(baseUrl).hostname),
    'Recovery acceptance requires a loopback disposable API');
  assert.ok(adminEmail && adminPassword && userPassword, 'Synthetic test credentials are required');
  const collection = JSON.parse(fs.readFileSync(path.join(__dirname, '../AgriVision-API.postman_collection.json'), 'utf8'));
  const environment = { name: 'Isolated recovery acceptance', values: Object.entries({
    base_url: baseUrl, admin_email: adminEmail, admin_password: adminPassword,
    login_password: userPassword, enable_r2_tests: 'false',
  }).map(([key, value]) => ({ key, value, enabled: true })) };
  const run = (folder, env) => new Promise((resolve, reject) => newman.run({
    collection, environment: env, folder, reporters: [],
    delayRequest: 400, timeoutRequest: 30000, timeoutScript: 30000, timeout: 180000,
  }, (error, result) => error ? reject(error) : resolve(result)));
  const assertSuccess = (summary, phase) => {
    const failures = summary.run.failures.map(f => `${f.source?.name}: ${f.error?.message}`);
    assert.equal(failures.length, 0, `${phase}: ${failures.join('\n')}`);
    assert.ok(summary.run.executions.length > 0, `${phase} must execute HTTP requests`);
  };

  // Stop after owner profile creation, before cleanup.
  const setup = await run(collection.item.filter(f => /^0[1-6] -/.test(f.name)).map(f => f.name), environment);
  assertSuccess(setup, 'Interrupted setup');
  const runId = setup.environment.get('fixtureRunId');
  assert.ok(runId, 'Interrupted setup must retain its generated fixture run');
  setup.environment.set('lastAbortedRunId', runId);
  assert.ok(setup.environment.get('agriculturalProfileId'), 'Setup must include an owner profile');
  if (seedPrediction) {
    await seedPrediction(setup.environment.get('targetUserId'), setup.environment.get('agriculturalProfileId'));
    const history = await fetch(baseUrl + '/api/predictions?pageNumber=1&pageSize=100', {
      headers: { Authorization: 'Bearer ' + setup.environment.get('auth_token') },
    });
    assert.equal(history.status, 200);
    const body = await history.json();
    assert.equal(body.totalCount, 1, 'Seeded history must be visible before recovery');
    assert.equal(body.items.length, 1);
  }
  const recovery = await run(['11 - Orphan Fixture Sweep (Admin Recovery)'], setup.environment.toJSON());
  for (const key of ['targetUserId', 'plantId', 'diseaseId', 'medicineId', 'knowledgeDocumentId']) {
    assert.ok(setup.environment.get(key), `Setup must create ${key} before exercising recovery`);
  }
  assertSuccess(recovery, 'Recovery');
  assert.equal(recovery.environment.get('lastAbortedRunId'), '', 'All recovery stages must complete');
  assert.equal(recovery.environment.get('admin_auth_token'), '', 'Recovery must revoke its Admin session');
  for (const stage of ['medicines', 'knowledge-docs', 'images', 'diseases', 'plants', 'users']) {
    assert.equal(recovery.environment.get(`orphanSweepDone_${stage}`), runId, `Missing recovery stage ${stage}`);
  }
  const coreFolders = collection.item.filter(f => /^(0[0-8]|10) -/.test(f.name)).map(f => f.name);
  const rerun = await run(coreFolders, recovery.environment.toJSON());
  assertSuccess(rerun, 'Core rerun after recovery');
  const rerunId = rerun.environment.get('fixtureRunId');
  assert.ok(rerunId && rerunId !== runId, 'Core rerun must create a new fixture run');
  assert.equal(rerun.environment.get('teardownCompletedRunId'), rerunId, 'Rerun teardown must complete');
  assert.equal(rerun.environment.get('lastAbortedRunId'), '', 'Rerun must not leave a recovery marker');
  assert.equal(rerun.environment.get('admin_auth_token'), '', 'Rerun must revoke its Admin session');

  const result = { rerunRequests: rerun.run.executions.length, setupRequests: setup.run.executions.length, recoveryRequests: recovery.run.executions.length,
    historyFixture: seedPrediction ? 'database-seeded image-free prediction' : 'not exercised', failures: 0 };
  console.log('Real API recovery acceptance: ' + JSON.stringify(result));
  return result;
}

if (require.main === module) {
  verifyRecovery({ baseUrl: process.env.POSTMAN_BASE_URL, adminEmail: process.env.POSTMAN_ADMIN_EMAIL,
    adminPassword: process.env.POSTMAN_ADMIN_PASSWORD, userPassword: process.env.POSTMAN_USER_PASSWORD,
    seedPrediction: process.env.POSTMAN_RECOVERY_SEED_DB === 'true' ? require('./recovery-fixture.cjs').seedComposePrediction : undefined })
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}

module.exports = { verifyRecovery };
