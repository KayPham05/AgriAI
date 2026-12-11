const linkId = pm.variables.get('plantDiseaseId');
let relationshipCreationVerified = false;
function assertLink(item, active) {
  pm.expect(item && item.id).to.eql(linkId);
  pm.expect(item && item.plantId).to.eql(pm.variables.get('plantId'));
  pm.expect(item && item.diseaseId).to.eql(pm.variables.get('diseaseId'));
  pm.expect(item && item.isActive).to.eql(active);
}
if (relationshipAction === 'create') {
  const body = safeJson();
  const responseId = body && body.id;
  const validId = typeof responseId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(responseId) && responseId !== '00000000-0000-0000-0000-000000000000';
  relationshipCreationVerified = pm.response.code === 200 && validId && body.plantId === pm.variables.get('plantId') && body.diseaseId === pm.variables.get('diseaseId') && body.isActive === true;
  pm.test('Link belongs to the requested plant and disease', function () {
    pm.expect(pm.response.code).to.eql(200);
    pm.expect(body && body.plantId).to.eql(pm.variables.get('plantId'));
    pm.expect(body && body.diseaseId).to.eql(pm.variables.get('diseaseId'));
    pm.expect(body && body.isActive).to.eql(true);
  });
  if (!relationshipCreationVerified) {
    if (!pm.variables.get('lastAbortedRunId')) saveVar('lastAbortedRunId', pm.variables.get('fixtureRunId'));
    if (pm.execution && typeof pm.execution.setNextRequest === 'function') pm.execution.setNextRequest(null);
    return;
  }
} else if (relationshipAction === 'list') {
  pm.test('Read back the exact fixture relationship', function () {
    pm.expect(pm.response.code).to.eql(200);
    const body = safeJson();
    pm.expect(body && Array.isArray(body.items)).to.eql(true);
    assertLink(body.items.find(item => item.id === linkId), relationshipActive);
  });
} else if (relationshipAction === 'availability') {
  pm.test('Availability changes the exact relationship', function () {
    pm.expect(pm.response.code).to.eql(200);
    assertLink(safeJson(), relationshipActive);
  });
} else {
  const removing = relationshipAction === 'remove-use';
  const check = removing ? cleanupTest : pm.test;
  const directions = 'Follow label dosage and safety interval';
  function assertUse(use) {
    pm.expect(use && use.plantDiseaseId).to.eql(linkId);
    pm.expect(use && use.labelDirections).to.eql(directions);
    // AssignUseAsync ignores legacy IsApproved; a new use retains the false default.
    pm.expect(use && use.isApproved).to.eql(false);
  }
  check('Medicine assignment response matches the requested relationship', function () {
    pm.expect(pm.response.code).to.eql(removing ? 204 : 200);
    if (!removing) assertUse(safeJson());
  });
  pm.sendRequest({
    url: String(pm.variables.get('base_url')).replace(/\/+$/, '') + '/api/admin/medicines/' + pm.variables.get('medicineId'),
    method: 'GET', header: { Authorization: 'Bearer ' + pm.variables.get('admin_auth_token') },
  }, function (error, response) {
    check('Medicine relationship persisted after mutation', function () {
      pm.expect(Boolean(error)).to.eql(false);
      pm.expect(response && response.code).to.eql(200);
      const body = response.json();
      pm.expect(body.id).to.eql(pm.variables.get('medicineId'));
      pm.expect(Array.isArray(body.uses)).to.eql(true);
      const use = body.uses.find(item => item.plantDiseaseId === linkId);
      if (removing) pm.expect(use).to.eql(undefined);
      else assertUse(use);
    });
    if (removing) recordCleanupStep();
  });
}
