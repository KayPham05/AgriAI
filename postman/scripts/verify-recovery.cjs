'use strict';

// Real-provider acceptance for an intentionally interrupted core run, followed by Folder 11.
// The caller owns the disposable API/database and verifies its SQL baseline afterwards.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const newman = require('newman');

async function verifyRecovery({ baseUrl, adminEmail, adminPassword, userPassword }) {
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
    timeoutRequest: 30000, timeoutScript: 30000, timeout: 180000,
  }, (error, result) => error ? reject(error) : resolve(result)));
  const assertSuccess = (summary, phase) => {
    const failures = summary.run.failures.map(f => `${f.source?.name}: ${f.error?.message}`);
    assert.equal(failures.length, 0, `${phase}: ${failures.join('\n')}`);
    assert.ok(summary.run.executions.length > 0, `${phase} must execute HTTP requests`);
  };

  // Deliberately stop at Folder 04, before profile/prediction creation and normal teardown.
  const setup = await run(collection.item.filter(f => /^0[1-4] -/.test(f.name)).map(f => f.name), environment);
  const runId = setup.environment.get('fixtureRunId');
  assert.ok(runId, 'Interrupted setup must retain its generated fixture run');
  setup.environment.set('lastAbortedRunId', runId);
  const recovery = await run(['11 - Orphan Fixture Sweep (Admin Recovery)'], setup.environment.toJSON());
  assertSuccess(setup, 'Interrupted setup');
  for (const key of ['targetUserId', 'plantId', 'diseaseId', 'medicineId', 'knowledgeDocumentId']) {
    assert.ok(setup.environment.get(key), `Setup must create ${key} before exercising recovery`);
  }
  assertSuccess(recovery, 'Recovery');
  assert.equal(recovery.environment.get('lastAbortedRunId'), '', 'All recovery stages must complete');
  for (const stage of ['medicines', 'knowledge-docs', 'images', 'diseases', 'plants', 'users']) {
    assert.equal(recovery.environment.get(`orphanSweepDone_${stage}`), runId, `Missing recovery stage ${stage}`);
  }
  const result = { setupRequests: setup.run.executions.length, recoveryRequests: recovery.run.executions.length, failures: 0 };
  console.log('Real API recovery acceptance: ' + JSON.stringify(result));
  return result;
}

if (require.main === module) {
  verifyRecovery({ baseUrl: process.env.POSTMAN_BASE_URL, adminEmail: process.env.POSTMAN_ADMIN_EMAIL,
    adminPassword: process.env.POSTMAN_ADMIN_PASSWORD, userPassword: process.env.POSTMAN_USER_PASSWORD })
    .catch(error => { console.error(error.message); process.exitCode = 1; });
}

module.exports = { verifyRecovery };
