// A step is pending again as soon as it is attempted, including guard/transport failures.
function readCleanupSteps() {
  try {
    const value = JSON.parse(pm.variables.get('cleanupSteps') || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch (_) { return {}; }
}

function writeCleanupVar(key, value) {
  const scope = pm.environment && pm.environment.name ? pm.environment : pm.collectionVariables;
  scope.set(key, value);
}

const cleanupSteps = readCleanupSteps();
delete cleanupSteps[cleanupStep];
writeCleanupVar('cleanupSteps', JSON.stringify(cleanupSteps));
writeCleanupVar('teardownCompletedRunId', '');

let cleanupStepPassed = true;
function cleanupTest(name, assertion) {
  pm.test(name, function () {
    try { assertion(); }
    catch (error) { cleanupStepPassed = false; throw error; }
  });
}

function recordCleanupStep() {
  if (cleanupStepPassed) {
    cleanupSteps[cleanupStep] = String(pm.variables.get('fixtureRunId') || '');
    writeCleanupVar('cleanupSteps', JSON.stringify(cleanupSteps));
  }
}
