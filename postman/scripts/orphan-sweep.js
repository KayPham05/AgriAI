// Embedded by the generator. Read a stable snapshot before any mutation:
// deleting while traversing offset pages can silently hide later fixtures.
const recoveryStages = ['medicines', 'knowledge-docs', 'images', 'diseases', 'plants', 'users'];
const stage = sweepKind.replace('sweep-', '');
const runId = String(pm.variables.get('lastAbortedRunId') || '').trim();
const base = String(pm.variables.get('base_url') || '').replace(/\/+$/, '');
const token = String(pm.variables.get('admin_auth_token') || '').trim();
const selfId = String(pm.variables.get('adminUserId') || '').toLowerCase();
const doneKey = 'orphanSweepDone_' + stage;
clearVar(doneKey);

function rejectSweep(message) {
  saveVar('orphanSweepFailed', 'true');
  pm.test('Recovery ' + stage + ': ' + message, function () { pm.expect.fail(message); });
}

function completeStage() {
  saveVar(doneKey, runId);
  if (stage === 'users') {
    retireAdminSession(function () {
      if (pm.variables.get('orphanSweepFailed') !== 'true' &&
          recoveryStages.every(key => pm.variables.get('orphanSweepDone_' + key) === runId)) {
        clearVar('lastAbortedRunId');
        // Recovery completion allows a fresh core run without discarding unfinished ownership.
        if (pm.variables.get('fixtureRunId') === runId) saveVar('teardownCompletedRunId', runId);
      }
    }, rejectSweep);
  }
}

function fixtureName(value, original, updated) {
  return value === original + runId || value === updated + runId;
}

function fixtureEmail(value) {
  return typeof value === 'string' && ['postman_', 'standalone_'].some(prefix =>
    value.toLowerCase() === prefix + runId.toLowerCase() + '@example.com');
}

function belongsToRun(item) {
  if (!item || !item.id) return false;
  switch (stage) {
    case 'plants': return fixtureName(item.name, 'Ca_chua_postman_', 'Ca_chua_postman_upd_');
    case 'diseases': return fixtureName(item.name, 'Benh_mau_postman_', 'Benh_mau_postman_upd_');
    case 'medicines': return fixtureName(item.productName, 'Postman Medicine ', 'Postman Medicine Updated ');
    case 'knowledge-docs': return fixtureName(item.title, 'Postman Tomato Guide ', 'Postman Tomato Guide Updated ') && (item.isActive || item.isPublic);
    case 'images': return fixtureEmail(item.userEmail) && item.status === 'Available';
    case 'users': return fixtureEmail(item.email) && String(item.id).toLowerCase() !== selfId;
    default: return false;
  }
}

function mutate(method, route, body, accepted, next) {
  const request = { url: base + route, method, header: { Authorization: 'Bearer ' + token } };
  if (body) {
    request.header['Content-Type'] = 'application/json';
    request.body = { mode: 'raw', raw: JSON.stringify(body) };
  }
  pm.sendRequest(request, function (err, res) {
    if (err || !res || !accepted.includes(res.code)) {
      rejectSweep(method + ' failed for ' + route);
      return;
    }
    if (body) {
      let updated = null;
      try { updated = res.json(); } catch (_) { /* Invalid success bodies must retain recovery state. */ }
      const expectedId = route.split('/').slice(-2, -1)[0];
      const fields = Object.keys(body).filter(key => key !== 'reason');
      if (!updated || updated.id !== expectedId || fields.some(key => updated[key] !== body[key])) {
        rejectSweep(method + ' returned an unconfirmed mutation for ' + route);
        return;
      }
    }
    pm.test('Recovery ' + method + ' ' + route, function () { pm.expect(res.code).to.be.oneOf(accepted); });
    const readRoutes = {
      plants: '/api/plants/', diseases: '/api/diseases/', medicines: '/api/admin/medicines/',
      'knowledge-docs': '/api/admin/knowledge-documents/', images: '/api/admin/images/', users: '/api/admin/users/',
    };
    const id = body ? route.split('/').slice(-2, -1)[0] : route.split('/').pop();
    pm.sendRequest({ url: base + readRoutes[stage] + id + (stage === 'images' ? '/content' : ''), method: 'GET',
      header: { Authorization: 'Bearer ' + token } }, function (error, response) {
      let verified = !error && response && response.code === 404 && !body && stage !== 'knowledge-docs';
      if (!error && response && response.code === 200) {
        let value;
        try { value = response.json(); } catch (_) { /* Invalid reads cannot prove cleanup. */ }
        if (body) verified = value?.id === id && Object.keys(body).filter(key => key !== 'reason').every(key => value[key] === body[key]);
        else if (stage === 'knowledge-docs') verified = value?.id === id && value.isActive === false && value.isPublic === false;
      }
      if (!verified) { rejectSweep('mutation not verified by GET: ' + route); return; }
      next();
    });
  });
}

function cleanSnapshot(items) {
  const fixtures = items.filter(belongsToRun);
  let index = 0;
  function next() {
    if (index === fixtures.length) { completeStage(); return; }
    const item = fixtures[index++];
    if (stage === 'users') {
      const route = '/api/admin/users/' + item.id;
      const demote = () => item.role === 'Admin'
        ? mutate('PUT', route + '/role', { role: 'User' }, [200], next) : next();
      cleanOwner(item, function () {
        const completed = () => {
          if (pm.variables.get('targetUserId') === item.id) { clearVar('auth_token'); clearVar('userSessionRunId'); }
          if (pm.variables.get('recoveryOwnerId') === item.id) { clearVar('recoveryOwnerToken'); clearVar('recoveryOwnerId'); }
          demote();
        };
        if (item.isActive) mutate('PUT', route + '/status', { isActive: false, reason: 'Orphan fixture sweep' }, [200], completed);
        else completed();
      });
      return;
    }
    const routes = {
      plants: '/api/admin/catalog/plants/', diseases: '/api/admin/catalog/diseases/',
      medicines: '/api/admin/catalog/medicines/', 'knowledge-docs': '/api/admin/knowledge-documents/',
      images: '/api/admin/images/',
    };
    mutate('DELETE', routes[stage] + item.id, null, [204, 404], next);
  }
  next();
}

function collectPages(first) {
  const collected = [];
  const pageSize = first && first.pageSize;
  const totalCount = first && first.totalCount;
  const routes = { medicines: 'medicines', 'knowledge-docs': 'knowledge-documents', images: 'images', users: 'users' };
  function acceptPage(body, page) {
    if (!body || !Array.isArray(body.items) || !Number.isInteger(pageSize) || pageSize <= 0 ||
        !Number.isInteger(totalCount) || totalCount < 0 || body.pageNumber !== page ||
        body.pageSize !== pageSize || body.totalCount !== totalCount ||
        body.items.length !== Math.min(pageSize, Math.max(0, totalCount - collected.length))) {
      rejectSweep('invalid or changing pagination response');
      return;
    }
    collected.push(...body.items);
    if (collected.length === totalCount) { cleanSnapshot(collected); return; }
    if (page >= 50) { rejectSweep('page limit reached before all records were read'); return; }
    pm.sendRequest({
      url: base + '/api/admin/' + routes[stage] + '?pageNumber=' + (page + 1) + '&pageSize=' + pageSize,
      method: 'GET', header: { Authorization: 'Bearer ' + token },
    }, function (err, res) {
      if (err || !res || res.code !== 200) { rejectSweep('page ' + (page + 1) + ' did not return 200'); return; }
      let body = null;
      try { body = res.json(); } catch (_) { /* Rejected by acceptPage. */ }
      acceptPage(body, page + 1);
    });
  }
  acceptPage(first, 1);
}

if (stage === 'users') pm.execution.setNextRequest(null);
if (pm.response.code !== 200 || !runId || !base || !token) {
  rejectSweep('requires HTTP 200, an explicit aborted run and an admin session');
} else {
  const body = safeJson();
  if (stage === 'plants' || stage === 'diseases') {
    if (!Array.isArray(body)) rejectSweep('expected a JSON array');
    else cleanSnapshot(body);
  } else collectPages(body);
}
