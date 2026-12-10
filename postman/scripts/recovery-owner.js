// Owner-only profile/history discovery must precede account deactivation.
function cleanOwner(item, done) {
  let proofs;
  try { proofs = JSON.parse(pm.variables.get('recoveryOwnerCleaned') || '{}'); }
  catch (_) { proofs = {}; }
  const uncertainRun = String(pm.variables.get('ownerResourceCreationUncertainRunId') || '').trim();
  if (!item.isActive) {
    if (proofs[item.id] === runId && uncertainRun !== runId) done();
    else rejectSweep('inactive owner cannot be trusted while profile/history creation is uncertain; restore access explicitly before retrying ' + item.id);
    return;
  }
  function asOwner(ownerToken) {
    const header = { Authorization: 'Bearer ' + ownerToken };
    function get(route, next) {
      pm.sendRequest({ url: base + route, method: 'GET', header }, function (error, response) {
        if (error || !response || response.code !== 200) { rejectSweep('owner read failed: ' + route); return; }
        let body;
        try { body = response.json(); } catch (_) { rejectSweep('invalid owner JSON: ' + route); return; }
        next(body);
      });
    }
    function removeAll(items, route, adminDelete, next) {
      if (!Array.isArray(items) || items.some(item => !item || !/^[0-9a-f-]{36}$/i.test(item.id))) {
        rejectSweep('invalid owner resource list'); return;
      }
      let index = 0;
      function removeNext() {
        if (index === items.length) { next(); return; }
        const url = base + route + '/' + items[index++].id;
        pm.sendRequest({ url, method: 'DELETE', header: adminDelete ? { Authorization: 'Bearer ' + token } : header }, function (error, response) {
          if (error || !response || ![204, 404].includes(response.code)) { rejectSweep('owner cleanup failed: ' + route); return; }
          pm.sendRequest({ url, method: 'GET', header }, function (error, response) {
            if (error || !response || response.code !== 404) { rejectSweep('owner resource still readable: ' + route); return; }
            removeNext();
          });
        });
      }
      removeNext();
    }
    get('/api/agricultural-profiles', profiles => {
      if (!Array.isArray(profiles) || profiles.some(profile => !fixtureName(profile.name, 'Vuon Ca Chua ', 'Vuon Ca Chua Updated '))) {
        rejectSweep('owner profile is not an exact fixture; manual review required'); return;
      }
      removeAll(profiles, '/api/agricultural-profiles', false, () => {
        const predictions = [];
        let total;
        function readPage(number) {
          get('/api/predictions?pageNumber=' + number + '&pageSize=100', body => {
            total ??= body && body.totalCount;
            if (!body || !Array.isArray(body.items) || body.pageNumber !== number || body.pageSize !== 100 ||
                !Number.isInteger(total) || total < 0 || body.totalCount !== total ||
                body.items.length !== Math.min(100, total - predictions.length)) {
              rejectSweep('invalid or changing owner history pagination'); return;
            }
            predictions.push(...body.items);
            if (predictions.length < total) {
              if (number >= 50) { rejectSweep('owner history exceeds recovery page limit'); return; }
              readPage(number + 1); return;
            }
            removeAll(predictions, '/api/predictions', true, () => {
              get('/api/agricultural-profiles', remainingProfiles => {
                get('/api/predictions?pageNumber=1&pageSize=100', remainingPredictions => {
                  if (!Array.isArray(remainingProfiles) || remainingProfiles.length ||
                      !remainingPredictions || remainingPredictions.totalCount !== 0 ||
                      !Array.isArray(remainingPredictions.items) || remainingPredictions.items.length) {
                    rejectSweep('owner data remains after cleanup'); return;
                  }
                  proofs[item.id] = runId;
                  saveVar('recoveryOwnerCleaned', JSON.stringify(proofs));
                  if (String(pm.variables.get('ownerResourceCreationUncertainRunId') || '').trim() === runId) clearVar('ownerResourceCreationUncertainRunId');
                  done();
                });
              });
            });
          });
        }
        readPage(1);
      });
    });
  }
  function loginOwner() {
    const password = pm.variables.get('login_password');
    if (!password) { rejectSweep('owner credentials required before deactivation'); return; }
    pm.sendRequest({ url: base + '/api/auth/login', method: 'POST', header: { 'Content-Type': 'application/json' },
      body: { mode: 'raw', raw: JSON.stringify({ email: item.email, password }) } }, function (error, response) {
      let body;
      try { body = response && response.json(); } catch (_) { /* Fail closed below. */ }
      if (error || !response || response.code !== 200 || !body || !body.token || body.user?.id !== item.id) {
        rejectSweep('owner login/2FA needs manual recovery; account remains active'); return;
      }
      verifyOwnerToken(body.token, true);
    });
  }
  const ownerToken = pm.variables.get('recoveryOwnerId') === item.id ? pm.variables.get('recoveryOwnerToken') :
    (pm.variables.get('targetUserId') === item.id && pm.variables.get('targetUserRunId') === runId ? pm.variables.get('auth_token') : '');
  function verifyOwnerToken(ownerToken, fresh) {
    pm.sendRequest({ url: base + '/api/auth/me', method: 'GET', header: { Authorization: 'Bearer ' + ownerToken } }, function (error, response) {
      if (!fresh && !error && response?.code === 401) { loginOwner(); return; }
      let body;
      try { body = response && response.json(); } catch (_) { /* Fail closed. */ }
      if (error || response?.code !== 200 || body?.id !== item.id || body?.email !== item.email) { rejectSweep('owner session identity could not be verified'); return; }
      if (fresh) { saveVar('recoveryOwnerToken', ownerToken); saveVar('recoveryOwnerId', item.id); }
      asOwner(ownerToken);
    });
  }
  if (!ownerToken) { loginOwner(); return; }
  verifyOwnerToken(ownerToken, false);
}
